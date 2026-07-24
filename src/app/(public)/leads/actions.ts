"use server";

import { leadInterestSchema } from "@/app/(public)/leads/schema";
import { prisma } from "@/lib/prisma";
import { normalizeFormText } from "@/utils/validators";

export type LeadFormState = {
  ok?: boolean;
  message?: string;
  fieldErrors?: Partial<Record<"name" | "email" | "targetConcurso" | "notes" | "consent", string[]>>;
};

export async function submitLeadInterest(_state: LeadFormState, formData: FormData): Promise<LeadFormState> {
  const parsed = leadInterestSchema.safeParse({
    name: normalizeFormText(formData.get("name"), 120),
    email: normalizeFormText(formData.get("email"), 180),
    targetConcurso: normalizeFormText(formData.get("targetConcurso"), 160),
    notes: normalizeFormText(formData.get("notes"), 600),
    consent: formData.get("consent")
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: "Revise os campos destacados.",
      fieldErrors: parsed.error.flatten().fieldErrors
    };
  }

  await prisma.leadInterest.create({
    data: {
      name: parsed.data.name,
      email: parsed.data.email,
      targetConcurso: parsed.data.targetConcurso,
      notes: parsed.data.notes || null,
      sourcePath: "/leads",
      consentAcceptedAt: new Date()
    }
  });

  return {
    ok: true,
    message: "Cadastro recebido. Obrigado por querer testar o IA Prova."
  };
}
