import { createHash } from "node:crypto";

export type QuestionHashInput = {
  statement: string;
  options?: string[];
  answer?: unknown;
  banca?: string | null;
  ano?: number | null;
  sourceName?: string | null;
};

export type SourceIdentityInput = {
  sourceName?: string | null;
  sourceQuestionId?: string | null;
  sourceUrl?: string | null;
};

function normalizeText(value: string | null | undefined): string {
  return (value || "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableJson).join(",")}]`;
  }

  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableJson(record[key])}`)
      .join(",")}}`;
  }

  return JSON.stringify(value);
}

function sha256Text(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function buildNormalizedQuestionHash(input: QuestionHashInput): string {
  return sha256Text(
    stableJson({
      statement: normalizeText(input.statement),
      options: (input.options || []).map(normalizeText),
      answer: input.answer ?? null,
      banca: normalizeText(input.banca),
      ano: input.ano ?? null,
      sourceName: normalizeText(input.sourceName)
    })
  );
}

export function buildSourceIdentityHash(input: SourceIdentityInput): string | null {
  if (!input.sourceName || (!input.sourceQuestionId && !input.sourceUrl)) {
    return null;
  }

  return sha256Text(
    stableJson({
      sourceName: normalizeText(input.sourceName),
      sourceQuestionId: normalizeText(input.sourceQuestionId),
      sourceUrl: normalizeText(input.sourceUrl)
    })
  );
}
