import assert from "node:assert/strict";
import test from "node:test";
import {
  buildQuestionEmbeddingText,
  buildQuestionEmbeddingTextHash,
  QUESTION_EMBEDDING_TEXT_RECIPE_VERSION
} from "@/domain/embedding-text";

test("buildQuestionEmbeddingText includes metadata, statement, options and answer", () => {
  const text = buildQuestionEmbeddingText({
    statement: "Qual e a regra?",
    options: ["A", "B"],
    answer: "A",
    banca: "CEBRASPE",
    cargo: "Analista",
    concurso: "TRT",
    ano: 2024,
    materiaAssunto: "Direito"
  });

  assert.match(text, new RegExp(`recipe:${QUESTION_EMBEDDING_TEXT_RECIPE_VERSION}`));
  assert.match(text, /banca: CEBRASPE/);
  assert.match(text, /enunciado: Qual e a regra\?/);
  assert.match(text, /opcoes: A \| B/);
  assert.match(text, /gabarito: A/);
});

test("embedding text hash changes when recipe text changes", () => {
  const base = buildQuestionEmbeddingText({ statement: "Texto" }, "v1");
  const next = buildQuestionEmbeddingText({ statement: "Texto" }, "v2");

  assert.notEqual(buildQuestionEmbeddingTextHash(base), buildQuestionEmbeddingTextHash(next));
});
