import { createHash } from "node:crypto";
import { normalizeTargetScopeLabel, repairMojibake } from "@/domain/target-scope";

export const QUESTION_SEARCH_HELPER_VERSION = "question-search-helper-v1";

export const filterSearchStrategies = ["free_all", "orgao_cargo_banca", "materia_banca"] as const;
export const questionSearchSourceFields = [
  "banca",
  "orgao",
  "cargo",
  "concurso",
  "area_especialidade",
  "materia_assunto",
  "raw_orgao_cargo",
  "raw_payload",
  "target_scope"
] as const;
export const filterMatchTiers = [
  "exact_official_entity",
  "exact_value",
  "exact_namespaced_acronym",
  "parenthetical_alias",
  "starts_with_full_phrase",
  "contains_full_phrase",
  "short_acronym",
  "token_only",
  "substring",
  "weak_inside_word_substring"
] as const;

export type FilterSearchStrategy = (typeof filterSearchStrategies)[number];
export type QuestionSearchSourceField = (typeof questionSearchSourceFields)[number];
export type FilterMatchTier = (typeof filterMatchTiers)[number];

export type OfficialSearchEvidence = {
  source: "tecconcursos" | "target_scope" | "curated";
  path?: string[];
  pathHash?: string;
  sourceKey?: string;
  count?: number;
};

export type SearchableValueInput = {
  questionId: string;
  sourceField: QuestionSearchSourceField;
  rawValue?: string | null;
  officialEvidence?: OfficialSearchEvidence | null;
  helperVersion?: string;
};

export type QuestionSearchValueDraft = {
  questionId: string;
  sourceField: QuestionSearchSourceField;
  rawValue: string;
  normalizedValue: string;
  normalizedValueHash: string;
  tokens: string[];
  aliases: string[];
  sourcePriority: number;
  officialEvidence?: OfficialSearchEvidence;
  evidence: {
    helperVersion: string;
    sourceField: QuestionSearchSourceField;
    rawValueLength: number;
  };
  helperVersion: string;
};

export type FilterCandidateGroup = {
  candidateId: string;
  label: string;
  normalizedLabel: string;
  sourceFields: QuestionSearchSourceField[];
  matchedAlias?: string;
  matchTier: FilterMatchTier;
  score: number;
  officialEvidence?: OfficialSearchEvidence;
  distinctQuestionCount: number;
  sampleQuestionIds: string[];
  warnings: string[];
};

export type QuestionExampleMetadata = {
  questionId: string;
  banca?: string | null;
  concurso?: string | null;
  cargo?: string | null;
  orgao?: string | null;
  areaEspecialidade?: string | null;
  materiaAssunto?: string | null;
  ano?: number | null;
  statementPreview?: string;
  visualAssetWarning?: "none" | "candidate_visual_context" | "missing_required_visual_context";
};

const sourcePriority: Record<QuestionSearchSourceField, number> = {
  banca: 100,
  materia_assunto: 90,
  target_scope: 85,
  orgao: 80,
  concurso: 75,
  area_especialidade: 70,
  cargo: 65,
  raw_orgao_cargo: 60,
  raw_payload: 40
};

const tierScores: Record<FilterMatchTier, number> = {
  exact_official_entity: 1,
  exact_value: 0.98,
  exact_namespaced_acronym: 0.97,
  parenthetical_alias: 0.95,
  starts_with_full_phrase: 0.93,
  contains_full_phrase: 0.91,
  short_acronym: 0.74,
  token_only: 0.55,
  substring: 0.42,
  weak_inside_word_substring: 0.1
};

const strategyFields: Record<FilterSearchStrategy, QuestionSearchSourceField[]> = {
  free_all: [...questionSearchSourceFields],
  orgao_cargo_banca: ["orgao", "cargo", "concurso", "area_especialidade", "raw_orgao_cargo", "target_scope"],
  materia_banca: ["materia_assunto"]
};

export function buildQuestionSearchValueDraft(input: SearchableValueInput): QuestionSearchValueDraft | null {
  const rawValue = repairMojibake(input.rawValue).trim();

  if (!rawValue) {
    return null;
  }

  const normalizedValue = normalizeFilterSearchText(rawValue);
  const helperVersion = input.helperVersion ?? QUESTION_SEARCH_HELPER_VERSION;
  const officialEvidence = input.officialEvidence ?? undefined;

  return {
    questionId: input.questionId,
    sourceField: input.sourceField,
    rawValue,
    normalizedValue,
    normalizedValueHash: hashNormalizedValue(normalizedValue),
    tokens: tokenizeFilterSearchText(normalizedValue),
    aliases: buildSearchAliases(rawValue, officialEvidence),
    sourcePriority: sourcePriority[input.sourceField],
    officialEvidence,
    evidence: {
      helperVersion,
      sourceField: input.sourceField,
      rawValueLength: rawValue.length
    },
    helperVersion
  };
}

export function normalizeFilterSearchText(value: unknown) {
  return normalizeTargetScopeLabel(value);
}

export function tokenizeFilterSearchText(value: unknown) {
  const normalized = normalizeFilterSearchText(value);
  if (!normalized) return [];
  return [...new Set(normalized.split(" ").filter((token) => token.length > 1))];
}

export function hashNormalizedValue(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function buildOfficialPathHash(path: string[] = []) {
  return hashNormalizedValue(path.map(normalizeFilterSearchText).join(">"));
}

export function buildSearchAliases(rawValue: string, officialEvidence?: OfficialSearchEvidence): string[] {
  const aliases = new Set<string>();
  const normalizedRaw = normalizeFilterSearchText(rawValue);
  if (normalizedRaw) aliases.add(normalizedRaw);

  for (const alias of extractParentheticalAliases(rawValue)) {
    aliases.add(alias);
  }

  for (const alias of extractAcronyms(rawValue)) {
    aliases.add(alias);
  }

  if (officialEvidence?.path) {
    const normalizedPath = officialEvidence.path.map(normalizeFilterSearchText).filter(Boolean);
    normalizedPath.forEach((pathPart) => aliases.add(pathPart));

    const entity = normalizedPath.find((pathPart) => !isShortAcronym(pathPart));
    const acronym = extractAcronyms(rawValue)[0];
    if (entity && acronym) aliases.add(`${acronym} ${entity}`);
  }

  return [...aliases];
}

export function resolveStrategyFields(strategy: FilterSearchStrategy, bancaProvided = false) {
  const fields = strategyFields[strategy];
  return {
    anyOf: fields,
    allOf: bancaProvided && strategy !== "free_all" ? (["banca"] as QuestionSearchSourceField[]) : []
  };
}

export function rankFilterMatch(input: {
  query: string;
  value: string;
  aliases?: string[];
  officialEvidence?: OfficialSearchEvidence | null;
}) {
  const query = normalizeFilterSearchText(input.query);
  const value = normalizeFilterSearchText(input.value);
  const aliases = [
    ...buildSearchAliases(input.value, input.officialEvidence ?? undefined),
    ...(input.aliases ?? [])
  ].map(normalizeFilterSearchText).filter(Boolean);
  const candidates = [value, ...aliases];
  let tier: FilterMatchTier = "substring";
  let matchedAlias = value;

  if (input.officialEvidence && candidates.includes(query)) {
    tier = "exact_official_entity";
    matchedAlias = query;
  } else if (input.officialEvidence && value.startsWith(`${query} `)) {
    tier = "exact_official_entity";
    matchedAlias = query;
  } else if (extractParentheticalAliases(input.value).includes(query)) {
    tier = "parenthetical_alias";
    matchedAlias = query;
  } else if (candidates.includes(query)) {
    tier = "exact_value";
    matchedAlias = query;
  } else if (aliases.some((alias) => alias === query || alias.endsWith(` ${query}`) || alias.startsWith(`${query} `))) {
    tier = "exact_namespaced_acronym";
    matchedAlias = aliases.find((alias) => alias.includes(query)) ?? query;
  } else if (value.startsWith(query)) {

    tier = "starts_with_full_phrase";
  } else if (value.includes(query) && query.includes(" ")) {
    tier = "contains_full_phrase";
  } else if (isShortAcronym(query) && candidates.some((candidate) => candidate.split(" ").includes(query))) {
    tier = "short_acronym";
    matchedAlias = query;
  } else if (tokenizeFilterSearchText(query).every((token) => tokenizeFilterSearchText(value).includes(token))) {
    tier = "token_only";
  } else if (isInsideWordSubstring(query, value)) {
    tier = "weak_inside_word_substring";
  }

  return {
    matchTier: tier,
    score: tierScores[tier],
    matchedAlias
  };
}

export function buildCandidateId(parts: unknown[]) {
  return hashNormalizedValue(parts.map((part) => JSON.stringify(part)).join("|")).slice(0, 16);
}

export function classifyVisualAssetWarning(input: {
  hasImageReferences?: boolean;
  assetStatuses?: Array<"confirmed" | "candidate" | "rejected">;
  parseWarnings?: string[];
}): QuestionExampleMetadata["visualAssetWarning"] {
  const warnings = input.parseWarnings ?? [];
  if (warnings.some((warning) => /missing|required|image|diagram|figura|tabela/i.test(warning))) {
    return "missing_required_visual_context";
  }
  if (input.hasImageReferences && !input.assetStatuses?.includes("confirmed")) {
    return "candidate_visual_context";
  }
  return "none";
}

function extractParentheticalAliases(value: string) {
  return [...value.matchAll(/\(([^)]+)\)/g)]
    .map((match) => normalizeFilterSearchText(match[1]))
    .filter(Boolean);
}

function extractAcronyms(value: string) {
  const aliases = new Set<string>();
  for (const match of value.matchAll(/\b[A-Z0-9]{2,6}\b/g)) {
    aliases.add(normalizeFilterSearchText(match[0]));
  }
  return [...aliases];
}

function isShortAcronym(value: string) {
  return /^[a-z0-9]{2,5}$/.test(value.replace(/\s+/g, ""));
}

function isInsideWordSubstring(query: string, value: string) {
  if (!query || query.includes(" ") || query.length < 3) return false;
  const index = value.indexOf(query);
  if (index < 0) return false;
  const before = index > 0 ? value[index - 1] : " ";
  const after = value[index + query.length] ?? " ";
  return before !== " " || after !== " ";
}


