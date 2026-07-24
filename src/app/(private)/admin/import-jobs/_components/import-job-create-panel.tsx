import { startImportJob } from "@/app/(private)/admin/import-jobs/actions";

type ImportJobCreatePanelProps = {
  defaultInputPath: string;
};

export function ImportJobCreatePanel({ defaultInputPath }: ImportJobCreatePanelProps) {
  return (
    <section className="panel import-create-panel">
      <div className="panel-header">
        <h2>Novo import</h2>
        <p>
          Fonte fixa: TecConcursos. Licenca: permitted. Um clique cria um job para a pasta inteira e o worker percorre
          todas as subpastas em modo bulk, salvando questoes e metadados em lote. Imagens/embeddings ficam para jobs
          separados.
        </p>
      </div>
      <form action={startImportJob} className="import-form">
        <label className="field-wide">
          Caminho dos JSONs
          <input name="inputPath" defaultValue={defaultInputPath} />
        </label>
        <label className="field-wide">
          Observacao
          <input name="notes" placeholder="Opcional" />
        </label>
        <label className="checkbox-field">
          <input name="force" type="checkbox" />
          Reprocessar arquivos ja importados
        </label>
        <button className="button-small" type="submit">
          Iniciar import
        </button>
      </form>
    </section>
  );
}
