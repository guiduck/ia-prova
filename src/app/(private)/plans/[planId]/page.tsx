import Link from "next/link";
import { notFound } from "next/navigation";
import { GenerationErrorNotice } from "@/app/_components/GenerationErrorNotice";
import { generateMissingNotebooksForPlan, generateNotebookForPlanSubject, toggleScheduleItemStudied } from "@/app/(private)/plans/[planId]/actions";
import { requireCurrentUserId } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

type PlanDetailPageProps = {
  params: Promise<{ planId: string }>;
  searchParams?: Promise<{ generated?: string; skipped?: string; failed?: string; notebookStatus?: string; generationError?: string; aiLogId?: string }>;
};

export default async function PlanDetailPage({ params, searchParams }: PlanDetailPageProps) {
  const [{ planId }, resolvedSearchParams, userId] = await Promise.all([
    params,
    searchParams ?? Promise.resolve<{ generated?: string; skipped?: string; failed?: string; notebookStatus?: string; generationError?: string; aiLogId?: string }>({}),
    requireCurrentUserId()
  ]);
  const plan = await prisma.studyPlan.findFirst({
    where: { id: planId, userId },
    include: {
      generationLog: true,
      subjects: { orderBy: { orderIndex: "asc" }, include: { notebooks: { orderBy: { createdAt: "desc" }, take: 1 } } },
      scheduleItems: { orderBy: [{ scheduledFor: "asc" }, { weekday: "asc" }, { createdAt: "asc" }] }
    }
  });

  if (!plan) {
    notFound();
  }

  const subjectGroups = groupPlanSubjects(plan.subjects);
  const agendaDays = groupAgendaDays(plan.scheduleItems);
  const availability = readRecord(plan.availability);
  const assumptions = readStringArray(plan.assumptions);
  const hoursPerDay = typeof availability.hoursPerDay === "number" ? availability.hoursPerDay : undefined;
  const targetLabel = plan.generationLog?.provider === "mock" ? "Meta mock" : "Meta IA";

  return (
    <main className="content plan-detail-page">
      <div className="plan-detail-toolbar">
        <Link className="button-link" href="/plans">Voltar aos planos</Link>
        <Link className="button-link" href="/cadernos">Cadernos</Link>
        <Link className="button-link" href="/simulados">Simulados</Link>
      </div>

      <header className="plan-detail-header">
        <div>
          <span className="status">Plano de Estudos</span>
          <h1 className="page-title">{plan.title}</h1>
          <p className="lead">{plan.summary}</p>
        </div>
        <form action={generateMissingNotebooksForPlan.bind(null, plan.id)}>
          <button className="button-small" type="submit">Gerar cadernos pendentes</button>
        </form>
      </header>

      <GenerationErrorNotice code={resolvedSearchParams.generationError} aiLogId={resolvedSearchParams.aiLogId} />
      <GenerationResult params={resolvedSearchParams} />
      <p className="target-source-notice">
        {plan.generationLog?.provider === "mock"
          ? "As metas deste plano sao mockadas."
          : "As metas foram sugeridas pelo modelo e ainda nao representam nota de corte verificada por deep search."}
      </p>

      <dl className="plan-overview-grid">
        <div><dt>Ritmo</dt><dd>{hoursPerDay ? `${hoursPerDay}h/dia` : "Flexivel"}</dd></div>
        <div><dt>Data alvo</dt><dd>{plan.deadline ? formatDate(plan.deadline) : "8 semanas"}</dd></div>
        <div><dt>Materias</dt><dd>{subjectGroups.length}</dd></div>
        <div><dt>Blocos</dt><dd>{plan.scheduleItems.length}</dd></div>
      </dl>

      <section className="study-agenda-panel">
        <div className="plan-section-heading">
          <div>
            <span className="plan-section-icon" aria-hidden="true">[]</span>
            <div>
              <h2>Agenda de Estudos</h2>
              <p>Cronograma completo ate a data alvo, na ordem em que deve ser estudado.</p>
            </div>
          </div>
        </div>
        {agendaDays.length === 0 && <p className="muted-line">Nenhum bloco de agenda gerado.</p>}
        {agendaDays.length > 0 && (
          <div className="agenda-scroll">
            {agendaDays.map((day) => (
              <section className="agenda-day" key={day.key}>
                <h3>{day.label}</h3>
                <div className="agenda-block-list">
                  {day.items.map((item) => {
                    const metadata = parseScheduleMetadata(item.notes);
                    const segmentTitle = formatSegmentTitle(item.title);
                    const isCompleted = item.status === "completed";
                    return (
                      <article className={`agenda-block${isCompleted ? " is-completed" : ""}`} key={item.id}>
                        <form action={toggleScheduleItemStudied.bind(null, plan.id, item.id)}>
                          <button className="agenda-check-button" type="submit" aria-pressed={isCompleted}>
                            {isCompleted ? "Estudado" : "Marcar"}
                          </button>
                        </form>
                        <div>
                          <strong>{segmentTitle.subject}</strong>
                          <span>{metadata.subtopic ?? segmentTitle.subtopic ?? item.title}</span>
                        </div>
                        <small>{item.durationMinutes} min</small>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </section>

      {assumptions.some((item) => item.includes("limitado pela disponibilidade")) && (
        <p className="capacity-warning"><strong>Atencao:</strong> {assumptions.find((item) => item.includes("limitado pela disponibilidade"))}</p>
      )}

      <section className="study-trail-section">
        <div className="study-trail-heading">
          <h2>Trilha de materias</h2>
          <span>{subjectGroups.length} materias</span>
        </div>
        <div className="study-trail-list">
          {subjectGroups.map((group, groupIndex) => (
            <details className="study-trail-item" key={group.subject} open={groupIndex === 0}>
              <summary>
                <span className="trail-number">#{groupIndex + 1}</span>
                <div className="trail-summary-copy">
                  <div>
                    <strong>{group.subject}</strong>
                    <span className={group.priority >= 90 ? "badge badge-warn" : "badge badge-neutral"}>{group.priority >= 90 ? "alta" : "media"}</span>
                  </div>
                  <p>{group.reason}</p>
                  <div className="trail-progress"><span style={{ width: `${group.progress}%` }} /></div>
                </div>
                <span className="trail-target">{targetLabel} {group.targetScore}%</span>
              </summary>
              <div className="trail-topics">
                <div className="trail-topic-header">
                  <span>Subtopicos: {group.segments.length}</span>
                  <span>Tempo estimado: {group.estimatedMinutes} min</span>
                </div>
                {group.segments.map((segment) => (
                  <article className="trail-topic" key={segment.id}>
                    <div>
                      <strong>{segment.subtopic}</strong>
                      <p>{segment.reason}</p>
                      <span className="muted-line">Prioridade {segment.priority} - {targetLabel} {segment.targetScore ?? "-"}% - {segment.estimatedMinutes ?? "-"} min</span>
                      {segment.dependencyNotes && <span className="muted-line">{segment.dependencyNotes}</span>}
                    </div>
                    <div className="trail-topic-action">
                      {segment.notebooks[0] && <Link className="button-link" href={`/cadernos/${segment.notebooks[0].id}`}>Abrir caderno</Link>}
                      {!segment.notebooks[0] && (
                        <form action={generateNotebookForPlanSubject.bind(null, plan.id, segment.id)}>
                          <button className="button-link" type="submit">Gerar caderno</button>
                        </form>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </details>
          ))}
        </div>
      </section>

      {assumptions.length > 0 && (
        <details className="plan-assumptions">
          <summary>Premissas usadas na geracao</summary>
          <ul>{assumptions.map((assumption, index) => <li key={index}>{assumption}</li>)}</ul>
        </details>
      )}
    </main>
  );
}

function groupPlanSubjects(subjects: Array<any>) {
  const groups = new Map<string, { subject: string; segments: Array<any>; priority: number; targetScore: number; reason: string; estimatedMinutes: number; progress: number }>();

  for (const segment of subjects) {
    const parsed = formatSegmentTitle(segment.name);
    const existing = groups.get(parsed.subject);
    const enriched = { ...segment, subtopic: parsed.subtopic ?? segment.name };

    if (existing) {
      existing.segments.push(enriched);
      existing.priority = Math.max(existing.priority, segment.priority);
      existing.targetScore = Math.max(existing.targetScore, segment.targetScore ?? 0);
      existing.estimatedMinutes += segment.estimatedMinutes ?? 0;
      continue;
    }

    groups.set(parsed.subject, {
      subject: parsed.subject,
      segments: [enriched],
      priority: segment.priority,
      targetScore: segment.targetScore ?? 0,
      reason: segment.reason,
      estimatedMinutes: segment.estimatedMinutes ?? 0,
      progress: segment.status === "completed" ? 100 : 0
    });
  }

  return [...groups.values()];
}

function groupAgendaDays(items: Array<any>) {
  const groups = new Map<string, { key: string; label: string; items: Array<any> }>();

  for (const item of items) {
    const key = item.scheduledFor ? item.scheduledFor.toISOString().slice(0, 10) : `weekday-${item.weekday ?? "none"}`;
    const label = item.scheduledFor
      ? new Intl.DateTimeFormat("pt-BR", { weekday: "short", day: "2-digit", month: "short" }).format(item.scheduledFor)
      : `Dia da semana ${item.weekday ?? "-"}`;
    const group: { key: string; label: string; items: Array<any> } = groups.get(key) ?? { key, label, items: [] };
    group.items.push(item);
    groups.set(key, group);
  }

  return [...groups.values()];
}

function formatSegmentTitle(value: string) {
  const [subject, ...rest] = value.split("::").map((part) => part.trim());
  return { subject, subtopic: rest.join(" :: ") || undefined };
}

function parseScheduleMetadata(value: string | null) {
  if (!value) return {} as Record<string, unknown>;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" ? parsed as { subtopic?: string; description?: string } : { description: value };
  } catch {
    return { description: value };
  }
}

function readRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function readStringArray(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function formatDate(value: Date) {
  return new Intl.DateTimeFormat("pt-BR").format(value);
}

function GenerationResult({ params }: { params: { generated?: string; skipped?: string; failed?: string; notebookStatus?: string; generationError?: string; aiLogId?: string } }) {
  if (params.notebookStatus) {
    return <p className="answer-line"><strong>Caderno:</strong> {params.notebookStatus}</p>;
  }

  if (params.generated || params.skipped || params.failed) {
    return <p className="answer-line"><strong>Geracao:</strong> criados {params.generated ?? "0"}, existentes {params.skipped ?? "0"}, falhas {params.failed ?? "0"}.</p>;
  }

  return null;
}