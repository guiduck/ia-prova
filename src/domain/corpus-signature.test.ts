import assert from "node:assert/strict";
import test from "node:test";
import { buildCorpusSignature, type CorpusSignatureInput } from "@/domain/corpus-signature";

const base: CorpusSignatureInput = {
  scopeType: "topic",
  filterHash: "filters",
  approvedQuestionCount: 10,
  latestApprovedAt: "2026-06-02T00:00:00.000Z",
  aggregateHash: "aggregate",
  embeddingProvider: "openai",
  embeddingModel: "embedding-model",
  embeddingDimensions: 1536,
  textRecipeVersion: "v1",
  sourceLicenseHash: "license"
};

test("buildCorpusSignature is stable for same inputs", () => {
  assert.equal(buildCorpusSignature(base), buildCorpusSignature({ ...base }));
});

test("buildCorpusSignature changes for meaningful corpus changes", () => {
  const signature = buildCorpusSignature(base);

  assert.notEqual(signature, buildCorpusSignature({ ...base, approvedQuestionCount: 11 }));
  assert.notEqual(signature, buildCorpusSignature({ ...base, aggregateHash: "other" }));
  assert.notEqual(signature, buildCorpusSignature({ ...base, embeddingModel: "other-model" }));
  assert.notEqual(signature, buildCorpusSignature({ ...base, textRecipeVersion: "v2" }));
});
