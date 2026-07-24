"use client";

import { useActionState } from "react";
import { loginAdmin, type LoginState } from "@/app/(public)/login/actions";

export function LoginForm({ defaultEmail }: { defaultEmail: string }) {
  const [state, formAction, pending] = useActionState<LoginState, FormData>(loginAdmin, {});

  return (
    <form action={formAction} className="login-form">
      <label>
        Email
        <input name="email" type="email" defaultValue={defaultEmail} autoComplete="username" required />
      </label>
      <label>
        Token admin
        <input name="token" type="password" autoComplete="current-password" required />
      </label>
      {state.error && <p className="form-error">{state.error}</p>}
      <button className="button-small" disabled={pending} type="submit">
        {pending && "Entrando..."}
        {!pending && "Entrar"}
      </button>
    </form>
  );
}
