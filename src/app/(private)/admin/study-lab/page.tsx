import type { ReactNode } from "react";
import Link from "next/link";
import { AdminShell } from "@/app/_components/AdminShell";
import { EmptyState } from "@/app/_components/EmptyState";
import { prisma } from "@/lib/prisma";
import { runNotebookLab, runPlanLab, runPlanSubjectNotebooksLab, runSimulationLab } from "@/app/(private)/admin/study-lab/actions";
import { resolveStudyProviderDiagnostics } from "@/study/provider-mode";

export const dynamic = "force-dynamic";

export default async function StudyLabPage() {
  const [plans, notebooks, simulations, logs] = await Promise.all([
    prisma.studyPlan.findMany({ orderBy: { createdAt: "desc" }, take: 5, include: { subjects: { orderBy: { orderIndex: "asc" } } } }),
    prisma.studyNotebook.findMany({ orderBy: { createdAt: "desc" }, take: 5, include: { sections: { orderBy: { orderIndex: "asc" } } } }),
    prisma.simulation.findMany({ orderBy: { createdAt: "desc" }, take: 5, include: { questions: { orderBy: { position: "asc" } } } }),
    prisma.aiGenerationLog.findMany({
      where: { purpose: { in: ["study_plan_generation", "study_notebook_generation", "simulation_generation"] } },
      orderBy: { createdAt: "desc" },
      take: 8
    })
  ]);

  const latestLog = logs[0];
  const providerDiagnostics = resolveStudyProviderDiagnostics({ lastStatus: latestLog?.status, lastError: latestLog?.error });

  return (
    <AdminShell active="study">
      <span className="status">Study Lab</span>
      <h1 className="page-title">Planos, cadernos e simulados com IA</h1>
      <p className="lead">
        Valide a orquestracao de estudo antes da UX final do aluno. Os botoes abaixo usam provider mockado,
        persistem dados reais e registram logs de IA para testar a estrutura sem depender de chave externa.
      </p>

      <section className="panel import-create-panel">
        <div className="panel-header"><h2>Provider</h2></div>
        <dl className="metadata-grid">
          <div><dt>Modo</dt><dd>{providerDiagnostics.mode}</dd></div>
          <div><dt>Provider</dt><dd>{providerDiagnostics.provider}</dd></div>
          <div><dt>Modelo</dt><dd>{providerDiagnostics.model}</dd></div>
          <div><dt>Segredo servidor</dt><dd>{providerDiagnostics.hasServerSecret ? "configurado" : "ausente"}</dd></div>
          <div><dt>Ultimo status</dt><dd>{providerDiagnostics.lastStatus ?? "-"}</dd></div>
          <div><dt>Ultimo erro</dt><dd>{providerDiagnostics.lastError ?? "-"}</dd></div>
        </dl>
      </section>

      <section className="grid import-create-panel">
        <LabCard title="Gerar plano" action={runPlanLab} primary="Gerar plano mockado">
          <label>
            Concurso
            <input name="contest" defaultValue="INSS" />
          </label>
          <label>
            Banca
            <input name="banca" defaultValue="Cebraspe" />
          </label>
          <label className="field-wide">
            Prompt
            <input name="prompt" defaultValue="Quero uma ordem didatica para aprender do zero." />
          </label>
        </LabCard>

        <LabCard title="Gerar caderno" action={runNotebookLab} primary="Gerar caderno mockado">
          <label>
            Topico
            <input name="topic" defaultValue="Principios constitucionais" />
          </label>
          <label className="field-wide">
            Prompt
            <input name="prompt" defaultValue="Explique primeiro, depois selecione questoes." />
          </label>
        </LabCard>


        <LabCard title="Gerar cadernos do plano" action={runPlanSubjectNotebooksLab} primary="Gerar cadernos por materia">
          <p className="muted-line">
            Usa o plano mais recente e cria um caderno para cada materia na ordem didatica, sem cobrar materias futuras.
          </p>
        </LabCard>
        <LabCard title="Gerar simulado" action={runSimulationLab} primary="Gerar simulado mockado">
          <label>
            Concurso
            <input name="contest" defaultValue="INSS" />
          </label>
          <label>
            Banca
            <input name="banca" defaultValue="Cebraspe" />
          </label>
          <label className="field-wide">
            Prompt
            <input name="prompt" defaultValue="Simulado curto para validar fluxo." />
          </label>
        </LabCard>
      </section>

      <section className="panel import-create-panel">
        <div className="panel-header">
          <h2>Planos recentes</h2>
        </div>
        {plans.length === 0 && <EmptyState title="Nenhum plano gerado" body="Use o lab de plano para criar o primeiro artefato." />}
        {plans.length > 0 && (
          <table className="data-table">
            <thead>
              <tr>
                <th>Titulo</th>
                <th>Materias em ordem</th>
                <th>Status</th><th>Acao</th></tr>
            </thead>
            <tbody>
              {plans.map((plan) => (
                <tr key={plan.id}>
                  <td>{plan.title}</td>
                  <td>{plan.subjects.map((subject) => `${subject.orderIndex}. ${subject.name}`).join(" | ")}</td>
                  <td>{plan.status}</td><td><Link className="button-link" href={`/plans/${plan.id}`}>Abrir</Link></td></tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="panel import-create-panel">
        <div className="panel-header">
          <h2>Cadernos recentes</h2>
        </div>
        {notebooks.length === 0 && <EmptyState title="Nenhum caderno gerado" body="Use o lab de caderno para criar uma trilha com teoria e questoes." />}
        {notebooks.length > 0 && (
          <table className="data-table">
            <thead>
              <tr>
                <th>Titulo</th>
                <th>Secoes</th>
                <th>Fonte</th><th>Acao</th></tr>
            </thead>
            <tbody>
              {notebooks.map((notebook) => (
                <tr key={notebook.id}>
                  <td>{notebook.title}</td>
                  <td>{notebook.sections.map((section) => `${section.orderIndex}. ${section.title}`).join(" | ")}</td>
                  <td>{notebook.generationSource}</td><td><Link className="button-link" href={`/cadernos/${notebook.id}`}>Abrir</Link></td></tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="panel import-create-panel">
        <div className="panel-header">
          <h2>Simulados recentes</h2>
        </div>
        {simulations.length === 0 && <EmptyState title="Nenhum simulado gerado" body="Use o lab de simulado para criar uma prova mockada persistida." />}
        {simulations.length > 0 && (
          <table className="data-table">
            <thead>
              <tr>
                <th>Titulo</th>
                <th>Questoes</th>
                <th>Tempo</th><th>Acao</th></tr>
            </thead>
            <tbody>
              {simulations.map((simulation) => (
                <tr key={simulation.id}>
                  <td>{simulation.title}</td>
                  <td>{simulation.questions.length}/{simulation.quantity}</td>
                  <td>{simulation.durationMinutes} min</td><td><Link className="button-link" href={`/simulados/${simulation.id}`}>Abrir</Link></td></tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="panel">
        <div className="panel-header">
          <h2>Logs recentes de orquestracao</h2>
        </div>
        {logs.length === 0 && <EmptyState title="Nenhum log de estudo" body="As geracoes mockadas aparecerao aqui." />}
        {logs.length > 0 && (
          <table className="data-table">
            <thead>
              <tr>
                <th>Proposito</th>
                <th>Status</th>
                <th>Modelo</th>
                <th>Erro</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id}>
                  <td>{log.purpose}</td>
                  <td>{log.status}</td>
                  <td>{log.model}</td>
                  <td>{log.error || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </AdminShell>
  );
}

function LabCard({
  title,
  action,
  primary,
  children
}: {
  title: string;
  action: (formData: FormData) => Promise<void>;
  primary: string;
  children: ReactNode;
}) {
  return (
    <form action={action} className="card import-form" style={{ gridTemplateColumns: "1fr" }}>
      <h2>{title}</h2>
      {children}
      <button className="button-small" type="submit">
        {primary}
      </button>
    </form>
  );
}