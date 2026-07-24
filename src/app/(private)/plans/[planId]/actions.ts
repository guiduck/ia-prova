import type { Prisma } from "@prisma/client";
import { studyNotebookOutputSchema } from "@/domain/schemas";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCurrentUserId } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { createConfiguredStudyGenerationProvider } from "@/study/generation";
import { classifyStudyGenerationError } from "@/study/generation-errors";
import { generateStudyNotebook } from "@/study/notebooks";
import { sortStudyContextCandidates } from "@/domain/study-orchestration";
import { buildStudyRagContext } from "@/study/study-rag";

export async function toggleScheduleItemStudied(planId: string, scheduleItemId: string) {
  "use server";

  const userId = await requireCurrentUserId();
  const item = await prisma.studyPlanScheduleItem.findFirst({
    where: {
      id: scheduleItemId,
      studyPlanId: planId,
      studyPlan: { userId }
    },
    select: {
      id: true,
      status: true,
      studyPlanSubjectId: true
    }
  });

  if (!item) {
    throw new Error("study_plan_schedule_item_not_found");
  }

  const nextStatus = item.status === "completed" ? "pending" : "completed";
  const completedAt = nextStatus === "completed" ? new Date() : null;

  await prisma.studyPlanScheduleItem.update({
    where: { id: item.id },
    data: { status: nextStatus, completedAt }
  });

  if (item.studyPlanSubjectId) {
    const siblingItems = await prisma.studyPlanScheduleItem.findMany({
      where: { studyPlanId: planId, studyPlanSubjectId: item.studyPlanSubjectId },
      select: { id: true, status: true }
    });
    const effectiveStatuses = siblingItems.map((sibling) => sibling.id === item.id ? nextStatus : sibling.status);
    const allCompleted = effectiveStatuses.length > 0 && effectiveStatuses.every((status) => status === "completed");
    const anyCompleted = effectiveStatuses.some((status) => status === "completed");

    await prisma.studyPlanSubject.update({
      where: { id: item.studyPlanSubjectId },
      data: {
        status: allCompleted ? "completed" : anyCompleted ? "in_progress" : "pending",
        completedAt: allCompleted ? completedAt : null
      }
    });
  }

  revalidatePath(`/plans/${planId}`);
}
export async function generateNotebookForPlanSubject(planId: string, subjectId: string) {
  "use server";

  const userId = await requireCurrentUserId();
  let result;

  try {
    result = await createNotebookForSubject({ userId, planId, subjectId, skipIfExists: true });
  } catch (error) {
    const failure = classifyStudyGenerationError(error);
    const params = generationFailureParams(failure);
    redirect(`/plans/${planId}?${params.toString()}`);
  }

  revalidatePath(`/plans/${planId}`);
  revalidatePath("/cadernos");
  redirect(`/plans/${planId}?notebookStatus=${result?.status ?? "skipped-existing"}`);
}

export async function generateMissingNotebooksForPlan(planId: string) {
  "use server";

  const userId = await requireCurrentUserId();
  const plan = await prisma.studyPlan.findFirst({
    where: { id: planId, userId },
    include: { subjects: { orderBy: { orderIndex: "asc" }, include: { notebooks: { select: { id: true }, take: 1 } } } }
  });

  if (!plan) {
    throw new Error("study_plan_not_found");
  }

  const results: Array<{ status: "created" | "skipped-existing" | "failed" }> = [];
  let firstFailure: ReturnType<typeof classifyStudyGenerationError> | undefined;

  for (const subject of plan.subjects) {
    if (subject.notebooks.length > 0) {
      results.push({ status: "skipped-existing" });
      continue;
    }

    try {
      results.push(await createNotebookForSubject({ userId, planId, subjectId: subject.id, skipIfExists: true }));
    } catch (error) {
      firstFailure ??= classifyStudyGenerationError(error);
      results.push({ status: "failed" });
    }
  }

  const created = results.filter((result) => result.status === "created").length;
  const skipped = results.filter((result) => result.status === "skipped-existing").length;
  const failed = results.filter((result) => result.status === "failed").length;
  const params = new URLSearchParams({
    generated: String(created),
    skipped: String(skipped),
    failed: String(failed)
  });

  if (firstFailure) {
    params.set("generationError", firstFailure.code);
    if (firstFailure.aiLogId) params.set("aiLogId", firstFailure.aiLogId);
  }

  revalidatePath(`/plans/${planId}`);
  revalidatePath("/cadernos");
  redirect(`/plans/${planId}?${params.toString()}`);
}

function generationFailureParams(failure: ReturnType<typeof classifyStudyGenerationError>) {
  const params = new URLSearchParams({ generationError: failure.code });
  if (failure.aiLogId) params.set("aiLogId", failure.aiLogId);
  return params;
}

async function createNotebookForSubject(input: {
  userId: string;
  planId: string;
  subjectId: string;
  skipIfExists: boolean;
}) {
  const plan = await prisma.studyPlan.findFirst({
    where: { id: input.planId, userId: input.userId },
    include: { subjects: { orderBy: { orderIndex: "asc" }, include: { notebooks: { select: { id: true }, take: 1 } } } }
  });

  if (!plan) {
    throw new Error("study_plan_not_found");
  }

  const subject = plan.subjects.find((candidate) => candidate.id === input.subjectId);

  if (!subject) {
    throw new Error("study_plan_subject_not_found");
  }

  if (input.skipIfExists && subject.notebooks.length > 0) {
    return { status: "skipped-existing" as const, notebookId: subject.notebooks[0]?.id };
  }

  const previousSubjects = plan.subjects
    .filter((candidate) => candidate.orderIndex < subject.orderIndex)
    .map((candidate) => candidate.name);
  const planContext = getPlanQuestionContext(plan);
  const [parentSubject, subtopic] = subject.name.split("::").map((part) => part.trim());
  const ragContext = await buildStudyRagContext({
    prisma,
    request: {
      query: `Teoria e questoes para ${parentSubject}${subtopic ? `, topico ${subtopic}` : ""}`,
      useCase: "generate_question",
      filters: {
        materia: parentSubject,
        topic: subtopic,
        concurso: planContext.targetContests[0],
        banca: planContext.targetBancas[0]
      },
      priority: subject.priority,
      requestDate: new Date().toISOString(),
      sourceQuality: "approved",
      requestedQuantity: 12
    }
  });
  const approvedQuestion = ragContext.questions[0];
  const { provider } = createConfiguredStudyGenerationProvider({
    schemas: { study_notebook_generation: studyNotebookOutputSchema },
    mockOutputs: {
      study_notebook_generation: buildSubjectNotebookOutput({
        subjectName: subject.name,
        orderIndex: subject.orderIndex,
        previousSubjects,
        approvedQuestionId: approvedQuestion?.id,
        targetContests: planContext.targetContests,
        targetBancas: planContext.targetBancas
      })
    }
  });

  const generatedNotebook = await generateStudyNotebook({
    prisma,
    provider,
    userId: input.userId,
    ragContext,
    request: {
      studyPlanId: plan.id,
      studyPlanSubjectId: subject.id,
      scope: {
        materia: subject.name,
        concurso: planContext.targetContests[0],
        banca: planContext.targetBancas[0]
      },
      targetTopic: subject.name,
      questionCount: 3,
      prompt: `Gere um caderno somente da materia ${subject.name}. Nao cobre materias futuras ainda nao estudadas.`
    }
  });

  return { status: "created" as const, notebookId: generatedNotebook.notebook.id };
}

async function findApprovedQuestionForStudyContext(input: {
  subjectName: string;
  targetContests: string[];
  targetBancas: string[];
}) {
  const contextualFilters: Prisma.QuestionWhereInput[] = [
    { materiaAssunto: { contains: input.subjectName, mode: "insensitive" } },
    ...input.targetContests.map((contest): Prisma.QuestionWhereInput => ({ concurso: { contains: contest, mode: "insensitive" } })),
    ...input.targetBancas.map((banca): Prisma.QuestionWhereInput => ({ banca: { contains: banca, mode: "insensitive" } }))
  ];
  const questionCandidates = await prisma.question.findMany({
    where: {
      availabilityStatus: "approved",
      OR: contextualFilters
    },
    orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
    take: 20,
    select: {
      id: true,
      originType: true,
      materiaAssunto: true,
      concurso: true,
      banca: true,
      updatedAt: true
    }
  });
  const sorted = sortStudyContextCandidates(
    { materia: input.subjectName, concurso: input.targetContests[0], banca: input.targetBancas[0] },
    questionCandidates.map((question) => ({
      id: question.id,
      originType: question.originType,
      materia: question.materiaAssunto,
      concurso: question.concurso,
      banca: question.banca,
      updatedAt: question.updatedAt
    }))
  );

  return sorted[0] ? { id: sorted[0].id } : null;
}

function getPlanQuestionContext(plan: { targetContests: unknown; availability: unknown }) {
  return {
    targetContests: readStringArray(plan.targetContests),
    targetBancas: readStringArray(readObject(plan.availability).targetBancas)
  };
}

function readObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function readStringArray(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0).map((item) => item.trim());
}

function buildSubjectNotebookOutput(input: {
  subjectName: string;
  orderIndex: number;
  previousSubjects: string[];
  approvedQuestionId?: string;
  targetContests: string[];
  targetBancas: string[];
}) {
  const previous = input.previousSubjects.length > 0 ? input.previousSubjects.join(", ") : "nenhuma materia anterior";
  const dependencyReason = input.previousSubjects.length > 0
    ? `Este caderno vem depois de ${previous}; ele pode usar essa base, mas nao deve cobrar materias futuras.`
    : "Este e o primeiro caderno da trilha, entao ele deve comecar pelos conceitos fundamentais sem pressupor materia futura.";
  const questions = [
    ...(input.approvedQuestionId
      ? [{ questionId: input.approvedQuestionId, source: "existing" as const, reason: `Questao aprovada reaproveitada para exercitar ${input.subjectName}.` }]
      : []),
    {
      source: "generated" as const,
      reason: `Questao suplementar gerada somente sobre ${input.subjectName}, respeitando concurso e banca do plano.`,
      generationRequest: {
        statement: `Sobre ${input.subjectName}, assinale a alternativa que melhor representa um conceito introdutorio adequado para este ponto da trilha.`,
        type: "multiple_choice" as const,
        options: [
          `Estudar ${input.subjectName} exige primeiro entender seus conceitos-base e exemplos simples.`,
          "O aluno deve resolver qualquer questao avancada antes de ver a teoria.",
          "Materias futuras devem ser cobradas antes da materia atual para acelerar o estudo.",
          "A ordem didatica nao importa quando ha muitas questoes disponiveis."
        ],
        answer: `Estudar ${input.subjectName} exige primeiro entender seus conceitos-base e exemplos simples.`,
        explanation: `A questao foi gerada para testar apenas ${input.subjectName}. Ela reforca a regra do produto: primeiro vem a base teorica da materia atual; materias acumulativas ou futuras so entram depois que o plano mandar.`,
        difficulty: "introductory",
        tags: [input.subjectName, ...input.targetContests, ...input.targetBancas, "trilha-didatica"]
      }
    }
  ];

  return {
    title: `Caderno ${input.orderIndex} - ${input.subjectName}`,
    summary: `Caderno gerado a partir do plano para estudar ${input.subjectName} no contexto ${formatContext(input.targetContests, input.targetBancas)} sem antecipar materias futuras.`,
    generationSource: input.approvedQuestionId ? "mixed" : "generated",
    sections: [
      {
        title: `Fundamentos de ${input.subjectName}`,
        orderIndex: 1,
        subject: input.subjectName,
        topic: "fundamentos",
        objective: `Construir a base de ${input.subjectName} antes de resolver questoes mais amplas.`,
        dependencyReason,
        theory: {
          content: `${input.subjectName} deve ser estudada como uma etapa da trilha para ${formatContext(input.targetContests, input.targetBancas)}, nao como um saco de questoes aleatorias. Neste ponto, o aluno revisa conceitos essenciais, identifica palavras-chave e resolve exercicios que pertencem a esta materia. Materias ainda nao estudadas ficam fora para evitar cobranca prematura.`,
          examples: [
            `Comece perguntando: qual e a ideia central de ${input.subjectName}?`,
            `Depois resolva questoes que cobrem apenas ${input.subjectName}, sem depender de materias futuras.`
          ],
          qualityStatus: "mocked_didactic"
        },
        questions
      }
    ],
    assumptions: [`Caderno mockado para validar ordem cumulativa. Materias anteriores: ${previous}. Contexto: ${formatContext(input.targetContests, input.targetBancas)}.`]
  };
}
function formatContext(targetContests: string[], targetBancas: string[]) {
  const contests = targetContests.length > 0 ? targetContests.join(", ") : "concurso nao informado";
  const bancas = targetBancas.length > 0 ? targetBancas.join(", ") : "banca nao informada";
  return `${contests} / ${bancas}`;
}