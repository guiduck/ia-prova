import type { z } from "zod";
import type {
  simulationGenerationRequestSchema,
  studyNotebookGenerationRequestSchema,
  studyPlanGenerationRequestSchema
} from "@/domain/schemas";

export const STUDY_PLAN_PROMPT_VERSION = "study-plan-v1";
export const STUDY_NOTEBOOK_PROMPT_VERSION = "study-notebook-v1";
export const SIMULATION_PROMPT_VERSION = "simulation-v1";

export type DependencyHint = {
  sourceName: string;
  targetName: string;
  relationType?: "prerequisite" | "recommended_before" | "same_track";
  confidence?: number;
  reason: string;
};

export type OrderedStudyItem = {
  name: string;
  orderIndex: number;
  reason: string;
  dependencyNotes?: string;
};

export type DidacticOrderingResult = {
  items: OrderedStudyItem[];
  assumptions: string[];
};

export type StudyContextQuestion = {
  id: string;
  originType: string;
  statement?: string;
  materiaAssunto?: string | null;
  explanation?: string | null;
};

export function buildDidacticOrder(subjectNames: string[], dependencies: DependencyHint[] = []): DidacticOrderingResult {
  const uniqueNames = [...new Set(subjectNames.map(normalizeName).filter(Boolean))];
  const graph = new Map<string, Set<string>>();
  const incomingCount = new Map<string, number>();
  const dependencyReasons = new Map<string, string[]>();

  uniqueNames.forEach((name) => {
    graph.set(name, new Set());
    incomingCount.set(name, 0);
  });

  dependencies.forEach((dependency) => {
    const source = normalizeName(dependency.sourceName);
    const target = normalizeName(dependency.targetName);

    if (!source || !target || source === target || !graph.has(source) || !graph.has(target)) {
      return;
    }

    if (!graph.get(source)?.has(target)) {
      graph.get(source)?.add(target);
      incomingCount.set(target, (incomingCount.get(target) ?? 0) + 1);
      dependencyReasons.set(target, [...(dependencyReasons.get(target) ?? []), `${source} antes de ${target}: ${dependency.reason}`]);
    }
  });

  const queue = uniqueNames.filter((name) => (incomingCount.get(name) ?? 0) === 0);
  const ordered: string[] = [];

  while (queue.length > 0) {
    const current = queue.shift() as string;
    ordered.push(current);

    for (const next of graph.get(current) ?? []) {
      const nextIncoming = (incomingCount.get(next) ?? 0) - 1;
      incomingCount.set(next, nextIncoming);

      if (nextIncoming === 0) {
        queue.push(next);
      }
    }
  }

  const assumptions: string[] = [];
  const unresolved = uniqueNames.filter((name) => !ordered.includes(name));

  if (unresolved.length > 0) {
    assumptions.push(`Dependencias circulares ou incompletas detectadas: ${unresolved.join(", ")}. A ordem original foi preservada para esses itens.`);
    ordered.push(...unresolved);
  }

  if (dependencies.length === 0) {
    assumptions.push("Sem dependencias cadastradas; a ordem inicial foi preservada e deve ser revisada pela IA/admin.");
  }

  return {
    items: ordered.map((name, index) => ({
      name,
      orderIndex: index + 1,
      reason: dependencyReasons.has(name) ? "Ordenado por pre-requisito didatico." : "Ordem preservada por ausencia de pre-requisito explicito.",
      dependencyNotes: dependencyReasons.get(name)?.join(" | ")
    })),
    assumptions
  };
}

export function buildStudyPlanRequestSummary(input: z.infer<typeof studyPlanGenerationRequestSchema>) {
  return {
    targetContests: input.targetContests,
    targetBancas: input.targetBancas,
    targetCargos: input.targetCargos,
    availability: input.availability,
    deadline: input.deadline,
    knownWeaknesses: input.knownWeaknesses,
    promptLength: input.prompt?.length ?? 0
  };
}

export function buildNotebookRequestSummary(input: z.infer<typeof studyNotebookGenerationRequestSchema>) {
  return {
    studyPlanId: input.studyPlanId,
    studyPlanSubjectId: input.studyPlanSubjectId,
    scope: input.scope,
    targetTopic: input.targetTopic,
    questionCount: input.questionCount,
    promptLength: input.prompt?.length ?? 0
  };
}

export function buildSimulationRequestSummary(input: z.infer<typeof simulationGenerationRequestSchema>) {
  return {
    scope: input.scope,
    targetContest: input.targetContest,
    banca: input.banca,
    quantity: input.quantity,
    durationMinutes: input.durationMinutes,
    promptLength: input.prompt?.length ?? 0
  };
}

export function buildBoundedStudyContext(input: {
  questions: StudyContextQuestion[];
  maxQuestions: number;
}) {
  return input.questions.slice(0, input.maxQuestions).map((question) => ({
    id: question.id,
    originType: question.originType,
    statement: truncateText(question.statement ?? "", 500),
    materiaAssunto: question.materiaAssunto ?? undefined,
    explanation: question.explanation ? truncateText(question.explanation, 500) : undefined
  }));
}

export function preferExistingQuestions<T extends { originType: string }>(questions: T[]) {
  return [...questions].sort((left, right) => scoreQuestionSource(left.originType) - scoreQuestionSource(right.originType));
}

function scoreQuestionSource(originType: string) {
  if (originType === "imported" || originType === "curated" || originType === "human_authored") {
    return 0;
  }

  return 1;
}

function normalizeName(value: string) {
  return value.trim();
}

function truncateText(value: string, maxLength: number) {
  return value.length > maxLength ? `${value.slice(0, maxLength)}...` : value;
}
export type ContestPriorityInput = {
  name: string;
  priority?: number;
  banca?: string;
  cargo?: string;
};

export type NormalizedContestPriority = {
  name: string;
  priority: 1 | 2 | 3;
  banca?: string;
  cargo?: string;
};

export type BancaDiscoveryInput = {
  contestName: string;
  manualBanca?: string;
  curatedBanca?: string;
  officialBanca?: string;
  secondaryHint?: string;
  deepSearchRequested?: boolean;
};

export type BancaDiscoveryResult = {
  status: "manual" | "curated" | "official" | "secondary_hint" | "needs_deep_search" | "not_found";
  banca?: string;
  source: "student" | "curated_cache" | "official_source" | "public_hint" | "pending" | "none";
  requiresReview: boolean;
};

export type StudyContextMatchInput = {
  materia?: string | null;
  concurso?: string | null;
  banca?: string | null;
  segment?: string | null;
  difficulty?: string | null;
};

export type StudyContextMatchCandidate = StudyContextMatchInput & {
  id: string;
  originType?: string;
  updatedAt?: Date | string | null;
};

export type ReuseFreshnessInput = {
  originType: string;
  qualityState?: string | null;
  updatedAt?: Date | string | null;
  now?: Date;
  maxAgeDays?: number;
};

export type SimulationScoringQuestion = {
  id: string;
  points?: number | null;
  answer: unknown;
};

export type SimulationScoringAnswer = {
  questionId: string;
  selectedAnswer: string | string[];
};

export function normalizeContestPriorities(contests: ContestPriorityInput[]): NormalizedContestPriority[] {
  const seen = new Set<string>();
  const normalized = contests
    .map((contest, index) => ({
      name: normalizeStudyText(contest.name),
      priority: clampPriority(contest.priority ?? index + 1),
      banca: normalizeStudyText(contest.banca),
      cargo: normalizeStudyText(contest.cargo)
    }))
    .filter((contest) => contest.name)
    .sort((left, right) => left.priority - right.priority);

  const result: NormalizedContestPriority[] = [];

  for (const contest of normalized) {
    const key = contest.name.toLocaleLowerCase("pt-BR");

    if (seen.has(key) || result.length >= 3) {
      continue;
    }

    seen.add(key);
    result.push({
      name: contest.name,
      priority: (result.length + 1) as 1 | 2 | 3,
      ...(contest.banca ? { banca: contest.banca } : {}),
      ...(contest.cargo ? { cargo: contest.cargo } : {})
    });
  }

  return result;
}

export function resolveBancaDiscovery(input: BancaDiscoveryInput): BancaDiscoveryResult {
  const manual = normalizeStudyText(input.manualBanca);
  const curated = normalizeStudyText(input.curatedBanca);
  const official = normalizeStudyText(input.officialBanca);
  const secondary = normalizeStudyText(input.secondaryHint);

  if (manual) {
    return { status: "manual", banca: manual, source: "student", requiresReview: false };
  }

  if (curated) {
    return { status: "curated", banca: curated, source: "curated_cache", requiresReview: false };
  }

  if (official) {
    return { status: "official", banca: official, source: "official_source", requiresReview: false };
  }

  if (secondary) {
    return { status: "secondary_hint", banca: secondary, source: "public_hint", requiresReview: true };
  }

  if (input.deepSearchRequested) {
    return { status: "needs_deep_search", source: "pending", requiresReview: true };
  }

  return { status: "not_found", source: "none", requiresReview: true };
}

export function scoreStudyContextMatch(target: StudyContextMatchInput, candidate: StudyContextMatchCandidate) {
  let score = 0;

  if (matchesText(target.materia, candidate.materia)) score += 40;
  if (matchesText(target.concurso, candidate.concurso)) score += 25;
  if (matchesText(target.banca, candidate.banca)) score += 20;
  if (matchesText(target.segment, candidate.segment)) score += 10;
  if (matchesText(target.difficulty, candidate.difficulty)) score += 5;

  return score;
}

export function sortStudyContextCandidates<T extends StudyContextMatchCandidate>(target: StudyContextMatchInput, candidates: T[]) {
  return [...candidates].sort((left, right) => {
    const scoreDelta = scoreStudyContextMatch(target, right) - scoreStudyContextMatch(target, left);

    if (scoreDelta !== 0) {
      return scoreDelta;
    }

    return scoreQuestionSource(left.originType ?? "ai_generated") - scoreQuestionSource(right.originType ?? "ai_generated");
  });
}

export function canReuseGeneratedQuestion(input: ReuseFreshnessInput) {
  if (input.originType !== "ai_generated") {
    return true;
  }

  if (input.qualityState && input.qualityState !== "promoted") {
    return false;
  }

  if (!input.updatedAt) {
    return true;
  }

  const now = input.now ?? new Date();
  const updatedAt = input.updatedAt instanceof Date ? input.updatedAt : new Date(input.updatedAt);
  const maxAgeDays = input.maxAgeDays ?? 90;
  const ageMs = now.getTime() - updatedAt.getTime();

  return ageMs <= maxAgeDays * 24 * 60 * 60 * 1000;
}

export function scoreSimulationAttempt(input: {
  questions: SimulationScoringQuestion[];
  answers: SimulationScoringAnswer[];
}) {
  const answersByQuestion = new Map(input.answers.map((answer) => [answer.questionId, answer]));
  let correctCount = 0;
  let earnedPoints = 0;
  let totalPoints = 0;

  for (const question of input.questions) {
    const points = question.points ?? 1;
    totalPoints += points;
    const answer = answersByQuestion.get(question.id);

    if (answer && compareAnswerValues(question.answer, answer.selectedAnswer)) {
      correctCount += 1;
      earnedPoints += points;
    }
  }

  const totalQuestions = input.questions.length;
  const answeredCount = input.questions.filter((question) => answersByQuestion.has(question.id)).length;

  return {
    answeredCount,
    correctCount,
    totalQuestions,
    earnedPoints,
    totalPoints,
    score: totalPoints > 0 ? Math.round((earnedPoints / totalPoints) * 10000) / 100 : 0,
    complete: answeredCount >= totalQuestions
  };
}

function clampPriority(value: number) {
  if (value <= 1) return 1;
  if (value === 2) return 2;
  return 3;
}

function normalizeStudyText(value?: string | null) {
  return value?.trim() ?? "";
}

function matchesText(target?: string | null, candidate?: string | null) {
  const normalizedTarget = normalizeStudyText(target).toLocaleLowerCase("pt-BR");
  const normalizedCandidate = normalizeStudyText(candidate).toLocaleLowerCase("pt-BR");

  if (!normalizedTarget) {
    return false;
  }

  return normalizedCandidate.includes(normalizedTarget) || normalizedTarget.includes(normalizedCandidate);
}

function compareAnswerValues(expected: unknown, selected: string | string[]) {
  const expectedValues = extractComparableAnswers(expected);
  const selectedValues = extractComparableAnswers(selected);

  return expectedValues.length > 0 && expectedValues.length === selectedValues.length && expectedValues.every((value, index) => value === selectedValues[index]);
}

function extractComparableAnswers(value: unknown): string[] {
  if (typeof value === "string") {
    return [normalizeComparableAnswer(value)].filter(Boolean);
  }

  if (Array.isArray(value)) {
    return value.flatMap(extractComparableAnswers).sort();
  }

  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return [record.answer, record.gabarito, record.correct, record.correctAnswer, record.value, record.label, record.selected]
      .flatMap(extractComparableAnswers)
      .sort();
  }

  return [];
}

function normalizeComparableAnswer(value: unknown) {
  return String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/^alternativa\s+/i, "")
    .replace(/^[()\[\].\-\s]+|[()\[\].\-\s]+$/g, "");
}
