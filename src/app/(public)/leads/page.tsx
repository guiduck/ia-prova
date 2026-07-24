import Link from "next/link";
import { LeadForm } from "@/app/(public)/leads/lead-form";

export default function LeadsPage() {
  return (
    <main className="public-page">
      <section className="lead-page-layout">
        <div className="public-hero-copy">
          <span className="status">Periodo de testes</span>
          <h1>Quer testar o IA Prova nas primeiras turmas?</h1>
          <p>
            Estamos medindo interesse real antes de abrir a experiencia completa. O formulario coleta apenas o essencial
            para convite, estimativa de demanda e taxa de conversao.
          </p>
          <Link className="button-link" href="/landing">
            Voltar para landing
          </Link>
        </div>
        <section className="lead-form-panel">
          <LeadForm />
        </section>
      </section>
    </main>
  );
}
