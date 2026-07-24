import assert from "node:assert/strict";
import test from "node:test";
import { rawTargetScopeFacetFixtures, sanitizedHarvestSnapshotFixture } from "@/domain/__fixtures__/target-scope-fixtures";
import {
  buildTargetScopeAuditReport,
  canApplyTargetScopeToRetrieval,
  classifyTargetScopeKind,
  isTargetScopeAmbiguous,
  normalizeTargetScopeLabel,
  parseHarvestSnapshot,
  rankTargetScopeCandidate,
  splitRawScopeSegments
} from "@/domain/target-scope";

test("parseHarvestSnapshot accepts sanitized harvest shape with optional UI keys and diagnostics", () => {
  const parsed = parseHarvestSnapshot(sanitizedHarvestSnapshotFixture);

  assert.equal(parsed.schemaVersion, 1);
  assert.equal(parsed.nodes.length, 6);
  assert.equal(parsed.nodes[0]?.uiKey, "orgao-cargo:petrobras:analista-sistemas");
  assert.equal(parsed.nodes[1]?.count, undefined);
  assert.equal(parsed.diagnostics.emptySearchResults instanceof Array, true);
});

test("parseHarvestSnapshot rejects missing required fields", () => {
  assert.throws(() => parseHarvestSnapshot({ schemaVersion: 1, nodes: [] }));
  assert.throws(() => parseHarvestSnapshot({ ...sanitizedHarvestSnapshotFixture, schemaVersion: 2 }));
});

test("normalization handles accents, punctuation, whitespace, casing, and common mojibake", () => {
  assert.equal(normalizeTargetScopeLabel("  InformÃ¡tica / Sistemas   Operacionais!! "), "informatica sistemas operacionais");
  assert.equal(normalizeTargetScopeLabel("T\u00E9cnico de Opera\u00E7\u00E3o J\u00FAnior"), "tecnico de operacao junior");
});

test("splitRawScopeSegments extracts stable raw evidence segments", () => {
  const segments = splitRawScopeSegments("Petrobras / Tec", "PPNS / Engenharia de Equipamentos", "TST > AJ");

  assert.deepEqual(segments, ["Petrobras", "Tec", "PPNS", "Engenharia de Equipamentos", "TST", "AJ"]);
});

test("classifyTargetScopeKind recognizes target-scope kinds", () => {
  assert.equal(classifyTargetScopeKind("Petrobras"), "orgao");
  assert.equal(classifyTargetScopeKind("Analista Judiciario"), "cargo");
  assert.equal(classifyTargetScopeKind("Area Administrativa"), "area");
  assert.equal(classifyTargetScopeKind("Sistemas Operacionais"), "specialty");
  assert.equal(classifyTargetScopeKind("Alvo composto sem palavra conhecida"), "composed_target");
});

test("rankTargetScopeCandidate prioritizes harvested UI keys and paths over raw or weak evidence", () => {
  const uiKey = rankTargetScopeCandidate({
    displayLabel: "Petrobras / Analista de Sistemas",
    harvestNode: sanitizedHarvestSnapshotFixture.nodes[0],
    rawValues: ["Petrobras / Analista de Sistemas"]
  });
  const rawExact = rankTargetScopeCandidate({
    displayLabel: "Banco Central",
    rawValues: ["Banco Central"]
  });
  const abbreviation = rankTargetScopeCandidate({
    displayLabel: "AJ",
    aliases: ["Analista Judiciario"]
  });

  assert.equal(uiKey.rule, "harvest_ui_key");
  assert.equal(rawExact.rule, "raw_exact");
  assert.equal(abbreviation.rule, "alias_or_abbreviation");
  assert.ok(uiKey.confidence > rawExact.confidence);
  assert.ok(rawExact.confidence > abbreviation.confidence);
  assert.equal(abbreviation.reviewStatus, "needs_review");
});

test("ambiguity detection catches duplicate normalized labels", () => {
  const candidates = sanitizedHarvestSnapshotFixture.nodes
    .filter((node) => node.rawLabel === "Analista")
    .map((node) => rankTargetScopeCandidate({ displayLabel: node.rawLabel, harvestNode: node }));

  assert.equal(isTargetScopeAmbiguous(candidates), true);
});

test("retrieval eligibility requires approved high-confidence non-conflicting target scopes", () => {
  assert.equal(canApplyTargetScopeToRetrieval({ reviewStatus: "approved", confidence: 0.9 }), true);
  assert.equal(canApplyTargetScopeToRetrieval({ reviewStatus: "candidate", confidence: 0.96 }), false);
  assert.equal(canApplyTargetScopeToRetrieval({ reviewStatus: "approved", confidence: 0.7 }), false);
  assert.equal(canApplyTargetScopeToRetrieval({ reviewStatus: "approved", confidence: 0.9, conflictsWithPrimaryFilters: true }), false);
});

test("audit report shape includes mappings, missing facets, abbreviations, segments, warnings, and sample ids", () => {
  const report = buildTargetScopeAuditReport({
    snapshot: sanitizedHarvestSnapshotFixture,
    rawFacets: rawTargetScopeFacetFixtures,
    generatedAt: "2026-07-17T13:00:00.000Z"
  });

  assert.equal(report.schemaVersion, 1);
  assert.ok(report.likelyMappings.length > 0);
  assert.ok(report.ambiguousMappings.length > 0);
  assert.ok(report.missingHarvestNodes.includes("agencia nacional de aguas"));
  assert.ok(report.missingCorpusFacets.includes("cesgranrio"));
  assert.ok(report.highVolumeAbbreviations.some((item) => item.value === "Ana"));
  assert.ok(report.slashSegmentCandidates.some((item) => item.segments.includes("PPNS")));
  assert.ok(report.candidateDisplayLabels.includes("Petrobras / Analista de Sistemas"));
  assert.ok(report.sampleQuestionIds.includes("q-aj-001"));
});

test("audit without database or raw facets emits an actionable no-DB warning", () => {
  const report = buildTargetScopeAuditReport({ snapshot: sanitizedHarvestSnapshotFixture });

  assert.deepEqual(report.sampleQuestionIds, []);
  assert.ok(report.warnings.some((warning) => warning.includes("no_database_or_raw_facet_input_available")));
});
