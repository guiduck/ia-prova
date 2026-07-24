import assert from "node:assert/strict";
import test from "node:test";
import { classifyStudyGenerationError } from "@/study/generation-errors";
import { normalizeStudyProviderOutput } from "@/study/generation";

test("normalizes nullable optional study fields before Zod validation", () => {
  assert.deepEqual(
    normalizeStudyProviderOutput({
      title: "Simulado",
      questions: [{ questionId: "id", points: null, generationRequest: null }],
      assumptions: null
    }),
    {
      title: "Simulado",
      questions: [{ questionId: "id" }]
    }
  );
});

test("classifies OpenAI permission failures without exposing a runtime error", () => {
  const error = Object.assign(
    new Error("openai_text_generation_failed:401:You have insufficient permissions for this operation."),
    { aiLogId: "log-123" }
  );
  const result = classifyStudyGenerationError(error);

  assert.equal(result.code, "provider_permission");
  assert.equal(result.aiLogId, "log-123");
  assert.match(result.message, /permissao/);
});
