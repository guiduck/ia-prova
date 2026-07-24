import { AdminShell } from "@/app/_components/AdminShell";
import { EmptyState } from "@/app/_components/EmptyState";
import { RichText } from "@/app/_components/RichText";
import { StatusBadge } from "@/app/_components/StatusBadge";
import { approveQuestion, blockQuestion } from "@/app/(private)/admin/review/actions";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function ReviewPage() {
  const questions = await prisma.question.findMany({
    where: { availabilityStatus: "needs_review" },
    orderBy: { updatedAt: "desc" },
    take: 50,
    include: {
      assetAssociations: {
        include: {
          asset: true
        }
      }
    }
  });
  const hasQuestions = questions.length > 0;

  return (
    <AdminShell active="review">
      <span className="status">Fila de excecoes</span>
      <h1 className="page-title">Revisao</h1>
      <p className="lead">
        Apenas questoes com problema real entram aqui. Imports limpos permanecem aprovados para evitar
        revisao manual inviavel em escala.
      </p>

      {!hasQuestions && <EmptyState title="Fila vazia" body="Nao ha questoes marcadas como needs_review neste momento." />}
      {hasQuestions && (
        <div className="review-list">
          {questions.map((question) => (
            <article className="review-item" key={question.id}>
              <div className="review-main">
                <StatusBadge tone="warn">{question.availabilityStatus}</StatusBadge>
                <div className="question-statement">
                  <RichText fallback={question.statement} html={question.statementHtml} />
                </div>
                <p className="muted-line">
                  {question.banca || "Banca nao informada"} {question.ano ? ` / ${question.ano}` : ""}{" "}
                  {question.materiaAssunto ? ` / ${question.materiaAssunto}` : ""}
                </p>
                {Array.isArray(question.parseWarnings) && question.parseWarnings.length > 0 && (
                  <p className="warning-text">Warnings: {question.parseWarnings.join(", ")}</p>
                )}
                <QuestionOptions value={question.options} />
                <AnswerBlock value={question.answer} />
                <div className="asset-strip">
                  {question.assetAssociations.map((association) => (
                    <a href={`/api/question-assets/${association.assetId}`} key={association.id}>
                      <img src={`/api/question-assets/${association.assetId}`} alt="Imagem associada a questao" />
                      <span>Imagem {association.status} ({association.asset.byteSize} bytes)</span>
                    </a>
                  ))}
                </div>
              </div>
              <div className="actions">
                <form action={approveQuestion}>
                  <input type="hidden" name="questionId" value={question.id} />
                  <button className="button-small" type="submit">
                    Aprovar
                  </button>
                </form>
                <form action={blockQuestion}>
                  <input type="hidden" name="questionId" value={question.id} />
                  <button className="button-small button-warn" type="submit">
                    Bloquear
                  </button>
                </form>
              </div>
            </article>
          ))}
        </div>
      )}
    </AdminShell>
  );
}

function QuestionOptions({ value }: { value: unknown }) {
  if (!Array.isArray(value) || value.length === 0) return null;

  return (
    <ol className="options-list">
      {value.map((option, index) => {
        const label = optionLabel(option);

        return (
          <li key={index}>
            {label && <strong className="option-label">{label})</strong>}
            <RichText fallback={optionFallback(option)} html={optionHtml(option)} />
          </li>
        );
      })}
    </ol>
  );
}

function AnswerBlock({ value }: { value: unknown }) {
  if (value == null) return null;

  return (
    <p className="answer-line">
      <strong>Resposta:</strong> {formatOption(value)}
    </p>
  );
}

function formatOption(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map(formatOption).filter(Boolean).join(", ");
  if (typeof value === "object" && "text" in value && typeof value.text === "string") {
    return value.text;
  }
  return JSON.stringify(value);
}

function optionHtml(option: unknown) {
  if (option && typeof option === "object" && "html" in option && typeof option.html === "string") {
    return option.html;
  }

  return null;
}

function optionLabel(option: unknown) {
  if (option && typeof option === "object" && "label" in option && typeof option.label === "string") {
    return option.label;
  }

  return "";
}

function optionFallback(option: unknown) {
  if (option && typeof option === "object" && "text" in option && typeof option.text === "string") {
    return option.text;
  }

  return formatOption(option);
}
