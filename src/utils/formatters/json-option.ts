export function formatJsonOption(option: unknown): string {
  if (option === null || option === undefined) {
    return "";
  }

  if (typeof option === "string" || typeof option === "number" || typeof option === "boolean") {
    return String(option);
  }

  if (Array.isArray(option)) {
    return option.map(formatJsonOption).filter(Boolean).join(", ");
  }

  if (typeof option === "object" && "text" in option && typeof option.text === "string") {
    const label = "label" in option && typeof option.label === "string" ? `${option.label}) ` : "";
    return `${label}${option.text}`;
  }

  return JSON.stringify(option);
}

export type ResolvedQuestionOption = {
  label: string;
  text: string;
  display: string;
};

export function resolveQuestionOption(answer: unknown, options: unknown): ResolvedQuestionOption {
  const answerValues = extractAnswerValues(answer);
  const normalizedAnswers = new Set(answerValues.map(normalizeOptionValue).filter(Boolean));
  const normalizedOptions = Array.isArray(options)
    ? options.map((option, index) => {
        const label = readOptionLabel(option) || String.fromCharCode(65 + index);
        const text = readOptionText(option);

        return { label, text, display: `${label}) ${text}`, raw: option };
      })
    : [];
  const match = normalizedOptions.find((option) => {
    const candidates = [option.label, option.text, option.display, formatJsonOption(option.raw)];
    return candidates.some((candidate) => normalizedAnswers.has(normalizeOptionValue(candidate)));
  });

  if (match) {
    return { label: match.label, text: match.text, display: match.display };
  }

  const fallback = answerValues.map(String).filter(Boolean).join(", ") || formatJsonOption(answer) || "Resposta nao informada";
  const labelMatch = fallback.match(/^\s*([A-Za-z])\s*[).:-]?\s*(.*)$/);

  if (labelMatch) {
    const label = labelMatch[1].toUpperCase();
    const text = labelMatch[2].trim();
    return { label, text, display: text ? `${label}) ${text}` : label };
  }

  return { label: "", text: fallback, display: fallback };
}

function extractAnswerValues(value: unknown): string[] {
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return [String(value)];
  }

  if (Array.isArray(value)) {
    return value.flatMap(extractAnswerValues);
  }

  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const candidates = [record.answer, record.gabarito, record.correct, record.correctAnswer, record.value, record.label, record.selected, record.text];
    return candidates.flatMap(extractAnswerValues);
  }

  return [];
}

function readOptionLabel(option: unknown) {
  return option && typeof option === "object" && "label" in option && typeof option.label === "string"
    ? option.label.trim().toUpperCase()
    : "";
}

function readOptionText(option: unknown) {
  if (option && typeof option === "object" && "text" in option && typeof option.text === "string") {
    return option.text.trim();
  }

  return formatJsonOption(option).trim();
}

function normalizeOptionValue(value: unknown) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/^alternativa\s+/i, "")
    .replace(/^([a-z])\s*[).:-]\s*/, "$1 ")
    .replace(/\s+/g, " ");
}