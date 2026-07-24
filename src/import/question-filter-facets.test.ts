import assert from "node:assert/strict";
import test from "node:test";
import { normalizeBancaFacetValue } from "@/import/question-filter-facets";

test("normalizeBancaFacetValue collapses PDF noise before canonical banca names", () => {
  assert.equal(normalizeBancaFacetValue("p CESGRANRIO"), "CESGRANRIO");
  assert.equal(normalizeBancaFacetValue("0,005×1,005120 1, -1 005120 CEBRASPE (CESPE)"), "CEBRASPE (CESPE)");
  assert.equal(normalizeBancaFacetValue("Fundacao Carlos Chagas"), "FCC");
  assert.equal(normalizeBancaFacetValue("Instituto AOCP"), "Instituto AOCP");
});

test("normalizeBancaFacetValue preserves unknown banca labels", () => {
  assert.equal(normalizeBancaFacetValue("Banca Experimental"), "Banca Experimental");
  assert.equal(normalizeBancaFacetValue("   "), undefined);
});