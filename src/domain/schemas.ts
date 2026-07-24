import { z } from "zod";
import {
  aiGenerationStatuses,
  assetAssociationStatuses,
  licenseStatuses,
  generatedQuestionQualityStates,
  questionFeedbackVotes,
  ragUseCases,
  simulationAttemptStatuses,
  sourceTypes,
  studyArtifactStatuses,
  studyGenerationSources,
  studyPlanSubjectStatuses,
  subjectDependencyRelationTypes,
  subjectDependencySources
} from "@/domain/constants";

const optionalNullableString = z
  .string()
  .nullable()
  .optional()
  .transform((value) => value ?? undefined);
const requiredNullableString = z
  .string()
  .nullable()
  .optional()
  .transform((value) => value ?? "");
const optionalNullableInt = z
  .number()
  .int()
  .nullable()
  .optional()
  .transform((value) => value ?? undefined);
const optionalNullablePositiveInt = z
  .number()
  .int()
  .positive()
  .nullable()
  .optional()
  .transform((value) => value ?? undefined);
const optionalNullablePositiveRoundedInt = z
  .number()
  .positive()
  .nullable()
  .optional()
  .transform((value) => {
    if (value === null || value === undefined) {
      return undefined;
    }

    return Math.round(value);
  });
const optionalNullableNonnegativeInt = z
  .number()
  .int()
  .nonnegative()
  .nullable()
  .optional()
  .transform((value) => value ?? undefined);
const optionalNullableAnswer = z
  .union([z.string(), z.array(z.string())])
  .nullable()
  .optional()
  .transform((value) => value ?? undefined);

export const imageSidecarSchema = z.object({
  id: z.string().optional(),
  file_path: z.string().optional(),
  data_encoding: z.literal("base64"),
  mime_type: z.string().min(1),
  byte_size: z.number().int().nonnegative(),
  sha256: z.string().min(32),
  width: optionalNullablePositiveRoundedInt,
  height: optionalNullablePositiveRoundedInt,
  page_number: optionalNullablePositiveInt,
  data: z.string().min(1)
});

export const extractedImageAssetSchema = z.object({
  id: z.string(),
  page_number: optionalNullablePositiveInt,
  file_path: optionalNullableString,
  data_file_path: optionalNullableString,
  data_encoding: z.literal("base64").optional(),
  mime_type: optionalNullableString,
  byte_size: optionalNullableNonnegativeInt,
  sha256: optionalNullableString,
  width: optionalNullablePositiveRoundedInt,
  height: optionalNullablePositiveRoundedInt,
  name: optionalNullableString,
  kind: z.union([z.string(), z.number()]).optional()
});

export const extractedQuestionImageRefSchema = z.object({
  id: z.string(),
  page_number: optionalNullablePositiveInt,
  file_path: optionalNullableString,
  data_file_path: optionalNullableString,
  association_status: z.enum(assetAssociationStatuses).optional()
});

export const extractedQuestionOptionSchema = z.union([
  z.string(),
  z.object({
    label: z.string().optional(),
    text: requiredNullableString,
    html: optionalNullableString
  })
]);

export const extractedQuestionSchema = z.object({
  banca: optionalNullableString,
  orgao_cargo: optionalNullableString,
  orgao: optionalNullableString,
  cargo: optionalNullableString,
  concurso: optionalNullableString,
  area_especialidade: optionalNullableString,
  ano: optionalNullableInt,
  materia_assunto: optionalNullableString,
  pergunta: requiredNullableString,
  pergunta_html: optionalNullableString,
  tipo: z.enum(["multiple_choice", "true_false", "unknown"]).optional(),
  opcoes: z.array(extractedQuestionOptionSchema).optional(),
  imagens: z.array(extractedQuestionImageRefSchema).default([]),
  gabarito: optionalNullableAnswer,
  source_url: optionalNullableString,
  source_question_id: optionalNullableString,
  page_number: optionalNullablePositiveInt,
  local_number: optionalNullablePositiveInt,
  source_number: optionalNullablePositiveInt,
  parse_warnings: z.array(z.string()).default([])
});

export const questionsJsonSchema = z.object({
  source: z.record(z.unknown()).optional(),
  stats: z.record(z.unknown()).optional(),
  assets: z
    .object({
      images: z.array(extractedImageAssetSchema).default([])
    })
    .default({ images: [] }),
  questions: z.array(extractedQuestionSchema).min(1)
});

export const importJobPayloadSchema = z.object({
  inputPath: z.string().min(1),
  sourceName: z.string().min(1),
  sourceUrl: z.string().url().optional(),
  sourceType: z.enum(sourceTypes),
  licenseStatus: z.enum(licenseStatuses),
  notes: z.string().optional()
});

export const reviewActionSchema = z.object({
  action: z.enum(["approve", "block", "update_asset_association"]),
  questionId: z.string().uuid(),
  assetAssociationId: z.string().uuid().optional(),
  associationStatus: z.enum(assetAssociationStatuses).optional(),
  notes: z.string().optional()
});

export const ragSearchRequestSchema = z.object({
  query: z.string().min(1),
  useCase: z.enum(ragUseCases).default("lab_search"),
  filters: z
    .object({
      concurso: z.string().optional(),
      cargo: z.string().optional(),
      banca: z.string().optional(),
      materia: z.string().optional(),
      topic: z.string().optional()
    })
    .default({}),
  requestedQuantity: z.number().int().positive().max(100).default(10)
});

export const aiExplanationOutputSchema = z.object({
  explanation: z.string().min(1),
  confidence: z.number().min(0).max(1).optional(),
  citedQuestionIds: z.array(z.string().uuid()).default([])
});

export const aiGeneratedQuestionOutputSchema = z.object({
  statement: z.string().min(1),
  type: z.enum(["multiple_choice", "true_false"]),
  options: z.array(z.string()).min(2).optional(),
  answer: z.union([z.string(), z.array(z.string())]),
  explanation: z.string().min(1),
  difficulty: z.string().optional(),
  tags: z.array(z.string()).default([])
});

export const studyScopeSchema = z.object({
  concurso: z.string().trim().min(1).optional(),
  cargo: z.string().trim().min(1).optional(),
  banca: z.string().trim().min(1).optional(),
  materia: z.string().trim().min(1).optional(),
  topic: z.string().trim().min(1).optional(),
  originType: z.enum(["imported", "ai_generated", "human_authored", "curated"]).optional()
});

const studyAvailabilitySchema = z.object({
  hoursPerWeek: z.number().positive().max(100).optional(),
  hoursPerDay: z.number().positive().max(24).optional(),
  daysPerWeek: z.number().int().positive().max(7).optional(),
  availableWeekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7).optional()
});

export const subjectDependencySchema = z.object({
  sourceName: z.string().trim().min(1),
  targetName: z.string().trim().min(1),
  relationType: z.enum(subjectDependencyRelationTypes).default("prerequisite"),
  source: z.enum(subjectDependencySources).default("ai_inferred"),
  confidence: z.number().min(0).max(1).default(0.5),
  reason: z.string().trim().min(1)
});

export const studyPlanGenerationRequestSchema = z.object({
  targetContests: z.array(z.string().trim().min(1)).min(1),
  targetBancas: z.array(z.string().trim().min(1)).default([]),
  targetCargos: z.array(z.string().trim().min(1)).default([]),
  availability: studyAvailabilitySchema.default({}),
  deadline: z.string().datetime().optional(),
  knownWeaknesses: z.array(z.string().trim().min(1)).default([]),
  prompt: z.string().trim().max(2000).optional()
});

export const studyPlanSubjectOutputSchema = z.object({
  name: z.string().trim().min(1),
  orderIndex: z.number().int().positive(),
  priority: z.number().int().min(0).max(100),
  targetScore: z.number().int().min(0).max(100).optional(),
  reason: z.string().trim().min(1),
  dependencyNotes: z.string().trim().min(1).optional(),
  estimatedMinutes: z.number().int().positive().optional(),
  status: z.enum(studyPlanSubjectStatuses).default("pending")
});

export const studyPlanScheduleItemOutputSchema = z.object({
  title: z.string().trim().min(1),
  subjectName: z.string().trim().min(1).optional(),
  subtopic: z.string().trim().min(1).optional(),
  dayOffset: z.number().int().nonnegative().optional(),
  scheduledFor: z.string().datetime().optional(),
  weekday: z.number().int().min(0).max(6).optional(),
  durationMinutes: z.number().int().positive().max(24 * 60),
  incidenceSource: z.enum(["curated", "corpus", "provider"]).optional(),
  incidenceWeight: z.number().min(0).max(100).optional(),
  contestRelevance: z.array(z.string().trim().min(1)).default([]),
  capacityStatus: z.enum(["included", "deferred"]).default("included"),
  prerequisiteNote: z.string().trim().min(1).optional(),
  notes: z.string().trim().min(1).optional()
});

export const studyPlanOutputSchema = z.object({
  title: z.string().trim().min(1),
  summary: z.string().trim().min(1),
  status: z.enum(studyArtifactStatuses).default("ready"),
  subjects: z.array(studyPlanSubjectOutputSchema).min(1),
  schedule: z.array(studyPlanScheduleItemOutputSchema).default([]),
  assumptions: z.array(z.string().trim().min(1)).default([]),
  dependencies: z.array(subjectDependencySchema).default([])
});

export const studyNotebookGenerationRequestSchema = z.object({
  studyPlanId: z.string().uuid().optional(),
  studyPlanSubjectId: z.string().uuid().optional(),
  scope: studyScopeSchema.default({}),
  targetTopic: z.string().trim().min(1).optional(),
  questionCount: z.number().int().positive().max(50).default(10),
  prompt: z.string().trim().max(2000).optional()
});

export const notebookTheoryBlockOutputSchema = z.object({
  content: z.string().trim().min(1),
  examples: z.array(z.string().trim().min(1)).default([]),
  qualityStatus: z.string().trim().min(1).default("generated")
});

export const studyNotebookQuestionOutputSchema = z.object({
  questionId: z.string().uuid().optional(),
  source: z.enum(studyGenerationSources).default("existing"),
  reason: z.string().trim().min(1).optional(),
  difficulty: z.string().trim().min(1).optional(),
  generationRequest: aiGeneratedQuestionOutputSchema.optional()
});

export const studyNotebookSectionOutputSchema = z.object({
  title: z.string().trim().min(1),
  orderIndex: z.number().int().positive(),
  subject: z.string().trim().min(1).optional(),
  topic: z.string().trim().min(1).optional(),
  objective: z.string().trim().min(1),
  dependencyReason: z.string().trim().min(1).optional(),
  theory: notebookTheoryBlockOutputSchema,
  questions: z.array(studyNotebookQuestionOutputSchema).default([])
});

export const studyNotebookOutputSchema = z.object({
  title: z.string().trim().min(1),
  summary: z.string().trim().min(1),
  status: z.enum(studyArtifactStatuses).default("ready"),
  generationSource: z.enum(studyGenerationSources).default("mixed"),
  sections: z.array(studyNotebookSectionOutputSchema).min(1),
  assumptions: z.array(z.string().trim().min(1)).default([])
});

export const simulationGenerationRequestSchema = z.object({
  scope: studyScopeSchema.default({}),
  targetContest: z.string().trim().min(1).optional(),
  banca: z.string().trim().min(1).optional(),
  quantity: z.number().int().positive().max(120).default(20),
  durationMinutes: z.number().int().positive().max(8 * 60).default(120),
  prompt: z.string().trim().max(2000).optional()
});

export const simulationQuestionOutputSchema = z.object({
  questionId: z.string().uuid().optional(),
  position: z.number().int().positive(),
  source: z.enum(studyGenerationSources).default("existing"),
  points: z.number().int().positive().default(1),
  reason: z.string().trim().min(1).optional(),
  generationRequest: aiGeneratedQuestionOutputSchema.optional()
});

export const simulationOutputSchema = z.object({
  title: z.string().trim().min(1),
  status: z.enum(studyArtifactStatuses).default("ready"),
  quantity: z.number().int().positive().max(120),
  durationMinutes: z.number().int().positive().max(8 * 60),
  generationSource: z.enum(studyGenerationSources).default("mixed"),
  questions: z.array(simulationQuestionOutputSchema).min(1),
  finalAnalysisTemplate: z.string().trim().min(1).optional(),
  assumptions: z.array(z.string().trim().min(1)).default([]),
  attemptStatus: z.enum(simulationAttemptStatuses).default("not_started")
});

export const contestPrioritySchema = z.object({
  name: z.string().trim().min(1),
  priority: z.number().int().min(1).max(3),
  banca: z.string().trim().min(1).optional(),
  cargo: z.string().trim().min(1).optional()
});

export const planSetupSchema = z.object({
  contests: z.array(contestPrioritySchema).min(1).max(3),
  availability: studyAvailabilitySchema.default({}),
  deadline: z.string().datetime().optional(),
  knownWeaknesses: z.array(z.string().trim().min(1)).default([]),
  prompt: z.string().trim().max(2000).optional()
});

export const bancaDeepSearchRequestSchema = z.object({
  contestName: z.string().trim().min(1),
  priority: z.number().int().min(1).max(3),
  currentBanca: z.string().trim().min(1).optional()
});

export const bancaDeepSearchResultSchema = z.object({
  contestName: z.string().trim().min(1),
  status: z.enum(["manual", "curated", "official", "secondary_hint", "needs_deep_search", "not_found"]),
  banca: z.string().trim().min(1).optional(),
  source: z.enum(["student", "curated_cache", "official_source", "public_hint", "pending", "none"]),
  requiresReview: z.boolean(),
  sourceUrl: z.string().url().optional()
});

export const notebookAnswerSubmissionSchema = z.object({
  notebookId: z.string().uuid(),
  notebookAttemptId: z.string().uuid(),
  studyNotebookQuestionId: z.string().uuid(),
  selectedAnswer: z.union([z.string().trim().min(1), z.array(z.string().trim().min(1)).min(1)]),
  elapsedMs: z.number().int().nonnegative().max(24 * 60 * 60 * 1000).default(0)
});

export const simulationAttemptStartSchema = z.object({
  simulationId: z.string().uuid()
});

export const simulationAttemptAnswerSchema = z.object({
  simulationId: z.string().uuid(),
  attemptId: z.string().uuid(),
  simulationQuestionId: z.string().uuid(),
  selectedAnswer: z.union([z.string().trim().min(1), z.array(z.string().trim().min(1)).min(1)]),
  elapsedMs: z.number().int().nonnegative().max(24 * 60 * 60 * 1000).default(0)
});

export const simulationAttemptFinishSchema = z.object({
  simulationId: z.string().uuid(),
  attemptId: z.string().uuid(),
  elapsedMs: z.number().int().nonnegative().max(24 * 60 * 60 * 1000).default(0)
});

export const studyRagContextRequestSchema = z.object({
  query: z.string().trim().min(1),
  useCase: z.enum(["study_plan", "generate_question", "explanation", "lab_search", "classification"]).default("study_plan"),
  filters: studyScopeSchema.default({}),
  priority: z.number().int().min(0).max(100).default(0),
  requestDate: z.string().datetime().optional(),
  examRecency: z.string().trim().min(1).optional(),
  sourceQuality: z.string().trim().min(1).optional(),
  requestedQuantity: z.number().int().positive().max(100).default(10)
});

export const studyRagContextResultSchema = z.object({
  retrievalId: z.string().uuid().optional(),
  queryHash: z.string().min(32),
  filterHash: z.string().min(32),
  scopeHash: z.string().min(32),
  corpusSignature: z.string().min(32).optional(),
  selectedQuestionIds: z.array(z.string().uuid()).default([]),
  lowContextWarning: z.string().trim().min(1).optional(),
  assumptions: z.array(z.string().trim().min(1)).default([])
});

export const richAgendaRequestSchema = z.object({
  contests: z.array(contestPrioritySchema).min(1).max(3),
  availability: studyAvailabilitySchema.default({}),
  targetDate: z.string().datetime().optional(),
  knownWeaknesses: z.array(z.string().trim().min(1)).default([]),
  completedTopicIds: z.array(z.string().trim().min(1)).default([]),
  prompt: z.string().trim().max(2000).optional()
});

export const richAgendaSegmentSchema = z.object({
  id: z.string().trim().min(1),
  subject: z.string().trim().min(1),
  subtopic: z.string().trim().min(1).optional(),
  contestPriority: z.number().int().min(1).max(3),
  incidenceSource: z.enum(["curated", "corpus", "provider"]),
  incidenceWeight: z.number().min(0).max(100),
  commonContestCount: z.number().int().nonnegative().default(0),
  weaknessWeight: z.number().min(0).max(100).default(0),
  progressWeight: z.number().min(0).max(100).default(0),
  estimatedMinutes: z.number().int().positive(),
  prerequisites: z.array(z.string().trim().min(1)).default([]),
  deferredReason: z.string().trim().min(1).optional()
});

export const richAgendaOutputSchema = z.object({
  segments: z.array(richAgendaSegmentSchema).default([]),
  includedSegmentIds: z.array(z.string().trim().min(1)).default([]),
  deferredSegmentIds: z.array(z.string().trim().min(1)).default([]),
  warning: z.string().trim().min(1).optional(),
  assumptions: z.array(z.string().trim().min(1)).default([])
});

export const richTheoryBlockSchema = z.object({
  kind: z.enum(["concept", "example", "pitfall", "practice_link", "summary"]),
  title: z.string().trim().min(1).optional(),
  content: z.string().trim().min(1),
  relatedQuestionIds: z.array(z.string().uuid()).default([]),
  mediaHints: z.array(z.string().trim().min(1)).default([])
});

export const richTheoryPageSchema = z.object({
  title: z.string().trim().min(1),
  orderIndex: z.number().int().positive(),
  blocks: z.array(richTheoryBlockSchema).min(1),
  prerequisiteTopicIds: z.array(z.string().trim().min(1)).default([]),
  practiceQuestionIds: z.array(z.string().uuid()).default([])
});

export const generatedQuestionContextMetadataSchema = z.object({
  contest: z.string().trim().min(1).optional(),
  cargo: z.string().trim().min(1).optional(),
  banca: z.string().trim().min(1).optional(),
  parentSubject: z.string().trim().min(1).optional(),
  subtopic: z.string().trim().min(1).optional(),
  contextHash: z.string().min(32),
  qualityState: z.enum(generatedQuestionQualityStates).optional(),
  generatedAt: z.string().datetime().optional(),
  validUntil: z.string().datetime().optional(),
  newerRelevantExamKnown: z.boolean().default(false)
});

export const studyGenerationJobPayloadSchema = z.object({
  ownerId: z.string().min(1),
  jobType: z.enum(["plan", "notebook", "simulation", "supplemental_question", "banca_deep_search", "agenda_recalculation"]),
  artifactId: z.string().uuid().optional(),
  idempotencyKey: z.string().min(32),
  contextHash: z.string().min(32),
  status: z.enum(["pending", "running", "succeeded", "failed"]).default("pending"),
  progress: z.number().min(0).max(100).default(0),
  error: z.string().optional(),
  linkedGenerationLogId: z.string().uuid().optional()
});

export const providerDiagnosticsSchema = z.object({
  mode: z.enum(["mock", "real"]),
  provider: z.string().trim().min(1),
  model: z.string().trim().min(1),
  hasServerSecret: z.boolean(),
  status: z.enum(["ready", "missing_configuration", "provider_failed", "fallback_to_mock", "validation_failed"]).optional(),
  fallbackAllowed: z.boolean().default(false),
  canUseRealProvider: z.boolean().optional(),
  shouldPersistMockOutput: z.boolean().optional(),
  lastStatus: z.enum(aiGenerationStatuses).optional(),
  lastError: z.string().optional(),
  reason: z.string().optional()
});
export const generatedQuestionFeedbackSchema = z.object({
  questionId: z.string().uuid(),
  exposureId: z.string().optional(),
  vote: z.enum(questionFeedbackVotes),
  reason: z.string().optional()
});

export type QuestionsJson = z.infer<typeof questionsJsonSchema>;
export type ImageSidecar = z.infer<typeof imageSidecarSchema>;
export type PlanSetup = z.infer<typeof planSetupSchema>;
export type StudyPlanGenerationRequest = z.infer<typeof studyPlanGenerationRequestSchema>;
export type StudyPlanOutput = z.infer<typeof studyPlanOutputSchema>;
export type StudyNotebookGenerationRequest = z.infer<typeof studyNotebookGenerationRequestSchema>;
export type StudyNotebookOutput = z.infer<typeof studyNotebookOutputSchema>;
export type SimulationGenerationRequest = z.infer<typeof simulationGenerationRequestSchema>;
export type SimulationOutput = z.infer<typeof simulationOutputSchema>;
export type StudyRagContextRequest = z.infer<typeof studyRagContextRequestSchema>;
export type StudyRagContextResult = z.infer<typeof studyRagContextResultSchema>;
export type RichAgendaRequest = z.infer<typeof richAgendaRequestSchema>;
export type RichAgendaOutput = z.infer<typeof richAgendaOutputSchema>;
export type RichTheoryBlock = z.infer<typeof richTheoryBlockSchema>;
export type RichTheoryPage = z.infer<typeof richTheoryPageSchema>;
export type GeneratedQuestionContextMetadata = z.infer<typeof generatedQuestionContextMetadataSchema>;
export type StudyGenerationJobPayload = z.infer<typeof studyGenerationJobPayloadSchema>;
