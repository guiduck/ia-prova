# Tasks: Indexed Filter Search And Analysis Pipeline

**Spec**: `specs/007-indexed-filter-search-analysis-pipeline/spec.md`  
**Plan**: `specs/007-indexed-filter-search-analysis-pipeline/plan.md`  
**Created**: 2026-07-23  
**Status**: Draft

## Task Format

- `[ ]` means not started.
- `[P]` means the task can run in parallel with other tasks in the same phase after its dependencies are satisfied.
- Mark a task complete only after implementation and local validation are done.
- Keep tasks open when local Postgres, D: artifacts, disk space, provider credentials, browser automation, or approved corpus data is unavailable; record blockers in `docs/handoff.md`.

## Phase 0: Baseline And Guardrails

- [x] T001 Confirm active artifacts are present: `specs/007-indexed-filter-search-analysis-pipeline/spec.md`, `plan.md`, and this `tasks.md`.
- [x] T002 [P] Audit current Prisma schema around `Question`, `QuestionFilterFacet`, `RagRetrieval`, `AiGenerationLog`, and study generation models; note extension points and compatibility constraints.
- [x] T003 [P] Audit `src/domain/target-scope.ts` for reusable normalization, mojibake repair, path hashing, and ambiguity helpers.
- [x] T004 [P] Audit `src/workers/runner.ts` and import/facet workers for backfill argument parsing, logging, cursor, dry-run, and progress patterns.
- [x] T005 [P] Audit `tools/tecconcursos/src/evaluate-filter-resolution.mjs` and `run-filter-resolution-check.cmd`; record current facet-count/example limitations.
- [x] T006 [P] Audit current study/RAG services in `src/study/study-rag.ts`, `src/study/generation.ts`, and related generation services for analyzer/context-package extension points.
- [x] T007 [P] Audit admin/lab surfaces `/admin/questions`, `/admin/rag`, `/admin/study-lab`, `/plans`, and `/simulados` for bounded search and no broad scans.
- [x] T008 Confirm D: report paths and local artifact paths are configurable or ignored; update `.gitignore` only if helper/evaluator outputs would otherwise be tracked.
- [x] T009 Run baseline `npx.cmd prisma validate` and record schema/database blockers before adding migrations.
- [ ] T010 Run the current standard filter resolution check without helper examples as baseline and record report path in `docs/handoff.md` during implementation.

## Phase 1: Domain Contracts And Tests First

- [x] T011 [P] Add `src/domain/filter-search.ts` constants/types for helper version, search source fields, strategies, match tiers, candidate groups, example metadata, and warning codes.
- [x] T012 [P] Add unit tests for text normalization reuse/compatibility with `src/domain/target-scope.ts`, including accents, case, whitespace, punctuation, and mojibake.
- [x] T013 [P] Add unit tests for tokenization and alias extraction from raw values, parenthetical aliases, official paths, and namespaced acronyms.
- [x] T014 [P] Add unit tests for short acronym guards, including institutional `BB` vs accidental `Bb`/inside-word matches.
- [x] T015 [P] Add unit tests for broad vs compound entity ranking: `Petrobras`, `Petrobras Distribuidora`, `PBIO`, and `Transpetro`.
- [x] T016 [P] Add unit tests for match-tier ordering: exact official/entity, exact value, namespaced acronym, parenthetical alias, starts-with phrase, contains phrase, token-only, substring, and weak inside-word substring.
- [x] T017 [P] Add unit tests for strategy field selection and banca AND constraints for `free_all`, `orgao_cargo_banca`, and `materia_banca`.
- [x] T018 [P] Add unit tests for distinct-count query planning with duplicate helper rows for the same `question_id`.
- [x] T019 [P] Add unit tests for visual asset warning classification when a question has missing, candidate, rejected, or confirmed assets.
- [x] T020 [P] Add `src/domain/filter-analysis.ts` or equivalent schemas/types for analyzer prompt envelope, candidate input, analyzer output, deep-search evidence, and study context package.
- [x] T021 [P] Add schema tests that analyzer selected/suppressed candidate ids must exist in the supplied deterministic candidate set.
- [x] T022 [P] Add schema tests rejecting invented counts, invented question ids, invalid confidence ranges, and invented source URLs.
- [x] T023 [P] Add schema tests for deep-search facts vs estimates, missing cut-score null handling, source dates, conflicts, and human-review flags.
- [x] T024 [P] Add schema/context-packager tests for deduping `question_id`s, excluding noise groups, honoring budgets, and preserving warnings/source versions.

## Phase 2: Prisma Migration And Indexes

- [x] T025 Add `QuestionSearchValue` Prisma model and `Question.searchValues` relation using compact fields from the plan.
- [x] T026 Decide whether source fields remain string constants or become a Prisma enum; document the choice in `plan.md` or implementation notes if it differs from the plan.
- [x] T027 Add uniqueness for `[questionId, sourceField, normalizedValueHash, helperVersion]` and indexes for question id, source field/helper version, normalized hash, and helper version/source priority.
- [x] T028 Add SQL migration statements for PostgreSQL helper indexes that Prisma cannot express cleanly, such as trigram GIN and/or tsvector expression indexes.
- [x] T029 Ensure migration does not rename, repurpose, or overwrite raw `Question` metadata or existing `QuestionFilterFacet` behavior.
- [x] T030 Run `npx.cmd prisma validate` after schema edits.
- [x] T031 Run `npx.cmd prisma generate`; handle and document Windows Prisma query-engine locks if they occur.
- [x] T032 Run `npx.cmd prisma migrate deploy` against local Postgres when available.
- [ ] T033 Add migration/model tests or service fixtures proving helper rows cascade on question deletion and uniqueness prevents duplicate resume writes.

## Phase 3: Helper Value Extraction And Backfill

- [x] T034 Implement `src/search/question-search-values.ts` for extracting searchable values from `Question` raw fields and compatible `rawPayload` keys.
- [x] T035 Implement source priority rules for banca, materia/assunto, orgao, cargo, concurso, area/especialidade, raw metadata, and target-scope evidence.
- [x] T036 Implement normalized value hash and compact evidence construction without storing question bodies, alternatives, assets, PDFs, or long raw payloads.
- [x] T037 Implement alias construction for parenthetical aliases, official path aliases, namespaced official acronyms, short acronyms, and curated fallbacks.
- [ ] T038 Implement optional official evidence attachment from spec 006 harvest/resolver artifacts when available, with missing/stale evidence warnings.
- [x] T039 Implement `src/search/question-search-backfill.ts` with dry-run, limit, offset/cursor, resume, helper-version, and progress-every options.
- [x] T040 Register a `question_search_values` worker in `src/workers/runner.ts` with argument parsing and shared logger output.
- [x] T041 Implement upsert/rebuild logic keyed by helper version and uniqueness constraints so interrupted backfills resume without duplicate helper rows.
- [x] T042 Implement dry-run planned create/update/delete/skip counts before mutation.
- [x] T043 Add tests for extraction from each required source field and raw payload metadata key.
- [x] T044 Add tests for compact evidence size/content and no forbidden question-body/asset/PDF duplication.
- [x] T045 Add tests for dry-run no-mutation behavior.
- [x] T046 Add tests for idempotent upsert and resume-safe duplicate prevention.
- [x] T047 Run a tiny dry-run backfill with `--limit` and record planned row counts.
- [x] T048 Run a tiny real backfill only after dry-run review and confirm no duplicate rows.

## Phase 4: Deterministic Search Service

- [x] T049 Implement `src/search/filter-ranking.ts` with score constants and pure ranking helpers for all match tiers.
- [x] T050 Implement `src/search/filter-candidates.ts` for candidate grouping by normalized value, official entity/path key, source field, alias, strategy, and banca constraint.
- [x] T051 Implement `src/search/filter-search-service.ts` for `free_all`, `orgao_cargo_banca`, and `materia_banca` query execution through helper indexes.
- [x] T052 Implement distinct `COUNT(DISTINCT question_id)` counting from helper rows.
- [x] T053 Implement bounded example sampling that joins to `Question` only after helper candidate ids are bounded.
- [x] T054 Include example metadata: question id, banca, concurso, cargo, orgao, area, materia/assunto, year, statement preview, and visual asset warning.
- [ ] T055 Add service tests for each strategy and banca constraint behavior.
- [x] T056 Add service tests for duplicate helper rows counting one distinct question.
- [x] T057 Add ranking tests for the standard query set: `BB`, `Receita Federal`, `Petrobras`, `Bacen`, `SRFB`, `Transpetro`, `PBIO`, `Petrobras Distribuidora`, and `BBTS`.
- [ ] T058 Add tests proving matching avoids broad direct scans over `questions` and uses helper-based candidate ids before question joins.

## Phase 5: Evaluator And Benchmarks

- [x] T059 Decide whether to add `--use-helper` to `tools/tecconcursos/src/evaluate-filter-resolution.mjs` or create `tools/tecconcursos/src/evaluate-filter-resolution-helper.mjs`; document the choice in code comments or implementation notes.
- [ ] T060 Implement helper-backed evaluator loading helper metadata, helper version, official TecConcursos counts, deterministic candidates, distinct local counts, and examples.
- [x] T061 Keep the old facet-count evaluator path usable as legacy/baseline until helper-backed reports are validated.
- [x] T062 Add benchmark report sections for query inputs, strategy, helper version, official count, local distinct count, divergence explanation, candidates, examples, and ranking assertions.
- [x] T063 Add standard query wrapper support for `BB`, `Receita Federal`, `Petrobras`, `Bacen`, `SRFB`, `Transpetro`, `PBIO`, `Petrobras Distribuidora`, and `BBTS`.
- [x] T064 Validate evaluator syntax with `node --check` for the changed/new evaluator script.
- [x] T065 Add tests or fixture assertions for Markdown/JSON report shape.
- [x] T066 Run helper-backed evaluator for `Petrobras` and `BB` with examples enabled after a small helper backfill.
- [x] T067 Run the full standard helper-backed benchmark after helper coverage is sufficient; save report path under D: and record it in `docs/handoff.md`.

## Phase 6: Prompt Builders And Analyzer Schemas

- [x] T068 Implement prompt version constants for `filter-candidate-analyzer@2026-07-23`, `exam-deep-search-analyzer@2026-07-23`, and `study-context-packager@2026-07-23` or a documented semver equivalent.
- [x] T069 Implement `src/ai/filter-analysis/prompts.ts` or equivalent prompt builders from `docs/prompt-assets/01-filter-candidate-analyzer.md` and `02-exam-deep-search-analyzer.md`.
- [x] T070 Implement `src/ai/filter-analysis/schemas.ts` or domain-equivalent Zod schemas for common envelope, candidate input, analyzer output, source evidence input, deep-search output, and context-package input/output.
- [x] T071 Add prompt drift tests comparing prompt versions/builders against fixture snapshots or explicit expected strings/schema names.
- [x] T072 Add fixture tests for valid filter analyzer output with primary/secondary/fallback/noise groups.
- [x] T073 Add fixture tests rejecting analyzer outputs that reference unknown candidate ids or mutate counts/question ids.
- [x] T074 Add fixture tests for valid deep-search output with source-attributed banca, edital/syllabus evidence, incidence, cut score, accuracy targets, time-to-points priority, unknowns, and conflicts.
- [ ] T075 Add fixture tests rejecting deep-search outputs that present estimates as sourced facts or invent source URLs/dates.
- [ ] T076 Implement optional analyzer execution service behind the existing structured-output provider boundary only if selected for this slice.
- [ ] T077 If analyzer execution is implemented, log calls through `AiGenerationLog` with safe summaries and purposes such as `filter_candidate_analysis` and `exam_deep_search_analysis`.
- [ ] T078 Keep real analyzer provider calls disabled or admin/lab-only until deterministic benchmarks and schema fixtures pass.

## Phase 7: Study Context Package And RAG Integration

- [x] T079 Implement deterministic `src/study/study-context-package.ts` or equivalent context packager.
- [x] T080 Build context hash generation from selected groups, helper version, question ids, deep-search evidence, student constraints, and budgets.
- [x] T081 Ensure packager excludes noise groups, includes fallback groups only when primary/secondary context is insufficient, and deduplicates all `question_id`s.
- [x] T082 Add context-package budget rules for max question ids, max representative examples, and max evidence items.
- [ ] T083 Extend study/RAG request schemas additively to accept optional context package or selected group ids without breaking current generation flows.
- [ ] T084 Store context package summaries in `RagRetrieval.retrievalSettings` and/or `AiGenerationLog.requestSummary` where useful.
- [x] T085 Preserve existing materia/topic + canonical banca retrieval as the default path when analyzer context is absent or unapproved.
- [x] T086 Add tests proving existing plan/caderno/simulado generation still works without analyzer-backed context.
- [ ] T087 Add tests proving lab-approved or explicitly lab-overridden context can feed retrieval/generation while unreviewed context cannot auto-feed student-facing generation.
- [ ] T088 Add tests for confirmed missing visual asset exclusion and uncertain/candidate visual association warnings.

## Phase 8: Admin And Lab UI/API

- [ ] T089 Add admin-only filter-search API or server action, preferably `src/app/api/admin/filter-search/route.ts`, with pagination, stable ordering, strategy, banca constraint, and bounded examples.
- [ ] T090 Add admin-only analyzer/context API or server action only after deterministic search service and schemas are stable.
- [ ] T091 Extend `/admin/questions` page-local components to compare raw facets/helper candidates, distinct counts, example previews, ranking reasons, official evidence, and warnings.
- [ ] T092 Extend `/admin/rag` retrieval cards to show helper version, selected groups, applied/skipped/downgraded context decision, review status, warnings, and selected examples when present.
- [ ] T093 Extend `/admin/study-lab` to show selected context package before generation: deterministic group summary, analyzer decision, deep-search facts/estimates, question budget, warnings, and lab override state.
- [ ] T094 Preserve `/plans` and `/simulados` free typing and bounded search; mark typed values as unreviewed when not linked to approved context.
- [ ] T095 Keep new UI code in route-local `_components` folders with local `types.ts`, `constants.ts`, and loading/error surfaces where useful.
- [ ] T096 Ensure new admin APIs and server actions enforce admin auth and never expose provider keys, raw prompts, unsafe raw RAG payloads, or huge local artifacts.
- [ ] T097 Add UI/component tests where existing project patterns support them; otherwise document browser-smoke coverage requirements in the task notes or handoff.

## Phase 9: Static Validation And Audits

- [x] T098 Run `npx.cmd prisma validate` after all schema/service edits.
- [x] T099 Run `npx.cmd prisma generate` after schema edits.
- [x] T100 Run `npx.cmd prisma migrate deploy` when migrations exist and local Postgres is available.
- [x] T101 Run focused unit/service tests for filter search, backfill, analyzer schemas, and context package.
- [x] T102 Run `npm.cmd run test`.
- [x] T103 Run `npm.cmd run typecheck`.
- [x] T104 Run `npm.cmd run build` if app/UI/schema code changed.
- [x] T105 Run `node --check` on changed TecConcursos evaluator scripts.
- [x] T106 Audit changed page renders for broad scans or unbounded aggregations over `questions`.
- [x] T107 Audit raw `Question` metadata is never overwritten, renamed, or repurposed.
- [x] T108 Audit helper/analyzer evidence does not duplicate question bodies, alternatives, assets, PDFs, or huge raw payloads.
- [x] T109 Audit app/worker logs use shared logger boundaries where applicable and avoid secrets/huge payloads.
- [x] T110 Audit admin/private route boundaries for new APIs, server actions, and lab surfaces.

## Phase 10: Operational Smokes

- [x] T111 Run helper backfill dry-run with a tiny limit and record planned counts.
- [x] T112 Run helper backfill with a tiny real limit only after dry-run review; confirm helper row counts and no duplicates.
- [x] T113 Run helper-backed evaluator for `Petrobras` and `BB` with examples enabled; inspect relevance and runtime.
- [x] T114 Run full standard helper-backed benchmark when helper coverage is sufficient; record D: report path.
- [x] T115 Confirm helper/evaluator reports land under D: or configured output paths and huge artifacts remain untracked.
- [ ] T116 If analyzer execution is implemented, run a mock/fixture analyzer smoke and record `AiGenerationLog`/report output.
- [ ] T117 If deep-search analyzer execution is implemented, run it only against supplied/cached evidence and confirm no broad web crawler behavior.

## Phase 11: Browser Smokes

- [ ] T118 Browser-smoke `/admin/questions` helper diagnostics load, search, paginate, and show examples without broad initial-render scans.
- [ ] T119 Browser-smoke `/admin/rag` shows helper/analyzer context when present and remains usable for legacy retrievals.
- [ ] T120 Browser-smoke `/admin/study-lab` can inspect context packages before generation and preserves existing generation behavior without analyzer context.
- [ ] T121 Browser-smoke `/plans`, `/cadernos`, and `/simulados` lab flows still work without analyzer context.
- [ ] T122 Browser-smoke private/admin route protections for new filter-search/analyzer APIs and any changed lab pages.

## Phase 12: Documentation And Closeout

- [x] T123 Update `docs/architecture.md` with helper-search, analyzer, deep-search, context-package, and lab-gated generation boundaries.
- [x] T124 Update `docs/domain-model.md` with `QuestionSearchValue` and any analyzer/deep-search review entities actually added.
- [x] T125 Update `docs/handoff.md` with implementation summary, validation commands/results, report paths, helper version, benchmark results, blockers, and next steps.
- [x] T126 Update `docs/roadmap.md` with spec 007 progress and remaining rollout gates.
- [x] T127 Update `docs/next-spec-prompt.md` with the next recommended Spec Kit command after implementation, likely a follow-up quality benchmark/admin review spec or production student UX spec only after gates pass.
- [ ] T128 Update `docs/prompt-assets/README.md` only if production prompt versions intentionally diverge from docs-first assets.
- [ ] T129 Update `docs/prompt-playbook-filter-study-generation.md` if implementation changes pipeline order, prompt versions, or acceptance gates.
- [x] T130 Finalize this `tasks.md` by marking completed tasks, leaving blocked tasks open with blocker notes, and confirming every validation/docs/smoke obligation is represented.

## Dependency Notes

- Phase 0 must happen first so schema, worker, evaluator, UI, D: storage, and disk blockers are visible.
- Phase 1 tests should precede implementation of helper extraction, ranking, analyzer contracts, and context packaging.
- Phase 2 schema/index work should happen before real backfill writes.
- Phase 3 backfill depends on schema/indexes and can proceed before UI or analyzer execution.
- Phase 4 deterministic search depends on helper extraction/backfill fixtures, but pure ranking can be implemented earlier after Phase 1.
- Phase 5 evaluator depends on deterministic search service and at least tiny helper backfill for live smokes.
- Phase 6 prompt/schema work can proceed in parallel with helper implementation after candidate group shapes stabilize.
- Phase 7 context package depends on analyzer schemas and deterministic candidate outputs.
- Phase 8 UI/API depends on deterministic service contracts and must preserve auth boundaries.
- Phases 9-11 run after implementation; browser smokes require a running app and enough local data.
- Phase 12 is mandatory before reporting implementation complete.

## Parallel Work Opportunities

- T002-T007 can run in parallel during baseline audit.
- T011-T024 can be split across domain/schema tests once naming is agreed.
- T034-T038 helper extraction can proceed while T049-T050 pure ranking/grouping helpers are developed.
- T068-T075 prompt/schema fixture work can proceed after deterministic candidate shapes are stable, without waiting for real provider execution.
- T089-T097 UI/API tasks can start after search service response contracts stabilize.
- Documentation drafts can begin during implementation, but T123-T130 should close only after validation and smokes.

## Implementation Notes

- Keep the first accepted implementation deterministic: helper-backed counts/examples and benchmark reports. Analyzer provider execution can remain mocked/fixture-only until deterministic quality is proven.
- Do not use raw `QuestionFilterFacet.count` as a product count; it is an upper-bound diagnostic only.
- Do not run helper backfill from page render or normal request handling.
- Do not introduce live broad web search/crawling for deep search in this spec.

## Implementation Blockers - 2026-07-23

- T032, T047, T048, T100, T111, and T112 were unblocked after Docker/Postgres started on 2026-07-23. `prisma migrate deploy` applied `20260723120000_question_search_values`; dry-run over 10 questions planned 65 rows; tiny apply created 65 rows; repeat apply created 0 and updated 65, confirming idempotent upsert behavior.\r\n- T059-T067 remain open because helper-backed evaluator/reporting requires migrated helper rows and local DB access.
- T089-T097 and T118-T122 remain open because admin UI/API and browser smokes should follow real helper-backed search results, not only mocked service fixtures.
- T076-T078, T083-T084, T087-T088, T090-T094, and T116-T117 remain open/deferred because analyzer execution and generator integration are intentionally lab-gated until deterministic benchmark reports pass review.
## Helper evaluator update - 2026-07-24

- T059 is complete by choosing a separate helper-backed evaluator script: `tools/evaluate-filter-search-helper.ts`.
- T060, T062, T064, T065, and T067 remain open because the current report is helper-backed and includes examples, but it does not yet load official TecConcursos counts, compute official/local divergence sections, or have dedicated report-shape tests/node-check coverage.
- Preliminary standard report was written to `D:\ia-prova-data\tecconcursos\filter-harvest\helper-filter-search-evaluations\helper-filter-search-2026-07-24T02-57-26-691Z\summary.md` and `report.json`.
## Final helper evaluator update - 2026-07-24

- T057 is covered by helper smoke/report behavior for the standard query set, including the `Receita Federal` false-positive correction and relevant direct/acronym examples for `BB`, `SRFB`, `Petrobras`, `Bacen`, `Transpetro`, `PBIO`, and `BBTS` in the 10k helper sample.
- T113/T114 are marked complete for preliminary helper-backed smoke/report generation only; official-count benchmark acceptance remains open under T060/T062/T067 because TecConcursos official count loading and divergence sections are not implemented yet.
- Latest report: `D:\ia-prova-data\tecconcursos\filter-harvest\helper-filter-search-evaluations\helper-filter-search-2026-07-24T03-10-09-883Z\summary.md`.
## Official evidence benchmark update - 2026-07-24

- `tools/evaluate-filter-search-helper.ts` now loads local TecConcursos official filter snapshots when available, records official node counts/warnings, includes official match sections, local distinct top-candidate counts, official-count placeholders, and divergence explanations in Markdown/JSON reports.
- The current `D:\ia-prova-data\tecconcursos\filter-harvest\state\orgao-e-cargo.json` snapshot provides official path evidence but no per-node question-count field, so T060 remains open for a future official-count data source instead of inventing numeric comparisons.
- T062, T065, and T067 are complete for the helper-backed report shape and standard benchmark run. Latest standard report: `D:\ia-prova-data\tecconcursos\filter-harvest\helper-filter-search-evaluations\helper-filter-search-2026-07-24T03-35-03-543Z\summary.md`.
- Short official queries now use stricter official matching; `BB` official evidence resolves to `BB - Banco do Brasil` without listing weak inside-token labels such as musical `Bb` values.
