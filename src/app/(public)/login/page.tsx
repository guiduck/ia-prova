import { redirect } from "next/navigation";
import { LoginForm } from "@/app/(public)/login/login-form";
import { getAdminFromServerContext, getBootstrapAdminEmail } from "@/lib/admin-auth";
import { DEFAULT_AUTHENTICATED_ROUTE } from "@/routes/constants";

export default async function LoginPage() {
  const admin = await getAdminFromServerContext();

  if (admin) {
    redirect(DEFAULT_AUTHENTICATED_ROUTE);
  }

  return (
    <main className="login-page">
      <section className="login-card">
        <span className="status">Bootstrap admin</span>
        <h1>Entrar no IA Prova</h1>
        <p>
          Use o email e o token configurados no `.env` para acessar o laboratorio admin enquanto a auth real nao entra.
        </p>
        <LoginForm defaultEmail={getBootstrapAdminEmail()} />
      </section>
    </main>
  );
}
