import type { PrismaClient, QuestionFeedbackVote } from "@prisma/client";
import { generatedQuestionFeedbackSchema } from "@/domain/schemas";
import { evaluateGeneratedQuestionQuality } from "@/domain/generated-feedback";
import { getAppConfig } from "@/config";
import { prisma as defaultPrisma } from "@/lib/prisma";

export type RecordGeneratedQuestionFeedbackInput = {
  prisma?: PrismaClient;
  questionId: string;
  userId: string;
  exposureId?: string;
  vote: QuestionFeedbackVote;
  reason?: string;
};

export async function recordGeneratedQuestionFeedback(input: RecordGeneratedQuestionFeedbackInput) {
  const client = input.prisma ?? defaultPrisma;
  const parsed = generatedQuestionFeedbackSchema.parse({
    questionId: input.questionId,
    exposureId: input.exposureId,
    vote: input.vote,
    reason: input.reason
  });
  const question = await client.question.findUnique({
    where: { id: parsed.questionId },
    include: { generatedMetadata: true }
  });

  if (!question || question.originType !== "ai_generated" || !question.generatedMetadata) {
    throw new Error("generated_question_feedback_requires_generated_question");
  }

  const feedback = await client.generatedQuestionFeedback.upsert({
    where: {
      questionId_userId_exposureId: {
        questionId: parsed.questionId,
        userId: input.userId,
        exposureId: parsed.exposureId ?? ""
      }
    },
    update: {
      vote: parsed.vote,
      reason: parsed.reason
    },
    create: {
      questionId: parsed.questionId,
      userId: input.userId,
      exposureId: parsed.exposureId ?? "",
      vote: parsed.vote,
      reason: parsed.reason
    }
  });
  const [positiveVotes, negativeVotes] = await Promise.all([
    client.generatedQuestionFeedback.count({ where: { questionId: parsed.questionId, vote: "positive" } }),
    client.generatedQuestionFeedback.count({ where: { questionId: parsed.questionId, vote: "negative" } })
  ]);
  const config = getAppConfig();
  const qualityState = evaluateGeneratedQuestionQuality({
    positiveVotes,
    negativeVotes,
    thresholds: {
      minRatedExposures: config.GENERATED_QUESTION_MIN_RATED_EXPOSURES,
      promotePositiveRatio: config.GENERATED_QUESTION_PROMOTE_POSITIVE_RATIO,
      retirePositiveRatio: config.GENERATED_QUESTION_RETIRE_POSITIVE_RATIO
    }
  });
  const metadata = await client.generatedQuestionMetadata.update({
    where: { questionId: parsed.questionId },
    data: {
      positiveVotes,
      negativeVotes,
      qualityState,
      lastEvaluatedAt: new Date()
    }
  });

  return { feedback, metadata };
}
