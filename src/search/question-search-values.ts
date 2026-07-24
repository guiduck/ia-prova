import type { QuestionSearchValueDraft, QuestionSearchSourceField } from "@/domain/filter-search";
import { buildQuestionSearchValueDraft, QUESTION_SEARCH_HELPER_VERSION } from "@/domain/filter-search";

export type QuestionSearchSource = {
  id: string;
  banca?: string | null;
  orgao?: string | null;
  cargo?: string | null;
  concurso?: string | null;
  areaEspecialidade?: string | null;
  materiaAssunto?: string | null;
  rawPayload?: unknown;
};

export type ExtractQuestionSearchValueOptions = {
  helperVersion?: string;
  includeTargetScopeEvidence?: boolean;
};

const directFieldMap: Array<[QuestionSearchSourceField, keyof QuestionSearchSource]> = [
  ["banca", "banca"],
  ["orgao", "orgao"],
  ["cargo", "cargo"],
  ["concurso", "concurso"],
  ["area_especialidade", "areaEspecialidade"],
  ["materia_assunto", "materiaAssunto"]
];

const rawPayloadKeys: Array<{ key: string; sourceField: QuestionSearchSourceField }> = [
  { key: "orgao_cargo", sourceField: "raw_orgao_cargo" },
  { key: "orgaoCargo", sourceField: "raw_orgao_cargo" },
  { key: "cargo_orgao", sourceField: "raw_orgao_cargo" },
  { key: "area_especialidade", sourceField: "area_especialidade" },
  { key: "materia_assunto", sourceField: "materia_assunto" },
  { key: "assunto", sourceField: "materia_assunto" },
  { key: "materia", sourceField: "materia_assunto" },
  { key: "concurso", sourceField: "concurso" },
  { key: "banca", sourceField: "banca" },
  { key: "orgao", sourceField: "orgao" },
  { key: "cargo", sourceField: "cargo" }
];

export function extractQuestionSearchValueDrafts(
  question: QuestionSearchSource,
  options: ExtractQuestionSearchValueOptions = {}
): QuestionSearchValueDraft[] {
  const helperVersion = options.helperVersion ?? QUESTION_SEARCH_HELPER_VERSION;
  const drafts: QuestionSearchValueDraft[] = [];

  for (const [sourceField, key] of directFieldMap) {
    pushDraft(drafts, { questionId: question.id, sourceField, rawValue: question[key] as string | null | undefined, helperVersion });
  }

  const rawPayload = asPlainObject(question.rawPayload);
  if (rawPayload) {
    for (const { key, sourceField } of rawPayloadKeys) {
      const value = rawPayload[key];
      if (typeof value === "string") {
        pushDraft(drafts, { questionId: question.id, sourceField, rawValue: value, helperVersion });
      } else if (Array.isArray(value)) {
        for (const item of value) {
          if (typeof item === "string") pushDraft(drafts, { questionId: question.id, sourceField, rawValue: item, helperVersion });
        }
      }
    }

    for (const value of extractTargetScopeValues(rawPayload)) {
      pushDraft(drafts, { questionId: question.id, sourceField: "target_scope", rawValue: value, helperVersion });
    }
  }

  return uniqueDrafts(drafts);
}

function pushDraft(drafts: QuestionSearchValueDraft[], input: Parameters<typeof buildQuestionSearchValueDraft>[0]) {
  const draft = buildQuestionSearchValueDraft(input);
  if (draft) drafts.push(draft);
}

function asPlainObject(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function extractTargetScopeValues(rawPayload: Record<string, unknown>) {
  const values: string[] = [];
  const candidates = [rawPayload.target_scope, rawPayload.targetScope, rawPayload.resolvedTargetScope];

  for (const candidate of candidates) {
    if (typeof candidate === "string") values.push(candidate);
    if (Array.isArray(candidate)) values.push(...candidate.filter((item): item is string => typeof item === "string"));
    const objectCandidate = asPlainObject(candidate);
    if (objectCandidate) {
      for (const key of ["label", "value", "pathLabel", "normalizedLabel"]) {
        if (typeof objectCandidate[key] === "string") values.push(objectCandidate[key]);
      }
    }
  }

  return values;
}

function uniqueDrafts(drafts: QuestionSearchValueDraft[]) {
  const seen = new Set<string>();
  return drafts.filter((draft) => {
    const key = [draft.questionId, draft.sourceField, draft.normalizedValueHash, draft.helperVersion].join("|");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
