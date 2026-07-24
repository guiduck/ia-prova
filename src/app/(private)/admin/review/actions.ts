"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";

export async function approveQuestion(formData: FormData) {
  await updateQuestionStatus(formData, "approved");
}

export async function blockQuestion(formData: FormData) {
  await updateQuestionStatus(formData, "blocked");
}

async function updateQuestionStatus(formData: FormData, status: "approved" | "blocked") {
  await requireAdmin();

  const questionId = String(formData.get("questionId") || "");

  if (!questionId) {
    throw new Error("question_id_required");
  }

  await prisma.question.update({
    where: { id: questionId },
    data: {
      availabilityStatus: status
    }
  });

  revalidatePath("/admin/review");
  revalidatePath("/admin/questions");
}
