import type { Prisma, PrismaClient } from "@prisma/client";
import { planSetupSchema, bancaDeepSearchRequestSchema, studyPlanOutputSchema } from "@/domain/schemas";
import { normalizeContestPriorities, resolveBancaDiscovery } from "@/domain/study-orchestration";
import { prisma as defaultPrisma } from "@/lib/prisma";
import { createConfiguredStudyGenerationProvider } from "@/study/generation";
import { generateStudyPlan } from "@/study/plans";
import { buildRichMockPlanOutput } from "@/study/mock-rich-plan";
import { buildStudyRagContext } from "@/study/study-rag";

export type PlanSetupInput = {
  prisma?: PrismaClient;
  userId: string;
  request: unknown;
};

export async function createStudentStudyPlan(input: PlanSetupInput) {
  const client = input.prisma ?? defaultPrisma;
  const request = planSetupSchema.parse(input.request);
  const contests = normalizeContestPriorities(request.contests);

  if (contests.length === 0) {
    throw new Error("plan_setup_requires_contest");
  }

  const targetContests = contests.map((contest) => contest.name);
  const targetBancas = contests.flatMap((contest) => (contest.banca ? [contest.banca] : []));
  const targetCargos = contests.flatMap((contest) => (contest.cargo ? [contest.cargo] : []));
  const ragContext = await buildStudyRagContext({
    prisma: client,
    request: {
      query: `Materias, subtopicos e padroes de cobranca para ${targetContests.join(", ")}`,
      useCase: "study_plan",
      filters: { concurso: targetContests[0], cargo: targetCargos[0], banca: targetBancas[0] },
      priority: 100,
      requestDate: new Date().toISOString(),
      sourceQuality: "approved",
      requestedQuantity: 12
    }
  });
  const { provider } = createConfiguredStudyGenerationProvider({
    schemas: { study_plan_generation: studyPlanOutputSchema },
    mockOutputs: {
      study_plan_generation: buildRichMockPlanOutput({
        contests,
        availability: request.availability,
        deadline: request.deadline,
        prompt: request.prompt
      })
    }
  });

  return generateStudyPlan({
    prisma: client,
    provider,
    userId: input.userId,
    ragContext,
    request: {
      targetContests,
      targetBancas,
      targetCargos,
      availability: request.availability,
      deadline: request.deadline,
      knownWeaknesses: request.knownWeaknesses,
      prompt: request.prompt
    }
  });
}

export async function discoverBancaForContest(input: {
  prisma?: PrismaClient;
  userId: string;
  request: unknown;
}) {
  const client = input.prisma ?? defaultPrisma;
  const request = bancaDeepSearchRequestSchema.parse(input.request);
  const curated = await findCuratedBanca(client, request.contestName);
  const result = resolveBancaDiscovery({
    contestName: request.contestName,
    manualBanca: request.currentBanca,
    curatedBanca: curated?.banca,
    deepSearchRequested: true
  });

  return {
    contestName: request.contestName,
    priority: request.priority,
    ...result,
    sourceUrl: curated?.sourceUrl
  };
}

async function findCuratedBanca(client: PrismaClient, contestName: string) {
  const scope = await client.examScope.findFirst({
    where: {
      active: true,
      concurso: { contains: contestName, mode: "insensitive" },
      banca: { not: null }
    },
    orderBy: { updatedAt: "desc" },
    select: { banca: true, metadata: true }
  });

  if (!scope?.banca) {
    return null;
  }

  const metadata = readRecord(scope.metadata);

  return {
    banca: scope.banca,
    sourceUrl: typeof metadata.sourceUrl === "string" ? metadata.sourceUrl : undefined
  };
}

function buildMockPlanOutput(input: {
  contests: Array<{ name: string; priority: 1 | 2 | 3; banca?: string; cargo?: string }>;
  prompt?: string;
}) {
  const mainContest = input.contests[0];
  const context = input.contests.map((contest) => `${contest.priority}. ${contest.name}${contest.cargo ? ` / ${contest.cargo}` : ""}${contest.banca ? ` (${contest.banca})` : ""}`).join(" | ");

  return {
    title: `Plano ${mainContest.name}`,
    summary: `Plano criado para ${context}, com ordem cumulativa e cadernos por materia.`,
    subjects: [
      {
        name: "Lingua Portuguesa",
        orderIndex: 1,
        priority: 95,
        targetScore: 80,
        reason: "Base transversal para leitura de enunciados e interpretacao de questoes.",
        estimatedMinutes: 360
      },
      {
        name: "Direito Constitucional",
        orderIndex: 2,
        priority: 90,
        targetScore: 80,
        reason: "Fundamento para disciplinas juridicas posteriores.",
        dependencyNotes: "Depois de consolidar leitura e interpretacao.",
        estimatedMinutes: 420
      },
      {
        name: "Direito Administrativo",
        orderIndex: 3,
        priority: 85,
        targetScore: 78,
        reason: "Aproveita principios constitucionais e aparece com alta recorrencia.",
        dependencyNotes: "Depende de Direito Constitucional.",
        estimatedMinutes: 420
      }
    ],
    schedule: [
      { title: "Portugues - interpretacao", subjectName: "Lingua Portuguesa", weekday: 1, durationMinutes: 90, notes: "Teoria curta e questoes de fixacao." },
      { title: "Constitucional - principios", subjectName: "Direito Constitucional", weekday: 3, durationMinutes: 90, notes: "Base antes de Administrativo." },
      { title: "Administrativo - atos", subjectName: "Direito Administrativo", weekday: 5, durationMinutes: 90, notes: "Aplicar fundamentos constitucionais." }
    ],
    dependencies: [
      {
        sourceName: "Direito Constitucional",
        targetName: "Direito Administrativo",
        relationType: "prerequisite" as const,
        source: "ai_inferred" as const,
        confidence: 0.86,
        reason: "Principios constitucionais orientam institutos administrativos."
      }
    ],
    assumptions: [
      `Setup mockado com provider local. Contexto: ${context}.`,
      input.prompt ? `Pedido do aluno considerado com ${input.prompt.length} caracteres.` : "Sem pedido livre adicional."
    ]
  };
}

function readRecord(value: Prisma.JsonValue | null | undefined): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
