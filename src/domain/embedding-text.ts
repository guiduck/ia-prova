import { createHash } from "node:crypto";

export const QUESTION_EMBEDDING_TEXT_RECIPE_VERSION = "question-embedding-v1";

export type QuestionEmbeddingTextInput = {
  statement: string;
  options?: unknown;
  answer?: unknown;
  banca?: string | null;
  orgao?: string | null;
  cargo?: string | null;
  concurso?: string | null;
  ano?: number | null;
  materiaAssunto?: string | null;
  sourceName?: string | null;
};

export function buildQuestionEmbeddingText(input: QuestionEmbeddingTextInput, recipeVersion = QUESTION_EMBEDDING_TEXT_RECIPE_VERSION) {
  const parts = [
    `recipe:${recipeVersion}`,
    labeled("banca", input.banca),
    labeled("orgao", input.orgao),
    labeled("cargo", input.cargo),
    labeled("concurso", input.concurso),
    labeled("ano", input.ano),
    labeled("materia", input.materiaAssunto),
    labeled("fonte", input.sourceName),
    labeled("enunciado", input.statement),
    labeled("opcoes", formatEmbeddingValue(input.options)),
    labeled("gabarito", formatEmbeddingValue(input.answer))
  ].filter(Boolean);

  return compactWhitespace(parts.join("\n"));
}

export function buildQuestionEmbeddingTextHash(text: string) {
  return createHash("sha256").update(text).digest("hex");
}

function labeled(label: string, value: unknown) {
  const formatted = formatEmbeddingValue(value);

  if (!formatted) {
    return "";
  }

  return `${label}: ${formatted}`;
}

function formatEmbeddingValue(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }

  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }

  if (Array.isArray(value)) {
    return value.map(formatEmbeddingValue).filter(Boolean).join(" | ");
  }

  if (typeof value === "object" && "text" in value && typeof value.text === "string") {
    const label = "label" in value && typeof value.label === "string" ? `${value.label}) ` : "";
    return `${label}${value.text}`;
  }

  return JSON.stringify(value);
}

function compactWhitespace(value: string) {
  return value.replace(/[ \t]+/g, " ").trim();
}
