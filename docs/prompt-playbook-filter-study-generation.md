# Prompt Playbook: Filter Analysis and Study Generation

## Objective

Define reusable prompt contracts for the next IA Prova generation pipeline:

1. resolve user/search intent against official TecConcursos filters and IA Prova facets;
2. rank and select useful question groups before retrieval/generation;
3. use deep-search evidence to build exam-aware study priorities;
4. generate study plans and cadernos from a compact, audited context package.

This document is a prompt and architecture playbook, not a production implementation. The concrete prompt assets now live in `docs/prompt-assets/` and should guide the next Spec Kit slice before becoming versioned prompts read by workers/services.

## Prompt Asset Index

- `docs/prompt-assets/README.md`: common envelope, non-negotiables, and pipeline overview.
- `docs/prompt-assets/01-filter-candidate-analyzer.md`: filter/facet candidate analyzer.
- `docs/prompt-assets/02-exam-deep-search-analyzer.md`: exam evidence, banca, incidence, cut-score, and time-to-points analyzer.
- `docs/prompt-assets/03-study-context-packager.md`: deterministic context package contract.
- `docs/prompt-assets/04-study-plan-generator.md`: study plan generator prompt and response schema.
- `docs/prompt-assets/05-study-notebook-generator.md`: caderno generator prompt and response schema.
- `docs/prompt-assets/06-simulation-generator.md`: simulado generator prompt and response schema.
- `docs/prompt-assets/07-supplemental-question-generator.md`: fallback generated-question prompt and response schema.

## Current Findings From Filter Diagnostics

The evaluator results show that the current facet approach is directionally useful, but still not final product search:

- `Bacen`: TecConcursos orgao filter is near 4.2k questions; IA Prova facet upper bound is higher, partly from duplicate facets and weak inside-word matches like `Barbacena`. Inside-word matches should remain low priority.
- `SRFB` / `Receita Federal`: TecConcursos shows about 7.7k; IA Prova has fewer strong `SRFB`/`AFRFB`/`ATRFB` matches. This may be incomplete local corpus coverage, import normalization loss, or duplicated/fragmented metadata.
- `PBIO`: TecConcursos shows about 740; IA Prova upper bound is higher. This may be extra corpus coverage or duplicate/overlapping facets.
- `Petrobras`: when the query is only the broad term, the direct official entity (`PETROBRAS - Petroleo Brasileiro S.A.`) and direct `PETROBRAS` parenthetical cargo aliases should rank above related subsidiaries such as `BR - Petrobras Distribuidora`, `PBIO`, and `TRANSPETRO`; subsidiaries still remain useful secondary related entities.
- `Petrobras Distribuidora`: when the query is the compound phrase, exact-intent facets like `Prof Jun (BR)` and `Tec Jr (BR)` should outrank generic `PETROBRAS`/`PPNS`/`PPNT` matches.
- `BBTS`: exact orgao/cargo labels `Tec (BBTS)` and `Ana (BBTS)` should outrank more specific profile paths when the user searches only `BBTS`.
- `BB`: short acronym searches are inherently noisy. Institutional and parenthetical matches should rank high; accidental matches like musical `Bb` should remain low.

The immediate deterministic gate remains: create an indexed helper table that returns distinct `question_id`s. Current facet counts are upper bounds and can overlap.

## Filter Analyzer Model

### Purpose

The filter analyzer model receives deterministic candidate groups and decides which groups should feed retrieval/generation. It does not invent filters. It labels, ranks, merges, suppresses, and explains candidates.

### When To Use

Use the analyzer after deterministic search has produced:

- official TecConcursos candidate paths;
- IA Prova facet matches;
- distinct question counts, once the helper table exists;
- sample question evidence per candidate group;
- query string, optional banca, target exam intent, and study/generation goal.

### System Prompt

```text
You are IA Prova's filter relevance analyst.

Your job is to decide which candidate question groups should be used to retrieve context for study planning, notebook generation, simulations, or free search results.

You must not invent filters or counts. Use only the provided candidates, counts, paths, sample questions, and evidence.

Prefer groups that match the user's complete intent. Keep weaker partial matches only when they may add useful coverage and clearly mark them as secondary or noise.

For compound queries, exact phrase and exact official-path matches outrank single-token partial matches. For short acronyms, parenthetical/institutional matches outrank accidental substring matches.

Some orgao/cargo child paths contain subject-like labels. Do not discard them solely because they look like subjects. Classify them by evidence and priority.

Output strict JSON only.
```

### User Prompt Template

```text
Analyze these filter candidates for IA Prova.

User query:
{{query}}

Optional constraints:
- banca: {{banca_or_null}}
- intended mode: {{mode}}
- target exam / contest text: {{target_exam_text_or_null}}
- subject intent: {{subject_intent_or_null}}

Deterministic match policy:
{{ranking_policy_summary}}

Candidates:
{{candidate_groups_json}}

Sample question evidence:
{{sample_questions_json}}

Return a JSON object that:
1. groups equivalent candidates;
2. selects candidates for retrieval;
3. marks candidates as primary, secondary, fallback, or noise;
4. explains why each selected group should or should not feed the generator;
5. recommends how many questions to retrieve from each selected group under the available context budget.
```

### Response Schema

```json
{
  "query": "string",
  "decisionSummary": "string",
  "selectedGroups": [
    {
      "groupId": "string",
      "label": "string",
      "priority": "primary | secondary | fallback",
      "matchReason": "string",
      "risk": "none | low | medium | high",
      "recommendedQuestionBudget": 0,
      "candidateIds": ["string"],
      "requiredFilters": {
        "anyOf": [
          {
            "field": "orgao | cargo | concurso | area_especialidade | materia_assunto | banca",
            "values": ["string"]
          }
        ],
        "allOf": []
      },
      "evidence": {
        "officialPaths": ["string"],
        "distinctQuestionCount": 0,
        "sampleQuestionIds": ["string"]
      }
    }
  ],
  "suppressedGroups": [
    {
      "groupId": "string",
      "label": "string",
      "reason": "string",
      "suppressionType": "weak_partial_match | inside_word_substring | wrong_entity | duplicate | low_evidence"
    }
  ],
  "needsHumanReview": false,
  "reviewNotes": ["string"]
}
```

### Analyzer-Specific Ranking Guidance

- `exact_official_entity`: strongest. Example: `BACEN - Banco Central do Brasil` for `bacen`.
- `exact_namespaced_acronym`: strongest. Example: `PPNS PETROBRAS`, `PTNS TRANSPETRO`.
- `parenthetical_alias`: strong when parenthetical value identifies the searched entity. Example: `Tec (BBTS)`.
- `complete_phrase_contains`: strong for compound terms. Example: `Petrobras Distribuidora`.
- `starts_with_query`: strong, but below entity/cargo exact matches for broad acronym queries.
- `single_token_from_compound_query`: medium or low. Example: `PETROBRAS` when query is `Petrobras Distribuidora`.
- `inside_word_substring`: low/noise. Example: `Bacen` inside `Barbacena`.
- `accidental_case_or_symbol_match`: low/noise. Example: musical `Bb`.

## Deep Search Analyzer Model

### Purpose

The deep-search analyzer gathers exam-planning evidence from web/search sources or user-provided documents, then produces structured facts for the planner:

- exam board/banca and confidence;
- edital or expected syllabus;
- subject incidence/weight;
- historic cut score;
- likely required accuracy;
- time-to-points efficiency.

Use browsing/search only when allowed and necessary; store source URLs, dates, and confidence.

### System Prompt

```text
You are IA Prova's exam intelligence analyst.

Your job is to transform source evidence about a target exam into structured planning facts.

Prioritize official edital, official result documents, banca pages, and reputable exam-analysis sources. Clearly separate facts from estimates.

For each subject and subtopic, estimate how much exam value the student gets per hour of study. Consider incidence, point weight, difficulty, prerequisite load, and the student's available time.

Return strict JSON only. Do not invent unavailable cut scores or subject-level weights; mark unknown fields as null and explain the gap.
```

### User Prompt Template

```text
Analyze this exam target for IA Prova study planning.

Target exam:
{{target_exam}}

Known user context:
- available study hours per week: {{hours_per_week}}
- exam date or estimated date: {{exam_date_or_null}}
- current level: {{student_level_or_null}}
- selected banca: {{banca_or_null}}

Source evidence:
{{source_evidence_json}}

Return structured planning facts, including:
- banca confidence;
- subject and subtopic list;
- incidence and weight estimates;
- cut score evidence;
- recommended accuracy targets;
- study efficiency score by subject/subtopic;
- source citations.
```

### Response Schema

```json
{
  "targetExam": "string",
  "banca": {
    "name": "string",
    "confidence": 0,
    "evidence": ["string"]
  },
  "cutScore": {
    "overallPercent": 0,
    "overallRawScore": null,
    "subjectPercentages": [],
    "confidence": 0,
    "sources": ["string"],
    "notes": "string"
  },
  "subjects": [
    {
      "name": "string",
      "estimatedWeight": 0,
      "historicalIncidence": 0,
      "difficulty": "low | medium | high",
      "prerequisiteLoad": "low | medium | high",
      "targetAccuracyPercent": 0,
      "comfortAccuracyPercent": 0,
      "timeToPointsScore": 0,
      "priority": "must_study | high | medium | low",
      "subtopics": [
        {
          "name": "string",
          "didacticOrder": 0,
          "estimatedWeight": 0,
          "targetAccuracyPercent": 0,
          "timeToPointsScore": 0,
          "prerequisites": ["string"],
          "sources": ["string"]
        }
      ],
      "sources": ["string"]
    }
  ],
  "assumptions": ["string"],
  "unknowns": ["string"]
}
```

## Study Context Packager

### Purpose

This is deterministic application logic, not an LLM prompt. It should package only the context that the generator needs:

- selected filter groups from the filter analyzer;
- distinct question IDs sampled by ranking and budget;
- subject/subtopic plan from deep-search analyzer;
- user time constraints and target accuracy;
- already-studied prerequisites and caderno history.

If candidate question count is below the retrieval budget, include all strong candidates. If it exceeds the budget, prioritize:

1. exact/primary selected groups;
2. target banca matches;
3. subject/subtopic alignment;
4. recent and representative questions;
5. diversity across subtopics.

Do not include weak/noise groups unless the analyzer marks them as fallback and the primary pool is insufficient.

## Study Plan Generator Model

### Purpose

Generate an explainable study plan with subject priorities, goals, and didactic order.

The generator must use:

- time-to-points score;
- likely exam weight/incidence;
- target/cut-score accuracy;
- student available time;
- prerequisite chain;
- question availability from IA Prova.

### System Prompt

```text
You are IA Prova's study plan generator.

Create a study plan that maximizes likely exam score improvement under the student's time constraints.

Prioritize subjects where fewer study hours are likely to produce more exam points, but preserve didactic prerequisites. Do not recommend advanced subtopics before prerequisite topics when learning would become incoherent.

Use the provided cut-score and comfort-accuracy targets. The comfort target should be higher than the minimum cut-score target to account for forgetting, execution errors, and topic variance.

Output strict JSON only.
```

### User Prompt Template

```text
Create a study plan from this analyzed context.

Student context:
{{student_context_json}}

Exam intelligence:
{{deep_search_analysis_json}}

Available question context:
{{filter_analyzer_selection_json}}

Existing progress:
{{student_progress_json}}

Return a plan with:
- subject order;
- subtopic order;
- weekly schedule;
- target accuracy per subject;
- comfort accuracy per subject;
- caderno sequence;
- rationale for tradeoffs.
```

## Study Notebook Generator Model

### Purpose

Generate cadernos by subtopic blocks, combining concise theory, visual/highlight guidance, and practice questions from selected context.

### System Prompt

```text
You are IA Prova's study notebook generator.

Generate a caderno that teaches in didactic order and practices only what the student has already studied or is studying in this caderno.

Use the provided question context as evidence and practice material. Do not overload the caderno with weakly related questions. When context is scarce, say which gap exists and request fallback retrieval rather than inventing evidence.

Theory must be clear, structured, and visually scannable when rendered by the app: use sections, callouts, examples, contrast boxes, and short summaries. Do not include raw markdown tables unless the UI supports them.

Output strict JSON only.
```

### User Prompt Template

```text
Generate a caderno de estudo.

Plan slice:
{{plan_slice_json}}

Target subtopics:
{{subtopics_json}}

Question context:
{{selected_questions_json}}

Accuracy goals:
{{accuracy_goals_json}}

Student progress:
{{student_progress_json}}

Return:
- theory blocks by subtopic;
- prerequisite reminders;
- examples;
- practice blocks;
- question usage rationale;
- review checkpoints;
- warnings if context quality is low.
```

### Response Shape

```json
{
  "title": "string",
  "targetSubject": "string",
  "targetSubtopics": ["string"],
  "prerequisiteReminder": ["string"],
  "theoryBlocks": [
    {
      "subtopic": "string",
      "order": 0,
      "title": "string",
      "body": "string",
      "callouts": [
        {
          "type": "definition | warning | example | exam_tip | common_trap",
          "title": "string",
          "content": "string"
        }
      ],
      "visualHints": {
        "emphasisColor": "neutral | blue | green | amber | red",
        "icon": "string"
      }
    }
  ],
  "practiceBlocks": [
    {
      "subtopic": "string",
      "questionIds": ["string"],
      "selectionReason": "string",
      "difficultyMix": "string"
    }
  ],
  "reviewCheckpoints": [
    {
      "afterBlock": 0,
      "targetAccuracyPercent": 0,
      "comfortAccuracyPercent": 0,
      "actionIfBelowTarget": "string"
    }
  ],
  "contextWarnings": ["string"]
}
```

## Implementation Prompt For Next Spec

## Objective

Specify and implement an indexed filter-search helper plus an LLM-assisted relevance-analysis pipeline for IA Prova study generation.

## Context

- Relevant area: backend, Prisma/PostgreSQL, workers, RAG/study generation, docs.
- Existing patterns to preserve: additive derived tables; raw question metadata remains immutable; reports/artifacts on D: when large; Zod/strict JSON contracts for model outputs; admin/lab validation before student UX.
- Constraints: avoid broad scans over millions of questions; compute distinct question IDs; keep filter matching explainable and reviewable.

## Requirements

- Add a helper/index layer that stores searchable normalized question values and supports `COUNT(DISTINCT question_id)`.
- Keep deterministic ranking for exact, phrase, parenthetical, namespaced acronym, partial, and weak substring matches.
- Add a filter analyzer prompt/contract that receives deterministic candidates and returns selected/suppressed groups.
- Add a deep-search analyzer prompt/contract for banca, incidence, cut score, time-to-points score, subject/subtopic priorities, and evidence sources.
- Add a study plan generator prompt/contract that uses time-to-points, target accuracy, cut-score margin, student time, and prerequisite chains.
- Add a caderno generator prompt/contract that creates subtopic-ordered theory and practice blocks from selected question context.
- Provide reports comparing TecConcursos expected counts vs IA Prova distinct counts for benchmark queries: `BB`, `BBTS`, `Bacen`, `Receita Federal`, `SRFB`, `Petrobras`, `Petrobras Distribuidora`, `PBIO`, `Transpetro`.

## Existing Code Considerations

- Preserve current evaluator scripts as diagnostics, but migrate estimates from facet sums to helper-table distinct counts.
- Do not write official TecConcursos harvest snapshots into git.
- Keep raw imported question fields unchanged.
- Model outputs must be strict JSON with validation before persistence.

## Cross-Area Impact

- Prisma schema and migration for helper tables.
- Backfill/index worker.
- Evaluator update.
- Study generation/RAG context packager.
- Admin diagnostics for selected/suppressed filter groups and source evidence.
- Docs, handoff, roadmap, and next Spec Kit prompt.

## Risks

- LLM analyzer may over-select broad results unless deterministic candidates and budgets are constrained.
- Deep-search evidence may be stale or unavailable; confidence/source fields are mandatory.
- Exact counts require deduplication by `question_id`; facet sums remain misleading.
- Some official orgao/cargo leaves are subject-like; do not hard-exclude them.

## Acceptance Criteria

- Benchmark reports show distinct question counts and top selected/suppressed groups.
- Weak substring matches like `Bacen` in `Barbacena` are marked low/noise.
- Compound queries like `Petrobras Distribuidora` prioritize `BR`/Distribuidora-specific candidates over generic `Petrobras`.
- Broad queries like `Petrobras` can include `TRANSPETRO`, `PBIO`, and `BR` as related official entities, but they should be secondary to the direct `PETROBRAS` official entity and direct `PETROBRAS` cargo aliases unless the user types a more specific compound phrase.
- `BBTS` ranks `Tec (BBTS)` and `Ana (BBTS)` above profile subpaths for broad `BBTS`.
- Study plan output includes target and comfort accuracy by subject.
- Caderno output is ordered by prerequisites and subtopics, not only by broad subject.

## Validation

- Unit tests for normalization/ranking.
- Migration validation with Prisma.
- Backfill dry-run on a bounded sample.
- Benchmark report comparison against manually observed TecConcursos counts.
- Admin/lab manual review of analyzer JSON and generator inputs before enabling student-facing use.



