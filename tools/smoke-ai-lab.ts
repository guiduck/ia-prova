import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { generateRagExplanation, generateRagQuestion } from "@/rag/ai-lab";
import { recordGeneratedQuestionFeedback } from "@/rag/generated-feedback-service";

process.env.GENERATED_QUESTION_MIN_RATED_EXPOSURES = "2";
process.env.GENERATED_QUESTION_PROMOTE_POSITIVE_RATIO = "0.5";
process.env.GENERATED_QUESTION_RETIRE_POSITIVE_RATIO = "0.4";

const createdQuestionIds: string[] = [];
const createdRetrievalIds: string[] = [];
const createdSnapshotIds: string[] = [];

try {
  const snapshot = await prisma.corpusSnapshot.create({
    data: {
      scopeType: "smoke",
      filterHash: `smoke-filter-${Date.now()}`,
      approvedQuestionCount: 1,
      aggregateHash: randomUUID(),
      embeddingProvider: "mock",
      embeddingModel: "mock-embedding",
      embeddingDimensions: 2,
      textRecipeVersion: "question-embedding-v1",
      sourceLicenseHash: randomUUID(),
      signatureHash: randomUUID()
    }
  });
  createdSnapshotIds.push(snapshot.id);

  const retrieval = await prisma.ragRetrieval.create({
    data: {
      useCase: "lab_search",
      normalizedQuery: "smoke",
      queryHash: randomUUID(),
      scopeHash: randomUUID(),
      filterHash: snapshot.filterHash,
      requestedQuantity: 1,
      corpusSnapshotId: snapshot.id,
      corpusSignature: snapshot.signatureHash,
      selectedQuestionIds: [],
      retrievalSettings: { smoke: true },
      embeddingProvider: "mock",
      embeddingModel: "mock-embedding"
    }
  });
  createdRetrievalIds.push(retrieval.id);

  const explanation = await generateRagExplanation({
    prisma,
    ragRetrievalId: retrieval.id,
    prompt: "Explique",
    apiKey: "test",
    model: "mock-strong",
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify({ explanation: "Explicacao smoke", citedQuestionIds: [] }) } }]
        }),
        { status: 200 }
      )
  });

  const generated = await generateRagQuestion({
    prisma,
    ragRetrievalId: retrieval.id,
    prompt: "Gere",
    sourceUserId: "smoke-user",
    apiKey: "test",
    model: "mock-strong",
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  statement: `Questao gerada smoke ${Date.now()}`,
                  type: "multiple_choice",
                  options: ["A", "B"],
                  answer: "A",
                  explanation: "Porque sim",
                  tags: []
                })
              }
            }
          ]
        }),
        { status: 200 }
      )
  });
  createdQuestionIds.push(generated.question.id);

  await recordGeneratedQuestionFeedback({
    prisma,
    questionId: generated.question.id,
    userId: "smoke-user-1",
    exposureId: "1",
    vote: "positive"
  });
  const feedbackResult = await recordGeneratedQuestionFeedback({
    prisma,
    questionId: generated.question.id,
    userId: "smoke-user-2",
    exposureId: "2",
    vote: "negative"
  });

  console.log(
    JSON.stringify({
      ok: true,
      explanationStatus: explanation.log.status,
      generatedQuestionId: generated.question.id,
      qualityState: feedbackResult.metadata.qualityState,
      positiveVotes: feedbackResult.metadata.positiveVotes,
      negativeVotes: feedbackResult.metadata.negativeVotes
    })
  );
} finally {
  await prisma.generatedQuestionFeedback.deleteMany({ where: { questionId: { in: createdQuestionIds } } });
  await prisma.generatedQuestionMetadata.deleteMany({ where: { questionId: { in: createdQuestionIds } } });
  await prisma.questionExplanation.deleteMany({ where: { questionId: { in: createdQuestionIds } } });
  await prisma.aiGenerationLog.deleteMany({ where: { ragRetrievalId: { in: createdRetrievalIds } } });
  await prisma.question.deleteMany({ where: { id: { in: createdQuestionIds } } });
  await prisma.ragRetrieval.deleteMany({ where: { id: { in: createdRetrievalIds } } });
  await prisma.corpusSnapshot.deleteMany({ where: { id: { in: createdSnapshotIds } } });
  await prisma.$disconnect();
}
