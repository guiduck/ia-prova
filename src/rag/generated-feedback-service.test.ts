import assert from "node:assert/strict";
import test from "node:test";
import { generatedQuestionFeedbackSchema } from "@/domain/schemas";

test("generated question feedback schema accepts basic votes", () => {
  const parsed = generatedQuestionFeedbackSchema.parse({
    questionId: "00000000-0000-4000-8000-000000000000",
    vote: "positive"
  });

  assert.equal(parsed.vote, "positive");
});
