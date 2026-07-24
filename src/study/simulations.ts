import type { PrismaClient } from "@prisma/client";
import { simulationGenerationRequestSchema, simulationOutputSchema } from "@/domain/schemas";
import {
  buildSimulationRequestSummary,
  SIMULATION_PROMPT_VERSION
} from "@/domain/study-orchestration";
import { prisma as defaultPrisma } from "@/lib/prisma";
import { generateStudyArtifact, type StudyGenerationProvider } from "@/study/generation";
import { materializeSupplementalGeneratedQuestion } from "@/study/supplemental-questions";
import type { StudyRagContext } from "@/study/study-rag";

export async function generateSimulation(input: {
  prisma?: PrismaClient;
  provider: StudyGenerationProvider;
  userId: string;
  request: unknown;
  ragContext?: StudyRagContext;
}) {
  const client = input.prisma ?? defaultPrisma;
  const request = simulationGenerationRequestSchema.parse(input.request);
  const generated = await generateStudyArtifact({
    prisma: client,
    provider: input.provider,
    userId: input.userId,
    purpose: "simulation_generation",
    promptVersion: SIMULATION_PROMPT_VERSION,
    prompt: buildSimulationPrompt(request, input.ragContext),
    requestSummary: buildSimulationRequestSummary(request),
    schema: simulationOutputSchema,
    ragRetrievalId: input.ragContext?.retrievalId
  });
  const output = generated.output;
  const questions = await materializeSimulationQuestions({
    prisma: client,
    userId: input.userId,
    generationLog: generated.log,
    questions: output.questions,
    scope: { ...request.scope, targetContest: request.targetContest, banca: request.banca }
  });
  const simulation = await client.simulation.create({
    data: {
      userId: input.userId,
      title: output.title,
      scope: { ...request.scope, targetContest: request.targetContest, banca: request.banca } as never,
      quantity: output.quantity,
      durationMinutes: output.durationMinutes,
      sourcePrompt: request.prompt,
      status: output.status,
      generationSource: output.generationSource,
      generationLogId: generated.log.id,
      questions: {
        create: questions
          .filter((question) => question.questionId)
          .map((question) => ({
            questionId: question.questionId as string,
            position: question.position,
            source: question.source,
            points: question.points,
            reason: question.reason
          }))
      }
    },
    include: {
      questions: { orderBy: { position: "asc" } },
      generationLog: true
    }
  });

  return { simulation, output, log: generated.log };
}

export function collectSimulationSupplementalQuestionRequests(output: { questions: Array<{ questionId?: string; generationRequest?: unknown }> }) {
  return output.questions.filter((question) => !question.questionId && question.generationRequest);
}

function buildSimulationPrompt(request: ReturnType<typeof simulationGenerationRequestSchema.parse>, ragContext?: StudyRagContext) {
  return [
    "Gere um simulado estavel para concurso brasileiro.",
    `Escopo: ${JSON.stringify(request.scope)}.`,
    request.targetContest ? `Concurso alvo: ${request.targetContest}.` : "Sem concurso alvo explicito.",
    request.banca ? `Banca: ${request.banca}.` : "Sem banca explicita.",
    `Quantidade: ${request.quantity}. Duracao: ${request.durationMinutes} minutos.`,
    request.prompt ? `Pedido livre: ${request.prompt}` : "Sem prompt livre.",
    "Retorne JSON com title, quantity, durationMinutes, generationSource, questions, assumptions e finalAnalysisTemplate.",
    "Use primeiro questionId das questoes aprovadas recuperadas e mantenha positions unicas e estaveis; gere suplementares apenas para completar a quantidade.",
    ragContext?.lowContextWarning ? `Aviso de contexto: ${ragContext.lowContextWarning}` : "Contexto RAG suficiente.",
    ragContext?.contextText ? `Questoes aprovadas recuperadas do corpus:\n${ragContext.contextText}` : "Sem contexto RAG recuperado."
  ].join("\n");
}
async function materializeSimulationQuestions(input: {
  prisma: PrismaClient;
  userId: string;
  generationLog: Awaited<ReturnType<PrismaClient["aiGenerationLog"]["create"]>>;
  questions: ReturnType<typeof simulationOutputSchema.parse>["questions"];
  scope: ReturnType<typeof simulationGenerationRequestSchema.parse>["scope"] & { targetContest?: string; banca?: string };
}) {
  const questions = [];

  for (const question of input.questions) {
    if (question.questionId) {
      questions.push(question);
      continue;
    }

    if (!question.generationRequest) {
      continue;
    }

    const materialized = await materializeSupplementalGeneratedQuestion({
      prisma: input.prisma,
      userId: input.userId,
      generationLog: input.generationLog,
      generationRequest: question.generationRequest,
      contextLabel: `simulation:${question.position}`,
      studyContext: {
        materia: input.scope.materia,
        concurso: input.scope.targetContest || input.scope.concurso,
        banca: input.scope.banca
      }
    });
    questions.push({
      ...question,
      questionId: materialized.questionId,
      source: "generated" as const,
      reason: question.reason || "Questao suplementar gerada para completar o simulado."
    });
  }

  return questions;
}