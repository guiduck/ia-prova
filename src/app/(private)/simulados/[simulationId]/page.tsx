import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState } from "@/app/_components/EmptyState";
import { QuestionCard } from "@/app/(private)/admin/questions/_components/question-card";
import { startSimulationAttemptAction } from "@/app/(private)/simulados/[simulationId]/actions";
import { requireCurrentUserId } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

type SimulationDetailPageProps = {
  params: Promise<{ simulationId: string }>;
};

export default async function SimulationDetailPage({ params }: SimulationDetailPageProps) {
  const [{ simulationId }, userId] = await Promise.all([params, requireCurrentUserId()]);
  const simulation = await prisma.simulation.findFirst({
    where: { id: simulationId, userId },
    include: {
      attempts: { orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: 10 },
      questions: {
        orderBy: { position: "asc" },
        include: {
          question: { include: { assetAssociations: { include: { asset: true } } } }
        }
      }
    }
  });

  if (!simulation) {
    notFound();
  }

  const activeAttempt = simulation.attempts.find((attempt) => attempt.status === "in_progress");
  const latestCompleted = simulation.attempts.find((attempt) => attempt.status === "completed");

  return (
    <main className="content">
      <div className="public-actions" style={{ marginBottom: 16 }}>
        <Link className="button-link" href="/simulados">Voltar para simulados</Link>
        <Link className="button-link" href="/plans">Ver planos</Link>
      </div>
      <span className="status">Simulado</span>
      <h1 className="page-title">{simulation.title}</h1>
      <p className="lead">Conjunto fixo de questoes para validar ordem, tempo e tentativa.</p>

      <section className="question-card">
        <div className="question-card-header">
          <span className="badge badge-warn">{simulation.durationMinutes} min</span>
          <span>{simulation.questions.length}/{simulation.quantity} questoes</span>
        </div>
        <dl className="metadata-grid">
          <div><dt>Status</dt><dd>{simulation.status}</dd></div>
          <div><dt>Fonte</dt><dd>{simulation.generationSource}</dd></div>
          <div><dt>Tentativas</dt><dd>{simulation.attempts.length}</dd></div>
          <div><dt>Ultima nota</dt><dd>{latestCompleted?.score ?? "-"}</dd></div>
        </dl>
        <div className="public-actions" style={{ marginTop: 14 }}>
          {activeAttempt ? (
            <Link className="button-link" href={`/simulados/${simulation.id}/attempts/${activeAttempt.id}`}>Retomar tentativa</Link>
          ) : (
            <form action={startSimulationAttemptAction.bind(null, simulation.id)}>
              <button className="button-link" type="submit">Iniciar tentativa</button>
            </form>
          )}
        </div>
      </section>

      <section className="question-card">
        <h2>Tentativas recentes</h2>
        {simulation.attempts.length === 0 && <p className="muted-line">Nenhuma tentativa iniciada.</p>}
        {simulation.attempts.length > 0 && (
          <ol className="options-list">
            {simulation.attempts.map((attempt) => (
              <li key={attempt.id}>
                <strong>{attempt.status}</strong> - {attempt.score ?? 0}% ({attempt.correctCount}/{attempt.totalQuestions})
                <div className="public-actions" style={{ marginTop: 8 }}>
                  <Link className="button-link" href={`/simulados/${simulation.id}/attempts/${attempt.id}`}>Abrir tentativa</Link>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="question-card">
        <h2>Questoes do simulado</h2>
        {simulation.questions.length === 0 && <EmptyState title="Nenhuma questao vinculada" body="Este simulado ainda precisa de questoes existentes ou geradas." />}
        {simulation.questions.map((linkedQuestion) => (
          <div key={linkedQuestion.id} className="simulation-question-block">
            <strong>Questao {linkedQuestion.position}</strong>
            {linkedQuestion.reason && <p>{linkedQuestion.reason}</p>}
            {linkedQuestion.question ? <QuestionCard question={linkedQuestion.question} showAnswer={false} /> : <p>Questao ainda nao persistida.</p>}
          </div>
        ))}
      </section>
    </main>
  );
}