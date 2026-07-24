import { Prisma, type PrismaClient } from "@prisma/client";
import { simulationAttemptAnswerSchema, simulationAttemptFinishSchema, simulationAttemptStartSchema } from "@/domain/schemas";
import { evaluateQuestionAnswer } from "@/domain/answer-evaluation";
import { prisma as defaultPrisma } from "@/lib/prisma";

export async function startOrResumeSimulationAttempt(input: {
  prisma?: PrismaClient;
  userId: string;
  request: unknown;
  now?: Date;
}) {
  const client = input.prisma ?? defaultPrisma;
  const request = simulationAttemptStartSchema.parse(input.request);
  const now = input.now ?? new Date();
  const simulation = await client.simulation.findFirst({
    where: { id: request.simulationId, userId: input.userId },
    include: { questions: { orderBy: { position: "asc" }, select: { id: true } } }
  });

  if (!simulation) {
    throw new Error("simulation_not_found");
  }

  const existing = await client.simulationAttempt.findFirst({
    where: { simulationId: simulation.id, userId: input.userId, status: "in_progress" },
    orderBy: { updatedAt: "desc" }
  });

  if (existing) {
    return existing;
  }

  return client.simulationAttempt.create({
    data: {
      simulationId: simulation.id,
      userId: input.userId,
      status: "in_progress",
      startedAt: now,
      totalQuestions: simulation.questions.length
    }
  });
}

export async function getSimulationAttemptSnapshot(input: {
  prisma?: PrismaClient;
  userId: string;
  simulationId: string;
  attemptId: string;
}) {
  const client = input.prisma ?? defaultPrisma;
  const attempt = await client.simulationAttempt.findFirst({
    where: { id: input.attemptId, simulationId: input.simulationId, userId: input.userId },
    include: {
      answers: true,
      simulation: {
        include: {
          questions: {
            orderBy: { position: "asc" },
            include: {
              question: {
                include: { assetAssociations: { include: { asset: true } } }
              }
            }
          }
        }
      }
    }
  });

  if (!attempt) {
    throw new Error("simulation_attempt_not_found");
  }

  return attempt;
}

export async function submitSimulationAttemptAnswer(input: {
  prisma?: PrismaClient;
  userId: string;
  request: unknown;
  now?: Date;
}) {
  const client = input.prisma ?? defaultPrisma;
  const request = simulationAttemptAnswerSchema.parse(input.request);
  const now = input.now ?? new Date();

  return client.$transaction(async (transaction) => {
    const attempt = await transaction.simulationAttempt.findFirst({
      where: { id: request.attemptId, simulationId: request.simulationId, userId: input.userId },
      include: { simulation: true }
    });

    if (!attempt) {
      throw new Error("simulation_attempt_not_found");
    }

    if (attempt.status === "completed") {
      throw new Error("simulation_attempt_completed");
    }

    const simulationQuestion = await transaction.simulationQuestion.findFirst({
      where: { id: request.simulationQuestionId, simulationId: request.simulationId },
      include: { question: { select: { id: true, answer: true } } }
    });

    if (!simulationQuestion) {
      throw new Error("simulation_question_not_found");
    }

    const correct = evaluateQuestionAnswer(simulationQuestion.question.answer, request.selectedAnswer);
    const answer = await transaction.simulationAttemptAnswer.upsert({
      where: {
        simulationAttemptId_simulationQuestionId: {
          simulationAttemptId: attempt.id,
          simulationQuestionId: simulationQuestion.id
        }
      },
      create: {
        simulationAttemptId: attempt.id,
        simulationQuestionId: simulationQuestion.id,
        questionId: simulationQuestion.questionId,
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

    await transaction.userQuestionState.upsert({
      where: { userId_questionId: { userId: input.userId, questionId: simulationQuestion.questionId } },
      create: {
        userId: input.userId,
        questionId: simulationQuestion.questionId,
        seenAt: attempt.startedAt ?? now,
        answeredAt: now,
        correct,
        deliverySource: "simulation",
        sourceAttemptId: attempt.id
      },
      update: {
        answeredAt: now,
        correct,
        deliverySource: "simulation",
        sourceAttemptId: attempt.id
      }
    });

    return answer;
  });
}

export async function finishSimulationAttempt(input: {
  prisma?: PrismaClient;
  userId: string;
  request: unknown;
  now?: Date;
}) {
  const client = input.prisma ?? defaultPrisma;
  const request = simulationAttemptFinishSchema.parse(input.request);
  const now = input.now ?? new Date();

  return client.$transaction(async (transaction) => {
    const attempt = await transaction.simulationAttempt.findFirst({
      where: { id: request.attemptId, simulationId: request.simulationId, userId: input.userId },
      include: {
        answers: true,
        simulation: { include: { questions: { orderBy: { position: "asc" } } } }
      }
    });

    if (!attempt) {
      throw new Error("simulation_attempt_not_found");
    }

    const totalQuestions = attempt.simulation.questions.length;
    const totalPoints = attempt.simulation.questions.reduce((sum, question) => sum + question.points, 0);
    const correctQuestionIds = new Set(attempt.answers.filter((answer) => answer.correct).map((answer) => answer.simulationQuestionId));
    const earnedPoints = attempt.simulation.questions
      .filter((question) => correctQuestionIds.has(question.id))
      .reduce((sum, question) => sum + question.points, 0);
    const correctCount = correctQuestionIds.size;
    const score = totalPoints > 0 ? Math.round((earnedPoints / totalPoints) * 10000) / 100 : 0;

    return transaction.simulationAttempt.update({
      where: { id: attempt.id },
      data: {
        status: "completed",
        finishedAt: now,
        elapsedMs: request.elapsedMs,
        correctCount,
        totalQuestions,
        score,
        finalAnalysis: {
          answeredCount: attempt.answers.length,
          correctCount,
          totalQuestions,
          earnedPoints,
          totalPoints,
          score,
          finishedAt: now.toISOString()
        } as Prisma.InputJsonValue
      }
    });
  });
}