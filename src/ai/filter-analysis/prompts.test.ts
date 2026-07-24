import assert from "node:assert/strict";
import test from "node:test";
import { FILTER_CANDIDATE_ANALYZER_PROMPT_VERSION } from "@/domain/filter-analysis";
import { buildFilterCandidateAnalyzerPrompt } from "@/ai/filter-analysis/prompts";
import { buildStudyContextPackage } from "@/study/study-context-package";

const questionId = "11111111-1111-4111-8111-111111111111";

test("filter analyzer prompt builder includes explicit version and deterministic candidates", () => {
  const prompt = buildFilterCandidateAnalyzerPrompt({
    envelope: {
      schemaVersion: 1,
      promptVersion: FILTER_CANDIDATE_ANALYZER_PROMPT_VERSION,
      requestId: "req-1",
      locale: "pt-BR",
      generatedAt: "2026-07-23T12:00:00.000Z",
      userIntent: { freeText: "Petrobras", mode: "admin_audit", targetContest: null, targetBanca: null, targetCargo: null, targetSubject: null },
      constraints: { maxQuestionGroups: 10, maxQuestionsForGenerator: 20, mustUseExistingQuestionsFirst: true, allowSupplementalGeneration: false },
      provenance: { officialFilterState: "local", facetResolverVersion: "question-search-helper-v1", corpusSnapshotHash: "hash", retrievalId: null }
    },
    analyzerInput: {
      schemaVersion: 1,
      query: "Petrobras",
      strategy: "free_all",
      mode: "admin_audit",
      constraints: { bancaFilters: [], targetContest: null, targetCargo: null, subjectIntent: null, questionBudget: 20 },
      candidateGroups: [{
        candidateId: "candidate-1",
        source: "search_helper",
        kind: "concurso",
        value: "PETROBRAS",
        normalizedValue: "petrobras",
        matchTier: "exact_value",
        score: 0.98,
        distinctQuestionCount: 1,
        sampleQuestionIds: [questionId],
        samplePreviews: ["Questao exemplo"]
      }]
    }
  });

  assert.match(prompt, /filter-candidate-analyzer@2026-07-23/);
  assert.match(prompt, /candidate-1/);
  assert.match(prompt, /Do not invent filters/);
});

test("study context package excludes noise, dedupes question ids, and records versions", () => {
  const context = buildStudyContextPackage({
    target: { contest: "Petrobras", banca: "CESGRANRIO" },
    helperVersion: "question-search-helper-v1",
    selectedGroups: [
      { groupId: "g1", label: "Petrobras", priority: "primary", distinctQuestionCount: 2, questionIds: [questionId, questionId], selectionReason: "direct" },
      { groupId: "noise", label: "Barbacena", priority: "noise", distinctQuestionCount: 1, questionIds: [questionId], selectionReason: "inside word" }
    ],
    maxQuestionIds: 10
  });

  assert.equal(context.selectedQuestionGroups.length, 1);
  assert.deepEqual(context.selectedQuestionGroups[0]?.usedQuestionIds, [questionId]);
  assert.ok(context.selectedQuestionGroups[0]?.excludedWeakGroups.includes("noise"));
  assert.ok(context.warnings.some((warning) => warning.includes("study-context-packager@2026-07-23")));
});
