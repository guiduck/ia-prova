import assert from "node:assert/strict";
import test from "node:test";
import { evaluateGeneratedQuestionQuality } from "@/domain/generated-feedback";

const thresholds = {
  minRatedExposures: 20,
  promotePositiveRatio: 0.8,
  retirePositiveRatio: 0.6
};

test("evaluateGeneratedQuestionQuality keeps low sample questions evaluating", () => {
  assert.equal(evaluateGeneratedQuestionQuality({ positiveVotes: 9, negativeVotes: 0, thresholds }), "evaluating");
});

test("evaluateGeneratedQuestionQuality promotes well-rated questions", () => {
  assert.equal(evaluateGeneratedQuestionQuality({ positiveVotes: 16, negativeVotes: 4, thresholds }), "promoted");
});

test("evaluateGeneratedQuestionQuality retires poorly-rated questions", () => {
  assert.equal(evaluateGeneratedQuestionQuality({ positiveVotes: 11, negativeVotes: 9, thresholds }), "retired");
});
