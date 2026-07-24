import type { PrismaClient, RagUseCase } from "@prisma/client";
import { ragSearchRequestSchema } from "@/domain/schemas";
import {
  buildRagFilterHash,
  buildRagQueryHash,
  buildRagScopeHash,
  normalizeRagFilters,
  normalizeRagQuery,
  type RagFilters
} from "@/domain/rag-hash";
import { buildApprovedQuestionWhere, computeCorpusSnapshot } from "@/rag/corpus-snapshot";
import { vectorLiteral, type GenerateQuestionEmbeddingsOptions } from "@/rag/question-embedding";
import type { EmbeddingProvider } from "@/lib/ai/openai-embedding";
import { prisma as defaultPrisma } from "@/lib/prisma";

export type RunRagRetrievalInput = {
  prisma?: PrismaClient;
  provider: EmbeddingProvider;
  query: string;
  useCase?: RagUseCase;
  filters?: RagFilters;
  requestedQuantity?: number;
  forceRefresh?: boolean;
};

type RetrievedQuestionRow = {
  id: string;
  statement: string;
  banca: string | null;
  cargo: string | null;
  concurso: string | null;
  materia_assunto: string | null;
  score: number;
};

export async function runRagRetrieval(input: RunRagRetrievalInput) {
  const parsed = ragSearchRequestSchema.parse({
    query: input.query,
    useCase: input.useCase,
    filters: input.filters,
    requestedQuantity: input.requestedQuantity
  });
  const client = input.prisma ?? defaultPrisma;
  const filters = normalizeRagFilters(parsed.filters);
  const normalizedQuery = normalizeRagQuery(parsed.query);
  const queryHash = buildRagQueryHash(parsed.query);
  const filterHash = buildRagFilterHash(filters);
  const scopeHash = buildRagScopeHash(filters);
  const [queryVector] = await input.provider.embed([normalizedQuery]);
  const corpusSnapshot = await computeCorpusSnapshot({
    prisma: client,
    filters,
    embeddingProvider: input.provider.provider,
    embeddingModel: input.provider.model,
    embeddingDimensions: queryVector.length
  });

  if (!input.forceRefresh) {
    const reusable = await findReusableRetrieval({
      client,
      useCase: parsed.useCase,
      queryHash,
      filterHash,
      scopeHash,
      corpusSignature: corpusSnapshot.signatureHash,
      requestedQuantity: parsed.requestedQuantity
    });

    if (reusable) {
      return {
        retrieval: reusable,
        reused: true,
        questions: await loadRetrievedQuestions(client, reusable.selectedQuestionIds)
      };
    }
  }

  const questions = await vectorSearchQuestions({
    client,
    filters,
    vector: queryVector,
    limit: parsed.requestedQuantity,
    provider: input.provider.provider,
    model: input.provider.model
  });
  const retrieval = await client.ragRetrieval.create({
    data: {
      useCase: parsed.useCase,
      normalizedQuery,
      queryHash,
      scopeHash,
      filterHash,
      requestedQuantity: parsed.requestedQuantity,
      corpusSnapshotId: corpusSnapshot.id,
      corpusSignature: corpusSnapshot.signatureHash,
      selectedQuestionIds: questions.map((question) => question.id),
      retrievalSettings: { filters, requestedQuantity: parsed.requestedQuantity },
      embeddingProvider: input.provider.provider,
      embeddingModel: input.provider.model
    }
  });

  return {
    retrieval,
    reused: false,
    questions
  };
}

async function findReusableRetrieval(input: {
  client: PrismaClient;
  useCase: RagUseCase;
  queryHash: string;
  filterHash: string;
  scopeHash: string;
  corpusSignature: string;
  requestedQuantity: number;
}) {
  const retrieval = await input.client.ragRetrieval.findFirst({
    where: {
      useCase: input.useCase,
      queryHash: input.queryHash,
      filterHash: input.filterHash,
      scopeHash: input.scopeHash,
      corpusSignature: input.corpusSignature,
      requestedQuantity: input.requestedQuantity
    },
    orderBy: { createdAt: "desc" }
  });

  if (!retrieval || retrieval.selectedQuestionIds.length === 0) {
    return null;
  }

  const approvedCount = await input.client.question.count({
    where: {
      id: { in: retrieval.selectedQuestionIds },
      availabilityStatus: "approved"
    }
  });

  return approvedCount === retrieval.selectedQuestionIds.length ? retrieval : null;
}

async function vectorSearchQuestions(input: {
  client: PrismaClient;
  filters: RagFilters;
  vector: number[];
  limit: number;
  provider: string;
  model: string;
}): Promise<RetrievedQuestionRow[]> {
  const where = buildApprovedQuestionWhere(input.filters);
  const rows = await input.client.$queryRaw<RetrievedQuestionRow[]>`
    SELECT
      q.id::text,
      q.statement,
      q.banca,
      q.cargo,
      q.concurso,
      q.materia_assunto,
      (1 - (e.vector <=> ${vectorLiteral(input.vector)}::vector))::float AS score
    FROM question_embeddings e
    JOIN questions q ON q.id = e.question_id
    WHERE ${where}
      AND e.provider = ${input.provider}
      AND e.model = ${input.model}
    ORDER BY e.vector <=> ${vectorLiteral(input.vector)}::vector
    LIMIT ${input.limit}
  `;

  return rows;
}

async function loadRetrievedQuestions(client: PrismaClient, ids: string[]) {
  const questions = await client.question.findMany({
    where: { id: { in: ids }, availabilityStatus: "approved" },
    select: {
      id: true,
      statement: true,
      banca: true,
      cargo: true,
      concurso: true,
      materiaAssunto: true
    }
  });
  const byId = new Map(questions.map((question) => [question.id, question]));

  return ids.flatMap((id) => {
    const question = byId.get(id);
    return question ? [question] : [];
  });
}
