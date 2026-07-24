import { Prisma, type PrismaClient } from "@prisma/client";
import { buildCorpusSignature } from "@/domain/corpus-signature";
import {
  buildRagFilterHash,
  buildSourceLicenseHash,
  normalizeRagFilters,
  stableHash,
  type RagFilters
} from "@/domain/rag-hash";
import { QUESTION_EMBEDDING_TEXT_RECIPE_VERSION } from "@/domain/embedding-text";
import { prisma as defaultPrisma } from "@/lib/prisma";

export type CorpusSnapshotInput = {
  prisma?: PrismaClient;
  filters?: RagFilters;
  scopeType?: string;
  embeddingProvider: string;
  embeddingModel: string;
  embeddingDimensions: number;
  textRecipeVersion?: string;
};

type CorpusAggregateRow = {
  approved_count: bigint;
  latest_approved_at: Date | null;
  aggregate_hash: string | null;
};

export async function computeCorpusSnapshot(input: CorpusSnapshotInput) {
  const client = input.prisma ?? defaultPrisma;
  const filters = normalizeRagFilters(input.filters);
  const scopeType = input.scopeType ?? "filters";
  const filterHash = buildRagFilterHash(filters);
  const sourceLicenseHash = buildSourceLicenseHash(filters);
  const textRecipeVersion = input.textRecipeVersion ?? QUESTION_EMBEDDING_TEXT_RECIPE_VERSION;
  const aggregate = await computeCorpusAggregate(client, filters);
  const approvedQuestionCount = Number(aggregate.approved_count);
  const aggregateHash = aggregate.aggregate_hash || stableHash({ empty: true, filters });
  const signatureHash = buildCorpusSignature({
    scopeType,
    filterHash,
    approvedQuestionCount,
    latestApprovedAt: aggregate.latest_approved_at,
    aggregateHash,
    embeddingProvider: input.embeddingProvider,
    embeddingModel: input.embeddingModel,
    embeddingDimensions: input.embeddingDimensions,
    textRecipeVersion,
    sourceLicenseHash
  });

  return client.corpusSnapshot.upsert({
    where: {
      scopeType_filterHash_embeddingProvider_embeddingModel_textRecipeVersion_sourceLicenseHash: {
        scopeType,
        filterHash,
        embeddingProvider: input.embeddingProvider,
        embeddingModel: input.embeddingModel,
        textRecipeVersion,
        sourceLicenseHash
      }
    },
    update: {
      approvedQuestionCount,
      latestApprovedAt: aggregate.latest_approved_at,
      aggregateHash,
      embeddingDimensions: input.embeddingDimensions,
      signatureHash
    },
    create: {
      scopeType,
      filterHash,
      approvedQuestionCount,
      latestApprovedAt: aggregate.latest_approved_at,
      aggregateHash,
      embeddingProvider: input.embeddingProvider,
      embeddingModel: input.embeddingModel,
      embeddingDimensions: input.embeddingDimensions,
      textRecipeVersion,
      sourceLicenseHash,
      signatureHash
    }
  });
}

async function computeCorpusAggregate(client: PrismaClient, filters: RagFilters): Promise<CorpusAggregateRow> {
  const where = buildApprovedQuestionWhere(filters);
  const rows = await client.$queryRaw<CorpusAggregateRow[]>`
    SELECT
      COUNT(*)::bigint AS approved_count,
      MAX(updated_at) AS latest_approved_at,
      md5(COALESCE(string_agg(normalized_hash, ',' ORDER BY normalized_hash), '')) AS aggregate_hash
    FROM questions
    WHERE ${where}
  `;

  return rows[0] || { approved_count: BigInt(0), latest_approved_at: null, aggregate_hash: null };
}

export function buildApprovedQuestionWhere(filters: RagFilters): Prisma.Sql {
  const conditions: Prisma.Sql[] = [Prisma.sql`availability_status = 'approved'`];

  if (filters.concurso) {
    conditions.push(Prisma.sql`concurso ILIKE ${`%${filters.concurso}%`}`);
  }

  if (filters.cargo) {
    conditions.push(Prisma.sql`cargo ILIKE ${`%${filters.cargo}%`}`);
  }

  if (filters.banca) {
    conditions.push(Prisma.sql`banca ILIKE ${`%${filters.banca}%`}`);
  }

  if (filters.materia) {
    conditions.push(Prisma.sql`materia_assunto ILIKE ${`%${filters.materia}%`}`);
  }

  if (filters.topic) {
    conditions.push(Prisma.sql`materia_assunto ILIKE ${`%${filters.topic}%`}`);
  }

  return Prisma.join(conditions, " AND ");
}
