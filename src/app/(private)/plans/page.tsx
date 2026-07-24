import Link from "next/link";
import { EmptyState } from "@/app/_components/EmptyState";
import { GenerationErrorNotice } from "@/app/_components/GenerationErrorNotice";
import { PlanSetupForm, type PlanFormSearchState } from "@/app/(private)/plans/_components/PlanSetupForm";
import { requireCurrentUserId } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { getStudyFacetOptions } from "@/study/question-facets";

export const dynamic = "force-dynamic";

type PlansPageProps = {
  searchParams?: Promise<PlanFormSearchState & { generationError?: string; aiLogId?: string }>;
};

export default async function PlansPage({ searchParams }: PlansPageProps) {
  const [userId, resolvedSearchParams, facets] = await Promise.all([
    requireCurrentUserId(),
    searchParams ?? Promise.resolve<PlanFormSearchState & { generationError?: string; aiLogId?: string }>({}),
    getStudyFacetOptions(["concurso", "cargo", "banca"])
  ]);
  const plans = await prisma.studyPlan.findMany({
    where: { userId },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    take: 20,
    include: { subjects: { orderBy: { orderIndex: "asc" }, take: 12 }, scheduleItems: true, generationLog: true }
  });

  return (
    <main className="content">
      <span className="status">Laboratorio de IA</span>
      <h1 className="page-title">Testes de planos de estudo</h1>
      <p className="lead">Esta tela valida contexto, grade e ordem didatica das geracoes. Ela nao representa a experiencia final do aluno.</p>
      <div className="public-actions" style={{ marginBottom: 16 }}>
        <Link className="button-link" href="/cadernos">Ver cadernos</Link>
        <Link className="button-link" href="/simulados">Ver simulados</Link>
      </div>

      <GenerationErrorNotice code={resolvedSearchParams.generationError} aiLogId={resolvedSearchParams.aiLogId} />
      <PlanSetupForm state={resolvedSearchParams} contestOptions={facets.concurso} cargoOptions={facets.cargo} bancaOptions={facets.banca} />

      {plans.length === 0 && <EmptyState title="Nenhum plano ainda" body="Crie o primeiro teste com ate tres concursos em prioridade." />}
      <div className="question-list">
        {plans.map((plan) => (
          <article className="question-card" key={plan.id}>
            <div className="question-card-header">
              <span className="badge badge-good">{plan.status}</span>
              <span>{plan.subjects.length} materias</span>
              <span className={plan.generationLog?.provider === "mock" ? "badge badge-neutral" : "badge badge-good"}>
                {plan.generationLog?.provider === "mock" ? "mock" : "modelo real"}
              </span>
            </div>
            <h2>{plan.title}</h2>
            <p className="question-statement">{plan.summary}</p>
            <Link className="button-link" href={`/plans/${plan.id}`}>Abrir plano</Link>
            <ol className="options-list">
              {plan.subjects.map((subject) => (
                <li key={subject.id}>
                  <strong>{subject.name}</strong> - {subject.reason}
                  {subject.dependencyNotes && <span className="muted-line">{subject.dependencyNotes}</span>}
                </li>
              ))}
            </ol>
          </article>
        ))}
      </div>
    </main>
  );
}
