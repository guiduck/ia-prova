export function evaluateQuestionAnswer(answer: unknown, selectedAnswer: string | string[]) {
  const expected = extractAnswerValues(answer).map(normalizeAnswerText).filter(Boolean).sort();
  const selected = toArray(selectedAnswer).map(normalizeAnswerText).filter(Boolean).sort();

  if (expected.length === 0 || selected.length === 0 || expected.length !== selected.length) {
    return false;
  }

  return expected.every((value, index) => value === selected[index]);
}

function extractAnswerValues(value: unknown): string[] {
  if (typeof value === "string") {
    return [value];
  }

  if (Array.isArray(value)) {
    return value.flatMap(extractAnswerValues);
  }

  if (isRecord(value)) {
    const candidates = [
      value.answer,
      value.gabarito,
      value.correct,
      value.correctAnswer,
      value.value,
      value.label,
      value.selected
    ];

    return candidates.flatMap(extractAnswerValues);
  }

  return [];
}

function toArray(value: string | string[]) {
  return Array.isArray(value) ? value : [value];
}

function normalizeAnswerText(value: unknown) {
  return String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/^alternativa\s+/i, "")
    .replace(/^[()\[\].\-\s]+|[()\[\].\-\s]+$/g, "");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}