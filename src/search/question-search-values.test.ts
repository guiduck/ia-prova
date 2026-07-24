import assert from "node:assert/strict";
import test from "node:test";
import { groupFilterCandidateRows } from "@/search/filter-candidates";
import { isHelperRowRelevantForQuery } from "@/search/filter-search-service";
import { runQuestionSearchValuesBackfill } from "@/search/question-search-backfill";
import { extractQuestionSearchValueDrafts } from "@/search/question-search-values";

test("extractQuestionSearchValueDrafts covers direct fields and compatible raw payload keys", () => {
  const drafts = extractQuestionSearchValueDrafts({
    id: "11111111-1111-4111-8111-111111111111",
    banca: "CESGRANRIO",
    orgao: "PETROBRAS",
    cargo: "Tecnico",
    concurso: "PETROBRAS 2024",
    areaEspecialidade: "Administracao",
    materiaAssunto: "Portugues",
    rawPayload: {
      orgao_cargo: "PETROBRAS / Tecnico",
      assunto: ["Interpretacao de textos", "Ortografia"],
      target_scope: { label: "Petrobras - nivel medio" }
    }
  });

  assert.ok(drafts.some((draft) => draft.sourceField === "banca" && draft.normalizedValue === "cesgranrio"));
  assert.ok(drafts.some((draft) => draft.sourceField === "raw_orgao_cargo" && draft.normalizedValue === "petrobras tecnico"));
  assert.ok(drafts.some((draft) => draft.sourceField === "target_scope" && draft.normalizedValue === "petrobras nivel medio"));
  assert.equal(new Set(drafts.map((draft) => `${draft.sourceField}:${draft.normalizedValueHash}`)).size, drafts.length);
});

test("candidate grouping counts duplicate helper rows once per question", () => {
  const groups = groupFilterCandidateRows({
    query: "Petrobras",
    rows: [
      { questionId: "q1", sourceField: "concurso", rawValue: "PETROBRAS", normalizedValue: "petrobras", aliases: [], sourcePriority: 75 },
      { questionId: "q1", sourceField: "orgao", rawValue: "PETROBRAS", normalizedValue: "petrobras", aliases: [], sourcePriority: 80 },
      { questionId: "q2", sourceField: "concurso", rawValue: "PETROBRAS", normalizedValue: "petrobras", aliases: [], sourcePriority: 75 }
    ]
  });

  assert.equal(groups[0]?.distinctQuestionCount, 2);
  assert.deepEqual(groups[0]?.sampleQuestionIds, ["q1", "q2"]);
});

test("question search backfill dry-run plans rows without mutation", async () => {
  let upsertCount = 0;
  const prisma = {
    question: {
      findMany: async () => [{ id: "11111111-1111-4111-8111-111111111111", banca: "FGV", orgao: null, cargo: null, concurso: "Receita Federal", areaEspecialidade: null, materiaAssunto: null, rawPayload: null }]
    },
    questionSearchValue: {
      findUnique: async () => null,
      upsert: async () => { upsertCount += 1; }
    }
  };

  const result = await runQuestionSearchValuesBackfill({ prisma: prisma as never, dryRun: true, limit: 1 });

  assert.equal(result.scannedQuestions, 1);
  assert.equal(result.plannedRows, 2);
  assert.equal(result.skippedRows, 2);
  assert.equal(upsertCount, 0);
});

test("question search backfill upserts by helper uniqueness key", async () => {
  const upserts: unknown[] = [];
  const prisma = {
    question: {
      findMany: async () => [{ id: "11111111-1111-4111-8111-111111111111", banca: "FGV", orgao: null, cargo: null, concurso: "Receita Federal", areaEspecialidade: null, materiaAssunto: null, rawPayload: null }]
    },
    questionSearchValue: {
      findUnique: async () => null,
      upsert: async (input: unknown) => { upserts.push(input); }
    }
  };

  const result = await runQuestionSearchValuesBackfill({ prisma: prisma as never, dryRun: false, limit: 1 });

  assert.equal(result.createdRows, 2);
  assert.equal(upserts.length, 2);
  assert.ok(JSON.stringify(upserts[0]).includes("questionId_sourceField_normalizedValueHash_helperVersion"));
});

test("helper row relevance rejects single-token broad matches but keeps compact partial matches", () => {
  assert.equal(isHelperRowRelevantForQuery({
    normalizedValue: "judiciaria oficial de justica avaliador federal",
    tokens: ["judiciaria", "oficial", "de", "justica", "avaliador", "federal"]
  }, "receita federal"), false);

  assert.equal(isHelperRowRelevantForQuery({
    normalizedValue: "receita federal do brasil",
    tokens: ["receita", "federal", "do", "brasil"]
  }, "receita federal"), true);

  assert.equal(isHelperRowRelevantForQuery({
    normalizedValue: "analista legislativo administracao financeira orcamentaria",
    tokens: ["analista", "legislativo", "administracao", "financeira", "orcamentaria"]
  }, "analista administracao"), true);
});