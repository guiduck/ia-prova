"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin-auth";
import { getBootstrapUserId } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { createMockStudyGenerationProvider } from "@/study/generation";
import { generateStudyNotebook } from "@/study/notebooks";
import { generateStudyPlan } from "@/study/plans";
import { generateSimulation } from "@/study/simulations";

const STUDY_LAB_PATH = "/admin/study-lab";

export async function runPlanLab(formData: FormData) {
  await requireAdmin();
  const contest = String(formData.get("contest") || "INSS");
  const prompt = String(formData.get("prompt") || "Monte uma ordem didatica para um aluno iniciante.");
  const banca = String(formData.get("banca") || "Cebraspe");
  const provider = createMockStudyGenerationProvider({
    study_plan_generation: {
      title: `Plano ${contest}`,
      summary: `Plano mockado para validar ordem didatica, banca ${banca}, agenda e persistencia.`,
      subjects: [
        {
          name: "Direito Constitucional",
          orderIndex: 1,
          priority: 95,
          targetScore: 80,
          reason: "Base para compreender principios e estrutura do Estado.",
          dependencyNotes: "Vem antes de Direito Administrativo por ser fundamento acumulativo.",
          estimatedMinutes: 360
        },
        {
          name: "Direito Administrativo",
          orderIndex: 2,
          priority: 90,
          targetScore: 80,
          reason: "Depende de principios constitucionais e tem alta incidencia em concursos.",
          dependencyNotes: "Depois de Constitucional.",
          estimatedMinutes: 420
        }
      ],
      schedule: [
        { title: "Constitucional - principios", subjectName: "Direito Constitucional", weekday: 1, durationMinutes: 90, notes: "Teoria curta + questoes." },
        { title: "Administrativo - atos", subjectName: "Direito Administrativo", weekday: 3, durationMinutes: 90, notes: "Aplicar base constitucional." }
      ],
      dependencies: [
        {
          sourceName: "Direito Constitucional",
          targetName: "Direito Administrativo",
          relationType: "prerequisite",
          source: "ai_inferred",
          confidence: 0.85,
          reason: "Principios constitucionais orientam o Direito Administrativo."
        }
      ],
      assumptions: ["Mock administrativo para validar produto antes de provider real."]
    }
  });

  await generateStudyPlan({
    prisma,
    provider,
    userId: getBootstrapUserId(),
    request: {
      targetContests: [contest],
      availability: { hoursPerWeek: 10 },
      targetBancas: [banca],
      prompt
    }
  });
  revalidatePath(STUDY_LAB_PATH);
}

export async function runNotebookLab(formData: FormData) {
  await requireAdmin();
  const topic = String(formData.get("topic") || "Principios constitucionais");
  const question = await findApprovedQuestion();
  const provider = createMockStudyGenerationProvider({
    study_notebook_generation: {
      title: `Caderno ${topic}`,
      summary: "Caderno mockado com teoria curta antes das questoes.",
      sections: [
        {
          title: "Base teorica",
          orderIndex: 1,
          subject: "Direito Constitucional",
          topic,
          objective: "Entender a ideia antes de resolver questoes.",
          dependencyReason: "Este bloco prepara o aluno para os exercicios seguintes.",
          theory: {
            content: "Leia a regra geral, veja um exemplo simples e so depois resolva questoes. A teoria aqui e curta de proposito.",
            examples: ["Legalidade: o agente publico so atua quando a lei permite."],
            qualityStatus: "mocked"
          },
          questions: [{ questionId: question.id, source: "existing", reason: "Questao aprovada reaproveitada antes de gerar nova." }]
        }
      ],
      assumptions: ["Usando primeira questao aprovada disponivel para smoke do lab."]
    }
  });

  await generateStudyNotebook({
    prisma,
    provider,
    userId: getBootstrapUserId(),
    request: {
      scope: { materia: topic },
      targetTopic: topic,
      questionCount: 5,
      prompt: String(formData.get("prompt") || "Gere teoria curta e questoes em ordem didatica.")
    }
  });
  revalidatePath(STUDY_LAB_PATH);
}

export async function runSimulationLab(formData: FormData) {
  await requireAdmin();
  const contest = String(formData.get("contest") || "INSS");
  const question = await findApprovedQuestion();
  const provider = createMockStudyGenerationProvider({
    simulation_generation: {
      title: `Simulado ${contest}`,
      quantity: 1,
      durationMinutes: 30,
      questions: [{ questionId: question.id, position: 1, source: "existing", points: 1, reason: "Questao aprovada selecionada para validar tentativa estavel." }],
      assumptions: ["Mock com uma questao para smoke rapido do frontend."],
      finalAnalysisTemplate: "Depois da tentativa, mostrar acertos, erros e proximos cadernos recomendados."
    }
  });

  await generateSimulation({
    prisma,
    provider,
    userId: getBootstrapUserId(),
    request: {
      targetContest: contest,
      quantity: 1,
      durationMinutes: 30,
      prompt: String(formData.get("prompt") || "Gere um simulado curto para validar o fluxo.")
    }
  });
  revalidatePath(STUDY_LAB_PATH);
}


export async function runPlanSubjectNotebooksLab() {
  await requireAdmin();
  const userId = getBootstrapUserId();
  const plan = await prisma.studyPlan.findFirst({
    where: { userId },
    orderBy: { createdAt: "desc" },
    include: { subjects: { orderBy: { orderIndex: "asc" } } }
  });

  if (!plan || plan.subjects.length === 0) {
    throw new Error("study_lab_requires_study_plan");
  }

  for (const subject of plan.subjects) {
    const previousSubjects = plan.subjects.filter((candidate) => candidate.orderIndex < subject.orderIndex).map((candidate) => candidate.name);
    const approvedQuestion = await findApprovedQuestionForSubject(subject.name);
    const provider = createMockStudyGenerationProvider({
      study_notebook_generation: buildSubjectNotebookOutput({
        subjectName: subject.name,
        orderIndex: subject.orderIndex,
        previousSubjects,
        approvedQuestionId: approvedQuestion?.id
      })
    });

    await generateStudyNotebook({
      prisma,
      provider,
      userId,
      request: {
        studyPlanId: plan.id,
        studyPlanSubjectId: subject.id,
        scope: { materia: subject.name },
        targetTopic: subject.name,
        questionCount: 3,
        prompt: `Gere um caderno somente da materia ${subject.name}. Nao cobre materias futuras ainda nao estudadas.`
      }
    });
  }

  revalidatePath(STUDY_LAB_PATH);
}
async function findApprovedQuestion() {
  const question = await prisma.question.findFirst({
    where: { availabilityStatus: "approved" },
    orderBy: { updatedAt: "asc" },
    select: { id: true }
  });

  if (!question) {
    throw new Error("study_lab_requires_approved_question");
  }

  return question;
}
async function findApprovedQuestionForSubject(subjectName: string) {
  const question = await prisma.question.findFirst({
    where: {
      availabilityStatus: "approved",
      materiaAssunto: { contains: subjectName, mode: "insensitive" }
    },
    orderBy: { updatedAt: "asc" },
    select: { id: true }
  });

  return question ?? prisma.question.findFirst({
    where: { availabilityStatus: "approved" },
    orderBy: { updatedAt: "asc" },
    select: { id: true }
  });
}

function buildSubjectNotebookOutput(input: {
  subjectName: string;
  orderIndex: number;
  previousSubjects: string[];
  approvedQuestionId?: string;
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
      reason: `Questao suplementar gerada somente sobre ${input.subjectName}, respeitando a ordem do plano.`,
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
        tags: [input.subjectName, "trilha-didatica"]
      }
    }
  ];

  return {
    title: `Caderno ${input.orderIndex} - ${input.subjectName}`,
    summary: `Caderno gerado a partir do plano para estudar ${input.subjectName} sem antecipar materias futuras.`,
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
          content: `${input.subjectName} deve ser estudada como uma etapa da trilha, nao como um saco de questoes aleatorias. Neste ponto, o aluno revisa conceitos essenciais, identifica palavras-chave e resolve exercicios que pertencem a esta materia. Materias ainda nao estudadas ficam fora para evitar cobranca prematura.`,
          examples: [
            `Comece perguntando: qual e a ideia central de ${input.subjectName}?`,
            `Depois resolva questoes que cobrem apenas ${input.subjectName}, sem depender de materias futuras.`
          ],
          qualityStatus: "mocked_didactic"
        },
        questions
      }
    ],
    assumptions: [`Caderno mockado para validar ordem cumulativa. Materias anteriores: ${previous}.`]
  };
}