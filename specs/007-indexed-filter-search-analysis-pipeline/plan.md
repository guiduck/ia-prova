# Implementation Plan: Indexed Filter Search And Analysis Pipeline

**Branch**: `007-indexed-filter-search-analysis-pipeline`
**Spec**: `specs/007-indexed-filter-search-analysis-pipeline/spec.md`
**Created**: 2026-07-23
**Status**: Draft

## Summary

Implement an indexed, PostgreSQL-backed search helper for IA Prova's imported question corpus, then layer deterministic candidate grouping, distinct question counts, fast examples, analyzer/deep-search contracts, context packaging, admin/lab review, and benchmark reports on top of it.

This plan is additive. It preserves raw `Question` metadata as immutable evidence, keeps `QuestionFilterFacet` as a diagnostic hint layer, and does not duplicate question bodies, alternatives, assets, PDFs, or the full `questions` table. The first accepted slice is deterministic: standard filter-resolution checks must run with distinct `question_id` counts and examples through helper data before analyzer-backed generation is trusted.

## Current Foundation

Already implemented and preserved:

- Multi-million question corpus in PostgreSQL with raw imported `Question` fields: `banca`, `orgao`, `cargo`, `concurso`, `areaEspecialidade`, `materiaAssunto`, `rawPayload`, source ids, and asset associations.
- `QuestionFilterFacet` for bounded diagnostic search over `materia`, `cargo`, `ano`, `concurso`, `banca`, and `status`; counts are useful hints but overlap and are not distinct question totals.
- Banca facet canonicalization in `src/import/question-filter-facets.ts`.
- RAG foundation with `CorpusSnapshot`, `RagRetrieval`, `QuestionEmbedding`, `AiGenerationLog`, generated-question metadata, selected question ids, and audit surfaces under `/admin/rag`.
- Study generation services under `src/study` for plans, cadernos, simulations, provider mode, RAG context, attempts, and no-answer-leak behavior.
- Strict structured-output provider boundary with Zod/JSON Schema conversion and `AiGenerationLog` traceability.
- Spec 006 target-scope foundation in `src/domain/target-scope.ts`, including harvest snapshot parsing, normalization, ranking, ambiguity helpers, and `harvest:filters` / filter audit scripts.
- Read-only evaluator scripts under `tools/tecconcursos`, especially `evaluate-filter-resolution.mjs`, `simulate-filter-search.mjs`, and `run-filter-resolution-check.cmd`.
- Prompt playbook and docs-first prompt assets under `docs/prompt-playbook-filter-study-generation.md` and `docs/prompt-assets/`.

## Technical Context

- **Framework**: Next.js App Router, React, TypeScript strict.
- **Persistence**: PostgreSQL + Prisma as authoritative app storage; raw SQL is acceptable for bounded bulk backfill/search queries where Prisma cannot express performant indexes cleanly.
- **Search/indexing**: PostgreSQL helper tables first, using btree plus generated/search columns, trigram and/or tsvector indexes as needed. Elastic/OpenSearch remains deferred.
- **AI**: server-side provider calls only, strict JSON contracts, Zod validation, safe summaries, `AiGenerationLog`, no client-side secrets.
- **Workers**: TypeScript worker/runner pattern exists in `src/workers/runner.ts`; long helper backfills and benchmark runs should follow that style.
- **Operational artifacts**: TecConcursos harvest/evaluation outputs stay on D: storage or configurable local paths and remain untracked except small sanitized fixtures.
- **UX boundary**: Admin/lab diagnostics only; final Lovable-grade production student UX is out of scope.

## Constitution Check

- **Docs as product truth**: plan follows the clarified spec 007, spec 006 handoff, `docs/architecture.md`, `docs/roadmap.md`, `docs/handoff.md`, prompt playbook, and constitution.
- **TypeScript production stack**: implementation remains Next.js + TypeScript + Prisma + PostgreSQL.
- **Postgres-backed RAG before model training**: helper/search data improves retrieval and generation context; no fine-tuning or full-corpus prompting.
- **AI outputs as application data**: analyzer/deep-search outputs are validated and audited; they never query or mutate the database directly.
- **Workers own long work**: helper backfill, rebuild, benchmarks, and optional analyzer batch runs are worker/script operations with progress and resume.
- **Reuse before regeneration**: generators consume selected existing question pools first; supplemental question generation remains a fallback.
- **Prototype guides UX, not architecture**: only lab/admin review surfaces are planned here; production UX is deferred.
- **Compatibility and closeout**: schema/service changes are additive and must update docs, handoff, roadmap, and next prompt during implementation.
- **Frontend/logging governance**: route boundaries, admin auth, shared logger, domain-service boundaries, and page-local components remain required.

## Key Decisions

- The first implementation gate is deterministic helper/count/example support. Real analyzer model calls are not required until prompt builders, schemas, and fixture/mock validation pass.
- `QuestionSearchValue` is the primary read-model concept: one compact searchable value row per question/source-field/value/helper-version.
- Helper rows store compact official evidence such as path hash, path labels, source kind, and resolver version; they do not copy huge official harvest nodes.
- Official TecConcursos evidence improves ranking but is optional for inclusive free search. Missing official evidence produces a warning/lower confidence, not exclusion.
- Counts are distinct `question_id` counts computed from helper data, not `QuestionFilterFacet` sums.
- Ranking numeric scores belong in domain constants/tests. Semantics are fixed by the spec clarification.
- Analyzer and deep-search audit can initially use `AiGenerationLog` plus machine-readable report artifacts. Durable relational approval state is required before automatic student-facing generation uses analyzer approvals.
- Deep-search in this feature analyzes operator-provided, cached, or previously collected evidence. A live broad web crawler/search workflow is out of scope.
- Existing study generation and RAG services must keep working when analyzer-backed context is absent.
- Student-facing rollout is blocked until benchmark reports demonstrate relevant examples, distinct counts, expected ranking behavior, and product-owner review.

## Architecture Overview

```text
Question + QuestionFilterFacet + Spec 006 target-scope evidence
        |
        v
Question search helper backfill
  - normalized values by question/source field/version
  - token/phrase/search indexes
  - compact official path evidence
        |
        v
Deterministic search services
  - free_all / orgao_cargo_banca / materia_banca
  - distinct question counts
  - fast examples and warnings
        |
        v
Filter analyzer / deep-search contracts
  - prompt builders and Zod schemas
  - strict model outputs
  - AiGenerationLog/report audit
  - review lifecycle
        |
        v
Study context packager
  - deterministic application logic
  - deduped question ids and examples
  - selected non-noise groups
        |
        v
Admin/lab diagnostics and RAG/study integration
```

## Data Model Plan

### New Enums

Add Prisma enums only if durable review state is implemented in this spec. Candidate names:

```prisma
enum FilterAnalysisReviewStatus {
  draft
  needs_review
  approved
  rejected
}

enum QuestionSearchSourceField {
  banca
  orgao
  cargo
  concurso
  area_especialidade
  materia_assunto
  raw_orgao_cargo
  raw_payload
  target_scope
}
```

If enum churn feels too rigid for source field names, use string constants in domain code and plain text columns for source fields.

### QuestionSearchValue

Additive helper/read-model table. Candidate Prisma model:

```prisma
model QuestionSearchValue {
  id                  String   @id @default(uuid()) @db.Uuid
  questionId          String   @map("question_id") @db.Uuid
  sourceField         String   @map("source_field")
  rawValue            String   @map("raw_value")
  normalizedValue     String   @map("normalized_value")
  normalizedValueHash String   @map("normalized_value_hash")
  tokens              String[]
  aliases             Json?    @db.JsonB
  sourcePriority      Int      @default(0) @map("source_priority")
  officialEvidence    Json?    @map("official_evidence") @db.JsonB
  evidence            Json?    @db.JsonB
  helperVersion       String   @map("helper_version")
  createdAt           DateTime @default(now()) @map("created_at")
  updatedAt           DateTime @updatedAt @map("updated_at")

  question Question @relation(fields: [questionId], references: [id], onDelete: Cascade)

  @@unique([questionId, sourceField, normalizedValueHash, helperVersion])
  @@index([questionId])
  @@index([sourceField, helperVersion])
  @@index([normalizedValueHash])
  @@index([helperVersion, sourcePriority])
  @@map("question_search_values")
}
```

Migration should add database-level indexes not expressible in Prisma through SQL migration statements when needed:

- trigram GIN on `normalized_value` for phrase/substring search;
- tsvector generated column or expression GIN for token search;
- btree on `(source_field, normalized_value_hash, helper_version)`;
- btree on `(helper_version, question_id)` for distinct counts and rebuild cleanup.

Planning should decide whether `tokens String[]` is enough or whether an explicit `normalizedTsvector` generated column is cleaner. Prefer a generated/search expression in SQL if it keeps query code simpler and faster.

### Optional FilterAnalysisReport

Do not create this table in the minimum first slice unless durable review UI requires it. If created, keep it compact:

- `id`
- `purpose` (`filter_analyzer`, `deep_search_analyzer`, `study_context_package`, `benchmark`)
- `query`
- `strategy`
- `promptVersion`
- `helperVersion`
- `provider`, `model`
- `aiGenerationLogId?`
- `inputSummary JsonB`
- `validatedOutput JsonB`
- `reviewStatus`
- `reviewNotes?`
- `reportPath?`
- timestamps

This table can link to `AiGenerationLog` for model calls. For deterministic-only reports, `AiGenerationLog` is not required.

### Optional ExamDeepSearchEvidence

Defer durable relational evidence until implementation needs review/query state. First slice may store deep-search analyzer outputs in `AiGenerationLog.validatedOutput` and machine-readable D: reports. If a table is added later, keep source-attributed evidence compact and date-aware.

### Relations

If `QuestionSearchValue` is added, extend `Question` with:

```prisma
searchValues QuestionSearchValue[]
```

Avoid adding relations from study artifacts to analyzer reports until the context package needs queryable production persistence. For early lab integration, store context-package summary in `RagRetrieval.retrievalSettings`, `AiGenerationLog.requestSummary`, or report artifacts.

## Helper Backfill Plan

Add a worker-style backfill, preferably through `src/workers/runner.ts`:

```text
npm.cmd run worker -- question_search_values -- --dry-run --limit 1000 --progress-every 100
npm.cmd run worker -- question_search_values -- --helper-version question-search-helper-v1 --resume
```

Candidate service files:

```text
src/search/question-search-values.ts
src/search/question-search-backfill.ts
src/domain/filter-search.ts
```

### Source Fields

Backfill from approved/imported and useful generated questions as planning decides, with a default focus on approved/imported rows:

- `banca`
- `orgao`
- `cargo`
- `concurso`
- `areaEspecialidade`
- `materiaAssunto`
- `rawPayload.orgao_cargo` and compatible raw metadata keys
- approved target-scope evidence when available from spec 006 durable tables or fixtures

### Value Construction

Each helper row should include original raw value, normalized value, normalized hash, tokens, aliases, source priority, compact official evidence, and helper version. Aliases may come from official path evidence, parenthetical acronyms, namespaced acronyms, and curated rules.

### Backfill Behavior

- `--dry-run` should be available and preferred for first use.
- `--limit`, `--offset` or cursor support.
- `--resume` with state in an existing job cursor or local state file.
- `--helper-version` required or defaulted to a constant.
- Batch reads by stable question id ordering.
- Upsert rows by unique key; do not duplicate on resume.
- Report create/update/delete/skip counts and current question cursor.
- Support rebuild of one helper version without mutating raw `questions`.
- Use shared logger inside app worker code.

## Deterministic Search Plan

Implement query services before any analyzer calls.

Candidate files:

```text
src/domain/filter-search.ts
src/search/filter-search-service.ts
src/search/filter-ranking.ts
src/search/filter-candidates.ts
```

### Strategies

- `free_all`: OR across all helper source fields. Preserve lower-priority materia/context matches in output.
- `orgao_cargo_banca`: OR across `orgao`, `cargo`, `concurso`, `area_especialidade`, `raw_orgao_cargo`, and approved target scopes; apply banca as AND when provided.
- `materia_banca`: primary source field `materia_assunto`; apply banca as AND when provided.

### Candidate Grouping

Group rows into deterministic `QuestionSearchCandidateGroup` values using normalized value or official entity key, source field, official path hash when available, aliases, matched alias, strategy, and banca constraint.

Candidate output must include candidate/group id, label, normalized label, source fields, matched value/alias, match tier, score, official path evidence, distinct question count, example question ids, small previews/metadata, and warnings.

### Ranking

Domain constants should cover:

- `exact_official_entity`
- `exact_value`
- `exact_namespaced_acronym`
- `parenthetical_alias`
- `starts_with_full_phrase`
- `contains_full_phrase`
- `short_acronym`
- `token_only`
- `substring`
- `weak_inside_word_substring`

Expected behavior:

- direct `PETROBRAS` entity and direct parenthetical aliases beat related subsidiaries for broad `Petrobras`;
- `Petrobras Distribuidora`, `PBIO`, and `Transpetro` can become primary for compound/specific queries;
- institutional/parenthetical `BB` beats accidental `Bb` or generic child labels;
- inside-word matches like `Bacen` inside `Barbacena` are weak/noise.

### Count And Example Queries

Use helper indexes to compute `COUNT(DISTINCT question_id)`. Examples should join to `Question` only after candidate question ids are bounded. Example metadata should include question id, banca, concurso, cargo, orgao, area/especialidade, materia/assunto, year, statement preview, and visual asset warning.

Avoid direct broad scans over `questions` for matching.

## Evaluator And Benchmark Plan

Update `tools/tecconcursos/src/evaluate-filter-resolution.mjs` or add a new helper-backed evaluator:

```text
tools/tecconcursos/src/evaluate-filter-resolution-helper.mjs
```

Preferred direction: keep the existing evaluator path and add a `--use-helper` mode only if code clarity remains good. Otherwise create a new script and keep the old evaluator as legacy/baseline.

Benchmark outputs remain under:

```text
D:\ia-prova-data\tecconcursos\filter-harvest\filter-resolution-evaluations\...
```

Required report sections:

- query inputs and strategy;
- helper version and index/backfill metadata;
- official TecConcursos count when available;
- local distinct count;
- divergence explanation/warnings;
- top deterministic candidates;
- sample examples;
- expected ranking assertions for standard queries.

Standard query set:

- `BB`
- `Receita Federal`
- `Petrobras`
- `Bacen`
- `SRFB`
- `Transpetro`
- `PBIO`
- `Petrobras Distribuidora`
- `BBTS`

The benchmark passes when examples are relevant, counts are distinct, ranking behavior is expected, and divergences are explained. Local counts do not need to equal TecConcursos official counts exactly.

## Analyzer And Prompt Contract Plan

Convert docs-first prompt assets into code contracts. Candidate files:

```text
src/ai/filter-analysis/prompts.ts
src/ai/filter-analysis/schemas.ts
src/ai/filter-analysis/analyzer.ts
src/ai/filter-analysis/context-package.ts
```

If the project prefers domain centralization, put pure schemas/types under `src/domain/filter-analysis.ts` and keep provider orchestration under `src/ai` or `src/study`.

### Prompt Versions

Use explicit stable prompt versions:

- `filter-candidate-analyzer@2026-07-23`
- `exam-deep-search-analyzer@2026-07-23`
- `study-context-packager@2026-07-23`
- generation prompt versions aligned with existing study purposes when extended.

Tests should fail if a production builder silently changes schema or version without updating expected fixtures.

### Zod Schemas

Add strict schemas for common prompt envelope, deterministic candidate group input, filter analyzer output, deep-search source evidence input, exam deep-search analyzer output, study context package, selected question pool, and generator input extensions.

Schema rules:

- analyzer selected/suppressed candidate ids must be members of supplied deterministic candidate ids;
- no invented counts or question ids;
- confidence values bounded 0..1;
- source facts separated from estimates;
- null/unknown allowed for missing cut-score or source evidence rather than invented values.

### Analyzer Execution

Minimum first slice:

- prompt builders;
- Zod schemas;
- fixture/mock analyzer validation;
- no real provider call required.

Later slice:

- call existing structured-output provider boundary;
- log `AiGenerationLog` with purpose such as `filter_candidate_analysis` or `exam_deep_search_analysis`;
- store safe request summary and validated output;
- keep raw prompt/provider internals server-only;
- add admin review state before automatic generation usage.

## Study Context Packaging Plan

Implement deterministic packaging as application logic, not an LLM.

Candidate file:

```text
src/study/study-context-package.ts
```

Inputs include deterministic candidate groups, validated analyzer output, validated deep-search output when available, bounded question pools, student constraints, and budgets for ids/examples/evidence.

Output includes context hash, selected target contest/cargo/banca/subject/subtopic, selected non-noise groups, deduplicated question ids, representative examples, accuracy targets and cut-score basis, facts versus estimates, warnings, and source/helper/prompt versions.

Storage:

- first pass may store package summary in `RagRetrieval.retrievalSettings` and `AiGenerationLog.requestSummary`;
- durable relational context-package table is deferred unless admin review or query requirements demand it.

## RAG And Study Generation Integration Plan

Integration is lab-gated and additive.

Candidate changes:

- Extend `studyRagContextRequestSchema` with optional `contextPackage` or selected group ids only after deterministic services are validated.
- Extend `RagRetrieval.retrievalSettings` with analyzer/context package summary, helper version, selected group ids, review status, and warnings.
- Keep existing materia/topic + canonical banca retrieval path as fallback and default.
- Generators consume packaged context only when approved or explicitly lab-overridden.
- Existing `study_plan_generation`, `study_notebook_generation`, and `simulation_generation` must continue working without analyzer context.
- Supplemental question generation stays fallback-only when existing approved questions are insufficient.
- Questions with confirmed missing required visual assets are excluded; uncertain/candidate visual associations are flagged in audit/lab surfaces.

## UI And Lab Plan

### Admin Search Diagnostics

Add or extend an admin-only diagnostic surface, preferably starting under existing routes:

- `/admin/questions` for raw/helper search comparison;
- `/admin/rag` for retrieval evidence;
- `/admin/study-lab` for generation-context review.

Features:

- query input and strategy selector;
- banca constraint control;
- deterministic candidate table/cards;
- distinct counts and example previews;
- ranking reason/matched alias/match tier;
- official evidence/warnings;
- analyzer output view when available;
- review lifecycle control if durable review state exists.

### RAG Audit Cards

Extend cards to show helper version, selected groups, applied/skipped/downgraded context decision, review status, warnings, and selected question ids/examples.

### Study Lab

Before generating plan/caderno/simulado, show selected context package: deterministic group summary, analyzer decision, deep-search facts/estimates, question budget, warnings, and lab override if allowed.

Student-shaped lab pages may continue free typing. Unreviewed typed values must be shown as unreviewed context, not canonical target data.

### Component Organization

Use page-local `_components` first:

```text
src/app/(private)/admin/questions/_components/
src/app/(private)/admin/rag/_components/
src/app/(private)/admin/study-lab/_components/
```

Promote shared controls only if reused across multiple surfaces.

## API And Service Plan

Candidate services:

```text
src/domain/filter-search.ts
src/domain/filter-analysis.ts
src/search/question-search-values.ts
src/search/question-search-backfill.ts
src/search/filter-search-service.ts
src/search/filter-ranking.ts
src/ai/filter-analysis/prompts.ts
src/ai/filter-analysis/schemas.ts
src/ai/filter-analysis/analyzer.ts
src/study/study-context-package.ts
```

Candidate routes if UI needs JSON endpoints:

```text
src/app/api/admin/filter-search/route.ts
src/app/api/admin/filter-analysis/route.ts
```

Server Actions are acceptable for admin review mutations. Route Handlers are preferable for paginated/searchable JSON endpoints.

## Auth, Security, And Operations

- Admin diagnostics and analyzer/review APIs require admin auth.
- Student-shaped lab routes remain private/user-owned.
- Provider keys, raw prompts, raw RAG payloads, and external source credentials stay server-only.
- Logs go through `src/lib/logger` inside app code.
- Tool/evaluator scripts may print concise operator output and write structured reports.
- D: report paths may appear in local operator logs and docs/handoff, but not in student UI.
- No broad web crawler is introduced by this plan.
- No helper backfill should run automatically during page render or request/response cycles.

## Validation Plan

### Unit Tests

- normalization, accent/case/punctuation handling;
- tokenization and alias extraction;
- official path hash/evidence compacting;
- parenthetical alias and namespaced acronym generation;
- short acronym guard and inside-word substring suppression;
- broad versus compound Petrobras ranking;
- strategy field selection and banca AND constraints;
- distinct count query builder behavior with duplicate helper rows;
- analyzer schema membership checks for candidate ids;
- deep-search schema facts versus estimates;
- context packager deduplication and budget rules.

### Service Tests

- backfill dry-run reports planned row counts without writes;
- backfill upserts helper rows idempotently and resumes without duplicates;
- helper query returns candidate groups with distinct counts;
- example sampling joins only after helper candidate ids are bounded;
- evaluator helper mode writes report with counts/examples;
- analyzer fixture output validates and rejects invented ids/counts;
- context package excludes noise and preserves warnings;
- existing study generation works without analyzer context.

### Migration And Static Validation

- `npx.cmd prisma validate`.
- `npx.cmd prisma generate` after schema changes.
- `npx.cmd prisma migrate deploy` when migrations exist.
- `npm.cmd run test`.
- `npm.cmd run typecheck`.
- `npm.cmd run build` if app/UI/schema code changes.
- `node --check tools/tecconcursos/src/evaluate-filter-resolution.mjs` or the new helper evaluator script.
- Audit no changed page render performs broad scans over `questions`.
- Audit raw `questions` metadata is not overwritten.

### Operational Smokes

- Run helper backfill dry-run with a tiny limit.
- Run helper backfill with a tiny limit only after dry-run review.
- Run helper-backed evaluator for `Petrobras` and `BB` with examples enabled.
- Run full standard query wrapper/report after helper coverage is sufficient.
- Confirm reports land under D: and do not write huge artifacts to git.

### Browser Smokes

Run only after UI changes:

- `/admin/questions` helper diagnostics load with bounded results.
- `/admin/rag` shows helper/analyzer context when present.
- `/admin/study-lab` can inspect context package before generation.
- Existing `/plans`, `/cadernos`, `/simulados` lab flows still work without analyzer context.
- Admin/private route boundaries remain enforced by middleware.

## Phased Implementation

### Phase A: Baseline And Schema Design

- Validate current Prisma schema health.
- Confirm current evaluator behavior and reports as baseline.
- Add domain constants/types for helper version, source fields, strategies, match tiers, and ranking semantics.
- Prepare migration for `QuestionSearchValue` and required SQL indexes.

### Phase B: Helper Backfill

- Implement normalization/value extraction for all required source fields.
- Implement compact official evidence attachment using spec 006 harvest/resolver evidence when available.
- Add worker entry `question_search_values` with dry-run, limit, resume, helper version, and progress options.
- Add tests for idempotent upsert and duplicate prevention.

### Phase C: Deterministic Search And Examples

- Implement strategy-aware search service.
- Implement candidate grouping, ranking, distinct count, and bounded example sampling.
- Add tests for standard query/ranking cases.
- Update or add evaluator script to use helper data and examples.

### Phase D: Prompt Builders And Schemas

- Convert prompt assets into production prompt builders and strict Zod schemas.
- Add prompt version constants and drift tests.
- Add fixture/mock analyzer and deep-search validation tests.
- Keep real provider calls disabled or admin/lab-only until review gates are ready.

### Phase E: Analyzer/Deep-Search Audit

- Add analyzer execution service behind existing structured-output provider boundary if selected for this slice.
- Log analyzer/deep-search calls to `AiGenerationLog` and/or machine-readable reports.
- Add optional durable review table only if admin review state cannot be represented by logs/reports for the slice.

### Phase F: Context Package And Lab Integration

- Implement deterministic study context packager.
- Store package summaries in `RagRetrieval.retrievalSettings` and `AiGenerationLog.requestSummary` where useful.
- Add admin/lab diagnostic views for deterministic candidates, analyzer decisions, context package, warnings, and approval state.
- Keep generation integration lab-gated and compatible with existing RAG generation paths.

### Phase G: Benchmarks And Closeout

- Run helper-backed benchmarks for standard queries.
- Compare local distinct counts with TecConcursos official counts and explain divergences.
- Run validation and browser smokes as applicable.
- Update docs, handoff, roadmap, and next spec prompt.

## Risks And Mitigations

- **Helper table size grows too large**: store compact rows only, avoid body/assets, version backfills, and measure row counts in dry-run before full write.
- **Postgres index performance is insufficient**: start with trigram/tsvector/btree indexes and benchmark standard queries; defer Elastic/OpenSearch unless data proves it necessary.
- **Counts still overlap**: enforce `COUNT(DISTINCT question_id)` and test duplicate helper rows.
- **Official harvest mismatch**: treat official evidence as ranking/provenance, not a hard dependency for free search.
- **Analyzer overconfidence**: schemas constrain candidate ids/counts; admin review remains required before automatic student-facing use.
- **Prompt drift**: version constants and fixture tests detect schema/prompt mismatch.
- **Deep-search scope creep**: first slice analyzes supplied/cached evidence only; no live broad crawler.
- **RAG regression**: existing materia/banca retrieval path remains default and tested without analyzer context.
- **Windows Prisma locks**: stop Node/Next processes before `prisma generate` if EPERM occurs.
- **Low local disk**: keep D: reports, avoid `.next` churn when not needed, and use bounded smokes.

## Documentation Closeout

Before implementation is reported complete, update:

- `docs/architecture.md` with helper-search, analyzer, deep-search, and context-package boundaries.
- `docs/domain-model.md` with `QuestionSearchValue` and any analyzer/deep-search review entities actually added.
- `docs/handoff.md` with validation commands, report paths, helper version, benchmark results, blockers, and next steps.
- `docs/roadmap.md` with spec 007 progress and remaining rollout gates.
- `docs/next-spec-prompt.md` with the next Spec Kit command, likely `/speckit-tasks` for this plan after planning is accepted.
- `docs/prompt-assets/README.md` only if production prompt versions intentionally diverge from the docs-first assets.
- `docs/prompt-playbook-filter-study-generation.md` if implementation changes the pipeline order or acceptance gates.
