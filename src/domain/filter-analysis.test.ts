import assert from "node:assert/strict";
import test from "node:test";
import {
  examDeepSearchOutputSchema,
  filterAnalyzerInputSchema,
  promptEnvelopeSchema,
  studyContextPackageSchema,
  validateFilterAnalyzerOutput
} from "@/domain/filter-analysis";

const candidateId = "candidate-1";
const questionId = "11111111-1111-4111-8111-111111111111";

test("filter analyzer input accepts deterministic candidate groups", () => {
  const parsed = filterAnalyzerInputSchema.parse({
    schemaVersion: 1,
    query: "Petrobras",
    strategy: "free_all",
    mode: "admin_audit",
    constraints: {
      bancaFilters: [],
      targetContest: null,
      targetCargo: null,
      subjectIntent: null,
      questionBudget: 20
    },
    candidateGroups: [{
      candidateId,
      source: "search_helper",
      kind: "concurso",
      value: "PETROBRAS",
      normalizedValue: "petrobras",
      matchTier: "exact_value",
      score: 0.98,
      distinctQuestionCount: 10,
      sampleQuestionIds: [questionId],
      samplePreviews: ["Questao exemplo"]
    }]
  });

  assert.equal(parsed.candidateGroups[0]?.distinctQuestionCount, 10);
});

test("validateFilterAnalyzerOutput rejects unknown candidate ids", () => {
  assert.throws(() => validateFilterAnalyzerOutput({
    candidateIds: [candidateId],
    output: {
      query: "Petrobras",
      decisionSummary: "ok",
      selectedGroups: [{
        groupId: "group-1",
        label: "Petrobras",
        priority: "primary",
        confidence: 0.9,
        matchReason: "direct",
        risk: "low",
        recommendedQuestionBudget: 10,
        candidateIds: ["missing"],
        requiredFilters: { anyOf: [], allOf: [] },
        evidence: { officialPaths: [], distinctQuestionCount: 10, sampleQuestionIds: [questionId], notes: [] }
      }],
      suppressedGroups: [],
      needsHumanReview: false,
      reviewNotes: []
    }
  }));
});

test("deep-search schema allows unknown cut score but requires sourced facts to carry ids", () => {
  const parsed = examDeepSearchOutputSchema.parse({
    targetExam: "Banco Central",
    banca: { name: "CEBRASPE", confidence: 0.8, evidenceSourceIds: ["s1"], requiresHumanReview: true },
    cutScore: {
      overallPercent: null,
      overallRawScore: null,
      subjectPercentages: [],
      confidence: 0,
      notes: "Sem nota de corte oficial."
    },
    subjects: [{
      name: "Direito Constitucional",
      estimatedWeight: 20,
      historicalIncidence: 15,
      difficulty: "medium",
      prerequisiteLoad: "low",
      targetAccuracyPercent: 80,
      comfortAccuracyPercent: 85,
      timeToPointsScore: 70,
      priority: "high",
      reason: "Incidencia alta",
      sourceIds: ["s1"],
      subtopics: []
    }],
    globalStrategy: {
      minimumTargetAccuracyPercent: 80,
      comfortMarginPercent: 5,
      studyAllocationReason: "Priorizar maior incidencia."
    },
    assumptions: ["estimativa"],
    unknowns: ["nota de corte"]
  });

  assert.equal(parsed.cutScore.overallPercent, null);
});

test("context package schema preserves deduped selected groups and warnings", () => {
  const parsed = studyContextPackageSchema.parse({
    schemaVersion: 1,
    contextHash: "a".repeat(64),
    retrievalId: null,
    target: { contest: "Petrobras", cargo: null, banca: "CESGRANRIO", subject: "Portugues", subtopic: null },
    selectedQuestionGroups: [{
      groupId: "group-1",
      label: "Petrobras",
      priority: "primary",
      distinctQuestionCount: 1,
      usedQuestionIds: [questionId],
      selectionReason: "direct",
      excludedWeakGroups: ["noise"]
    }],
    examPlanningFacts: {},
    accuracyTargets: [],
    studentConstraints: {},
    warnings: ["unreviewed"]
  });

  assert.deepEqual(parsed.selectedQuestionGroups[0]?.usedQuestionIds, [questionId]);
});

test("prompt envelope fixes pt-BR locale and prompt version metadata", () => {
  const parsed = promptEnvelopeSchema.parse({
    schemaVersion: 1,
    promptVersion: "filter-candidate-analyzer@2026-07-23",
    requestId: "req-1",
    locale: "pt-BR",
    generatedAt: "2026-07-23T12:00:00.000Z",
    userIntent: {
      freeText: "BB",
      mode: "admin_audit",
      targetContest: null,
      targetBanca: null,
      targetCargo: null,
      targetSubject: null
    },
    constraints: {
      maxQuestionGroups: 10,
      maxQuestionsForGenerator: 20,
      mustUseExistingQuestionsFirst: true,
      allowSupplementalGeneration: false
    },
    provenance: {
      officialFilterState: "D:/state.json",
      facetResolverVersion: "question-search-helper-v1",
      corpusSnapshotHash: "hash",
      retrievalId: null
    }
  });

  assert.equal(parsed.locale, "pt-BR");
});
