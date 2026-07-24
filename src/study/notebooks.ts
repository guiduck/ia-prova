import type { PrismaClient } from "@prisma/client";
import { studyNotebookGenerationRequestSchema, studyNotebookOutputSchema } from "@/domain/schemas";
import {
  buildNotebookRequestSummary,
  STUDY_NOTEBOOK_PROMPT_VERSION
} from "@/domain/study-orchestration";
import { prisma as defaultPrisma } from "@/lib/prisma";
import { generateStudyArtifact, type StudyGenerationProvider } from "@/study/generation";
import { materializeSupplementalGeneratedQuestion } from "@/study/supplemental-questions";
import type { StudyRagContext } from "@/study/study-rag";

export async function generateStudyNotebook(input: {
  prisma?: PrismaClient;
  provider: StudyGenerationProvider;
  userId: string;
  request: unknown;
  ragContext?: StudyRagContext;
}) {
  const client = input.prisma ?? defaultPrisma;
  const request = studyNotebookGenerationRequestSchema.parse(input.request);
  const generated = await generateStudyArtifact({
    prisma: client,
    provider: input.provider,
    userId: input.userId,
    purpose: "study_notebook_generation",
    promptVersion: STUDY_NOTEBOOK_PROMPT_VERSION,
    prompt: buildNotebookPrompt(request, input.ragContext),
    requestSummary: buildNotebookRequestSummary(request),
    schema: studyNotebookOutputSchema,
    ragRetrievalId: input.ragContext?.retrievalId
  });
  const output = generated.output;
  const sections = await materializeNotebookQuestions({
    prisma: client,
    userId: input.userId,
    generationLog: generated.log,
    sections: output.sections,
    scope: request.scope
  });
  const notebook = await client.studyNotebook.create({
    data: {
      userId: input.userId,
      studyPlanId: request.studyPlanId,
      studyPlanSubjectId: request.studyPlanSubjectId,
      title: output.title,
      summary: output.summary,
      sourcePrompt: request.prompt,
      scope: request.scope as never,
      status: output.status,
      generationSource: output.generationSource,
      generationLogId: generated.log.id,
      sections: {
        create: sections.map((section) => ({
          orderIndex: section.orderIndex,
          title: section.title,
          subject: section.subject,
          topic: section.topic,
          objective: section.objective,
          dependencyReason: section.dependencyReason,
          theoryBlock: {
            create: {
              content: section.theory.content,
              examples: section.theory.examples as never,
              promptVersion: STUDY_NOTEBOOK_PROMPT_VERSION,
              generationLogId: generated.log.id,
              qualityStatus: section.theory.qualityStatus
            }
          },
          questions: {
            create: section.questions
              .filter((question) => question.questionId)
              .map((question, index) => ({
                questionId: question.questionId as string,
                orderIndex: index + 1,
                source: question.source,
                reason: question.reason,
                difficulty: question.difficulty
              }))
          }
        }))
      }
    },
    include: {
      sections: {
        include: {
          theoryBlock: true,
          questions: true
        },
        orderBy: { orderIndex: "asc" }
      },
      generationLog: true
    }
  });

  return { notebook, output, log: generated.log };
}

export function collectNotebookSupplementalQuestionRequests(output: { sections: Array<{ questions: Array<{ questionId?: string; generationRequest?: unknown }> }> }) {
  return output.sections.flatMap((section) => section.questions.filter((question) => !question.questionId && question.generationRequest));
}

function buildNotebookPrompt(request: ReturnType<typeof studyNotebookGenerationRequestSchema.parse>, ragContext?: StudyRagContext) {
  return [
    "Gere um caderno de estudo didatico com teoria curta antes das questoes.",
    `Escopo: ${JSON.stringify(request.scope)}.`,
    request.targetTopic ? `Topico alvo: ${request.targetTopic}.` : "Sem topico alvo explicito.",
    `Quantidade desejada de questoes: ${request.questionCount}.`,
    request.prompt ? `Pedido livre: ${request.prompt}` : "Sem prompt livre.",
    "Retorne JSON com title, summary, generationSource, sections e assumptions.",
    "Cada secao precisa de teoria substancial, exemplos, objetivo, dependencia e questoes. Reutilize primeiro os IDs aprovados do contexto; gere suplementares somente para lacunas.",
    ragContext?.lowContextWarning ? `Aviso de contexto: ${ragContext.lowContextWarning}` : "Contexto RAG suficiente.",
    ragContext?.contextText ? `Questoes aprovadas recuperadas do corpus:\n${ragContext.contextText}` : "Sem contexto RAG recuperado."
  ].join("\n");
}
async function materializeNotebookQuestions(input: {
  prisma: PrismaClient;
  userId: string;
  generationLog: Awaited<ReturnType<PrismaClient["aiGenerationLog"]["create"]>>;
  sections: ReturnType<typeof studyNotebookOutputSchema.parse>["sections"];
  scope: ReturnType<typeof studyNotebookGenerationRequestSchema.parse>["scope"];
}) {
  const sections = [];

  for (const section of input.sections) {
    const questions = [];

    for (const question of section.questions) {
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
        contextLabel: `${section.subject || "sem-materia"}:${section.topic || section.title}`,
        studyContext: {
          materia: input.scope.materia || section.subject,
          concurso: input.scope.concurso,
          banca: input.scope.banca
        }
      });
      questions.push({
        ...question,
        questionId: materialized.questionId,
        source: "generated" as const,
        reason: question.reason || "Questao suplementar gerada para este ponto da trilha."
      });
    }

    sections.push({ ...section, questions });
  }

  return sections;
}