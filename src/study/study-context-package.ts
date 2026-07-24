import { createHash } from "node:crypto";
import { STUDY_CONTEXT_PACKAGER_VERSION, studyContextPackageSchema } from "@/domain/filter-analysis";

export type BuildStudyContextPackageInput = {
  retrievalId?: string | null;
  target: {
    contest?: string | null;
    cargo?: string | null;
    banca?: string | null;
    subject?: string | null;
    subtopic?: string | null;
  };
  selectedGroups: Array<{
    groupId: string;
    label: string;
    priority: "primary" | "secondary" | "fallback" | "noise";
    distinctQuestionCount: number;
    questionIds: string[];
    selectionReason: string;
  }>;
  maxQuestionIds?: number;
  examPlanningFacts?: Record<string, unknown>;
  accuracyTargets?: Array<{
    subject: string;
    targetAccuracyPercent: number;
    comfortAccuracyPercent: number;
    cutScoreBasis: string;
  }>;
  studentConstraints?: Record<string, unknown>;
  warnings?: string[];
  helperVersion?: string;
};

export function buildStudyContextPackage(input: BuildStudyContextPackageInput) {
  const maxQuestionIds = Math.max(0, input.maxQuestionIds ?? 50);
  const selectedGroups = input.selectedGroups
    .filter((group) => group.priority !== "noise")
    .map((group) => ({
      groupId: group.groupId,
      label: group.label,
      priority: group.priority as "primary" | "secondary" | "fallback",
      distinctQuestionCount: group.distinctQuestionCount,
      usedQuestionIds: dedupe(group.questionIds).slice(0, maxQuestionIds),
      selectionReason: group.selectionReason,
      excludedWeakGroups: input.selectedGroups.filter((candidate) => candidate.priority === "noise").map((candidate) => candidate.groupId)
    }));

  const packageBase = {
    schemaVersion: 1 as const,
    contextHash: "pending",
    retrievalId: input.retrievalId ?? null,
    target: {
      contest: input.target.contest ?? null,
      cargo: input.target.cargo ?? null,
      banca: input.target.banca ?? null,
      subject: input.target.subject ?? null,
      subtopic: input.target.subtopic ?? null
    },
    selectedQuestionGroups: selectedGroups,
    examPlanningFacts: input.examPlanningFacts ?? {},
    accuracyTargets: input.accuracyTargets ?? [],
    studentConstraints: input.studentConstraints ?? {},
    warnings: [
      ...(input.warnings ?? []),
      `context_package_version:${STUDY_CONTEXT_PACKAGER_VERSION}`,
      ...(input.helperVersion ? [`helper_version:${input.helperVersion}`] : [])
    ]
  };

  const contextHash = createHash("sha256").update(JSON.stringify(packageBase)).digest("hex");
  return studyContextPackageSchema.parse({ ...packageBase, contextHash });
}

function dedupe(values: string[]) {
  return [...new Set(values)];
}
