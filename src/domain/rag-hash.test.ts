import assert from "node:assert/strict";
import test from "node:test";
import { buildRagFilterHash, buildRagQueryHash, normalizeRagFilters, normalizeRagQuery } from "@/domain/rag-hash";

test("rag query normalization is stable across case and whitespace", () => {
  assert.equal(normalizeRagQuery("  Crase   CEBRASPE "), "crase cebraspe");
  assert.equal(buildRagQueryHash("Crase CEBRASPE"), buildRagQueryHash(" crase   cebraspe "));
});

test("rag filter hash is stable regardless of key order", () => {
  assert.deepEqual(normalizeRagFilters({ cargo: " Analista ", concurso: "" }), { cargo: "Analista" });
  assert.equal(buildRagFilterHash({ cargo: "Analista", banca: "CEBRASPE" }), buildRagFilterHash({ banca: "CEBRASPE", cargo: "Analista" }));
});
