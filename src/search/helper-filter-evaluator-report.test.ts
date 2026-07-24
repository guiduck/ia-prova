import assert from "node:assert/strict";
import test from "node:test";
import { renderMarkdown } from "../../tools/evaluate-filter-search-helper";

test("helper filter evaluator report includes official evidence and divergence fields", () => {
  const markdown = renderMarkdown({
    reportId: "helper-filter-search-test",
    generatedAt: "2026-07-24T00:00:00.000Z",
    mode: "helper_filter_search",
    options: {
      queries: ["Petrobras"],
      strategy: "free_all",
      pageSize: 1,
      maxExamples: 1,
      maxHelperRows: 100,
      outputRoot: "D:/tmp",
      orgaoStatePath: "D:/official/orgao-e-cargo.json",
      officialLimit: 1
    },
    officialSnapshot: {
      orgaoStatePath: "D:/official/orgao-e-cargo.json",
      officialNodeCount: 1,
      warnings: []
    },
    notes: ["Counts are distinct question ids inside helper rows."],
    results: [{
      query: "Petrobras",
      elapsedMs: 12,
      strategy: "free_all",
      helperVersion: "question-search-helper-v1",
      totalGroups: 1,
      warnings: [],
      officialMatches: [{
        score: 1,
        filterKind: "Orgao e cargo",
        rawLabel: "PETROBRAS - Petroleo Brasileiro S.A.",
        path: ["Orgao e cargo", "PETROBRAS - Petroleo Brasileiro S.A."],
        aliases: ["petrobras"],
        officialQuestionCount: null,
        countSource: null
      }],
      benchmark: {
        localDistinctQuestionCount: 132,
        officialQuestionCount: null,
        officialLabel: "PETROBRAS - Petroleo Brasileiro S.A.",
        divergence: null,
        divergenceExplanation: "official_filter_match_found_but_count_unavailable_in_snapshot"
      },
      topGroups: [{
        candidateId: "petrobras",
        label: "PETROBRAS",
        normalizedLabel: "petrobras",
        matchTier: "exact_value",
        score: 0.98,
        distinctQuestionCount: 132,
        sourceFields: ["orgao"],
        warnings: ["missing_official_evidence"],
        examples: [{
          questionId: "q1",
          banca: "CESGRANRIO",
          concurso: "PETROBRAS/Analista",
          cargo: "PPNS (PETROBRAS)",
          orgao: "PETROBRAS",
          materiaAssunto: "Informatica",
          ano: 2008,
          visualAssetWarning: "none",
          statementPreview: "Preview"
        }]
      }]
    }]
  });

  assert.match(markdown, /Official nodes loaded: 1/);
  assert.match(markdown, /Top local distinct count: 132/);
  assert.match(markdown, /Top official count: unavailable/);
  assert.match(markdown, /official_filter_match_found_but_count_unavailable_in_snapshot/);
  assert.match(markdown, /Official TecConcursos Matches/);
  assert.match(markdown, /PETROBRAS - Petroleo Brasileiro S\.A\./);
});
