"use client";

export function AdminShellError() {
  return (
    <main className="login-page">
      <section className="login-card">
        <span className="status">Erro</span>
        <h1>Nao foi possivel carregar o painel</h1>
        <p>Tente atualizar a pagina. Se continuar, revise a autenticacao admin.</p>
      </section>
    </main>
  );
}
