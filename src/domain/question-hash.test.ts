import assert from "node:assert/strict";
import test from "node:test";
import { buildNormalizedQuestionHash, buildSourceIdentityHash } from "@/domain/question-hash";

test("buildNormalizedQuestionHash is stable across whitespace and case", () => {
  const first = buildNormalizedQuestionHash({
    statement: "  Crase É obrigatória? ",
    options: [" Sim ", "Nao"],
    answer: "Sim",
    banca: "CEBRASPE",
    ano: 2024,
    sourceName: "Tec"
  });
  const second = buildNormalizedQuestionHash({
    statement: "crase e obrigatoria?",
    options: ["sim", "nao"],
    answer: "Sim",
    banca: "cebraspe",
    ano: 2024,
    sourceName: "tec"
  });

  assert.equal(first, second);
});

test("buildSourceIdentityHash requires a source identifier", () => {
  assert.equal(buildSourceIdentityHash({ sourceName: "Tec" }), null);
  assert.equal(typeof buildSourceIdentityHash({ sourceName: "Tec", sourceQuestionId: "123" }), "string");
});
