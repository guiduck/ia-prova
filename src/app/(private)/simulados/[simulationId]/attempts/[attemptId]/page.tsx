import Link from "next/link";
import { notFound } from "next/navigation";
import { RichText } from "@/app/_components/RichText";
import { QuestionAnswerFeedback } from "@/app/_components/QuestionAnswerFeedback";
import { finishSimulationAttemptAction, submitSimulationAnswerAction } from "@/app/(private)/simulados/[simulationId]/actions";
import { requireCurrentUserId } from "@/lib/current-user";
import { getSimulationAttemptSnapshot } from "@/study/simulation-attempts";
import { formatJsonOption } from "@/utils/formatters";

export const dynamic = "force-dynamic";

type SimulationAttemptPageProps = {
  params: Promise<{ simulationId: string; attemptId: string }>;
};

export default async function SimulationAttemptPage({ params }: SimulationAttemptPageProps) {
  const [{ simulationId, attemptId }, userId] = await Promise.all([params, requireCurrentUserId()]);
  let attempt: Awaited<ReturnType<typeof getSimulationAttemptSnapshot>>;

  try {
    attempt = await getSimulationAttemptSnapshot({ userId, simulationId, attemptId });
  } catch {
    notFound();
  }

  const answersBySimulationQuestionId = new Map(attempt.answers.map((answer) => [answer.simulationQuestionId, answer]));
  const answeredCount = attempt.answers.length;
  const completed = attempt.status === "completed";

  return (
    <main className="content">
      <div className="public-actions" style={{ marginBottom: 16 }}>
        <Link className="button-link" href={`/simulados/${simulationId}`}>Voltar ao simulado</Link>
        <Link className="button-link" href="/simulados">Ver simulados</Link>
      </div>
      <span className="status">Tentativa</span>
      <h1 className="page-title">{attempt.simulation.title}</h1>
      <p className="lead">{answeredCount}/{attempt.totalQuestions} respondidas. Tempo sugerido: {attempt.simulation.durationMinutes} min.</p>

      {completed && (
        <section className="question-card">
          <div className="question-card-header">
            <span className="badge badge-good">concluida</span>
            <span>{attempt.score ?? 0}%</span>
          </div>
          <h2>Resumo final</h2>
          <p className="question-statement">Acertos: {attempt.correctCount}/{attempt.totalQuestions}. Pontuacao: {attempt.score ?? 0}%.</p>
        </section>
      )}

      {!completed && (
        <form action={finishSimulationAttemptAction.bind(null, simulationId, attemptId)} className="public-actions" style={{ marginBottom: 16 }}>
          <input name="elapsedMs" type="hidden" value="0" />
          <button className="button-link" type="submit">Finalizar tentativa</button>
        </form>
      )}

      <div className="notebook-sections">
        {attempt.simulation.questions.map((item) => {
          const answer = answersBySimulationQuestionId.get(item.id);

          return (
            <section className="question-card" key={item.id}>
              <div className="question-card-header">
                <span className="badge badge-neutral">Questao {item.position}</span>
                <span>{answer ? "respondida" : "pendente"}</span>
              </div>
              {item.reason && <p>{item.reason}</p>}
              <div className="question-statement"><RichText fallback={item.question.statement} html={item.question.statementHtml} /></div>
              {answer ? (
                <QuestionAnswerFeedback
                  options={item.question.options}
                  selectedAnswer={answer.selectedAnswer}
                  correctAnswer={item.question.answer}
                  correct={answer.correct}
                  revealCorrect={completed}
                />
              ) : completed ? (
                <p className="muted-line">Sem resposta registrada.</p>
              ) : (
                <form action={submitSimulationAnswerAction.bind(null, simulationId, attemptId, item.id)} className="options-list">
                  <QuestionOptionsInput value={item.question.options} />
                  <input name="elapsedMs" type="hidden" value="0" />
                  <button className="button-link" type="submit">Salvar resposta</button>
                </form>
              )}
            </section>
          );
        })}
      </div>
    </main>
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