import type { Question } from "@prisma/client";
import { AdminShell } from "@/app/_components/AdminShell";
import { EmptyState } from "@/app/_components/EmptyState";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

type RagQuestion = Pick<
  Question,
  | "id"
  | "statement"
  | "banca"
  | "cargo"
  | "concurso"
  | "orgao"
  | "areaEspecialidade"
  | "materiaAssunto"
  | "ano"
  | "sourceName"
  | "sourceQuestionId"
  | "sourceUrl"
  | "pageNumber"
>;

export default async function RagLabPage() {
  const retrievals = await prisma.ragRetrieval.findMany({
    orderBy: { createdAt: "desc" },
    take: 12,
    include: {
      corpusSnapshot: true,
      aiLogs: { orderBy: { createdAt: "desc" }, take: 4 }
    }
  });
  const questionIds = [...new Set(retrievals.flatMap((retrieval) => retrieval.selectedQuestionIds))];
  const [questions, logs] = await Promise.all([
    questionIds.length > 0
      ? prisma.question.findMany({
          where: { id: { in: questionIds } },
          select: {
            id: true,
            statement: true,
            banca: true,
            cargo: true,
            concurso: true,
            orgao: true,
            areaEspecialidade: true,
            materiaAssunto: true,
            ano: true,
            sourceName: true,
            sourceQuestionId: true,
            sourceUrl: true,
            pageNumber: true
          }
        })
      : Promise.resolve([]),
    prisma.aiGenerationLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 10
    })
  ]);
  const questionById = new Map(questions.map((question) => [question.id, question]));
  const hasRetrievals = retrievals.length > 0;
  const hasLogs = logs.length > 0;

  return (
    <AdminShell active="rag">
      <span className="status">RAG Lab</span>
      <h1 className="page-title">Busca semantica e IA</h1>
      <p className="lead">
        Audite quais questoes foram recuperadas antes de gerar planos, cadernos e simulados. A regra atual do lab e tratar
        materia e banca como filtros fortes, concurso como refinamento e cargo como pista diagnostica.
      </p>

      <section className="panel import-create-panel">
        <div className="panel-header">
          <h2>Como ler estes logs</h2>
          <p>
            Abra uma recuperacao recente e confira filtros, assinatura do corpus e questoes selecionadas. Se as questoes
            nao fizerem sentido, a geracao tambem nao deve ser aprovada.
          </p>
        </div>
      </section>

      {!hasRetrievals && <EmptyState title="Nenhuma recuperacao registrada" body="Gere um caderno ou simulado para preencher o historico de contexto RAG." />}
      {hasRetrievals && (
        <section className="rag-retrieval-list">
          {retrievals.map((retrieval) => {
            const filters = readFilters(retrieval.retrievalSettings);
            const selectedQuestions = retrieval.selectedQuestionIds.flatMap((id) => {
              const question = questionById.get(id);
              return question ? [question] : [];
            });
            const missingQuestions = retrieval.selectedQuestionIds.length - selectedQuestions.length;

            return (
              <details className="panel rag-retrieval-card" key={retrieval.id} open={retrievals[0]?.id === retrieval.id}>
                <summary>
                  <div>
                    <span className="status">{retrieval.useCase}</span>
                    <h2>{retrieval.normalizedQuery || "sem query normalizada"}</h2>
                    <p>
                      {formatDate(retrieval.createdAt)} - {selectedQuestions.length} de {retrieval.selectedQuestionIds.length} questoes carregadas
                    </p>
                  </div>
                  <span className="rag-signature">{retrieval.corpusSignature.slice(0, 12)}</span>
                </summary>

                <div className="rag-meta-grid">
                  <Metadata label="Materia" value={filters.materia} />
                  <Metadata label="Topico" value={filters.topic} />
                  <Metadata label="Banca" value={filters.banca} />
                  <Metadata label="Concurso" value={filters.concurso} />
                  <Metadata label="Cargo" value={filters.cargo} />
                  <Metadata label="Quantidade pedida" value={String(retrieval.requestedQuantity ?? "-")} />
                  <Metadata label="Provider" value={retrieval.embeddingProvider} />
                  <Metadata label="Modelo" value={retrieval.embeddingModel} />
                </div>

                {retrieval.aiLogs.length > 0 && (
                  <div className="rag-linked-logs">
                    <h3>Geracoes ligadas</h3>
                    <div className="rag-log-list">
                      {retrieval.aiLogs.map((log) => (
                        <span key={log.id}>{log.purpose} - {log.status} - {log.model}</span>
                      ))}
                    </div>
                  </div>
                )}

                {missingQuestions > 0 && <p className="capacity-warning">{missingQuestions} questao(oes) selecionada(s) nao foram encontradas ou nao estao mais disponiveis.</p>}
                {selectedQuestions.length === 0 && <p className="muted-line">Nenhuma questao carregada para esta recuperacao.</p>}
                {selectedQuestions.length > 0 && (
                  <div className="rag-question-list">
                    {selectedQuestions.map((question, index) => (
                      <RagQuestionCard question={question} index={index} key={question.id} />
                    ))}
                  </div>
                )}
              </details>
            );
          })}
        </section>
      )}

      {!hasLogs && <EmptyState title="Nenhum log de IA" body="Chamadas de explicacao ou geracao aparecerao aqui." />}
      {hasLogs && (
        <section className="panel">
          <div className="panel-header">
            <h2>Logs de IA recentes</h2>
          </div>
          <table className="data-table">
            <thead>
              <tr>
                <th>Proposito</th>
                <th>Status</th>
                <th>Modelo</th>
                <th>RAG</th>
                <th>Erro</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id}>
                  <td>{log.purpose}</td>
                  <td>{log.status}</td>
                  <td>{log.model}</td>
                  <td>{log.ragRetrievalId ? log.ragRetrievalId.slice(0, 8) : "-"}</td>
                  <td>{log.error || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </AdminShell>
  );
}

function RagQuestionCard({ question, index }: { question: RagQuestion; index: number }) {
  return (
    <article className="rag-question-card">
      <div className="rag-question-header">
        <span className="badge badge-neutral">#{index + 1}</span>
        <div>
          <strong>{question.materiaAssunto || "Materia nao informada"}</strong>
          <div className="rag-question-evidence">
            <QuestionPill label="Banca" value={question.banca} />
            <QuestionPill label="Concurso" value={question.concurso} />
            <QuestionPill label="Cargo" value={question.cargo} />
            <QuestionPill label="Orgao" value={question.orgao} />
            <QuestionPill label="Area" value={question.areaEspecialidade} />
            <QuestionPill label="Ano" value={question.ano ? String(question.ano) : undefined} />
          </div>
        </div>
      </div>
      <p>{compactText(question.statement, 520)}</p>
    </article>
  );
}

function QuestionPill({ label, value }: { label: string; value?: string | null }) {
  if (!value) {
    return null;
  }

  return (
    <span>
      {label}: <strong>{value}</strong>
    </span>
  );
}

function Metadata({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <span>{label}</span>
      <strong>{value || "-"}</strong>
    </div>
  );
}

function readFilters(value: unknown) {
  const settings = readRecord(value);
  const filters = readRecord(settings.filters);

  return {
    materia: readString(filters.materia),
    topic: readString(filters.topic),
    banca: readString(filters.banca),
    concurso: readString(filters.concurso),
    cargo: readString(filters.cargo)
  };
}

function readRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function readString(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function compactText(value: string, maxLength: number) {
  const normalized = value.replace(/\s+/g, " ").trim();
  return normalized.length > maxLength ? `${normalized.slice(0, maxLength)}...` : normalized;
}


function formatDate(value: Date) {
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(value);
}