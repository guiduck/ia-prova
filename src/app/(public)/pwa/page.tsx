import Link from "next/link";

export default function PwaPage() {
  return (
    <main className="public-page">
      <section className="public-hero public-hero-compact">
        <div className="public-hero-copy">
          <span className="status">PWA</span>
          <h1>IA Prova tambem sera um app instalavel</h1>
          <p>
            A base de manifest ja esta pronta. Offline avancado, push e sincronizacao inteligente entram em uma proxima
            fase, depois que validarmos interesse e fluxo principal de estudo.
          </p>
          <div className="public-actions">
            <Link className="button-small" href="/leads">
              Entrar na lista
            </Link>
            <Link className="button-link" href="/landing">
              Voltar
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
