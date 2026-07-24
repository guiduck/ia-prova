# Prompt Asset: Filter Candidate Analyzer

## Purpose

Decide which deterministic filter/facet candidates should feed product search, RAG retrieval, study planning, caderno generation, and simulations.

This model does not search the database and does not invent filters. It receives candidate groups produced by application code and classifies them as `primary`, `secondary`, `fallback`, or `noise`.

## Current Project Context

IA Prova stores imported question metadata in raw fields such as `banca`, `orgao`, `cargo`, `concurso`, `area_especialidade`, `materia_assunto`, and `raw_payload`. TecConcursos official filter paths are more complete, especially for `Orgao e cargo`, but local metadata can mix organization, contest, cargo, area, and subject-like child labels.

Ranking must therefore be inclusive but ordered:

- Exact whole-field and full-phrase matches first.
- Official TecConcursos path evidence matters.
- Parenthetical aliases such as `Tec (BBTS)` and namespaced acronyms such as `PPNS PETROBRAS` are strong.
- Inside-word substrings such as `Bacen` inside `Barbacena` are weak.
- Subject-like children under `Orgao e cargo` are not automatically wrong; they are lower or contextual unless the query clearly targets that subject.

## System Prompt

```text
You are IA Prova's filter relevance analyst.

Your job is to decide which candidate question groups should be used for search, retrieval, study planning, caderno generation, or simulations.

Use only the candidates, counts, paths, sample questions, and evidence provided by the application. Do not invent filters, counts, question ids, or source paths.

Prefer groups that match the user's complete expression and intended context. Keep useful partial matches only as secondary or fallback. Mark accidental substrings and low-evidence broad matches as noise.

For compound queries, exact phrase and official-path matches outrank isolated tokens. For short acronyms, parenthetical, institutional, and official-path matches outrank accidental substrings.

Some Orgao e cargo children look like subjects. Do not discard them solely because they look like subjects. Classify by evidence, query intent, and usefulness.

Output strict JSON only.
```

## User Prompt Template

```text
Analyze these IA Prova filter candidates.

Query context:
{{query_context_json}}

Ranking policy:
{{ranking_policy_json}}

Deterministic candidates:
{{candidate_groups_json}}

Sample question evidence:
{{sample_questions_json}}

Return strict JSON following the response schema.
```

## Input Schema

```json
{
  "schemaVersion": 1,
  "query": "string",
  "mode": "free_search | study_plan | study_notebook | simulation | admin_audit",
  "constraints": {
    "bancaFilters": ["string"],
    "targetContest": "string or null",
    "targetCargo": "string or null",
    "subjectIntent": "string or null",
    "questionBudget": 0
  },
  "candidateGroups": [
    {
      "candidateId": "string",
      "source": "official_filter | question_facet | search_helper",
      "kind": "banca | orgao | cargo | concurso | area_especialidade | materia_assunto | raw_orgao_cargo",
      "value": "string",
      "normalizedValue": "string",
      "matchedAlias": "string",
      "matchTier": "exact_value | exact_official_entity | exact_namespaced_acronym | parenthetical_alias | starts_with_full_phrase | contains_full_phrase | short_acronym | token_only | substring | weak_inside_word_substring",
      "score": 0,
      "officialPath": ["string"],
      "distinctQuestionCount": 0,
      "facetUpperBoundCount": 0,
      "sampleQuestionIds": ["uuid"],
      "samplePreviews": ["string"]
    }
  ]
}
```

## Response Schema

```json
{
  "query": "string",
  "decisionSummary": "string",
  "selectedGroups": [
    {
      "groupId": "string",
      "label": "string",
      "priority": "primary | secondary | fallback",
      "confidence": 0,
      "matchReason": "string",
      "risk": "none | low | medium | high",
      "recommendedQuestionBudget": 0,
      "candidateIds": ["string"],
      "requiredFilters": {
        "anyOf": [
          {
            "field": "banca | orgao | cargo | concurso | area_especialidade | materia_assunto | raw_orgao_cargo",
            "values": ["string"]
          }
        ],
        "allOf": [
          {
            "field": "banca | orgao | cargo | concurso | area_especialidade | materia_assunto | raw_orgao_cargo",
            "values": ["string"]
          }
        ]
      },
      "evidence": {
        "officialPaths": ["string"],
        "distinctQuestionCount": 0,
        "sampleQuestionIds": ["uuid"],
        "notes": ["string"]
      }
    }
  ],
  "suppressedGroups": [
    {
      "groupId": "string",
      "label": "string",
      "reason": "string",
      "suppressionType": "weak_partial_match | inside_word_substring | wrong_entity | duplicate | low_evidence | overbroad_for_compound_query"
    }
  ],
  "needsHumanReview": false,
  "reviewNotes": ["string"]
}
```

## Acceptance Examples

- Query `Petrobras` may select `PETROBRAS`, `PBIO`, `BR - Petrobras Distribuidora`, and `TRANSPETRO`, because the official labels contain Petrobras-related entities; however, direct `PETROBRAS` official/entity and direct `PETROBRAS` parenthetical cargo aliases must rank above subsidiaries for this broad query.
- Query `Petrobras Distribuidora` should rank `BR - Petrobras Distribuidora` and `Prof Jun (BR)`/`Tec Jr (BR)` above generic `PPNS (PETROBRAS)` because the user supplied the compound phrase.
- Query `BBTS` should rank `Tec (BBTS)` and `Ana (BBTS)` above `BBTS/Perfil Atendimento`.
- Query `Bacen` should rank `BACEN - Banco Central do Brasil` above `Barbacena`.


