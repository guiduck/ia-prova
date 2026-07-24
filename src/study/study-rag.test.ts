import assert from "node:assert/strict";
import test from "node:test";
import { buildStudyRagContext } from "@/study/study-rag";

const QUESTION_ID = "11111111-1111-4111-8111-111111111111";
const RETRIEVAL_ID = "22222222-2222-4222-8222-222222222222";
const SNAPSHOT_ID = "33333333-3333-4333-8333-333333333333";

test("study RAG persists bounded approved context and reuses equivalent retrieval", async () => {
  let createdRetrieval: any = null;
  let retrievalCreates = 0;
  const question = {
    id: QUESTION_ID,
    statement: "Questao aprovada sobre segurados do RGPS.",
    banca: "Cebraspe",
    cargo: "Tecnico",
    concurso: "INSS",
    materiaAssunto: "Direito Previdenciario",
    ano: 2025
  };
  const prisma = {
    $queryRaw: async () => [{ approved_count: BigInt(1), latest_approved_at: new Date("2026-01-01"), aggregate_hash: "aggregate" }],
    corpusSnapshot: {
      upsert: async ({ create }: any) => ({ id: SNAPSHOT_ID, ...create })
    },
    ragRetrieval: {
      findFirst: async () => createdRetrieval,
      create: async ({ data }: any) => {
        retrievalCreates += 1;
        createdRetrieval = { id: RETRIEVAL_ID, createdAt: new Date(), ...data };
        return createdRetrieval;
      }
    },
    question: {
      findMany: async () => [question]
    }
  };
  const request = {
    query: "segurados do RGPS",
    useCase: "study_plan",
    filters: { concurso: "INSS", materia: "Direito Previdenciario" },
    requestedQuantity: 5
  };

  const first = await buildStudyRagContext({ prisma: prisma as never, request });
  const second = await buildStudyRagContext({ prisma: prisma as never, request });

  assert.equal(first.retrievalId, RETRIEVAL_ID);
  assert.deepEqual(first.selectedQuestionIds, [QUESTION_ID]);
  assert.match(first.lowContextWarning || "", /Contexto limitado/);
  assert.equal(second.retrievalId, RETRIEVAL_ID);
  assert.equal(retrievalCreates, 1);
});