"use server";

import { revalidatePath } from "next/cache";
import { requireCurrentUserId } from "@/lib/current-user";
import { submitNotebookAnswer } from "@/study/notebook-player";

export async function submitNotebookAnswerAction(notebookId: string, notebookAttemptId: string, studyNotebookQuestionId: string, formData: FormData) {
  const userId = await requireCurrentUserId();
  const selectedAnswer = formData.getAll("selectedAnswer").map(String).filter(Boolean);
  const elapsedMs = Number(formData.get("elapsedMs") || 0);

  await submitNotebookAnswer({
    userId,
    request: {
      notebookId,
      notebookAttemptId,
      studyNotebookQuestionId,
      selectedAnswer: selectedAnswer.length === 1 ? selectedAnswer[0] : selectedAnswer,
      elapsedMs: Number.isFinite(elapsedMs) ? elapsedMs : 0
    }
  });
  revalidatePath(`/cadernos/${notebookId}`);
}