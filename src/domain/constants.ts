export const questionOriginTypes = ["imported", "ai_generated", "human_authored", "curated"] as const;
export const questionAvailabilityStatuses = [
  "draft",
  "needs_review",
  "approved",
  "blocked",
  "retired",
  "deleted"
] as const;
export const importJobStatuses = ["pending", "running", "completed", "failed", "paused", "cancelled"] as const;
export const sourceTypes = ["official_public", "licensed_partner", "user_export", "authored", "ai_generated"] as const;
export const licenseStatuses = ["permitted", "pending_review", "blocked"] as const;
export const assetStorageKinds = ["postgres_bytea", "filesystem", "object_storage"] as const;
export const assetAssociationStatuses = ["confirmed", "candidate", "rejected"] as const;
export const ragUseCases = ["lab_search", "explanation", "generate_question", "study_plan", "classification"] as const;
export const aiGenerationStatuses = ["pending", "succeeded", "failed", "validation_failed"] as const;
export const generatedQuestionQualityStates = ["evaluating", "promoted", "retired", "blocked"] as const;
export const questionFeedbackVotes = ["positive", "negative"] as const;

export type QuestionOriginType = (typeof questionOriginTypes)[number];
export type QuestionAvailabilityStatus = (typeof questionAvailabilityStatuses)[number];
export type ImportJobStatus = (typeof importJobStatuses)[number];
export type SourceType = (typeof sourceTypes)[number];
export type LicenseStatus = (typeof licenseStatuses)[number];
export type AssetStorageKind = (typeof assetStorageKinds)[number];
export type AssetAssociationStatus = (typeof assetAssociationStatuses)[number];
export type RagUseCase = (typeof ragUseCases)[number];
export type AiGenerationStatus = (typeof aiGenerationStatuses)[number];
export type GeneratedQuestionQualityState = (typeof generatedQuestionQualityStates)[number];
export type QuestionFeedbackVote = (typeof questionFeedbackVotes)[number];
export const studyArtifactStatuses = ["draft", "generating", "ready", "failed", "archived"] as const;
export const studyPlanSubjectStatuses = ["pending", "in_progress", "completed", "skipped"] as const;
export const studyNotebookAttemptStatuses = ["active", "completed", "abandoned"] as const;
export const subjectDependencyRelationTypes = ["prerequisite", "recommended_before", "same_track"] as const;
export const subjectDependencySources = ["curated", "ai_inferred", "imported"] as const;
export const studyGenerationSources = ["existing", "generated", "mixed"] as const;
export const simulationAttemptStatuses = ["not_started", "in_progress", "completed", "abandoned"] as const;

export type StudyArtifactStatus = (typeof studyArtifactStatuses)[number];
export type StudyPlanSubjectStatus = (typeof studyPlanSubjectStatuses)[number];
export type StudyNotebookAttemptStatus = (typeof studyNotebookAttemptStatuses)[number];
export type SubjectDependencyRelationType = (typeof subjectDependencyRelationTypes)[number];
export type SubjectDependencySource = (typeof subjectDependencySources)[number];
export type StudyGenerationSource = (typeof studyGenerationSources)[number];
export type SimulationAttemptStatus = (typeof simulationAttemptStatuses)[number];