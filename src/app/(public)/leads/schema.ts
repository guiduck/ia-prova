import { z } from "zod";

const requiredText = (field: string, max: number) =>
  z
    .string()
    .trim()
    .min(2, `${field} precisa ter pelo menos 2 caracteres.`)
    .max(max, `${field} deve ter no maximo ${max} caracteres.`);

export const leadInterestSchema = z.object({
  name: requiredText("Nome", 120),
  email: z.string().trim().toLowerCase().email("Informe um email valido.").max(180, "Email muito longo."),
  targetConcurso: requiredText("Concurso alvo", 160),
  notes: z.string().trim().max(600, "Notas devem ter no maximo 600 caracteres.").optional(),
  consent: z.literal("on", {
    errorMap: () => ({ message: "Confirme o consentimento para contato sobre o periodo de testes." })
  })
});

export type LeadInterestInput = z.infer<typeof leadInterestSchema>;
