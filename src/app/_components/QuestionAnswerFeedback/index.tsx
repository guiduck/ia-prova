import { resolveQuestionOption } from "@/utils/formatters";

type QuestionAnswerFeedbackProps = {
  options: unknown;
  selectedAnswer: unknown;
  correctAnswer?: unknown;
  correct?: boolean;
  revealCorrect: boolean;
};

export function QuestionAnswerFeedback({
  options,
  selectedAnswer,
  correctAnswer,
  correct,
  revealCorrect
}: QuestionAnswerFeedbackProps) {
  const selected = resolveQuestionOption(selectedAnswer, options);
  const expected = revealCorrect ? resolveQuestionOption(correctAnswer, options) : null;
  const stateClass = revealCorrect && correct === false ? "answer-feedback answer-feedback-wrong" : "answer-feedback";

  return (
    <div className={stateClass}>
      <p><strong>Sua resposta:</strong> {selected.display}</p>
      {expected && <p><strong>Gabarito:</strong> {expected.display}</p>}
      {!revealCorrect && <p className="muted-line">Gabarito e resultado liberados depois da finalizacao.</p>}
    </div>
  );
}