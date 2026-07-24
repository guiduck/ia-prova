import assert from "node:assert/strict";
import test from "node:test";
import { buildQuestionData, sanitizeForPostgres } from "@/import/question-import";

test("sanitizeForPostgres removes NUL characters deeply", () => {
  assert.deepEqual(sanitizeForPostgres({
    text: "a\u0000b",
    nested: ["c\u0000d", { value: "e\u0000f" }]
  }), {
    text: "ab",
    nested: ["cd", { value: "ef" }]
  });
});

test("buildQuestionData sanitizes text and raw payload before persistence", () => {
  const data = buildQuestionData({
    question: {
      pergunta: "Enunciado\u0000 com NUL",
      opcoes: [{ label: "a", text: "Opcao\u0000 A" }],
      imagens: [],
      gabarito: "A\u0000",
      banca: "Banca\u0000",
      cargo: "Cargo\u0000",
      orgao: undefined,
      concurso: "Concurso\u0000",
      area_especialidade: undefined,
      materia_assunto: "Materia\u0000",
      parse_warnings: ["Aviso\u0000"],
      source_question_id: "123\u0000",
      source_url: "https://example.com/q\u0000",
      local_number: 1,
      source_number: 1,
      page_number: 1
    },
    optionTexts: ["a) Opcao\u0000 A"],
    availability: "approved",
    normalizedHash: "hash",
    sourceIdentityHash: "identity",
    sourceName: "TecConcursos",
    sourceUrl: null
  });

  assert.equal(data.statement, "Enunciado com NUL");
  assert.equal(data.answer, "A");
  assert.equal(data.banca, "Banca");
  assert.equal(data.sourceQuestionId, "123");
  assert.deepEqual(data.rawPayload, {
    pergunta: "Enunciado com NUL",
    opcoes: [{ label: "a", text: "Opcao A" }],
    imagens: [],
    gabarito: "A",
    banca: "Banca",
    cargo: "Cargo",
    orgao: undefined,
    concurso: "Concurso",
    area_especialidade: undefined,
    materia_assunto: "Materia",
    parse_warnings: ["Aviso"],
    source_question_id: "123",
    source_url: "https://example.com/q",
    local_number: 1,
    source_number: 1,
    page_number: 1,
    normalized_option_texts: ["a) Opcao A"]
  });
});
