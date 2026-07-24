"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCurrentUserId } from "@/lib/current-user";
import { finishSimulationAttempt, startOrResumeSimulationAttempt, submitSimulationAttemptAnswer } from "@/study/simulation-attempts";

export async function startSimulationAttemptAction(simulationId: string) {
  const userId = await requireCurrentUserId();
  const attempt = await startOrResumeSimulationAttempt({ userId, request: { simulationId } });

  revalidatePath(`/simulados/${simulationId}`);
  redirect(`/simulados/${simulationId}/attempts/${attempt.id}`);
}

export async function submitSimulationAnswerAction(simulationId: string, attemptId: string, simulationQuestionId: string, formData: FormData) {
  const userId = await requireCurrentUserId();
  const selectedAnswer = formData.getAll("selectedAnswer").map(String).filter(Boolean);
  const elapsedMs = Number(formData.get("elapsedMs") || 0);

  await submitSimulationAttemptAnswer({
    userId,
    request: {
      simulationId,
      attemptId,
      simulationQuestionId,
      selectedAnswer: selectedAnswer.length === 1 ? selectedAnswer[0] : selectedAnswer,
      elapsedMs: Number.isFinite(elapsedMs) ? elapsedMs : 0
    }
  });
  revalidatePath(`/simulados/${simulationId}/attempts/${attemptId}`);
}

export async function finishSimulationAttemptAction(simulationId: string, attemptId: string, formData: FormData) {
  const userId = await requireCurrentUserId();
  const elapsedMs = Number(formData.get("elapsedMs") || 0);
  await finishSimulationAttempt({
    userId,
    request: {
      simulationId,
      attemptId,
      elapsedMs: Number.isFinite(elapsedMs) ? elapsedMs : 0
    }
  });

  revalidatePath(`/simulados/${simulationId}`);
  revalidatePath(`/simulados/${simulationId}/attempts/${attemptId}`);
  redirect(`/simulados/${simulationId}/attempts/${attemptId}`);
}