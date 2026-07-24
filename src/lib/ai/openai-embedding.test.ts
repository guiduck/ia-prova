import assert from "node:assert/strict";
import test from "node:test";
import { createOpenAIEmbeddingProvider } from "@/lib/ai/openai-embedding";

test("createOpenAIEmbeddingProvider embeds through a mocked fetch", async () => {
  const provider = createOpenAIEmbeddingProvider({
    apiKey: "test-key",
    model: "embedding-model",
    fetchImpl: async (_url, init) => {
      const body = JSON.parse(String(init?.body));

      assert.equal(body.model, "embedding-model");
      assert.deepEqual(body.input, ["texto"]);

      return new Response(JSON.stringify({ data: [{ embedding: [0.1, 0.2] }] }), { status: 200 });
    }
  });

  assert.deepEqual(await provider.embed(["texto"]), [[0.1, 0.2]]);
});

test("createOpenAIEmbeddingProvider requires configured model and api key", () => {
  assert.throws(() => createOpenAIEmbeddingProvider({ apiKey: "", model: "x" }), /openai_api_key_required/);
  assert.throws(() => createOpenAIEmbeddingProvider({ apiKey: "x", model: "" }), /ai_model_embedding_required/);
});
