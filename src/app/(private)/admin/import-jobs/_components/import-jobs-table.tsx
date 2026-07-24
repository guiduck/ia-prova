import { ImportJobRow } from "@/app/(private)/admin/import-jobs/_components/import-job-row";
import type { ImportJobListItem } from "@/app/(private)/admin/import-jobs/types";

type ImportJobsTableProps = {
  jobs: ImportJobListItem[];
};

export function ImportJobsTable({ jobs }: ImportJobsTableProps) {
  return (
    <section className="panel">
      <div className="panel-header">
        <h2>Historico local</h2>
        <p>
          Jobs com 0 questoes normalmente indicam reprocessamento idempotente. Retomar dispara o worker em background
          para continuar o mesmo job.
        </p>
        <p>A pagina atualiza automaticamente enquanto houver job pendente ou em execucao.</p>
      </div>
      <table className="data-table">
        <thead>
          <tr>
            <th>Status</th>
            <th>Entrada</th>
            <th>Criado</th>
            <th>Progresso</th>
            <th>Questoes</th>
            <th>Revisao</th>
            <th>Imagens</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {jobs.map((job) => (
            <ImportJobRow job={job} key={job.id} />
          ))}
        </tbody>
      </table>
    </section>
  );
}
