import { StatusBadge, type StatusBadgeTone } from "@/app/_components/StatusBadge";
import { RichText } from "@/app/_components/RichText";
import type { QuestionListItem } from "@/app/(private)/admin/questions/types";
import { formatJsonOption } from "@/utils/formatters";

type QuestionCardProps = {
  question: QuestionListItem;
  showAnswer?: boolean;
};

export function QuestionCard({ question, showAnswer = true }: QuestionCardProps) {
  const hasAssets = question.assetAssociations.length > 0;

  return (
    <article className="question-card">
      <div className="question-card-header">
        <StatusBadge tone={getQuestionTone(question.availabilityStatus)}>{question.availabilityStatus}</StatusBadge>
        <span>{getQuestionLabel(question)}</span>
      </div>
      <dl className="metadata-grid">
        <MetadataItem label="Materia" value={question.materiaAssunto || "Nao informada"} />
        <MetadataItem label="Cargo" value={question.cargo || "Nao informado"} />
        <MetadataItem label="Ano" value={question.ano ? String(question.ano) : "Nao informado"} />
        <MetadataItem label="Concurso" value={question.concurso || "Nao informado"} />
        <MetadataItem label="Banca" value={question.banca || "Nao informada"} />
      </dl>
      <div className="question-statement">
        <RichText fallback={question.statement} html={question.statementHtml} />
      </div>
      <QuestionOptions value={question.options} />
      {showAnswer && <AnswerBlock value={question.answer} />}
      {hasAssets && (
        <div className="image-grid">
          {question.assetAssociations.map((association) => (
            <a href={`/api/question-assets/${association.assetId}`} key={association.id}>
              <img src={`/api/question-assets/${association.assetId}`} alt="Imagem associada a questao" />
              <span>{association.status}</span>
            </a>
          ))}
        </div>
      )}
    </article>
  );
}

function MetadataItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function QuestionOptions({ value }: { value: unknown }) {
  if (!Array.isArray(value) || value.length === 0) {
    return null;
  }

  return (
    <ol className="question-options-list">
      {value.map((option, index) => {
        const label = optionLabel(option) || String.fromCharCode(65 + index);

        return (
          <li className="question-option" key={index}>
            <strong className="option-label">{label})</strong>
            <div className="question-option-content">
              <RichText fallback={optionFallback(option)} html={optionHtml(option)} />
            </div>
          </li>
        );
      })}
    </ol>
  );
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

  return formatJsonOption(option);
}

function AnswerBlock({ value }: { value: unknown }) {
  if (value == null) {
    return null;
  }

  return (
    <p className="answer-line">
      <strong>Resposta:</strong> {formatJsonOption(value)}
    </p>
  );
}

function getQuestionTone(status: string): StatusBadgeTone {
  if (status === "approved") {
    return "good";
  }

  if (status === "blocked") {
    return "warn";
  }

  return "neutral";
}

function getQuestionLabel(question: QuestionListItem) {
  const number = question.sourceNumber || question.localNumber;

  if (number) {
    return `Questao ${number}`;
  }

  return "Questao importada";
}
