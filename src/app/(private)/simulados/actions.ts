"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { simulationOutputSchema } from "@/domain/schemas";
import { requireCurrentUserId } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { createConfiguredStudyGenerationProvider } from "@/study/generation";
import { classifyStudyGenerationError } from "@/study/generation-errors";
import { generateSimulation } from "@/study/simulations";
import { buildStudyRagContext } from "@/study/study-rag";

export async function createStudentSimulationAction(formData: FormData) {
  const userId = await requireCurrentUserId();
  const contest = String(formData.get("contest") || "").trim();
  const banca = String(formData.get("banca") || "").trim();
  const materia = String(formData.get("materia") || "").trim();
  const quantity = clampNumber(Number(formData.get("quantity") || 10), 1, 50);
  const durationMinutes = clampNumber(Number(formData.get("durationMinutes") || quantity * 3), 10, 240);

  if (!contest) {
    redirect("/simulados?generationError=approved_context_required");
  }

  let result;

  try {
    const ragContext = await buildStudyRagContext({
      prisma,
      request: {
        query: `Questoes para simulado de ${contest}${materia ? ` em ${materia}` : ""}`,
        useCase: "generate_question",
        filters: { concurso: contest, banca: banca || undefined, materia: materia || undefined },
        priority: 100,
        requestDate: new Date().toISOString(),
        sourceQuality: "approved",
        requestedQuantity: quantity
      }
    });
    const selectedQuestions = ragContext.questions.slice(0, quantity);

    if (selectedQuestions.length === 0) {
      throw new Error("simulation_requires_approved_context");
    }

    const { provider } = createConfiguredStudyGenerationProvider({
      schemas: { simulation_generation: simulationOutputSchema },
      mockOutputs: {
        simulation_generation: {
          title: `Simulado ${contest}${materia ? ` - ${materia}` : ""}`,
          quantity: selectedQuestions.length,
          durationMinutes,
          generationSource: "existing",
          questions: selectedQuestions.map((question, index) => ({
            questionId: question.id,
            position: index + 1,
            source: "existing",
            points: 1,
            reason: `Questao aprovada recuperada para ${contest}${materia ? ` / ${materia}` : ""}.`
          })),
          assumptions: ragContext.assumptions,
          finalAnalysisTemplate: "Mostrar acertos, erros e topicos prioritarios para revisao."
        }
      }
    });
    result = await generateSimulation({
      prisma,
      provider,
      userId,
      ragContext,
      request: {
        scope: { concurso: contest, banca: banca || undefined, materia: materia || undefined },
        targetContest: contest,
        banca: banca || undefined,
        quantity,
        durationMinutes,
        prompt: "Monte um simulado estavel, priorizando questoes aprovadas e sem revelar respostas durante a tentativa."
      }
    });
  } catch (error) {
    const failure = classifyStudyGenerationError(error);
    const params = new URLSearchParams({
      generationError: failure.code,
      contest,
      quantity: String(quantity),
      durationMinutes: String(durationMinutes)
    });
    if (banca) params.set("banca", banca);
    if (materia) params.set("materia", materia);
    if (failure.aiLogId) params.set("aiLogId", failure.aiLogId);
    redirect(`/simulados?${params.toString()}`);
  }

  revalidatePath("/simulados");
  redirect(`/simulados/${result.simulation.id}`);
}

function clampNumber(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}
