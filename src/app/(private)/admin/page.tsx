import { AdminShell } from "@/app/_components/AdminShell";
import { StatusBadge, type StatusBadgeTone } from "@/app/_components/StatusBadge";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const [jobCount, questionCount, assetCount, latestJobs] = await Promise.all([
    prisma.questionImportJob.count(),
    prisma.question.count(),
    prisma.questionAsset.count(),
    prisma.questionImportJob.findMany({
      orderBy: { createdAt: "desc" },
      take: 5
    })
  ]);

  return (
    <AdminShell active="overview">
      <span className="status">Admin bootstrap ativo</span>
      <h1 className="page-title">Laboratorio de questoes e RAG</h1>
      <p className="lead">
        Controle inicial para importar JSONs autorizados, conferir ativos de imagem e preparar o
        caminho para embeddings, recuperacao semantica e geracao assistida.
      </p>

      <div className="metrics-grid">
        <Metric label="Import jobs" value={jobCount} />
        <Metric label="Questoes" value={questionCount} />
        <Metric label="Assets" value={assetCount} />
      </div>

      <section className="panel">
        <div className="panel-header">
          <h2>Importacoes recentes</h2>
        </div>
        <table className="data-table">
          <thead>
            <tr>
              <th>Status</th>
              <th>Fonte</th>
              <th>Arquivos</th>
              <th>Questoes</th>
              <th>Imagens</th>
            </tr>
          </thead>
          <tbody>
            {latestJobs.map((job) => (
              <tr key={job.id}>
                <td>
                  <StatusBadge tone={getJobTone(job.status)}>{job.status}</StatusBadge>
                </td>
                <td>{job.sourceName}</td>
                <td>
                  {job.processedFiles}/{job.totalFiles}
                </td>
                <td>{job.insertedCount + job.updatedCount}</td>
                <td>{job.imageCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </AdminShell>
  );
}

function getJobTone(status: string): StatusBadgeTone {
  if (status === "completed") {
    return "good";
  }

  if (status === "failed") {
    return "warn";
  }

  return "neutral";
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <article className="metric-card">
      <span>{label}</span>
      <strong>{value.toLocaleString("pt-BR")}</strong>
    </article>
  );
}
