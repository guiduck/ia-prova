import assert from "node:assert/strict";
import test from "node:test";
import {
  buildOfficialPathHash,
  buildQuestionSearchValueDraft,
  buildSearchAliases,
  classifyVisualAssetWarning,
  hashNormalizedValue,
  rankFilterMatch,
  resolveStrategyFields,
  tokenizeFilterSearchText
} from "@/domain/filter-search";

test("buildQuestionSearchValueDraft normalizes raw evidence without copying large content", () => {
  const draft = buildQuestionSearchValueDraft({
    questionId: "q-1",
    sourceField: "concurso",
    rawValue: "  PETROBRAS / T\u00E9cnico (BR)  ",
    officialEvidence: { source: "tecconcursos", path: ["Orgao e cargo", "PETROBRAS"], pathHash: buildOfficialPathHash(["PETROBRAS"]) }
  });

  assert.ok(draft);
  assert.equal(draft.normalizedValue, "petrobras tecnico br");
  assert.equal(draft.normalizedValueHash, hashNormalizedValue("petrobras tecnico br"));
  assert.deepEqual(draft.tokens, ["petrobras", "tecnico", "br"]);
  assert.ok(draft.aliases.includes("br"));
  assert.ok(draft.aliases.includes("petrobras"));
  assert.equal(draft.evidence.rawValueLength, "PETROBRAS / Técnico (BR)".length);
});

test("tokenization handles accents, punctuation, whitespace, casing, and mojibake through target-scope normalization", () => {
  assert.deepEqual(tokenizeFilterSearchText("  Informática / Sistemas Operacionais!! "), [
    "informatica",
    "sistemas",
    "operacionais"
  ]);
});

test("aliases include parenthetical and namespaced official acronym evidence", () => {
  const aliases = buildSearchAliases("PPNS (PETROBRAS)", {
    source: "tecconcursos",
    path: ["Orgao e cargo", "PETROBRAS - Petroleo Brasileiro S.A."],
    pathHash: "hash"
  });

  assert.ok(aliases.includes("petrobras"));
  assert.ok(aliases.some((alias) => alias.includes("ppns petrobras")));
});

test("ranking treats direct official, compound, acronym, and inside-word matches differently", () => {
  assert.equal(rankFilterMatch({
    query: "Bacen",
    value: "BACEN - Banco Central do Brasil",
    officialEvidence: { source: "tecconcursos" }
  }).matchTier, "exact_official_entity");
  assert.equal(rankFilterMatch({ query: "Petrobras Distribuidora", value: "BR - Petrobras Distribuidora S.A." }).matchTier, "contains_full_phrase");
  assert.equal(rankFilterMatch({ query: "BB", value: "Tec (BB)" }).matchTier, "parenthetical_alias");
  assert.equal(rankFilterMatch({ query: "Bacen", value: "Barbacena" }).matchTier, "weak_inside_word_substring");
});

test("strategy fields keep banca as AND only for guided strategies", () => {
  assert.deepEqual(resolveStrategyFields("free_all", true).allOf, []);
  assert.deepEqual(resolveStrategyFields("orgao_cargo_banca", true).allOf, ["banca"]);
  assert.deepEqual(resolveStrategyFields("materia_banca", true).anyOf, ["materia_assunto"]);
});

test("visual asset warnings distinguish missing and candidate visual context", () => {
  assert.equal(classifyVisualAssetWarning({ parseWarnings: ["missing required image"] }), "missing_required_visual_context");
  assert.equal(classifyVisualAssetWarning({ hasImageReferences: true, assetStatuses: ["candidate"] }), "candidate_visual_context");
  assert.equal(classifyVisualAssetWarning({ hasImageReferences: true, assetStatuses: ["confirmed"] }), "none");
});


