"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin-auth";
import { startQuestionImportWorker } from "@/import/import-worker-process";
import { createImportJob } from "@/import/question-import";

export async function startImportJob(formData: FormData) {
  await requireAdmin();

  const inputPath = String(formData.get("inputPath") || "").trim();

  if (!inputPath) {
    throw new Error("input_path_required");
  }

  const force = formData.get("force") === "on";
  const job = await createImportJob({
    inputPath,
    sourceName: "TecConcursos",
    sourceType: "user_export",
    licenseStatus: "permitted",
    notes: String(formData.get("notes") || "").trim() || undefined
  });

  startQuestionImportWorker({ jobId: job.id, force });

  revalidatePath("/admin");
  revalidatePath("/admin/import-jobs");
  revalidatePath("/admin/questions");
}

export async function resumeImportJob(formData: FormData) {
  await requireAdmin();

  const jobId = String(formData.get("jobId") || "");

  if (!jobId) {
    throw new Error("job_id_required");
  }

  startQuestionImportWorker({ jobId });

  revalidatePath("/admin");
  revalidatePath("/admin/import-jobs");
  revalidatePath("/admin/questions");
}
