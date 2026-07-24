"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCurrentUserId } from "@/lib/current-user";
import { createStudentStudyPlan, discoverBancaForContest } from "@/study/contest-context";
import { classifyStudyGenerationError } from "@/study/generation-errors";

export async function createStudentStudyPlanAction(formData: FormData) {
  const userId = await requireCurrentUserId();
  const contests = readContests(formData);
  const availableWeekdays = formData.getAll("availableWeekdays").map(Number).filter((day) => Number.isInteger(day) && day >= 0 && day <= 6);
  const hoursPerDay = Number(formData.get("hoursPerDay") || 0);
  const targetDate = String(formData.get("targetDate") || "").trim();
  const knownWeaknesses = String(formData.get("knownWeaknesses") || "")
    .split(/[\n,;]+/)
    .map((value) => value.trim())
    .filter(Boolean);
  const prompt = String(formData.get("prompt") || "").trim();

  if (contests.length === 0 || availableWeekdays.length === 0 || !Number.isFinite(hoursPerDay) || hoursPerDay <= 0 || !targetDate) {
    redirect(`/plans?${buildPlanFormParams(formData, { generationError: "plan_input" }).toString()}`);
  }

  let result;

  try {
    result = await createStudentStudyPlan({
      userId,
      request: {
        contests,
        availability: {
          hoursPerDay,
          daysPerWeek: availableWeekdays.length,
          hoursPerWeek: hoursPerDay * availableWeekdays.length,
          availableWeekdays
        },
        deadline: new Date(`${targetDate}T12:00:00`).toISOString(),
        knownWeaknesses,
        prompt: prompt || undefined
      }
    });
  } catch (error) {
    const failure = classifyStudyGenerationError(error);
    const params = buildPlanFormParams(formData, { generationError: failure.code });
    if (failure.aiLogId) params.set("aiLogId", failure.aiLogId);
    redirect(`/plans?${params.toString()}`);
  }

  revalidatePath("/plans");
  redirect(`/plans/${result.plan.id}`);
}

export async function discoverBancaAction(priority: 1 | 2 | 3, formData: FormData) {
  const userId = await requireCurrentUserId();
  const contestName = String(formData.get(`contest${priority}`) || "").trim();
  const currentBanca = String(formData.get(`banca${priority}`) || "").trim();
  const params = buildPlanFormParams(formData, { discoveryPriority: String(priority) });

  if (!contestName) {
    params.set("discoveryStatus", "not_found");
    redirect(`/plans?${params.toString()}`);
  }

  try {
    const result = await discoverBancaForContest({
      userId,
      request: { contestName, priority, currentBanca: currentBanca || undefined }
    });

    params.set("discoveryStatus", result.status);
    if (result.banca) params.set(`banca${priority}`, result.banca);
  } catch {
    params.set("discoveryStatus", "not_found");
  }

  revalidatePath("/plans");
  redirect(`/plans?${params.toString()}`);
}

function readContests(formData: FormData) {
  return [1, 2, 3].flatMap((priority) => {
    const name = String(formData.get(`contest${priority}`) || "").trim();
    const cargo = String(formData.get(`cargo${priority}`) || "").trim();
    const banca = String(formData.get(`banca${priority}`) || "").trim();
    return name ? [{ name, priority, ...(cargo ? { cargo } : {}), ...(banca ? { banca } : {}) }] : [];
  });
}

function buildPlanFormParams(formData: FormData, extra: Record<string, string>) {
  const params = new URLSearchParams(extra);

  for (const priority of [1, 2, 3]) {
    const contest = String(formData.get(`contest${priority}`) || "").trim();
    const cargo = String(formData.get(`cargo${priority}`) || "").trim();
    const banca = String(formData.get(`banca${priority}`) || "").trim();
    if (contest) params.set(`contest${priority}`, contest);
    if (cargo) params.set(`cargo${priority}`, cargo);
    if (banca) params.set(`banca${priority}`, banca);
  }

  for (const field of ["hoursPerDay", "targetDate", "knownWeaknesses", "prompt"]) {
    const value = String(formData.get(field) || "").trim();
    if (value) params.set(field, value);
  }

  for (const weekday of formData.getAll("availableWeekdays")) {
    params.append("availableWeekdays", String(weekday));
  }

  return params;
}

function clampPriority(value: number): 1 | 2 | 3 {
  if (value === 2 || value === 3) return value;
  return 1;
}

