import assert from "node:assert/strict";
import test from "node:test";
import { getOrCreateNotebookAttempt } from "@/study/notebook-player";

test("completed notebook attempt remains visible instead of creating an empty replacement", async () => {
  const completedAttempt = {
    id: "attempt-1",
    status: "completed",
    answers: [{ studyNotebookQuestionId: "link-1", selectedAnswer: "A", correct: true }]
  };
  let createCalls = 0;
  const prisma = {
    studyNotebook: {
      findFirst: async () => ({
        id: "notebook-1",
        sections: [{
          id: "section-1",
          title: "Base",
          orderIndex: 1,
          questions: [{ id: "link-1", questionId: "question-1", orderIndex: 1, question: { id: "question-1" } }]
        }]
      })
    },
    studyNotebookAttempt: {
      findFirst: async () => completedAttempt,
      create: async () => {
        createCalls += 1;
        throw new Error("should_not_create");
      }
    },
    userQuestionState: { upsert: async () => ({}) }
  };

  const result = await getOrCreateNotebookAttempt({
    prisma: prisma as never,
    userId: "user-1",
    notebookId: "notebook-1"
  });

  assert.equal(result.attempt, completedAttempt);
  assert.equal(createCalls, 0);
});