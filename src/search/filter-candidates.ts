import type { FilterCandidateGroup, OfficialSearchEvidence, QuestionSearchSourceField } from "@/domain/filter-search";
import { buildCandidateId, rankFilterMatch } from "@/domain/filter-search";

export type HelperSearchRow = {
  questionId: string;
  sourceField: QuestionSearchSourceField;
  rawValue: string;
  normalizedValue: string;
  tokens?: string[];
  aliases?: unknown;
  sourcePriority: number;
  officialEvidence?: unknown;
};

export function groupFilterCandidateRows(input: {
  query: string;
  rows: HelperSearchRow[];
  maxQuestionIdsPerGroup?: number;
}): FilterCandidateGroup[] {
  const groups = new Map<string, FilterCandidateGroup>();
  const maxQuestionIdsPerGroup = input.maxQuestionIdsPerGroup ?? 10;

  for (const row of input.rows) {
    const aliases = Array.isArray(row.aliases) ? row.aliases.filter((alias): alias is string => typeof alias === "string") : [];
    const officialEvidence = isOfficialEvidence(row.officialEvidence) ? row.officialEvidence : undefined;
    const match = rankFilterMatch({ query: input.query, value: row.rawValue, aliases, officialEvidence });
    const candidateId = buildCandidateId([row.normalizedValue, row.sourceField, officialEvidence?.pathHash]);
    const current = groups.get(candidateId);

    if (!current) {
      groups.set(candidateId, {
        candidateId,
        label: row.rawValue,
        normalizedLabel: row.normalizedValue,
        sourceFields: [row.sourceField],
        matchedAlias: match.matchedAlias,
        matchTier: match.matchTier,
        score: match.score,
        officialEvidence,
        distinctQuestionCount: 1,
        sampleQuestionIds: [row.questionId],
        warnings: officialEvidence ? [] : ["missing_official_evidence"]
      });
      continue;
    }

    if (!current.sourceFields.includes(row.sourceField)) current.sourceFields.push(row.sourceField);
    if (!current.sampleQuestionIds.includes(row.questionId)) {
      current.distinctQuestionCount += 1;
      if (current.sampleQuestionIds.length < maxQuestionIdsPerGroup) current.sampleQuestionIds.push(row.questionId);
    }
    if (match.score > current.score || (match.score === current.score && row.sourcePriority > sourcePriorityOf(current.sourceFields[0]))) {
      current.label = row.rawValue;
      current.matchTier = match.matchTier;
      current.score = match.score;
      current.matchedAlias = match.matchedAlias;
      current.officialEvidence = officialEvidence;
    }
  }

  return [...groups.values()].sort((left, right) => {
    if (right.score !== left.score) return right.score - left.score;
    if (right.distinctQuestionCount !== left.distinctQuestionCount) return right.distinctQuestionCount - left.distinctQuestionCount;
    return left.label.localeCompare(right.label, "pt-BR");
  });
}

function isOfficialEvidence(value: unknown): value is OfficialSearchEvidence {
  if (!value || typeof value !== "object") return false;
  const source = (value as { source?: unknown }).source;
  if (source !== "tecconcursos" && source !== "target_scope" && source !== "curated") return false;
  return true;
}

function sourcePriorityOf(sourceField: QuestionSearchSourceField | undefined) {
  const order: Record<QuestionSearchSourceField, number> = {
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
  return sourceField ? order[sourceField] : 0;
}
