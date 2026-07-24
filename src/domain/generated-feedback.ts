import type { GeneratedQuestionQualityState } from "@/domain/constants";

export type GeneratedFeedbackThresholds = {
  minRatedExposures: number;
  promotePositiveRatio: number;
  retirePositiveRatio: number;
};

export type GeneratedFeedbackInput = {
  positiveVotes: number;
  negativeVotes: number;
  thresholds: GeneratedFeedbackThresholds;
};

export function evaluateGeneratedQuestionQuality(input: GeneratedFeedbackInput): GeneratedQuestionQualityState {
  const total = input.positiveVotes + input.negativeVotes;

  if (total < input.thresholds.minRatedExposures) {
    return "evaluating";
  }

  const positiveRatio = total === 0 ? 0 : input.positiveVotes / total;

  if (positiveRatio >= input.thresholds.promotePositiveRatio) {
    return "promoted";
  }

  if (positiveRatio < input.thresholds.retirePositiveRatio) {
    return "retired";
  }

  return "evaluating";
}
