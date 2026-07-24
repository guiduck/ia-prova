import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { aiExplanationOutputSchema } from "@/domain/schemas";
import { generateStructuredOutput } from "@/lib/ai/openai-text";

test("generateStructuredOutput validates mocked JSON output", async () => {
  const output = await generateStructuredOutput({
    role: "strong",
    apiKey: "key",
    model: "model",
    prompt: "explique",
    schema: aiExplanationOutputSchema,
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify({ explanation: "Texto", citedQuestionIds: [] }) } }]
        }),
        { status: 200 }
      )
  });

  assert.equal(output.explanation, "Texto");
});

test("generateStructuredOutput rejects schema failures", async () => {
  await assert.rejects(
    () =>
      generateStructuredOutput({
        role: "strong",
        apiKey: "key",
        model: "model",
        prompt: "explique",
        schema: aiExplanationOutputSchema,
        fetchImpl: async () =>
          new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ nope: true }) } }] }), { status: 200 })
      }),
    /Required/
  );
});

test("generateStructuredOutput sends strict OpenAI-compatible numeric limits", async () => {
  const output = await generateStructuredOutput({
    role: "strong",
    apiKey: "key",
    model: "model",
    prompt: "conte",
    schema: z.object({ count: z.number().int().positive() }),
    fetchImpl: async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      const countSchema = body.response_format.json_schema.schema.properties.count;
      assert.equal(body.response_format.type, "json_schema");
      assert.equal(body.response_format.json_schema.strict, true);
      assert.equal(countSchema.exclusiveMinimum, 0);
      assert.equal(countSchema.minimum, undefined);

      return new Response(
        JSON.stringify({ choices: [{ message: { content: JSON.stringify({ count: 1 }) } }] }),
        { status: 200 }
      );
    }
  });

  assert.equal(output.count, 1);
});