import type { Prisma } from "@prisma/client";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState } from "@/app/_components/EmptyState";
import { RichText } from "@/app/_components/RichText";
import { QuestionAnswerFeedback } from "@/app/_components/QuestionAnswerFeedback";
import { submitNotebookAnswerAction } from "@/app/(private)/cadernos/[notebookId]/actions";
import { requireCurrentUserId } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { getOrCreateNotebookAttempt } from "@/study/notebook-player";
import { formatJsonOption } from "@/utils/formatters";

export const dynamic = "force-dynamic";

const notebookDetailInclude = {
  sections: {
    orderBy: { orderIndex: "asc" },
    include: {
      theoryBlock: true,
      questions: {
        orderBy: { orderIndex: "asc" },
        include: { question: true }
      }
    }
  }
} satisfies Prisma.StudyNotebookInclude;

type NotebookDetail = Prisma.StudyNotebookGetPayload<{ include: typeof notebookDetailInclude }>;
type NotebookSection = NotebookDetail["sections"][number];
type NotebookDetailPageProps = {
  params: Promise<{ notebookId: string }>;
  searchParams?: Promise<{ view?: string }>;
};

export default async function NotebookDetailPage({ params, searchParams }: NotebookDetailPageProps) {
  const [{ notebookId }, resolvedSearchParams, userId] = await Promise.all([
    params,
    searchParams ?? Promise.resolve<{ view?: string }>({}),
    requireCurrentUserId()
  ]);
  const activeView = resolvedSearchParams.view === "pratica" ? "pratica" : "teoria";
  const notebook = await prisma.studyNotebook.findFirst({
    where: { id: notebookId, userId },
    include: notebookDetailInclude
  });

  if (!notebook) {
    notFound();
  }

  const notebookRun = activeView === "pratica"
    ? await getOrCreateNotebookAttempt({ userId, notebookId })
    : null;

  return (
    <main className="content">
      <div className="public-actions" style={{ marginBottom: 16 }}>
        <Link className="button-link" href="/cadernos">Voltar para cadernos</Link>
        <Link className="button-link" href="/plans">Ver planos</Link>
      </div>
      <span className="status">Caderno</span>
      <h1 className="page-title">{notebook.title}</h1>
      <p className="lead">{notebook.summary}</p>

      <div className="public-actions" style={{ marginBottom: 16 }}>
        <Link className={activeView === "teoria" ? "button-link button-link-active" : "button-link"} href={`/cadernos/${notebook.id}?view=teoria`}>
          Teoria
        </Link>
        <Link className={activeView === "pratica" ? "button-link button-link-active" : "button-link"} href={`/cadernos/${notebook.id}?view=pratica`}>
          Pratica
        </Link>
      </div>

      <div className="notebook-layout">
        <aside className="folder-nav" aria-label="Estrutura do caderno">
          <h2>Pastas</h2>
          <ol>
            {notebook.sections.map((section) => (
              <li key={section.id}>
                <a href={`#secao-${section.id}`}>
                  <span>Materia {section.orderIndex}</span>
                  <strong>{section.title}</strong>
                  <small>{section.questions.length} questoes</small>
                </a>
              </li>
            ))}
          </ol>
        </aside>

        <div className="notebook-main">
          {activeView === "teoria" ? (
            <TheoryView notebookId={notebook.id} sections={notebook.sections} />
          ) : (
            <PracticeView notebookId={notebook.id} attempt={notebookRun?.attempt} questionLinks={notebookRun?.questionLinks ?? []} sections={notebook.sections} />
          )}
        </div>
      </div>
    </main>
  );
}

function TheoryView({ notebookId, sections }: { notebookId: string; sections: NotebookSection[] }) {
  if (sections.length === 0) {
    return <EmptyState title="Nenhuma secao encontrada" body="Este caderno ainda precisa de teoria e questoes organizadas." />;
  }

  return (
    <div className="notebook-sections">
      {sections.map((section) => {
        const examples = Array.isArray(section.theoryBlock?.examples) ? section.theoryBlock.examples : [];

        return (
          <section className="question-card" id={`secao-${section.id}`} key={section.id}>
            <div className="question-card-header">
              <span className="badge badge-neutral">secao {section.orderIndex}</span>
              <span>{section.questions.length} questoes relacionadas</span>
            </div>
            <h2>{section.title}</h2>
            <p className="question-statement">{section.objective}</p>
            {section.dependencyReason && <p className="answer-line"><strong>Por que vem aqui:</strong> {section.dependencyReason}</p>}
            {section.theoryBlock ? (
              <article className="theory-block">
                <h3>Teoria</h3>
                <p>{section.theoryBlock.content}</p>
                {examples.length > 0 && (
                  <div>
                    <h4>Exemplos para fixar</h4>
                    <ol className="options-list">
                      {examples.map((example, index) => <li key={index}>{String(example)}</li>)}
                    </ol>
                  </div>
                )}
              </article>
            ) : (
              <EmptyState title="Teoria pendente" body="A geracao deste caderno ainda nao criou a explicacao teorica desta secao." />
            )}
            <div className="public-actions" style={{ marginTop: 14 }}>
              <Link className="button-link" href={`/cadernos/${notebookId}?view=pratica#secao-${section.id}`}>Ver questoes desta secao</Link>
            </div>
          </section>
        );
      })}
    </div>
  );
}

function PracticeView({
  notebookId,
  attempt,
  questionLinks,
  sections
}: {
  notebookId: string;
  attempt?: { id: string; answers: Array<any>; answeredCount: number; totalQuestions: number; correctCount: number; status: string };
  questionLinks: Array<any>;
  sections: NotebookSection[];
}) {
  if (!attempt || questionLinks.length === 0) {
    return <EmptyState title="Nenhuma questao vinculada" body="Este caderno ainda precisa de questoes existentes ou geradas." />;
  }

  const accuracy = attempt.answeredCount > 0 ? Math.round((attempt.correctCount / attempt.answeredCount) * 100) : null;
  const sectionByQuestionId = new Map(sections.flatMap((section) => section.questions.map((item) => [item.questionId, section])));
  const answerByNotebookQuestionId = new Map(attempt.answers.map((answer) => [answer.studyNotebookQuestionId, answer]));

  return (
    <div className="notebook-sections">
      <section className="question-card">
        <div className="question-card-header">
          <span className="badge badge-good">{attempt.status}</span>
          <span>{attempt.answeredCount}/{attempt.totalQuestions} respondidas</span>
          <span className={accuracy === null ? "badge badge-neutral" : accuracy >= 70 ? "badge badge-good" : "badge badge-warn"}>
            {accuracy === null ? "Sem respostas" : `Acertos ${accuracy}%`}
          </span>
        </div>
        <h2>Pratica do caderno</h2>
        <p className="question-statement">Acertos: {attempt.correctCount} de {attempt.answeredCount}. O progresso pertence a este caderno.</p>
      </section>
      {questionLinks.map((item, index) => {
        const section = sectionByQuestionId.get(item.questionId);
        const answered = answerByNotebookQuestionId.get(item.id);

        return (
          <section className="question-card" id={section ? `secao-${section.id}` : undefined} key={item.id}>
            <div className="question-card-header">
              <span className="badge badge-neutral">Questao {index + 1}</span>
              <span>{section?.title ?? item.sectionTitle ?? "Sem secao"}</span>
            </div>
            <div className="question-statement"><RichText fallback={item.question.statement} html={item.question.statementHtml} /></div>
            {answered ? (
              <QuestionAnswerFeedback
                options={item.question.options}
                selectedAnswer={answered.selectedAnswer}
                correctAnswer={item.question.answer}
                correct={answered.correct}
                revealCorrect
              />
            ) : (
              <form action={submitNotebookAnswerAction.bind(null, notebookId, attempt.id, item.id)} className="options-list">
                <QuestionOptionsInput value={item.question.options} />
                <input name="elapsedMs" type="hidden" value="0" />
                <button className="button-link" type="submit">Enviar resposta</button>
              </form>
            )}
          </section>
        );
      })}
    </div>
  );
}

function QuestionOptionsInput({ value }: { value: unknown }) {
  if (!Array.isArray(value) || value.length === 0) {
    return <input name="selectedAnswer" required placeholder="Resposta" />;
  }

  return (
    <ol className="question-options-list">
      {value.map((option, index) => {
        const label = optionLabel(option) || String.fromCharCode(65 + index);
        const text = optionFallback(option);

        return (
          <li className="question-option" key={index}>
            <label>
              <input name="selectedAnswer" type="radio" value={label} required />
              <strong className="option-label">{label})</strong> {text}
            </label>
          </li>
        );
      })}
    </ol>
  );
}

function optionLabel(option: unknown) {
  return option && typeof option === "object" && "label" in option && typeof option.label === "string" ? option.label : "";
}

function optionFallback(option: unknown) {
  if (option && typeof option === "object" && "text" in option && typeof option.text === "string") {
    return option.text;
  }

  return formatJsonOption(option);
}