import Link from "next/link";
import { EmptyState } from "@/app/_components/EmptyState";
import { requireCurrentUserId } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 12;

type CadernosPageProps = {
  searchParams?: Promise<{ page?: string }>;
};

export default async function CadernosPage({ searchParams }: CadernosPageProps) {
  const [userId, params] = await Promise.all([
    requireCurrentUserId(),
    searchParams ?? Promise.resolve<{ page?: string }>({})
  ]);
  const requestedPage = Number(params.page || 1);
  const currentPage = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const [total, notebooks] = await Promise.all([
    prisma.studyNotebook.count({ where: { userId } }),
    prisma.studyNotebook.findMany({
      where: { userId },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (currentPage - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        sections: {
          orderBy: { orderIndex: "asc" },
          include: { theoryBlock: true, questions: true }
        },
        generationLog: true
      }
    })
  ]);
  const notebookIds = notebooks.map((notebook) => notebook.id);
  const attemptStats = notebookIds.length > 0
    ? await prisma.studyNotebookAttempt.groupBy({
        by: ["studyNotebookId"],
        where: { userId, studyNotebookId: { in: notebookIds } },
        _sum: { answeredCount: true, correctCount: true }
      })
    : [];
  const statsByNotebookId = new Map(attemptStats.map((stats) => [stats.studyNotebookId, stats._sum]));
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <main className="content">
      <span className="status">Laboratorio de IA</span>
      <h1 className="page-title">Testes de cadernos</h1>
      <p className="lead">Valide teoria, selecao de questoes e respostas geradas. Esta listagem ainda nao e a biblioteca final do aluno.</p>
      <Link className="button-link" href="/plans">Voltar para planos</Link>
      {notebooks.length === 0 && <EmptyState title="Nenhum caderno ainda" body="Gere um caderno a partir da trilha de um plano." />}
      <div className="question-list" style={{ marginTop: 16 }}>
        {notebooks.map((notebook) => {
          const stats = statsByNotebookId.get(notebook.id);
          const answeredCount = stats?.answeredCount ?? 0;
          const accuracy = answeredCount > 0 ? Math.round(((stats?.correctCount ?? 0) / answeredCount) * 100) : null;

          return (
            <article className="question-card" key={notebook.id}>
              <div className="question-card-header">
                <span className="badge badge-neutral">{notebook.generationSource}</span>
                <span>{notebook.sections.length} secoes</span>
                <span className={accuracy === null ? "badge badge-neutral" : accuracy >= 70 ? "badge badge-good" : "badge badge-warn"}>
                  {accuracy === null ? "Sem respostas" : `Acertos ${accuracy}%`}
                </span>
                <span className={notebook.generationLog?.provider === "mock" ? "badge badge-neutral" : "badge badge-good"}>
                  {notebook.generationLog?.provider === "mock" ? "mock" : "modelo real"}
                </span>
              </div>
              <h2>{notebook.title}</h2>
              <p className="question-statement">{notebook.summary}</p>
              <Link className="button-link" href={`/cadernos/${notebook.id}`}>Abrir caderno</Link>
              {notebook.sections.map((section) => (
                <section className="answer-line" key={section.id}>
                  <strong>{section.orderIndex}. {section.title}</strong>
                  <p>{section.objective}</p>
                  {section.theoryBlock && <p>{section.theoryBlock.content}</p>}
                  <span className="muted-line">Questoes vinculadas: {section.questions.length}</span>
                </section>
              ))}
            </article>
          );
        })}
      </div>

      {totalPages > 1 && (
        <nav className="pagination-bar" aria-label="Paginacao de cadernos">
          <Link aria-disabled={currentPage <= 1} href={`/cadernos?page=${Math.max(1, currentPage - 1)}`}>Anterior</Link>
          <span>Pagina {currentPage} de {totalPages} - {total} cadernos</span>
          <Link aria-disabled={currentPage >= totalPages} href={`/cadernos?page=${Math.min(totalPages, currentPage + 1)}`}>Proxima</Link>
        </nav>
      )}
    </main>
  );
}
