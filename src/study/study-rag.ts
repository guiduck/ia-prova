import type { Prisma, PrismaClient, RagUseCase } from "@prisma/client";
import { studyRagContextRequestSchema, studyRagContextResultSchema } from "@/domain/schemas";
import { buildStudyRagScope, canReuseStudyRetrieval } from "@/domain/study-generation";
import type { RagFilters } from "@/domain/rag-hash";
import { computeCorpusSnapshot } from "@/rag/corpus-snapshot";
import { prisma as defaultPrisma } from "@/lib/prisma";

export type StudyRagContext = ReturnType<typeof studyRagContextResultSchema.parse> & {
  contextText: string;
  questions: Array<{
    id: string;
    statement: string;
    banca: string | null;
    cargo: string | null;
    concurso: string | null;
    materiaAssunto: string | null;
    ano: number | null;
  }>;
};

export async function buildStudyRagContext(input: { prisma?: PrismaClient; request: unknown }): Promise<StudyRagContext> {
  const client = input.prisma ?? defaultPrisma;
  const request = studyRagContextRequestSchema.parse(input.request);
  const filters: RagFilters = {
    concurso: request.filters.concurso,
    cargo: request.filters.cargo,
    banca: request.filters.banca,
    materia: request.filters.materia,
    topic: request.filters.topic
  };
  const scope = buildStudyRagScope({
    query: request.query,
    filters,
    priority: request.priority,
    requestDate: request.requestDate,
    examRecency: request.examRecency,
    sourceQuality: request.sourceQuality,
    requestedQuantity: request.requestedQuantity
  });
  const snapshot = await computeCorpusSnapshot({
    prisma: client,
    filters,
    scopeType: "study_generation",
    embeddingProvider: "lexical",
    embeddingModel: "bounded-ilike-v1",
    embeddingDimensions: 0
  });
  const reusable = await client.ragRetrieval.findFirst({
    where: {
      useCase: request.useCase as RagUseCase,
      queryHash: scope.queryHash,
      filterHash: scope.filterHash,
      scopeHash: scope.scopeHash,
      corpusSignature: snapshot.signatureHash,
      requestedQuantity: request.requestedQuantity
    },
    orderBy: { createdAt: "desc" }
  });
  let retrieval = reusable;
  let questions = reusable ? await loadQuestions(client, reusable.selectedQuestionIds) : [];
  const reusableIsValid = reusable && canReuseStudyRetrieval(
    {
      useCase: request.useCase,
      queryHash: scope.queryHash,
      filterHash: scope.filterHash,
      scopeHash: scope.scopeHash,
      corpusSignature: snapshot.signatureHash,
      requestedQuantity: request.requestedQuantity
    },
    {
      useCase: reusable.useCase,
      queryHash: reusable.queryHash,
      filterHash: reusable.filterHash,
      scopeHash: reusable.scopeHash,
      corpusSignature: reusable.corpusSignature,
      requestedQuantity: reusable.requestedQuantity ?? 0
    }
  ) && questions.length === reusable.selectedQuestionIds.length;

  if (!reusableIsValid) {
    questions = await retrieveApprovedQuestions(client, filters, request.requestedQuantity);
    retrieval = await client.ragRetrieval.create({
      data: {
        useCase: request.useCase as RagUseCase,
        normalizedQuery: request.query.replace(/\s+/g, " ").trim().toLowerCase(),
        queryHash: scope.queryHash,
        scopeHash: scope.scopeHash,
        filterHash: scope.filterHash,
        requestedQuantity: request.requestedQuantity,
        corpusSnapshotId: snapshot.id,
        corpusSignature: snapshot.signatureHash,
        selectedQuestionIds: questions.map((question) => question.id),
        retrievalSettings: { filters, priority: request.priority, sourceQuality: request.sourceQuality ?? "approved" },
        embeddingProvider: "lexical",
        embeddingModel: "bounded-ilike-v1"
      }
    });
  }

  const lowContextWarning = questions.length < Math.min(3, request.requestedQuantity)
    ? `Contexto limitado: apenas ${questions.length} questao(oes) aprovada(s) encontrada(s) para este recorte.`
    : undefined;
  const parsed = studyRagContextResultSchema.parse({
    retrievalId: retrieval?.id,
    queryHash: scope.queryHash,
    filterHash: scope.filterHash,
    scopeHash: scope.scopeHash,
    corpusSignature: snapshot.signatureHash,
    selectedQuestionIds: questions.map((question) => question.id),
    lowContextWarning,
    assumptions: lowContextWarning ? [lowContextWarning] : []
  });

  return {
    ...parsed,
    questions,
    contextText: questions.map((question, index) => [
      `Contexto ${index + 1} (id ${question.id})`,
      question.materiaAssunto ? `Materia: ${question.materiaAssunto}` : undefined,
      question.concurso ? `Concurso: ${question.concurso}` : undefined,
      question.banca ? `Banca: ${question.banca}` : undefined,
      `Enunciado: ${question.statement.slice(0, 700)}`
    ].filter(Boolean).join(" | ")).join("\n")
  };
}

async function retrieveApprovedQuestions(client: PrismaClient, filters: RagFilters, take: number) {
  const exact = await client.question.findMany({
    where: buildQuestionWhere(filters),
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    take,
    select: questionSelect
  });

  if (exact.length > 0 || (!filters.materia && !filters.concurso)) return exact;

  return client.question.findMany({
    where: buildQuestionWhere({ materia: filters.materia, concurso: filters.concurso }),
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    take,
    select: questionSelect
  });
}

async function loadQuestions(client: PrismaClient, ids: string[]) {
  const questions = await client.question.findMany({
    where: { id: { in: ids }, availabilityStatus: "approved" },
    select: questionSelect
  });
  const byId = new Map(questions.map((question) => [question.id, question]));
  return ids.flatMap((id) => byId.get(id) ? [byId.get(id)!] : []);
}

function buildQuestionWhere(filters: RagFilters): Prisma.QuestionWhereInput {
  return {
    availabilityStatus: "approved",
    ...(filters.concurso ? { concurso: { contains: filters.concurso, mode: "insensitive" as const } } : {}),
    ...(filters.cargo ? { cargo: { contains: filters.cargo, mode: "insensitive" as const } } : {}),
    ...(filters.banca ? { banca: { contains: filters.banca, mode: "insensitive" as const } } : {}),
    ...(filters.materia ? { materiaAssunto: { contains: filters.materia, mode: "insensitive" as const } } : {}),
    ...(filters.topic ? { AND: [{ materiaAssunto: { contains: filters.topic, mode: "insensitive" as const } }] } : {})
  };
}

const questionSelect = {
  id: true,
  statement: true,
  banca: true,
  cargo: true,
  concurso: true,
  materiaAssunto: true,
  ano: true
} as const;