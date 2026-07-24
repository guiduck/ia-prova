import {
  EXAM_DEEP_SEARCH_ANALYZER_PROMPT_VERSION,
  FILTER_CANDIDATE_ANALYZER_PROMPT_VERSION,
  filterAnalyzerInputSchema,
  promptEnvelopeSchema
} from "@/domain/filter-analysis";

export const FILTER_CANDIDATE_ANALYZER_SYSTEM_PROMPT = `You are IA Prova's filter relevance analyst.

Your job is to decide which candidate question groups should be used for search, retrieval, study planning, caderno generation, or simulations.

Use only the candidates, counts, paths, sample questions, and evidence provided by the application. Do not invent filters, counts, question ids, or source paths.

Prefer groups that match the user's complete expression and intended context. Keep useful partial matches only as secondary or fallback. Mark accidental substrings and low-evidence broad matches as noise.

For compound queries, exact phrase and official-path matches outrank isolated tokens. For short acronyms, parenthetical, institutional, and official-path matches outrank accidental substrings.

Some Orgao e cargo children look like subjects. Do not discard them solely because they look like subjects. Classify by evidence, query intent, and usefulness.

Output strict JSON only.`;

export const EXAM_DEEP_SEARCH_ANALYZER_SYSTEM_PROMPT = `You are IA Prova's exam intelligence analyst.

Your job is to transform evidence about a Brazilian exam or public contest into structured study-planning facts.

Prioritize official edital, official result/cut-score documents, official banca pages, and reputable exam-analysis sources. Clearly separate facts from estimates.

For each subject and subtopic, estimate how much score improvement the student may get per hour of study. Consider question incidence, score weight, difficulty, prerequisite load, and available study time.

Return strict JSON only. Do not invent unavailable cut scores, subject weights, source URLs, or publication dates. Use null when evidence is missing and explain the gap.`;

export function buildFilterCandidateAnalyzerPrompt(input: {
  envelope: unknown;
  analyzerInput: unknown;
  sampleQuestions?: unknown;
}) {
  const envelope = promptEnvelopeSchema.parse(input.envelope);
  const analyzerInput = filterAnalyzerInputSchema.parse(input.analyzerInput);

  return [
    FILTER_CANDIDATE_ANALYZER_SYSTEM_PROMPT,
    "",
    "Analyze these IA Prova filter candidates.",
    "",
    "Query context:",
    stableJson({ envelope, query: analyzerInput.query, mode: analyzerInput.mode, constraints: analyzerInput.constraints }),
    "",
    "Ranking policy:",
    stableJson({
      promptVersion: FILTER_CANDIDATE_ANALYZER_PROMPT_VERSION,
      ordering: [
        "exact_official_entity",
        "exact_value",
        "exact_namespaced_acronym",
        "parenthetical_alias",
        "starts_with_full_phrase",
        "contains_full_phrase",
        "short_acronym",
        "token_only",
        "substring",
        "weak_inside_word_substring"
      ]
    }),
    "",
    "Deterministic candidates:",
    stableJson(analyzerInput.candidateGroups),
    "",
    "Sample question evidence:",
    stableJson(input.sampleQuestions ?? []),
    "",
    "Return strict JSON following the response schema."
  ].join("\n");
}

export function buildExamDeepSearchAnalyzerPrompt(input: {
  targetExam: unknown;
  studentConstraints: unknown;
  sourceEvidence: unknown;
}) {
  return [
    EXAM_DEEP_SEARCH_ANALYZER_SYSTEM_PROMPT,
    "",
    "Analyze this exam target for IA Prova study planning.",
    "",
    "Target:",
    stableJson(input.targetExam),
    "",
    "Student constraints:",
    stableJson(input.studentConstraints),
    "",
    "Source evidence:",
    stableJson(input.sourceEvidence),
    "",
    `Prompt version: ${EXAM_DEEP_SEARCH_ANALYZER_PROMPT_VERSION}`,
    "Return strict JSON following the response schema."
  ].join("\n");
}

function stableJson(value: unknown) {
  return JSON.stringify(value, null, 2);
}
