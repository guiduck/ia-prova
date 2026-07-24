import { z } from "zod";
import {
  filterMatchTiers,
  filterSearchStrategies,
  questionSearchSourceFields
} from "@/domain/filter-search";

export const FILTER_CANDIDATE_ANALYZER_PROMPT_VERSION = "filter-candidate-analyzer@2026-07-23";
export const EXAM_DEEP_SEARCH_ANALYZER_PROMPT_VERSION = "exam-deep-search-analyzer@2026-07-23";
export const STUDY_CONTEXT_PACKAGER_VERSION = "study-context-packager@2026-07-23";

export const promptEnvelopeSchema = z.object({
  schemaVersion: z.literal(1),
  promptVersion: z.string().min(1),
  requestId: z.string().min(1),
  locale: z.literal("pt-BR").default("pt-BR"),
  generatedAt: z.string().datetime(),
  userIntent: z.object({
    freeText: z.string(),
    mode: z.enum(["free_search", "study_plan", "study_notebook", "simulation", "admin_audit"]),
    targetContest: z.string().nullable(),
    targetBanca: z.string().nullable(),
    targetCargo: z.string().nullable(),
    targetSubject: z.string().nullable()
  }),
  constraints: z.object({
    maxQuestionGroups: z.number().int().nonnegative(),
    maxQuestionsForGenerator: z.number().int().nonnegative(),
    mustUseExistingQuestionsFirst: z.boolean(),
    allowSupplementalGeneration: z.boolean()
  }),
  provenance: z.object({
    officialFilterState: z.string(),
    facetResolverVersion: z.string(),
    corpusSnapshotHash: z.string(),
    retrievalId: z.string().uuid().nullable()
  })
});

export const deterministicCandidateSchema = z.object({
  candidateId: z.string().min(1),
  source: z.enum(["official_filter", "question_facet", "search_helper"]),
  kind: z.enum(questionSearchSourceFields),
  value: z.string().min(1),
  normalizedValue: z.string().min(1),
  matchedAlias: z.string().optional(),
  matchTier: z.enum(filterMatchTiers),
  score: z.number().min(0).max(1),
  officialPath: z.array(z.string()).default([]),
  distinctQuestionCount: z.number().int().nonnegative(),
  facetUpperBoundCount: z.number().int().nonnegative().optional(),
  sampleQuestionIds: z.array(z.string().uuid()).default([]),
  samplePreviews: z.array(z.string()).default([])
});

export const filterAnalyzerInputSchema = z.object({
  schemaVersion: z.literal(1),
  query: z.string().min(1),
  strategy: z.enum(filterSearchStrategies).optional(),
  mode: z.enum(["free_search", "study_plan", "study_notebook", "simulation", "admin_audit"]),
  constraints: z.object({
    bancaFilters: z.array(z.string()).default([]),
    targetContest: z.string().nullable(),
    targetCargo: z.string().nullable(),
    subjectIntent: z.string().nullable(),
    questionBudget: z.number().int().nonnegative()
  }),
  candidateGroups: z.array(deterministicCandidateSchema)
});

const requiredFilterSchema = z.object({
  field: z.enum(questionSearchSourceFields),
  values: z.array(z.string().min(1))
});

export const filterAnalyzerOutputSchema = z.object({
  query: z.string().min(1),
  decisionSummary: z.string().min(1),
  selectedGroups: z.array(z.object({
    groupId: z.string().min(1),
    label: z.string().min(1),
    priority: z.enum(["primary", "secondary", "fallback"]),
    confidence: z.number().min(0).max(1),
    matchReason: z.string().min(1),
    risk: z.enum(["none", "low", "medium", "high"]),
    recommendedQuestionBudget: z.number().int().nonnegative(),
    candidateIds: z.array(z.string().min(1)),
    requiredFilters: z.object({
      anyOf: z.array(requiredFilterSchema).default([]),
      allOf: z.array(requiredFilterSchema).default([])
    }),
    evidence: z.object({
      officialPaths: z.array(z.string()).default([]),
      distinctQuestionCount: z.number().int().nonnegative(),
      sampleQuestionIds: z.array(z.string().uuid()).default([]),
      notes: z.array(z.string()).default([])
    })
  })),
  suppressedGroups: z.array(z.object({
    groupId: z.string().min(1),
    label: z.string().min(1),
    reason: z.string().min(1),
    suppressionType: z.enum([
      "weak_partial_match",
      "inside_word_substring",
      "wrong_entity",
      "duplicate",
      "low_evidence",
      "overbroad_for_compound_query"
    ])
  })).default([]),
  needsHumanReview: z.boolean(),
  reviewNotes: z.array(z.string()).default([])
});

export function validateFilterAnalyzerOutput(input: {
  candidateIds: string[];
  output: unknown;
}) {
  const parsed = filterAnalyzerOutputSchema.parse(input.output);
  const allowed = new Set(input.candidateIds);
  const referenced = parsed.selectedGroups.flatMap((group) => group.candidateIds);
  const unknown = referenced.filter((candidateId) => !allowed.has(candidateId));
  if (unknown.length > 0) {
    throw new Error(`filter_analyzer_unknown_candidate_ids:${unknown.join(",")}`);
  }
  return parsed;
}

export const deepSearchSourceEvidenceSchema = z.object({
  sourceId: z.string().min(1),
  title: z.string().min(1),
  url: z.string().url(),
  sourceType: z.enum(["official_edital", "official_result", "banca_page", "exam_analysis", "user_document", "unknown"]),
  publishedAt: z.string().datetime().nullable(),
  collectedAt: z.string().datetime(),
  excerpt: z.string(),
  reliability: z.enum(["high", "medium", "low"])
});

const sourceIdsSchema = z.array(z.string().min(1));

export const examDeepSearchOutputSchema = z.object({
  targetExam: z.string().min(1),
  banca: z.object({
    name: z.string().nullable(),
    confidence: z.number().min(0).max(1),
    evidenceSourceIds: sourceIdsSchema,
    requiresHumanReview: z.boolean()
  }),
  cutScore: z.object({
    overallPercent: z.number().min(0).max(100).nullable(),
    overallRawScore: z.number().nonnegative().nullable(),
    subjectPercentages: z.array(z.object({
      subject: z.string().min(1),
      percent: z.number().min(0).max(100).nullable(),
      sourceIds: sourceIdsSchema
    })),
    confidence: z.number().min(0).max(1),
    notes: z.string()
  }),
  subjects: z.array(z.object({
    name: z.string().min(1),
    estimatedWeight: z.number().min(0).max(100),
    historicalIncidence: z.number().min(0).max(100),
    difficulty: z.enum(["low", "medium", "high"]),
    prerequisiteLoad: z.enum(["low", "medium", "high"]),
    targetAccuracyPercent: z.number().min(0).max(100),
    comfortAccuracyPercent: z.number().min(0).max(100),
    timeToPointsScore: z.number().min(0).max(100),
    priority: z.enum(["must_study", "high", "medium", "low"]),
    reason: z.string().min(1),
    sourceIds: sourceIdsSchema,
    subtopics: z.array(z.object({
      name: z.string().min(1),
      didacticOrder: z.number().int().positive(),
      estimatedWeight: z.number().min(0).max(100),
      historicalIncidence: z.number().min(0).max(100),
      targetAccuracyPercent: z.number().min(0).max(100),
      comfortAccuracyPercent: z.number().min(0).max(100),
      timeToPointsScore: z.number().min(0).max(100),
      prerequisites: z.array(z.string()).default([]),
      sourceIds: sourceIdsSchema
    })).default([])
  })),
  globalStrategy: z.object({
    minimumTargetAccuracyPercent: z.number().min(0).max(100),
    comfortMarginPercent: z.number().min(0).max(100),
    studyAllocationReason: z.string().min(1)
  }),
  assumptions: z.array(z.string()).default([]),
  unknowns: z.array(z.string()).default([])
});

export const questionPoolSchema = z.object({
  poolId: z.string().min(1),
  groupId: z.string().min(1),
  priority: z.enum(["primary", "secondary", "fallback"]),
  distinctQuestionCount: z.number().int().nonnegative(),
  questionIds: z.array(z.string().uuid()),
  representativeQuestions: z.array(z.object({
    questionId: z.string().uuid(),
    banca: z.string().nullable(),
    concurso: z.string().nullable(),
    cargo: z.string().nullable(),
    materiaAssunto: z.string().nullable(),
    statementPreview: z.string(),
    difficulty: z.string().nullable(),
    updatedAt: z.string().datetime()
  })).default([])
});

export const studyContextPackageSchema = z.object({
  schemaVersion: z.literal(1),
  contextHash: z.string().min(32),
  retrievalId: z.string().uuid().nullable(),
  target: z.object({
    contest: z.string().nullable(),
    cargo: z.string().nullable(),
    banca: z.string().nullable(),
    subject: z.string().nullable(),
    subtopic: z.string().nullable()
  }),
  selectedQuestionGroups: z.array(z.object({
    groupId: z.string().min(1),
    label: z.string().min(1),
    priority: z.enum(["primary", "secondary", "fallback"]),
    distinctQuestionCount: z.number().int().nonnegative(),
    usedQuestionIds: z.array(z.string().uuid()),
    selectionReason: z.string().min(1),
    excludedWeakGroups: z.array(z.string()).default([])
  })),
  examPlanningFacts: z.record(z.unknown()).default({}),
  accuracyTargets: z.array(z.object({
    subject: z.string().min(1),
    targetAccuracyPercent: z.number().min(0).max(100),
    comfortAccuracyPercent: z.number().min(0).max(100),
    cutScoreBasis: z.string().min(1)
  })).default([]),
  studentConstraints: z.record(z.unknown()).default({}),
  warnings: z.array(z.string()).default([])
});

