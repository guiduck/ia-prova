import path from "node:path";
import { AdminShell } from "@/app/_components/AdminShell";
import { EmptyState } from "@/app/_components/EmptyState";
import { ImportJobCreatePanel } from "@/app/(private)/admin/import-jobs/_components/import-job-create-panel";
import { ImportJobsTable } from "@/app/(private)/admin/import-jobs/_components/import-jobs-table";
import { ImportJobsAutoRefresh } from "@/app/(private)/admin/import-jobs/import-jobs-auto-refresh";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function ImportJobsPage() {
  const defaultInputPath = path.join(process.cwd(), "data", "questions-json");
  const jobs = await prisma.questionImportJob.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
    include: {
      files: {
        orderBy: { createdAt: "desc" },
        take: 3
      }
    }
  });
  const hasActiveJob = jobs.some((job) => job.status === "pending" || job.status === "running");
  const hasJobs = jobs.length > 0;

  return (
    <AdminShell active="imports">
      <ImportJobsAutoRefresh enabled={hasActiveJob} />
      <span className="status">Pipeline de importacao</span>
      <h1 className="page-title">Importacoes</h1>
      <p className="lead">
        Inicie imports dos JSONs extraidos e acompanhe arquivos detectados, contadores finais e execucoes interrompidas.
      </p>
      <ImportJobCreatePanel defaultInputPath={defaultInputPath} />

      {!hasJobs && (
        <EmptyState title="Nenhuma importacao registrada" body="Crie um job pela API ou pelo worker para preencher esta lista." />
      )}
      {hasJobs && <ImportJobsTable jobs={jobs} />}
    </AdminShell>
  );
}
