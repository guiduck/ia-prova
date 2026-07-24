import assert from "node:assert/strict";
import test from "node:test";
import { formatCompactError, formatCompactPath, formatJsonOption, resolveQuestionOption } from "@/utils/formatters";

test("formatCompactPath keeps the final path segments", () => {
  assert.equal(formatCompactPath("C:\\data\\questions\\file.questions.json"), "data/questions/file.questions.json");
  assert.equal(formatCompactPath(null), "Sem caminho");
});

test("formatCompactError normalizes whitespace and truncates long text", () => {
  assert.equal(formatCompactError("Erro\n com   espacos"), "Erro com espacos");
  assert.equal(formatCompactError("abcdef", 3), "abc...");
});

test("formatJsonOption preserves strings and serializes objects", () => {
  assert.equal(formatJsonOption("A"), "A");
  assert.equal(formatJsonOption({ label: "A" }), "{\"label\":\"A\"}");
});

test("resolveQuestionOption returns option letter and text from either stored shape", () => {
  const options = [
    { label: "A", text: "Primeira alternativa" },
    { label: "B", text: "Segunda alternativa" }
  ];

  assert.equal(resolveQuestionOption("A", options).display, "A) Primeira alternativa");
  assert.equal(resolveQuestionOption("Segunda alternativa", options).display, "B) Segunda alternativa");
  assert.equal(resolveQuestionOption({ correctAnswer: "B" }, options).display, "B) Segunda alternativa");
});