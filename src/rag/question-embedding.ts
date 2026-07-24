import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import {
  buildQuestionEmbeddingText,
  buildQuestionEmbeddingTextHash,
  QUESTION_EMBEDDING_TEXT_RECIPE_VERSION
} from "@/domain/embedding-text";
import type { EmbeddingProvider } from "@/lib/ai/openai-embedding";
import { prisma as defaultPrisma } from "@/lib/prisma";
import { log } from "@/lib/logger";

export type GenerateQuestionEmbeddingsOptions = {
  prisma?: PrismaClient;
  provider: EmbeddingProvider;
  limit?: number;
  recipeVersion?: string;
};

export async function generateQuestionEmbeddings(options: GenerateQuestionEmbeddingsOptions) {
  const client = options.prisma ?? defaultPrisma;
  const recipeVersion = options.recipeVersion ?? QUESTION_EMBEDDING_TEXT_RECIPE_VERSION;
  const questions = await client.question.findMany({
    where: {
      availabilityStatus: "approved",
      embeddings: {
        none: {
          provider: options.provider.provider,
          model: options.provider.model,
          textRecipeVersion: recipeVersion
        }
      }
    },
    orderBy: { updatedAt: "asc" },
    take: options.limit ?? 100
  });

  let insertedCount = 0;

  for (const question of questions) {
    const text = buildQuestionEmbeddingText(question, recipeVersion);
    const textHash = buildQuestionEmbeddingTextHash(text);
    const [vector] = await options.provider.embed([text]);
    const dimensions = vector.length;

    await insertQuestionEmbedding({
      client,
      id: randomUUID(),
      questionId: question.id,
      provider: options.provider.provider,
      model: options.provider.model,
      dimensions,
      textRecipeVersion: recipeVersion,
      textHash,
      text,
      vector
    });
    insertedCount += 1;
  }

  log("rag.question_embedding", { selectedCount: questions.length, insertedCount }, { event: "question_embeddings_generated" });

  return {
    selectedCount: questions.length,
    insertedCount
  };
}

async function insertQuestionEmbedding(input: {
  client: PrismaClient;
  id: string;
  questionId: string;
  provider: string;
  model: string;
  dimensions: number;
  textRecipeVersion: string;
  textHash: string;
  text: string;
  vector: number[];
}) {
  await input.client.$executeRawUnsafe(
    `
      INSERT INTO question_embeddings (
        id,
        question_id,
        provider,
        model,
        dimensions,
        text_recipe_version,
        text_hash,
        text,
        vector,
        created_at
      )
      VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8, $9::vector, now())
      ON CONFLICT (question_id, provider, model, text_recipe_version, text_hash) DO NOTHING
    `,
    input.id,
    input.questionId,
    input.provider,
    input.model,
    input.dimensions,
    input.textRecipeVersion,
    input.textHash,
    input.text,
    vectorLiteral(input.vector)
  );
}

export function vectorLiteral(vector: number[]) {
  return `[${vector.map((value) => Number(value).toFixed(8)).join(",")}]`;
}
