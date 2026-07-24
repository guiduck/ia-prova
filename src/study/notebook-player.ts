import { Prisma, type PrismaClient } from "@prisma/client";
import { notebookAnswerSubmissionSchema } from "@/domain/schemas";
import { evaluateQuestionAnswer } from "@/domain/answer-evaluation";
import { prisma as defaultPrisma } from "@/lib/prisma";

export async function getOrCreateNotebookAttempt(input: {
  prisma?: PrismaClient;
  userId: string;
  notebookId: string;
  now?: Date;
}) {
  const client = input.prisma ?? defaultPrisma;
  const now = input.now ?? new Date();
  const notebook = await client.studyNotebook.findFirst({
    where: { id: input.notebookId, userId: input.userId },
    include: {
      sections: {
        orderBy: { orderIndex: "asc" },
        include: {
          questions: {
            orderBy: { orderIndex: "asc" },
            include: { question: true }
          }
        }
      }
    }
  });

  if (!notebook) {
    throw new Error("study_notebook_not_found");
  }

  const questionLinks = notebook.sections.flatMap((section) =>
    section.questions.map((link) => ({
      id: link.id,
      questionId: link.questionId,
      orderIndex: link.orderIndex,
      question: link.question,
      sectionId: section.id,
      sectionTitle: section.title,
      sectionOrder: section.orderIndex
    }))
  );
  const existingAttempt = await client.studyNotebookAttempt.findFirst({
    where: {
      userId: input.userId,
      studyNotebookId: input.notebookId
    },
    orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
    include: { answers: true }
  });

  if (existingAttempt) {
    return { notebook, attempt: existingAttempt, questionLinks };
  }

  const attempt = await client.studyNotebookAttempt.create({
    data: {
      userId: input.userId,
      studyNotebookId: input.notebookId,
      status: "active",
      startedAt: now,
      totalQuestions: questionLinks.length
    },
    include: { answers: true }
  });

  await Promise.all(
    questionLinks.map((item) =>
      client.userQuestionState.upsert({
        where: { userId_questionId: { userId: input.userId, questionId: item.questionId } },
        create: {
          userId: input.userId,
          questionId: item.questionId,
          seenAt: now,
          deliverySource: "notebook",
          sourceAttemptId: attempt.id
        },
        update: {
          seenAt: now,
          deliverySource: "notebook",
          sourceAttemptId: attempt.id
        }
      })
    )
  );

  return { notebook, attempt, questionLinks };
}

export async function submitNotebookAnswer(input: {
  prisma?: PrismaClient;
  userId: string;
  request: unknown;
  now?: Date;
}) {
  const client = input.prisma ?? defaultPrisma;
  const request = notebookAnswerSubmissionSchema.parse(input.request);
  const now = input.now ?? new Date();

  return client.$transaction(async (transaction) => {
    const attempt = await transaction.studyNotebookAttempt.findFirst({
      where: {
        id: request.notebookAttemptId,
        studyNotebookId: request.notebookId,
        userId: input.userId
      }
    });

    if (!attempt) {
      throw new Error("study_notebook_attempt_not_found");
    }

    if (attempt.status === "completed") {
      throw new Error("study_notebook_attempt_completed");
    }

    const notebookQuestion = await transaction.studyNotebookQuestion.findFirst({
      where: {
        id: request.studyNotebookQuestionId,
        studyNotebookSection: {
          studyNotebookId: request.notebookId,
          studyNotebook: { userId: input.userId }
        }
      },
      include: { question: { select: { id: true, answer: true } } }
    });

    if (!notebookQuestion) {
      throw new Error("study_notebook_question_not_found");
    }

    const correct = evaluateQuestionAnswer(notebookQuestion.question.answer, request.selectedAnswer);
    const answer = await transaction.studyNotebookAnswer.upsert({
      where: {
        studyNotebookAttemptId_studyNotebookQuestionId: {
          studyNotebookAttemptId: attempt.id,
          studyNotebookQuestionId: notebookQuestion.id
        }
      },
      create: {
        studyNotebookAttemptId: attempt.id,
        studyNotebookQuestionId: notebookQuestion.id,
        questionId: notebookQuestion.questionId,
        userId: input.userId,
        selectedAnswer: request.selectedAnswer as Prisma.InputJsonValue,
        correct,
        elapsedMs: request.elapsedMs,
        answeredAt: now
      },
      update: {
        selectedAnswer: request.selectedAnswer as Prisma.InputJsonValue,
        correct,
        elapsedMs: request.elapsedMs,
        answeredAt: now
      }
    });

    const [answerCount, correctCount] = await Promise.all([
      transaction.studyNotebookAnswer.count({ where: { studyNotebookAttemptId: attempt.id } }),
      transaction.studyNotebookAnswer.count({ where: { studyNotebookAttemptId: attempt.id, correct: true } })
    ]);
    const completed = answerCount >= attempt.totalQuestions && attempt.totalQuestions > 0;

    await Promise.all([
      transaction.studyNotebookAttempt.update({
        where: { id: attempt.id },
        data: {
          answeredCount: answerCount,
          correctCount,
          ...(completed ? { status: "completed", completedAt: now } : {})
        }
      }),
      transaction.userQuestionState.upsert({
        where: { userId_questionId: { userId: input.userId, questionId: notebookQuestion.questionId } },
        create: {
          userId: input.userId,
          questionId: notebookQuestion.questionId,
          seenAt: attempt.startedAt,
          answeredAt: now,
          correct,
          deliverySource: "notebook",
          sourceAttemptId: attempt.id
        },
        update: {
          answeredAt: now,
          correct,
          deliverySource: "notebook",
          sourceAttemptId: attempt.id
        }
      })
    ]);

    return answer;
  });
}