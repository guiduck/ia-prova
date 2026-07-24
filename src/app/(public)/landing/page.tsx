import Link from "next/link";

export default function LandingPage() {
  return (
    <main className="public-page">
      <section className="public-hero">
        <div className="public-hero-copy">
          <span className="status">IA Prova</span>
          <h1>Treino de concursos com questoes organizadas e IA no ponto certo</h1>
          <p>
            Estamos montando uma base confiavel para importar questoes, revisar qualidade e preparar trilhas de estudo
            com explicacoes e recuperacao semantica.
          </p>
          <div className="public-actions">
            <Link className="button-small" href="/leads">
              Quero testar
            </Link>
            <Link className="button-link" href="/login">
              Acesso admin
            </Link>
          </div>
        </div>
      </section>
      <section className="public-section">
        <article>
          <h2>Banco de questoes auditavel</h2>
          <p>Origem, status de disponibilidade e imagens associadas ficam preservados desde a importacao.</p>
        </article>
        <article>
          <h2>Estudo direcionado</h2>
          <p>A proxima fase conecta filtros, historico e RAG para ajudar cada usuario a praticar com mais contexto.</p>
        </article>
        <article>
          <h2>App instalavel</h2>
          <p>O PWA com experiencia de estudo recorrente esta no roadmap e ja tem a base publica preparada.</p>
        </article>
      </section>
    </main>
  );
}
