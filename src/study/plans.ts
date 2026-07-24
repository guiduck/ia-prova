import type { PrismaClient } from "@prisma/client";
import { studyPlanGenerationRequestSchema, studyPlanOutputSchema } from "@/domain/schemas";
import {
  buildStudyPlanRequestSummary,
  STUDY_PLAN_PROMPT_VERSION
} from "@/domain/study-orchestration";
import { prisma as defaultPrisma } from "@/lib/prisma";
import { generateStudyArtifact, type StudyGenerationProvider } from "@/study/generation";
import type { StudyRagContext } from "@/study/study-rag";

export async function generateStudyPlan(input: {
  prisma?: PrismaClient;
  provider: StudyGenerationProvider;
  userId: string;
  request: unknown;
  ragContext?: StudyRagContext;
}) {
  const client = input.prisma ?? defaultPrisma;
  const request = studyPlanGenerationRequestSchema.parse(input.request);
  const generated = await generateStudyArtifact({
    prisma: client,
    provider: input.provider,
    userId: input.userId,
    purpose: "study_plan_generation",
    promptVersion: STUDY_PLAN_PROMPT_VERSION,
    prompt: buildStudyPlanPrompt(request, input.ragContext),
    requestSummary: buildStudyPlanRequestSummary(request),
    schema: studyPlanOutputSchema,
    ragRetrievalId: input.ragContext?.retrievalId
  });
  const output = generated.output;

  const plan = await client.studyPlan.create({
    data: {
      userId: input.userId,
      title: output.title,
      summary: output.summary,
      sourcePrompt: request.prompt,
      targetContests: request.targetContests as never,
      availability: { ...request.availability, targetBancas: request.targetBancas, targetCargos: request.targetCargos } as never,
      deadline: request.deadline ? new Date(request.deadline) : undefined,
      status: output.status,
      assumptions: output.assumptions as never,
      generationLogId: generated.log.id,
      subjects: {
        create: output.subjects.map((subject) => ({
          name: subject.name,
          orderIndex: subject.orderIndex,
          priority: subject.priority,
          targetScore: subject.targetScore,
          reason: subject.reason,
          dependencyNotes: subject.dependencyNotes,
          estimatedMinutes: subject.estimatedMinutes,
          status: subject.status
        }))
      },
      scheduleItems: {
        create: output.schedule.map((item) => ({
          title: item.title,
          scheduledFor: item.scheduledFor ? new Date(item.scheduledFor) : undefined,
          weekday: item.weekday,
          durationMinutes: item.durationMinutes,
          notes: serializeScheduleNotes(item)
        }))
      }
    },
    include: { subjects: true, scheduleItems: true, generationLog: true }
  });

  await Promise.all(
    output.dependencies.map((dependency) =>
      client.subjectDependency.upsert({
        where: {
          sourceName_targetName_relationType: {
            sourceName: dependency.sourceName,
            targetName: dependency.targetName,
            relationType: dependency.relationType
          }
        },
        create: dependency,
        update: {
          source: dependency.source,
          confidence: dependency.confidence,
          reason: dependency.reason
        }
      })
    )
  );

  return { plan, output, log: generated.log };
}

function buildStudyPlanPrompt(request: ReturnType<typeof studyPlanGenerationRequestSchema.parse>, ragContext?: StudyRagContext) {
  return [
    "Gere um plano de estudos didatico para concursos brasileiros.",
    `Concursos alvo: ${request.targetContests.join(", ")}.`,
    request.targetBancas.length ? `Bancas alvo: ${request.targetBancas.join(", ")}.` : "Sem banca alvo explicita.",
    request.targetCargos.length ? `Cargos/areas alvo: ${request.targetCargos.join(", ")}.` : "Sem cargo ou area alvo explicita.",
    `Disponibilidade: ${JSON.stringify(request.availability)}.`,
    request.deadline ? `Prazo: ${request.deadline}.` : "Sem prazo fixo.",
    request.knownWeaknesses.length ? `Dificuldades: ${request.knownWeaknesses.join(", ")}.` : "Sem dificuldades declaradas.",
    request.prompt ? `Pedido livre do aluno: ${request.prompt}` : "Sem prompt livre.",
    "Retorne JSON com title, summary, subjects, schedule, dependencies e assumptions.",
    "Cada subject precisa de name no formato Materia :: Subtopico, orderIndex, priority, targetScore, reason, estimatedMinutes e status.",
    "Cada schedule precisa de title, subjectName, subtopic, scheduledFor ISO, weekday, durationMinutes, incidenceSource, incidenceWeight, contestRelevance, capacityStatus, prerequisiteNote e notes.",
    ragContext?.lowContextWarning ? `Aviso de contexto: ${ragContext.lowContextWarning}` : "Contexto RAG suficiente.",
    ragContext?.contextText ? `Questoes aprovadas recuperadas do corpus:\n${ragContext.contextText}` : "Sem contexto RAG recuperado."
  ].join("\n");
}
function serializeScheduleNotes(item: ReturnType<typeof studyPlanOutputSchema.parse>["schedule"][number]) {
  const hasRichMetadata = Boolean(
    item.subtopic ||
    item.incidenceSource ||
    item.incidenceWeight !== undefined ||
    item.contestRelevance.length > 0 ||
    item.prerequisiteNote ||
    item.capacityStatus === "deferred"
  );

  if (!hasRichMetadata) {
    return item.notes;
  }

  return JSON.stringify({
    description: item.notes,
    subtopic: item.subtopic,
    incidenceSource: item.incidenceSource,
    incidenceWeight: item.incidenceWeight,
    contestRelevance: item.contestRelevance,
    capacityStatus: item.capacityStatus,
    prerequisiteNote: item.prerequisiteNote
  });
}
