import { stableHash, normalizeRagFilters, buildRagFilterHash, buildRagQueryHash } from "@/domain/rag-hash";

export type StudyProviderPolicyInput = {
  requestedMode?: "mock" | "real";
  hasServerSecret?: boolean;
  fallbackAllowed?: boolean;
  providerFailed?: boolean;
  model?: string;
  lastError?: string;
};

export function resolveStudyProviderPolicy(input: StudyProviderPolicyInput = {}) {
  const requestedMode = input.requestedMode ?? "mock";
  const fallbackAllowed = input.fallbackAllowed === true;
  const hasServerSecret = input.hasServerSecret === true;

  if (requestedMode === "real" && !hasServerSecret) {
    return {
      mode: fallbackAllowed ? ("mock" as const) : ("real" as const),
      provider: fallbackAllowed ? "mock" : "openai",
      model: fallbackAllowed ? "mock-study-generator" : input.model ?? "configured-server-model",
      status: fallbackAllowed ? ("fallback_to_mock" as const) : ("missing_configuration" as const),
      hasServerSecret,
      fallbackAllowed,
      shouldPersistMockOutput: fallbackAllowed,
      canUseRealProvider: false,
      reason: "Real provider mode is configured but no server API key is available."
    };
  }

  if (requestedMode === "real" && input.providerFailed) {
    return {
      mode: fallbackAllowed ? ("mock" as const) : ("real" as const),
      provider: fallbackAllowed ? "mock" : "openai",
      model: fallbackAllowed ? "mock-study-generator" : input.model ?? "configured-server-model",
      status: fallbackAllowed ? ("fallback_to_mock" as const) : ("provider_failed" as const),
      hasServerSecret,
      fallbackAllowed,
      shouldPersistMockOutput: fallbackAllowed,
      canUseRealProvider: hasServerSecret,
      reason: input.lastError ?? "Real provider failed and fallback is blocked."
    };
  }

  if (requestedMode === "real") {
    return {
      mode: "real" as const,
      provider: "openai",
      model: input.model ?? "configured-server-model",
      status: "ready" as const,
      hasServerSecret,
      fallbackAllowed,
      shouldPersistMockOutput: false,
      canUseRealProvider: true
    };
  }

  return {
    mode: "mock" as const,
    provider: "mock",
    model: "mock-study-generator",
    status: "ready" as const,
    hasServerSecret,
    fallbackAllowed,
    shouldPersistMockOutput: true,
    canUseRealProvider: false
  };
}

export type IncidenceSignal = {
  source: "curated" | "corpus" | "provider";
  value: number;
  label?: string;
};

export function resolveIncidenceSignal(signals: Partial<Record<IncidenceSignal["source"], IncidenceSignal>>) {
  return signals.curated ?? signals.corpus ?? signals.provider;
}

export type AgendaSegment = {
  id: string;
  subject: string;
  subtopic?: string;
  contestPriority: number;
  incidenceWeight: number;
  weaknessWeight?: number;
  progressWeight?: number;
  commonContestCount?: number;
  estimatedMinutes: number;
  prerequisites?: string[];
};

function prerequisiteDepth(segment: AgendaSegment, byId: Map<string, AgendaSegment>, seen = new Set<string>()): number {
  if (!segment.prerequisites?.length) {
    return 0;
  }

  return Math.max(
    ...segment.prerequisites.map((id) => {
      if (seen.has(id)) {
        return 0;
      }

      const prerequisite = byId.get(id);
      if (!prerequisite) {
        return 0;
      }

      return 1 + prerequisiteDepth(prerequisite, byId, new Set([...seen, id]));
    })
  );
}

export function rankAgendaSegments(segments: AgendaSegment[]) {
  const byId = new Map(segments.map((segment) => [segment.id, segment]));

  return segments
    .map((segment, index) => ({ segment, index, depth: prerequisiteDepth(segment, byId) }))
    .sort((left, right) => {
      const prerequisiteOrder = left.depth - right.depth;
      if (prerequisiteOrder !== 0) return prerequisiteOrder;

      const priorityOrder = left.segment.contestPriority - right.segment.contestPriority;
      if (priorityOrder !== 0) return priorityOrder;

      const commonOrder = (right.segment.commonContestCount ?? 0) - (left.segment.commonContestCount ?? 0);
      if (commonOrder !== 0) return commonOrder;

      const incidenceOrder = right.segment.incidenceWeight - left.segment.incidenceWeight;
      if (incidenceOrder !== 0) return incidenceOrder;

      const weaknessOrder = (right.segment.weaknessWeight ?? 0) - (left.segment.weaknessWeight ?? 0);
      if (weaknessOrder !== 0) return weaknessOrder;

      const progressOrder = (right.segment.progressWeight ?? 0) - (left.segment.progressWeight ?? 0);
      if (progressOrder !== 0) return progressOrder;

      return left.index - right.index;
    })
    .map((entry) => entry.segment);
}

export function buildAgendaCapacityPlan(input: { segments: AgendaSegment[]; availableMinutes: number }) {
  const ranked = rankAgendaSegments(input.segments);
  let remaining = Math.max(0, input.availableMinutes);
  const included: AgendaSegment[] = [];
  const deferred: Array<AgendaSegment & { deferredReason: string }> = [];

  for (const segment of ranked) {
    if (segment.estimatedMinutes <= remaining) {
      included.push(segment);
      remaining -= segment.estimatedMinutes;
    } else {
      deferred.push({ ...segment, deferredReason: "Insufficient available minutes for this planning window." });
    }
  }

  return {
    included,
    deferred,
    remainingMinutes: remaining,
    warning: deferred.length > 0 ? "Plano limitado pela disponibilidade informada; alguns blocos foram adiados." : undefined
  };
}

export function buildStudyRagScope(input: {
  query: string;
  filters?: Parameters<typeof normalizeRagFilters>[0];
  priority?: number;
  requestDate?: string;
  examRecency?: string;
  sourceQuality?: string;
  requestedQuantity?: number;
}) {
  const filters = normalizeRagFilters(input.filters);
  const scope = {
    filters,
    priority: input.priority ?? 0,
    requestDate: input.requestDate,
    examRecency: input.examRecency,
    sourceQuality: input.sourceQuality
  };

  return {
    queryHash: buildRagQueryHash(input.query),
    filterHash: buildRagFilterHash(filters),
    scopeHash: stableHash(scope),
    requestedQuantity: input.requestedQuantity ?? 10,
    scope
  };
}

export function canReuseStudyRetrieval(
  current: { useCase: string; queryHash: string; filterHash: string; scopeHash: string; corpusSignature: string; requestedQuantity: number },
  candidate: { useCase: string; queryHash: string; filterHash: string; scopeHash: string; corpusSignature: string; requestedQuantity: number }
) {
  return (
    current.useCase === candidate.useCase &&
    current.queryHash === candidate.queryHash &&
    current.filterHash === candidate.filterHash &&
    current.scopeHash === candidate.scopeHash &&
    current.corpusSignature === candidate.corpusSignature &&
    current.requestedQuantity === candidate.requestedQuantity
  );
}

export function canReuseGeneratedStudyQuestion(input: {
  originType: string;
  qualityState?: string;
  generatedAt?: Date;
  now: Date;
  maxAgeDays?: number;
  sameContext: boolean;
  newerRelevantExamKnown?: boolean;
  userHasSeen?: boolean;
}) {
  if (input.originType !== "ai_generated") return true;
  if (!input.sameContext || input.qualityState !== "promoted" || input.newerRelevantExamKnown || input.userHasSeen) return false;
  if (!input.generatedAt) return false;

  const maxAgeDays = input.maxAgeDays ?? 365;
  const ageMs = input.now.getTime() - input.generatedAt.getTime();

  return ageMs <= maxAgeDays * 24 * 60 * 60 * 1000;
}

export function canRevealAnswerKey(input: {
  viewerRole: "student" | "admin" | "reviewer";
  surface: "caderno" | "simulation";
  attemptStatus: "active" | "completed" | "abandoned";
  hasAnswered?: boolean;
  isHistoryReview?: boolean;
}) {
  if (input.viewerRole === "admin" || input.viewerRole === "reviewer" || input.isHistoryReview) return true;
  if (input.surface === "simulation") return input.attemptStatus === "completed";

  return input.attemptStatus !== "active" || input.hasAnswered === true;
}

export function buildStudyGenerationJobKey(input: { ownerId: string; jobType: string; artifactId?: string; contextHash: string }) {
  return stableHash({
    ownerId: input.ownerId,
    jobType: input.jobType,
    artifactId: input.artifactId,
    contextHash: input.contextHash
  });
}

export function transitionStudyGenerationJob(
  current: "pending" | "running" | "succeeded" | "failed",
  event: "start" | "succeed" | "fail" | "retry"
) {
  if (event === "retry" && current === "failed") return "pending";
  if (event === "start" && current === "pending") return "running";
  if (event === "succeed" && current === "running") return "succeeded";
  if (event === "fail" && (current === "pending" || current === "running")) return "failed";

  return current;
}
