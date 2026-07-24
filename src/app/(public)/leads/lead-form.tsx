"use client";

import { useActionState } from "react";
import { submitLeadInterest, type LeadFormState } from "@/app/(public)/leads/actions";

export function LeadForm() {
  const [state, formAction, pending] = useActionState<LeadFormState, FormData>(submitLeadInterest, {});
  const messageClassName = state.ok ? "form-success" : "form-error";

  return (
    <form action={formAction} className="lead-form">
      <label>
        Nome
        <input name="name" required />
        <FieldErrors errors={state.fieldErrors?.name} />
      </label>
      <label>
        Email
        <input name="email" type="email" required />
        <FieldErrors errors={state.fieldErrors?.email} />
      </label>
      <label>
        Concurso alvo
        <input name="targetConcurso" required />
        <FieldErrors errors={state.fieldErrors?.targetConcurso} />
      </label>
      <label>
        Observacoes
        <textarea name="notes" rows={4} />
        <FieldErrors errors={state.fieldErrors?.notes} />
      </label>
      <label className="checkbox-field">
        <input name="consent" type="checkbox" required />
        Aceito receber contato sobre o periodo de testes do IA Prova.
      </label>
      <FieldErrors errors={state.fieldErrors?.consent} />
      {state.message && <p className={messageClassName}>{state.message}</p>}
      <button className="button-small" disabled={pending} type="submit">
        {pending && "Enviando..."}
        {!pending && "Entrar na lista"}
      </button>
    </form>
  );
}

function FieldErrors({ errors }: { errors?: string[] }) {
  if (!errors || errors.length === 0) {
    return null;
  }

  return <span className="field-error">{errors.join(" ")}</span>;
}
