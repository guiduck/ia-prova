import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { createOpenAIStudyGenerationProvider } from "@/study/generation";
import { resolveStudyProviderDiagnostics } from "@/study/provider-mode";

test("OpenAI study provider calls the real adapter boundary and validates JSON", async () => {
  const provider = createOpenAIStudyGenerationProvider({
    schemas: { study_plan_generation: z.object({ title: z.string() }) },
    apiKey: "test-key",
    model: "test-model",
    fetchImpl: async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      assert.equal(body.model, "test-model");
      assert.equal(body.response_format.type, "json_schema");
      assert.equal(body.response_format.json_schema.strict, true);
      assert.equal(body.response_format.json_schema.schema.type, "object");
      assert.deepEqual(body.response_format.json_schema.schema.required, ["title"]);
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ title: "Plano real" }) } }] }), { status: 200 });
    }
  });

  const output = await provider.generate({ prompt: "gere", purpose: "study_plan_generation", promptVersion: "v1" });
  assert.deepEqual(output, { title: "Plano real" });
  assert.equal(provider.provider, "openai");
});

test("real mode without a key reports missing configuration instead of silent mock", () => {
  const diagnostics = resolveStudyProviderDiagnostics({ mode: "real", hasOpenAiKey: false, fallbackAllowed: false });
  assert.equal(diagnostics.mode, "real");
  assert.equal(diagnostics.status, "missing_configuration");
  assert.equal(diagnostics.shouldPersistMockOutput, false);
});