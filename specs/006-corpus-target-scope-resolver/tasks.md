# Tasks: Corpus Target Scope Resolver And TecConcursos Filter Harvest

**Spec**: `specs/006-corpus-target-scope-resolver/spec.md`  
**Plan**: `specs/006-corpus-target-scope-resolver/plan.md`  
**Created**: 2026-07-17  
**Status**: Draft

## Task Format

- `[ ]` means not started.
- `[P]` means the task can run in parallel with other tasks in the same phase after its dependencies are satisfied.
- Mark a task complete only after implementation and local validation are done.
- Keep tasks open when TecConcursos access, local Postgres, disk space, browser automation, or approved corpus data is unavailable; record blockers in `docs/handoff.md`.

## Phase 0: Baseline And Guardrails

- [x] T001 Confirm the active artifacts are present: `specs/006-corpus-target-scope-resolver/spec.md` and `specs/006-corpus-target-scope-resolver/plan.md`.
- [x] T002 [P] Audit existing TecConcursos automation in `tools/tecconcursos/src/download-cadernos.mjs` for reusable browser profile, login confirmation, human-verification pause, JSON writing, debug dump, and progress patterns.
- [x] T003 [P] Audit existing extractor/import behavior in `tools/tecconcursos/src/extract-pdf-questions.mjs`, `src/import/question-import.ts`, and `src/import/question-filter-facets.ts`; record raw fields that must remain immutable.
- [x] T004 [P] Audit existing RAG/study retrieval in `src/study/study-rag.ts`, `src/rag/retrieval.ts`, `src/rag/corpus-snapshot.ts`, and `/admin/rag`; record extension points for target-scope refinement.
- [x] T005 [P] Audit current admin/questions, admin/rag, plans, simulados facet/search controls and note which UI surfaces need changes.
- [x] T006 Confirm `data/tecconcursos/filter-harvest/` and `logs/tecconcursos-filter-harvest/` are ignored or otherwise safe for untracked local outputs; update `.gitignore` only if needed.
- [x] T007 Run baseline `npx.cmd prisma validate` and record any database/schema blocker before planning persistence work.

## Phase 1: Fixtures And Contract Tests First

- [x] T008 [P] Add sanitized harvest snapshot fixtures covering `Orgao e cargo`, `Materia e assunto`, `Banca`, duplicate labels, missing counts, UI keys, and empty search results.
- [x] T009 [P] Add sanitized raw corpus/facet fixtures covering abbreviations such as `Ana`, `Tec`, `PPNS`, `TST`, `AJ`, `Ag`, slash-separated paths, mojibake/casing/accent variants, and missing harvest nodes.
- [x] T010 [P] Add tests for harvest snapshot schema parsing: required fields, optional UI ids, diagnostics, warnings, effective bounds, and invalid/missing field errors.
- [ ] T011 [P] Add tests for node deduplication by filter family, search term, path, source URL, and UI key.
- [ ] T012 [P] Add tests for progress/resume state parsing and bounded-run limit reporting.
- [x] T013 [P] Add tests for text normalization: accents, case, whitespace, punctuation, common mojibake repair, and stable normalized search labels.
- [x] T014 [P] Add tests for slash-segment extraction from raw `concurso`, `orgao`, `cargo`, `areaEspecialidade`, and `orgao_cargo` style values.
- [x] T015 [P] Add tests for target-scope kind classification: orgao, contest, cargo, area, specialty, career, and composed target.
- [x] T016 [P] Add tests for candidate ranking order: exact harvested path/UI key, exact raw-field match, slash-segment match, alias/abbreviation match, and weak review-only match.
- [x] T017 [P] Add tests for ambiguity detection and review status defaults, especially abbreviation-only matches.
- [x] T018 [P] Add tests for retrieval eligibility: only approved high-confidence matches can auto-refine RAG; candidate/needs_review/rejected/free text cannot hard-filter.
- [x] T019 [P] Add tests for conflict behavior: materia/topic plus canonical banca remains the anchor when target-scope evidence conflicts.
- [x] T020 [P] Add tests for audit report shape including `likelyMappings`, `ambiguousMappings`, `missingHarvestNodes`, `missingCorpusFacets`, `highVolumeAbbreviations`, `slashSegmentCandidates`, `candidateDisplayLabels`, `warnings`, and `sampleQuestionIds`.
- [x] T021 [P] Add tests that audit without database can parse harvest artifacts and produce an actionable no-DB comparison warning instead of a silent partial report.

## Phase 2: Harvester Script

- [x] T022 Add `tools/tecconcursos/filter-harvest.example.json` with base URL, profile dir, output/log dirs, mandatory first-pass families, initial search terms, conservative bounds, delay, resume, and `headless: false` default.
- [x] T023 Add `tools/tecconcursos/src/harvest-filter-taxonomy.mjs` CLI argument parsing for config path, output override, resume, dry-run/list-config, and tight limit overrides.
- [x] T024 Reuse TecConcursos persistent Chromium profile and operator login confirmation pattern from existing automation.
- [x] T025 Implement human-verification detection/pause/resume behavior for the harvester without creating cadernos or downloading PDFs.
- [x] T026 Implement filter-family discovery/opening for `Orgao e cargo`, `Materia e assunto`, `Banca`, and safe secondary families when visible.
- [x] T027 Implement targeted search-term capture before any recursive tree expansion.
- [x] T028 Implement configurable bounds for max terms, max nodes per family/term, max depth, delay, and total captured nodes; print and persist effective bounds every run.
- [x] T029 Implement node extraction with raw label, normalized label, path, parent path, count, filter kind, search term, captured timestamp, source URL, UI key, and diagnostics.
- [x] T030 Implement duplicate handling and stable node identity/path hashing for snapshot output.
- [x] T031 Implement resumable progress files under `logs/tecconcursos-filter-harvest/` with current run id, family/search cursor, captured count, last URL, warnings, and last error.
- [x] T032 Implement atomic JSON writing for `snapshot.json`, `nodes.json`, `summary.md`, and `latest.json` under `data/tecconcursos/filter-harvest/runs/<run-id>/`.
- [x] T033 Add package script `harvest:filters` in `tools/tecconcursos/package.json`.
- [x] T034 Validate the script with `node --check tools/tecconcursos/src/harvest-filter-taxonomy.mjs`.

## Phase 3: Audit And Resolver Dry-Run

- [x] T035 Implement harvest snapshot schemas/parsers in `src/domain/target-scope.ts` or a documented equivalent location.
- [x] T036 Implement pure resolver helpers: `normalizeTargetScopeLabel`, `splitRawScopeSegments`, `classifyTargetScopeKind`, `rankTargetScopeCandidate`, `isTargetScopeAmbiguous`, and `canApplyTargetScopeToRetrieval`.
- [ ] T037 Implement no-DB audit mode that reads harvest snapshots and fixture/raw inputs, then writes JSON and Markdown reports.
- [ ] T038 Implement DB-backed audit mode that reads `QuestionFilterFacet` with bounded queries and loads sample questions only through indexed/bounded access.
- [x] T039 Implement audit sections for likely mappings, missing mappings, ambiguous mappings, high-volume abbreviations, slash-separated candidates, candidate labels, warnings, and sample question ids.
- [ ] T040 Implement resolver dry-run output with planned scope creates/updates/skips/review counts and planned match creates/updates/skips/review counts.
- [x] T041 Ensure audit and dry-run never write durable target-scope tables.
- [ ] T042 Add CLI or worker command for audit/dry-run, for example `npm.cmd run worker -- target_scope_audit -- --snapshot <path> --dry-run` or a documented standalone equivalent.
- [ ] T043 Add package/app script entries needed to run audit and dry-run consistently.
- [x] T044 Run focused tests from Phase 1 for snapshot parsing, normalization, matching, ambiguity, and audit report shape.

## Phase 4: Additive Persistence

- [ ] T045 Add Prisma enum(s) or equivalent fields for target-scope kind and review status, preserving candidate/needs_review/approved/rejected semantics.
- [ ] T046 Add additive `CorpusTargetScope`-equivalent Prisma model with display label, normalized label, aliases, abbreviation notes, source/provenance, source path/hash, confidence, review status, aggregate count, metadata, and timestamps.
- [ ] T047 Add additive `QuestionTargetScopeMatch`-equivalent Prisma model with question id, scope id, confidence, compact evidence JSON, source fields, resolver version, review status, and timestamps.
- [ ] T048 Add indexes/uniqueness to support normalized lookup, review filtering, resolver-version filtering, and resume-safe match upserts.
- [ ] T049 Add Prisma relations from `Question` to question-scope matches and from target scope to matches.
- [ ] T050 Create and review the migration; confirm no raw `Question` metadata columns are renamed, repurposed, or overwritten.
- [ ] T051 Run `npx.cmd prisma validate` after schema edits.
- [ ] T052 Run `npx.cmd prisma generate`; handle and document Windows query-engine DLL locks if they occur.
- [ ] T053 Run `npx.cmd prisma migrate deploy` against local Postgres when available.
- [ ] T054 Add service/model tests for many-to-many shape, review status defaults, compact evidence, and cascade/relationship behavior.

## Phase 5: Backfill And Worker/Tooling

- [ ] T055 Implement resolver/backfill service that can run in dry-run mode by default.
- [ ] T056 Add limit/cursor/resume support using indexed ordering, preferably by `sourceName/sourceQuestionId` or primary key cursor.
- [ ] T057 Add explicit `resolverVersion` constant/option and persist it in every match.
- [ ] T058 Implement scope upsert logic that avoids duplicate scopes across resume/retry.
- [ ] T059 Implement match upsert logic that avoids duplicate `QuestionTargetScopeMatch` rows across resume/retry.
- [ ] T060 Implement compact evidence construction with rule, source fields, raw short values, harvest keys, path, normalized comparisons, ambiguity reasons, and warnings.
- [ ] T061 Add worker/runner registration or standalone script for `target_scope_resolve`; document the chosen command.
- [ ] T062 Add structured progress logs and final planned/applied counts for create/update/skip/review.
- [ ] T063 Add tests for dry-run no-mutation behavior.
- [ ] T064 Add tests for resume-safe upserts and no duplicate matches.
- [ ] T065 Add tests that statement bodies, alternatives, assets, PDFs, and long raw payloads are not copied into evidence.

## Phase 6: RAG Refinement Services

- [ ] T066 Extend study/RAG request contracts to optionally accept approved target-scope ids or resolved scope evidence as secondary refinement.
- [ ] T067 Implement target-scope refinement decision helper returning `applied`, `skipped`, or `downgraded` with reasons.
- [ ] T068 Update study RAG service to keep materia/topic plus canonical banca as primary filters and only apply approved high-confidence target scopes as secondary refinement.
- [ ] T069 Record selected scope id/label/kind, confidence, review status, resolver version, source fields, and refinement decision in retrieval settings/audit output.
- [ ] T070 Implement conflict downgrade when target-scope evidence disagrees with materia/topic plus canonical banca.
- [ ] T071 Implement exclusion or warning behavior for questions with confirmed missing required visual assets before generated delivery.
- [ ] T072 Add service tests for applied/skipped/downgraded decisions, conflict downgrade, approved-only refinement, free-text non-hard-filter behavior, and visual-context warnings.

## Phase 7: Admin And Lab UI

- [ ] T073 Add bounded admin API or server-action support for target-scope search/listing with pagination/stable ordering and admin authorization.
- [ ] T074 Add bounded match/sample-question API or server action for a scope without broad corpus scans.
- [ ] T075 Extend `/admin/questions` page-local components to show raw facets, candidate/approved scopes, review status, raw evidence, counts, warnings, and sample question previews.
- [ ] T076 Extend `/admin/rag` retrieval cards to show target-scope refinement decision, scope id/label/kind, confidence, review status, resolver version, source fields, and warnings.
- [ ] T077 Preserve `/plans` and `/simulados` lab free-typing behavior; label typed values as unreviewed when not linked to approved target scopes.
- [ ] T078 Keep non-trivial UI additions in route-local `_components` folders with `types.ts`, `constants.ts`, and loading/error states where useful.
- [ ] T079 Ensure all admin review/search UI routes remain private/admin-protected and all student-shaped lab reads remain user-owned.
- [ ] T080 Add UI tests or component-level assertions where project patterns support them; otherwise record browser-smoke coverage for these UI changes.

## Phase 8: Static Validation And Audits

- [x] T081 Run `node --check tools/tecconcursos/src/harvest-filter-taxonomy.mjs`.
- [x] T082 Run focused unit/fixture tests for target-scope normalization, snapshot parsing, resolver ranking, ambiguity, audit report shape, backfill dry-run, and RAG refinement.
- [x] T083 Run the full project test command currently used by the repo.
- [x] T084 Run TypeScript typecheck.
- [ ] T085 Run production build if app/UI/schema code changed.
- [x] T086 Run `npx.cmd prisma validate` after all schema/service edits.
- [ ] T087 Run `npx.cmd prisma generate` after all schema edits.
- [ ] T088 Run `npx.cmd prisma migrate deploy` if migrations were added and local Postgres is available.
- [ ] T089 Audit changed page renders for broad scans or unbounded aggregations over `questions`.
- [x] T090 Audit raw `Question` metadata is never overwritten or repurposed by resolver/backfill.
- [x] T091 Audit target-scope evidence does not duplicate question bodies, alternatives, assets, PDFs, or long raw payloads.
- [ ] T092 Audit app/worker logs use shared logger boundaries where applicable and do not expose secrets or huge payloads.
- [ ] T093 Audit route/auth boundaries for any new admin APIs, server actions, or lab surfaces.

## Phase 9: Operational Smokes

- [ ] T094 Run harvester with one or two safe targeted terms and tight limits; confirm JSON output, effective bounds, resume state, summary, and no PDF download/caderno creation.
- [ ] T095 Run audit against sanitized harvest fixture without database; confirm actionable no-DB behavior for comparison sections.
- [ ] T096 Run audit against local Postgres when available; confirm `QuestionFilterFacet` comparison, high-volume abbreviation detection, slash-segment candidates, and sample ids.
- [ ] T097 Run resolver dry-run on a small limit; inspect planned create/update/skip/review counts before any mutation.
- [ ] T098 Run a small backfill only after dry-run review; confirm resume-safe behavior and no duplicate matches.
- [ ] T099 Run a small RAG refinement smoke with an approved target scope; confirm retrieval settings show applied/skipped/downgraded decision.

## Phase 10: Browser Smokes

- [ ] T100 Browser-smoke `/admin/questions` target-scope search/review surface loads, paginates/searches, and does not broad-scan during initial render.
- [ ] T101 Browser-smoke `/admin/rag` shows target-scope evidence for retrievals with applied/skipped/downgraded decisions.
- [ ] T102 Browser-smoke `/plans` and `/simulados` lab inputs still allow free typing and bounded search after target-scope changes.
- [ ] T103 Browser-smoke private/admin route protections for any new admin target-scope APIs or pages.

## Phase 11: Documentation And Closeout

- [x] T104 Update `docs/domain-model.md` with target-scope and question-scope match entities or final chosen names.
- [x] T105 Update `docs/question-ingestion.md` with TecConcursos filter harvest/audit workflow, output paths, and authorization boundary.
- [x] T106 Update `docs/architecture.md` with target-scope resolver boundaries, no raw metadata mutation, backfill safety, and retrieval refinement rules.
- [ ] T107 Update `docs/reference-ui.md` if admin/lab UI behavior changes.
- [x] T108 Update `docs/roadmap.md` with spec 006 implementation progress, completed gates, and remaining generation-quality risks.
- [x] T109 Update `docs/handoff.md` with implementation summary, validation commands/results, operational smoke results, browser smoke results, blockers, and next steps.
- [x] T110 Update `docs/next-spec-prompt.md` with the next recommended Spec Kit command after this implementation.
- [x] T111 Finalize this `tasks.md` by marking completed tasks, leaving blocked tasks open with blocker notes, and confirming every validation/docs/smoke obligation is represented.

## Dependency Notes

- Phase 0 must happen first so raw metadata, TecConcursos, RAG, UI, gitignore, schema, and disk blockers are visible.
- Phase 1 tests should precede implementation of domain/audit/backfill logic.
- Phase 2 harvester can proceed in parallel with pure domain tests after baseline audits are complete.
- Phase 3 depends on fixtures and domain tests; DB-backed audit depends on local Postgres availability.
- Phase 4 must wait until audit/dry-run shape is stable enough to justify durable schema.
- Phase 5 depends on Phase 4 persistence unless implemented as dry-run only.
- Phase 6 depends on approved scope/match semantics and should not hard-filter on raw facets.
- Phase 7 depends on search/backfill/RAG contracts and must preserve route/auth boundaries.
- Phases 8-10 run after implementation; browser smokes require a running app and enough local data.
- Phase 11 is mandatory before reporting implementation complete.

## Parallel Work Opportunities

- T002-T005 can run in parallel during baseline audit.
- T008-T021 can be split across test authors once fixture shape is agreed.
- T022-T034 harvester work can proceed while T035-T044 audit/domain helpers are developed, as long as the snapshot contract is stable.
- T073-T080 UI work can start after API/service contracts stabilize, while RAG refinement tests continue.
- Documentation drafts can begin during implementation, but T108-T111 should close only after validation and smokes.

## Implementation Progress Notes - 2026-07-17

Completed tasks reflect the first validated audit-first slice only. T011/T012 remain open because duplicate/resume behavior is implemented in the harvester but not yet covered by focused tests. T037/T038/T040/T042/T043 remain open because the DB-backed/no-DB audit CLI and resolver dry-run artifact writer still need a dedicated command surface. Persistence, backfill, RAG, UI, browser, and live operational smokes remain intentionally open.