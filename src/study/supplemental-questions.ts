import { createHash } from "node:crypto";
import type { AiGenerationLog, PrismaClient } from "@prisma/client";
import { aiGeneratedQuestionOutputSchema } from "@/domain/schemas";
import { buildNormalizedQuestionHash } from "@/domain/question-hash";

export const STUDY_SUPPLEMENTAL_QUESTION_PROMPT_VERSION = "study-supplemental-question-v1";

export async function materializeSupplementalGeneratedQuestion(input: {
  prisma: PrismaClient;
  userId: string;
  generationLog: AiGenerationLog;
  generationRequest: unknown;
  contextLabel: string;
  studyContext?: {
    materia?: string;
    concurso?: string;
    banca?: string;
  };
}) {
  const output = aiGeneratedQuestionOutputSchema.parse(input.generationRequest);
  const contextKey = buildContextKey(input.studyContext);
  const normalizedHash = buildNormalizedQuestionHash({
    statement: output.statement,
    options: output.options || [],
    answer: output.answer,
    sourceName: `ai_generated:${contextKey}`
  });
  const existing = await input.prisma.question.findFirst({
    where: { normalizedHash },
    select: { id: true }
  });

  if (existing) {
    return { questionId: existing.id, reusedExisting: true };
  }

  const question = await input.prisma.question.create({
    data: {
      originType: "ai_generated",
      availabilityStatus: "draft",
      type: output.type,
      statement: output.statement,
      options: output.options || [],
      answer: output.answer,
      explanationStatus: "generated",
      sourceName: "IA Prova",
      banca: input.studyContext?.banca,
      concurso: input.studyContext?.concurso,
      materiaAssunto: input.studyContext?.materia,
      normalizedHash,
      rawPayload: output
    },
    select: { id: true }
  });

  await input.prisma.generatedQuestionMetadata.create({
    data: {
      questionId: question.id,
      sourceUserId: input.userId,
      promptVersion: STUDY_SUPPLEMENTAL_QUESTION_PROMPT_VERSION,
      promptHash: hashJson(output),
      contextHash: hashText(`${input.contextLabel}:${contextKey}:${input.generationLog.id}`),
      provider: input.generationLog.provider,
      model: input.generationLog.model,
      validationStatus: "valid",
      similarityStatus: "exact_hash_clear"
    }
  });

  await input.prisma.questionExplanation.create({
    data: {
      questionId: question.id,
      explanationType: "generated_question",
      text: output.explanation,
      provider: input.generationLog.provider,
      model: input.generationLog.model,
      promptVersion: STUDY_SUPPLEMENTAL_QUESTION_PROMPT_VERSION,
      qualityStatus: "generated"
    }
  });

  return { questionId: question.id, reusedExisting: false };
}

function hashJson(value: unknown) {
  return hashText(JSON.stringify(value));
}

function hashText(value: string) {
  return createHash("sha256").update(value).digest("hex");
}
function buildContextKey(context: { materia?: string; concurso?: string; banca?: string } | undefined) {
  return [context?.materia, context?.concurso, context?.banca]
    .map((value) => value?.trim().toLowerCase() || "_")
    .join("|");
}