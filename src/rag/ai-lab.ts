import { createHash, randomUUID } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { aiExplanationOutputSchema, aiGeneratedQuestionOutputSchema } from "@/domain/schemas";
import { buildNormalizedQuestionHash } from "@/domain/question-hash";
import { generateStructuredOutput, type TextModelRole } from "@/lib/ai/openai-text";
import { prisma as defaultPrisma } from "@/lib/prisma";

export const AI_EXPLANATION_PROMPT_VERSION = "ai-explanation-v1";
export const AI_GENERATED_QUESTION_PROMPT_VERSION = "ai-generated-question-v1";

export type GenerateExplanationInput = {
  prisma?: PrismaClient;
  ragRetrievalId: string;
  questionId?: string;
  prompt: string;
  apiKey?: string;
  model?: string;
  fetchImpl?: typeof fetch;
};

export type GenerateQuestionInput = {
  prisma?: PrismaClient;
  ragRetrievalId: string;
  prompt: string;
  sourceUserId?: string;
  apiKey?: string;
  model?: string;
  fetchImpl?: typeof fetch;
};

export async function generateRagExplanation(input: GenerateExplanationInput) {
  const client = input.prisma ?? defaultPrisma;
  const startedAt = Date.now();
  const retrieval = await client.ragRetrieval.findUniqueOrThrow({ where: { id: input.ragRetrievalId } });

  try {
    const output = await generateStructuredOutput({
      role: "strong",
      apiKey: input.apiKey,
      model: input.model,
      prompt: buildExplanationPrompt(input.prompt, retrieval.selectedQuestionIds),
      schema: aiExplanationOutputSchema,
      fetchImpl: input.fetchImpl
    });
    const log = await client.aiGenerationLog.create({
      data: {
        purpose: "rag_explanation",
        status: "succeeded",
        provider: "openai",
        model: input.model || "configured-strong-model",
        promptVersion: AI_EXPLANATION_PROMPT_VERSION,
        requestSummary: { prompt: input.prompt, selectedQuestionIds: retrieval.selectedQuestionIds },
        rawResponse: output,
        validatedOutput: output,
        latencyMs: Date.now() - startedAt,
        ragRetrievalId: retrieval.id
      }
    });

    if (input.questionId) {
      await client.questionExplanation.create({
        data: {
          questionId: input.questionId,
          explanationType: "rag_lab",
          text: output.explanation,
          provider: "openai",
          model: log.model,
          promptVersion: AI_EXPLANATION_PROMPT_VERSION,
          qualityStatus: "generated"
        }
      });
    }

    return { log, output };
  } catch (error) {
    const log = await client.aiGenerationLog.create({
      data: {
        purpose: "rag_explanation",
        status: "failed",
        provider: "openai",
        model: input.model || "configured-strong-model",
        promptVersion: AI_EXPLANATION_PROMPT_VERSION,
        requestSummary: { prompt: input.prompt, selectedQuestionIds: retrieval.selectedQuestionIds },
        latencyMs: Date.now() - startedAt,
        error: error instanceof Error ? error.message : String(error),
        ragRetrievalId: retrieval.id
      }
    });

    throw Object.assign(error instanceof Error ? error : new Error(String(error)), { aiLogId: log.id });
  }
}

export async function generateRagQuestion(input: GenerateQuestionInput) {
  const client = input.prisma ?? defaultPrisma;
  const startedAt = Date.now();
  const retrieval = await client.ragRetrieval.findUniqueOrThrow({ where: { id: input.ragRetrievalId } });
  const output = await generateStructuredOutput({
    role: "strong",
    apiKey: input.apiKey,
    model: input.model,
    prompt: buildGeneratedQuestionPrompt(input.prompt, retrieval.selectedQuestionIds),
    schema: aiGeneratedQuestionOutputSchema,
    fetchImpl: input.fetchImpl
  });
  const normalizedHash = buildNormalizedQuestionHash({
    statement: output.statement,
    options: output.options || [],
    answer: output.answer,
    sourceName: "ai_generated"
  });
  const duplicate = await client.question.findFirst({
    where: { normalizedHash },
    select: { id: true }
  });

  if (duplicate) {
    const log = await client.aiGenerationLog.create({
      data: {
        purpose: "rag_generate_question",
        status: "validation_failed",
        provider: "openai",
        model: input.model || "configured-strong-model",
        promptVersion: AI_GENERATED_QUESTION_PROMPT_VERSION,
        requestSummary: { prompt: input.prompt, selectedQuestionIds: retrieval.selectedQuestionIds },
        rawResponse: output,
        validatedOutput: output,
        latencyMs: Date.now() - startedAt,
        error: `generated_question_exact_duplicate:${duplicate.id}`,
        ragRetrievalId: retrieval.id
      }
    });

    throw Object.assign(new Error("generated_question_exact_duplicate"), { aiLogId: log.id });
  }

  const question = await client.question.create({
    data: {
      id: randomUUID(),
      originType: "ai_generated",
      availabilityStatus: "draft",
      type: output.type,
      statement: output.statement,
      options: output.options || [],
      answer: output.answer,
      explanationStatus: "generated",
      sourceName: "IA Prova",
      normalizedHash,
      rawPayload: output
    }
  });
  const log = await client.aiGenerationLog.create({
    data: {
      purpose: "rag_generate_question",
      status: "succeeded",
      provider: "openai",
      model: input.model || "configured-strong-model",
      promptVersion: AI_GENERATED_QUESTION_PROMPT_VERSION,
      requestSummary: { prompt: input.prompt, selectedQuestionIds: retrieval.selectedQuestionIds },
      rawResponse: output,
      validatedOutput: output,
      latencyMs: Date.now() - startedAt,
      ragRetrievalId: retrieval.id
    }
  });
  const metadata = await client.generatedQuestionMetadata.create({
    data: {
      questionId: question.id,
      sourceUserId: input.sourceUserId,
      promptVersion: AI_GENERATED_QUESTION_PROMPT_VERSION,
      promptHash: hashText(input.prompt),
      contextHash: hashText(retrieval.selectedQuestionIds.join(",")),
      ragRetrievalId: retrieval.id,
      provider: "openai",
      model: log.model,
      validationStatus: "valid",
      similarityStatus: "exact_hash_clear"
    }
  });

  await client.questionExplanation.create({
    data: {
      questionId: question.id,
      explanationType: "generated_question",
      text: output.explanation,
      provider: "openai",
      model: log.model,
      promptVersion: AI_GENERATED_QUESTION_PROMPT_VERSION,
      qualityStatus: "generated"
    }
  });

  return { question, metadata, log, output };
}

function buildExplanationPrompt(prompt: string, selectedQuestionIds: string[]) {
  return `Explique com base nestas questoes de contexto: ${selectedQuestionIds.join(", ")}\nPedido: ${prompt}`;
}

function buildGeneratedQuestionPrompt(prompt: string, selectedQuestionIds: string[]) {
  return `Gere uma questao nova usando estes contextos como referencia: ${selectedQuestionIds.join(", ")}\nPedido: ${prompt}`;
}

function hashText(value: string) {
  return createHash("sha256").update(value).digest("hex");
}
