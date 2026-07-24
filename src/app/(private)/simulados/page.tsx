import Link from "next/link";
import { EmptyState } from "@/app/_components/EmptyState";
import { FacetInput } from "@/app/_components/FacetInput";
import { GenerationErrorNotice } from "@/app/_components/GenerationErrorNotice";
import { createStudentSimulationAction } from "@/app/(private)/simulados/actions";
import { requireCurrentUserId } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { getStudyFacetOptions } from "@/study/question-facets";
import { resolveStudyProviderDiagnostics } from "@/study/provider-mode";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 12;

type SimuladosSearchParams = {
  page?: string;
  generationError?: string;
  aiLogId?: string;
  contest?: string;
  banca?: string;
  materia?: string;
  quantity?: string;
  durationMinutes?: string;
};

type SimuladosPageProps = { searchParams?: Promise<SimuladosSearchParams> };

export default async function SimuladosPage({ searchParams }: SimuladosPageProps) {
  const [userId, params, facets] = await Promise.all([
    requireCurrentUserId(),
    searchParams ?? Promise.resolve<SimuladosSearchParams>({}),
    getStudyFacetOptions(["concurso", "banca", "materia"])
  ]);
  const requestedPage = Number(params.page || 1);
  const currentPage = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const [total, simulations] = await Promise.all([
    prisma.simulation.count({ where: { userId } }),
    prisma.simulation.findMany({
      where: { userId },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (currentPage - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { questions: { orderBy: { position: "asc" } }, attempts: { orderBy: { createdAt: "desc" }, take: 5 } }
    })
  ]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const provider = resolveStudyProviderDiagnostics();

  return (
    <main className="content">
      <div className="plan-detail-header">
        <div>
          <span className="status">Laboratorio de IA</span>
          <h1 className="page-title">Testes de simulados</h1>
          <p className="lead">Avalie selecao RAG, qualidade do modelo, estabilidade das questoes e tentativas. Esta nao e a interface final do aluno.</p>
        </div>
        <span className={provider.mode === "real" ? "badge badge-good" : "badge badge-neutral"}>{provider.mode === "real" ? "OpenAI real" : "Mock local"}</span>
      </div>

      <GenerationErrorNotice code={params.generationError} aiLogId={params.aiLogId} />

      <section className="simulation-create-panel">
        <h2>Gerar novo simulado</h2>
        <form action={createStudentSimulationAction} className="simulation-create-form">
          <label htmlFor="simulation-contest">Concurso
            <FacetInput facetKind="concurso" inputId="simulation-contest" name="contest" defaultValue={params.contest || "INSS"} options={facets.concurso} required />
          </label>
          <label htmlFor="simulation-banca">Banca
            <FacetInput facetKind="banca" inputId="simulation-banca" name="banca" defaultValue={params.banca || ""} options={facets.banca} placeholder="Digite ou selecione" />
          </label>
          <label htmlFor="simulation-subject">Materia
            <FacetInput facetKind="materia" inputId="simulation-subject" name="materia" defaultValue={params.materia || ""} options={facets.materia} placeholder="Opcional" />
          </label>
          <label>Questoes<select name="quantity" defaultValue={params.quantity || "10"}><option value="5">5</option><option value="10">10</option><option value="20">20</option><option value="30">30</option></select></label>
          <label>Duracao (min)<input name="durationMinutes" type="number" min="10" max="240" defaultValue={params.durationMinutes || "30"} /></label>
          <button className="button-small" type="submit">Gerar simulado</button>
        </form>
      </section>

      {simulations.length === 0 && <EmptyState title="Nenhum simulado ainda" body="Gere o primeiro teste usando o corpus aprovado." />}
      <div className="simulation-list">
        {simulations.map((simulation) => {
          const activeAttempt = simulation.attempts.find((attempt) => attempt.status === "in_progress");
          return (
            <article className="simulation-list-item" key={simulation.id}>
              <div>
                <div className="question-card-header">
                  <span className="badge badge-warn">{simulation.durationMinutes} min</span>
                  <span>{simulation.questions.length} questoes - {simulation.generationSource}</span>
                </div>
                <h2>{simulation.title}</h2>
                <p>{simulation.attempts.length} tentativa(s)</p>
              </div>
              <Link className="button-small" href={activeAttempt ? `/simulados/${simulation.id}/attempts/${activeAttempt.id}` : `/simulados/${simulation.id}`}>{activeAttempt ? "Continuar" : "Abrir"}</Link>
            </article>
          );
        })}
      </div>

      {totalPages > 1 && (
        <nav className="pagination-bar" aria-label="Paginacao de simulados">
          <Link aria-disabled={currentPage <= 1} href={`/simulados?page=${Math.max(1, currentPage - 1)}`}>Anterior</Link>
          <span>Pagina {currentPage} de {totalPages} - {total} simulados</span>
          <Link aria-disabled={currentPage >= totalPages} href={`/simulados?page=${Math.min(totalPages, currentPage + 1)}`}>Proxima</Link>
        </nav>
      )}
    </main>
  );
}

