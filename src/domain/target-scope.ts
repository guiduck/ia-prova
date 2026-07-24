import { createHash } from "node:crypto";
import { z } from "zod";

export const TARGET_SCOPE_SCHEMA_VERSION = 1;
export const TARGET_SCOPE_RESOLVER_VERSION = "target-scope-resolver-v1";

export const targetScopeKinds = [
  "orgao",
  "contest",
  "cargo",
  "area",
  "specialty",
  "career",
  "composed_target"
] as const;

export const targetScopeReviewStatuses = ["candidate", "needs_review", "approved", "rejected"] as const;

export type TargetScopeKind = (typeof targetScopeKinds)[number];
export type TargetScopeReviewStatus = (typeof targetScopeReviewStatuses)[number];

export const effectiveBoundsSchema = z.object({
  maxTerms: z.number().int().nonnegative().optional(),
  maxNodesPerFamilyTerm: z.number().int().nonnegative().optional(),
  maxDepth: z.number().int().nonnegative().optional(),
  delayMs: z.number().int().nonnegative().optional(),
  totalNodeLimit: z.number().int().nonnegative().optional()
}).passthrough();

export const harvestFilterNodeSchema = z.object({
  filterKind: z.string().min(1),
  rawLabel: z.string().min(1),
  normalizedLabel: z.string().min(1),
  path: z.array(z.string()).default([]),
  parentPath: z.array(z.string()).default([]),
  count: z.number().int().nonnegative().optional(),
  searchTerm: z.string().optional(),
  sourceUrl: z.string().min(1),
  uiKey: z.string().min(1).optional(),
  capturedAt: z.string().min(1),
  diagnostics: z.record(z.unknown()).optional()
}).passthrough();

export const harvestSnapshotSchema = z.object({
  schemaVersion: z.literal(TARGET_SCOPE_SCHEMA_VERSION),
  runId: z.string().min(1),
  capturedAt: z.string().min(1),
  sourceUrl: z.string().min(1),
  baseUrl: z.string().min(1).optional(),
  effectiveBounds: effectiveBoundsSchema.default({}),
  filterFamilies: z.array(z.string()).default([]),
  searchTerms: z.array(z.string()).default([]),
  nodes: z.array(harvestFilterNodeSchema).default([]),
  warnings: z.array(z.string()).default([]),
  diagnostics: z.record(z.unknown()).default({})
}).passthrough();

export type HarvestFilterNode = z.infer<typeof harvestFilterNodeSchema>;
export type HarvestSnapshot = z.infer<typeof harvestSnapshotSchema>;

export type RawTargetScopeFacetInput = {
  questionId?: string;
  orgao?: string | null;
  cargo?: string | null;
  concurso?: string | null;
  areaEspecialidade?: string | null;
  materiaAssunto?: string | null;
  banca?: string | null;
  count?: number;
};

export type TargetScopeCandidate = {
  displayLabel: string;
  normalizedLabel?: string;
  kind?: TargetScopeKind;
  harvestNode?: HarvestFilterNode;
  sourceFields?: string[];
  rawValues?: string[];
  aliases?: string[];
  aggregateCount?: number;
};

export type RankedTargetScopeCandidate = TargetScopeCandidate & {
  normalizedLabel: string;
  kind: TargetScopeKind;
  confidence: number;
  reviewStatus: TargetScopeReviewStatus;
  rule: "harvest_ui_key" | "harvest_path" | "raw_exact" | "slash_segment" | "alias_or_abbreviation" | "weak_review";
  evidenceHash: string;
  warnings: string[];
};

export type TargetScopeAuditReport = {
  schemaVersion: 1;
  resolverVersion: string;
  generatedAt: string;
  likelyMappings: RankedTargetScopeCandidate[];
  ambiguousMappings: RankedTargetScopeCandidate[];
  missingHarvestNodes: string[];
  missingCorpusFacets: string[];
  highVolumeAbbreviations: Array<{ value: string; count: number; sampleQuestionIds: string[] }>;
  slashSegmentCandidates: Array<{ value: string; segments: string[]; sampleQuestionIds: string[] }>;
  candidateDisplayLabels: string[];
  warnings: string[];
  sampleQuestionIds: string[];
};

const commonMojibakePairs: Array<[RegExp, string]> = [
  [/Ã¡/g, "á"],
  [/Ã /g, "à"],
  [/Ã¢/g, "â"],
  [/Ã£/g, "ã"],
  [/Ã©/g, "é"],
  [/Ãª/g, "ê"],
  [/Ã­/g, "í"],
  [/Ã³/g, "ó"],
  [/Ã´/g, "ô"],
  [/Ãµ/g, "õ"],
  [/Ãº/g, "ú"],
  [/Ã§/g, "ç"],
  [/Ã/g, "Á"],
  [/Ã‰/g, "É"],
  [/Ã‡/g, "Ç"]
];

export function repairMojibake(value: unknown) {
  let text = String(value ?? "");
  for (const [pattern, replacement] of commonMojibakePairs) {
    text = text.replace(pattern, replacement);
  }
  return text;
}

export function normalizeTargetScopeLabel(value: unknown) {
  return repairMojibake(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseHarvestSnapshot(value: unknown) {
  return harvestSnapshotSchema.parse(value);
}

export function splitRawScopeSegments(...values: Array<string | null | undefined>) {
  const segments = values
    .flatMap((value) => repairMojibake(value).split(/[/>|;]+/g))
    .map((segment) => segment.trim())
    .filter(Boolean);
  return uniqueBy(segments, normalizeTargetScopeLabel);
}

export function classifyTargetScopeKind(input: string | Pick<HarvestFilterNode, "filterKind" | "path" | "rawLabel">): TargetScopeKind {
  const label = typeof input === "string"
    ? input
    : [input.filterKind, ...input.path, input.rawLabel].join(" ");
  const normalized = normalizeTargetScopeLabel(label);

  if (/\borgao\b|\bsecretaria\b|\btribunal\b|\bprefeitura\b|\bministerio\b|\bpetrobras\b|\bbanco central\b/.test(normalized)) {
    return "orgao";
  }
  if (/\bconcurso\b|\bedital\b|\bcertame\b/.test(normalized)) return "contest";
  if (/\bcargo\b|\banalista\b|\btecnico\b|\btecnologo\b|\bagente\b|\baj\b|\btst\b/.test(normalized)) return "cargo";
  if (/\barea\b|\bcarreira\b/.test(normalized)) return "area";
  if (/\bespecialidade\b|\bformacao\b|\bengenharia\b|\bsistemas\b/.test(normalized)) return "specialty";
  if (/\bcarreira\b/.test(normalized)) return "career";
  return "composed_target";
}

export function rankTargetScopeCandidate(candidate: TargetScopeCandidate): RankedTargetScopeCandidate {
  const normalizedLabel = candidate.normalizedLabel ?? normalizeTargetScopeLabel(candidate.displayLabel);
  const sourceFields = candidate.sourceFields ?? [];
  const rawValues = candidate.rawValues ?? [];
  const aliases = candidate.aliases ?? [];
  const warnings: string[] = [];
  let rule: RankedTargetScopeCandidate["rule"] = "weak_review";
  let confidence = 0.4;

  if (candidate.harvestNode?.uiKey) {
    rule = "harvest_ui_key";
    confidence = 0.96;
  } else if ((candidate.harvestNode?.path.length ?? 0) > 1) {
    rule = "harvest_path";
    confidence = 0.9;
  } else if (rawValues.some((value) => normalizeTargetScopeLabel(value) === normalizedLabel)) {
    rule = "raw_exact";
    confidence = 0.82;
  } else if (rawValues.flatMap((value) => splitRawScopeSegments(value)).some((segment) => normalizeTargetScopeLabel(segment) === normalizedLabel)) {
    rule = "slash_segment";
    confidence = 0.74;
  } else if (aliases.some((alias) => normalizeTargetScopeLabel(alias) === normalizedLabel) || isLikelyAbbreviation(candidate.displayLabel)) {
    rule = "alias_or_abbreviation";
    confidence = 0.62;
    warnings.push("abbreviation_or_alias_requires_review");
  }

  const reviewStatus: TargetScopeReviewStatus = confidence >= 0.9 ? "candidate" : "needs_review";
  return {
    ...candidate,
    normalizedLabel,
    kind: candidate.kind ?? classifyTargetScopeKind(candidate.harvestNode ?? candidate.displayLabel),
    sourceFields,
    rawValues,
    aliases,
    confidence,
    reviewStatus,
    rule,
    evidenceHash: hashEvidence({ normalizedLabel, sourceFields, rawValues, path: candidate.harvestNode?.path, rule }),
    warnings
  };
}

export function isTargetScopeAmbiguous(candidates: RankedTargetScopeCandidate[]) {
  if (candidates.length < 2) return false;
  const sorted = [...candidates].sort((a, b) => b.confidence - a.confidence);
  const [first, second] = sorted;
  if (!first || !second) return false;
  return first.normalizedLabel === second.normalizedLabel || first.confidence - second.confidence <= 0.05;
}

export function canApplyTargetScopeToRetrieval(input: {
  reviewStatus: TargetScopeReviewStatus;
  confidence: number;
  conflictsWithPrimaryFilters?: boolean;
}) {
  return input.reviewStatus === "approved" && input.confidence >= 0.85 && input.conflictsWithPrimaryFilters !== true;
}

export function buildTargetScopeAuditReport(input: {
  snapshot: unknown;
  rawFacets?: RawTargetScopeFacetInput[];
  generatedAt?: string;
}): TargetScopeAuditReport {
  const snapshot = parseHarvestSnapshot(input.snapshot);
  const rawFacets = input.rawFacets ?? [];
  const ranked = snapshot.nodes.map((node) =>
    rankTargetScopeCandidate({
      displayLabel: node.rawLabel,
      harvestNode: node,
      aggregateCount: node.count,
      sourceFields: ["harvest"],
      rawValues: [node.rawLabel, ...node.path]
    })
  );
  const rawSegments = rawFacets.map((facet) => ({
    value: [facet.orgao, facet.concurso, facet.cargo, facet.areaEspecialidade].filter(Boolean).join(" / "),
    segments: splitRawScopeSegments(facet.orgao, facet.concurso, facet.cargo, facet.areaEspecialidade),
    sampleQuestionIds: facet.questionId ? [facet.questionId] : []
  })).filter((entry) => entry.segments.length > 1);
  const harvestLabels = new Set(ranked.map((candidate) => candidate.normalizedLabel));
  const rawLabels = new Set(rawSegments.flatMap((entry) => entry.segments.map(normalizeTargetScopeLabel)));
  const abbreviations = rawFacets
    .filter((facet) => facet.cargo && isLikelyAbbreviation(facet.cargo))
    .map((facet) => ({
      value: facet.cargo ?? "",
      count: facet.count ?? 1,
      sampleQuestionIds: facet.questionId ? [facet.questionId] : []
    }));

  return {
    schemaVersion: 1,
    resolverVersion: TARGET_SCOPE_RESOLVER_VERSION,
    generatedAt: input.generatedAt ?? new Date().toISOString(),
    likelyMappings: ranked.filter((candidate) => candidate.confidence >= 0.82),
    ambiguousMappings: ranked.filter((candidate, _index, candidates) =>
      isTargetScopeAmbiguous(candidates.filter((other) => other.normalizedLabel === candidate.normalizedLabel))
    ),
    missingHarvestNodes: [...rawLabels].filter((label) => !harvestLabels.has(label)),
    missingCorpusFacets: [...harvestLabels].filter((label) => !rawLabels.has(label)),
    highVolumeAbbreviations: abbreviations.filter((item) => item.count >= 5),
    slashSegmentCandidates: rawSegments,
    candidateDisplayLabels: uniqueBy(ranked.map((candidate) => candidate.displayLabel), normalizeTargetScopeLabel),
    warnings: rawFacets.length === 0
      ? ["no_database_or_raw_facet_input_available; harvest-only audit was produced"]
      : snapshot.warnings,
    sampleQuestionIds: uniqueBy(rawFacets.flatMap((facet) => facet.questionId ? [facet.questionId] : []), (id) => id)
  };
}

function isLikelyAbbreviation(value: string) {
  const normalized = normalizeTargetScopeLabel(value).replace(/\s+/g, "");
  return normalized.length >= 2 && normalized.length <= 5;
}

function hashEvidence(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function uniqueBy<T>(values: T[], keyFor: (value: T) => string) {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const value of values) {
    const key = keyFor(value);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(value);
  }
  return result;
}
