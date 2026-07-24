import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { runRagRetrieval } from "@/rag/retrieval";

const cargo = `codex-smoke-${Date.now()}`;
const provider = {
  provider: "mock",
  model: "mock-embedding",
  dimensions: 2,
  embed: async () => [[1, 0]]
};
const questionIds: string[] = [];
const retrievalIds: string[] = [];
const filterHashes: string[] = [];

try {
  const firstQuestion = await createSmokeQuestion("Questao smoke um", "A", "1");
  await insertSmokeEmbedding(firstQuestion.id, "hash1", "[1,0]");

  const first = await runRagRetrieval({ prisma, provider, query: "smoke", filters: { cargo }, requestedQuantity: 1 });
  retrievalIds.push(first.retrieval.id);
  filterHashes.push(first.retrieval.filterHash);

  const second = await runRagRetrieval({ prisma, provider, query: " smoke ", filters: { cargo }, requestedQuantity: 1 });
  retrievalIds.push(second.retrieval.id);

  const secondQuestion = await createSmokeQuestion("Questao smoke dois", "B", "2");
  await insertSmokeEmbedding(secondQuestion.id, "hash2", "[0.9,0.1]");

  const third = await runRagRetrieval({ prisma, provider, query: "smoke", filters: { cargo }, requestedQuantity: 1 });
  retrievalIds.push(third.retrieval.id);
  filterHashes.push(third.retrieval.filterHash);

  console.log(
    JSON.stringify({
      ok: true,
      firstReused: first.reused,
      secondReused: second.reused,
      thirdReused: third.reused,
      signatureChanged: first.retrieval.corpusSignature !== third.retrieval.corpusSignature
    })
  );
} finally {
  await prisma.ragRetrieval.deleteMany({ where: { id: { in: retrievalIds } } });
  await prisma.corpusSnapshot.deleteMany({ where: { filterHash: { in: filterHashes } } });
  await prisma.question.deleteMany({ where: { id: { in: questionIds } } });
  await prisma.$disconnect();
}

async function createSmokeQuestion(statement: string, answer: string, sourceQuestionId: string) {
  const question = await prisma.question.create({
    data: {
      id: randomUUID(),
      originType: "imported",
      availabilityStatus: "approved",
      statement,
      options: ["A", "B"],
      answer,
      cargo,
      normalizedHash: `smoke-hash-${sourceQuestionId}-${cargo}`,
      sourceName: "smoke",
      sourceQuestionId: `${sourceQuestionId}-${cargo}`
    }
  });

  questionIds.push(question.id);
  return question;
}

async function insertSmokeEmbedding(questionId: string, textHash: string, vector: string) {
  await prisma.$executeRawUnsafe(
    `
      INSERT INTO question_embeddings (
        id,
        question_id,
        provider,
        model,
        dimensions,
        text_recipe_version,
        text_hash,
        text,
        vector,
        created_at
      )
      VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8, $9::vector, now())
    `,
    randomUUID(),
    questionId,
    "mock",
    "mock-embedding",
    2,
    "question-embedding-v1",
    `${textHash}-${cargo}`,
    `texto ${textHash}`,
    vector
  );
}
