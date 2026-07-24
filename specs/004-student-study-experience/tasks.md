# Tasks: Student Study Experience And Players

**Spec**: `specs/004-student-study-experience/spec.md`  
**Plan**: `specs/004-student-study-experience/plan.md`  
**Created**: 2026-07-13  
**Status**: Draft

## Task Format

- `[ ]` means not started.
- `[P]` means the task can run in parallel with other tasks in the same phase after its listed dependencies are satisfied.
- Mark a task complete only after its implementation and local validation are done.
- If Docker/Postgres, browser automation, or provider access is unavailable, keep the task open and record the blocker in `docs/handoff.md`.

## Phase 0: Operational Baseline

- [x] T001 Confirm Docker/Postgres availability with `docker compose ps`; if unavailable, record the blocker before continuing UI/browser smoke work.
- [ ] T002 Apply the existing pending Prisma migration to local Postgres when available, then run `npx.cmd prisma validate` and `npx.cmd prisma generate`.
- [x] T003 Smoke private-route redirects for `/admin/study-lab`, `/plans`, `/cadernos`, and `/simulados` before major changes.
- [ ] T004 Smoke current admin Study Lab mocked plan, notebook, and simulation generation paths when the database is available.
- [ ] T005 Smoke current student inspection pages for `/plans`, `/plans/[planId]`, `/cadernos`, `/cadernos/[notebookId]`, `/simulados`, and `/simulados/[simulationId]` behind authenticated access.

## Phase 1: Domain Rules, Contracts, And Schema Safety

- [x] T006 [P] Add unit tests for contest priority normalization: up to three contests, priorities 1/2/3, duplicate handling, and stable ordering.
- [x] T007 [P] Add unit tests for banca/deep-search state transitions, including manual banca, missing banca, curated metadata hit, official-source search pending, and failed lookup.
- [x] T008 [P] Add unit tests for study context matching so question reuse considers materia, concurso, banca, segment, difficulty, and stale context boundaries.
- [x] T009 [P] Add unit tests for generated-question reuse freshness, including when existing generated questions are acceptable and when regeneration is allowed.
- [x] T010 [P] Add unit tests for simulation attempt scoring, completion state, answer replacement, unanswered questions, and reload-safe summaries.
- [x] T011 Implement or extract domain helpers for priority normalization, banca discovery state, context matching, reuse freshness, and simulation scoring under `src/domain`.
- [x] T012 Extend `src/domain/schemas.ts` with Zod contracts for plan setup, contest context, deep-search requests/results, notebook answering, simulation attempt start/answer/finish, and provider diagnostics.
- [x] T013 Audit whether existing JSON fields and `SimulationAttempt` are enough for spec 004; create an additive Prisma migration only if stable persisted attempt answers, delivery-source values, or queryable context metadata require it.
- [ ] T014 If a Prisma migration is added, update affected services, run Prisma validation/generation, and add model-level tests or service tests proving backward compatibility with existing spec 003 data.

## Phase 2: Student Plan Setup

- [x] T015 Add a contest-context service for assisted plan setup, including contest priorities, banca auto-fill inputs, source attribution, and a mockable deep-search boundary.
- [x] T016 Add tests for plan setup creation, ownership scoping, invalid priority input, missing banca handling, and redirect/revalidation behavior.
- [x] T017 Implement authenticated Server Actions for creating a study plan and requesting bounded banca deep search; actions must derive `userId` from the current session.
- [x] T018 Build page-local `/plans/_components` for the student setup form, contest priority controls, banca status, deep-search trigger, and plan list summaries.
- [x] T019 Update `src/app/(private)/plans/page.tsx` so the first screen supports creating a plan and then redirects or revalidates to the new plan detail.
- [x] T020 Add loading, empty, validation-error, and action-error states for `/plans` without broad database scans or client-side secrets.

## Phase 3: Plan Detail And Notebook Generation

- [ ] T021 Add tests for per-segment notebook generation idempotency, existing-notebook skips, generated-question reuse, and per-segment result reporting.
- [x] T022 Update notebook generation services so a plan segment can generate or open exactly one matching notebook without duplicating existing generated content.
- [x] T023 Update generate-all-missing behavior to return structured per-segment statuses: created, skipped-existing, failed, and blocked-by-context.
- [x] T024 Enrich supplemental question generation metadata with normalized study context while preserving existing `AiGenerationLog` and `GeneratedQuestionMetadata` contracts.
- [x] T025 Update `/plans/[planId]` page-local components to show ordered subjects, dependencies, generation state, per-segment actions, generate-all-missing results, and open-notebook links.
- [x] T026 Ensure plan detail reads are indexed, paginated or bounded where needed, and scoped to the authenticated owner.

## Phase 4: Caderno Player

- [ ] T027 Add tests for notebook attempt creation/reuse using `StudyNotebookAttempt`, `StudyNotebookAnswer`, `StudyNotebookQuestion`, and `UserQuestionState`.
- [x] T028 Implement notebook player service functions to create or resume a practice-backed notebook run, preserving caderno section order and question order.
- [x] T029 Implement notebook answer Server Actions that persist answers through the existing practice answer foundation and do not create a duplicate answer ledger.
- [x] T030 Add generated-question feedback and review-item integration for notebook answers where the practice foundation already supports it.
- [x] T031 Build page-local `/cadernos/[notebookId]/_components` for theory, question navigation, answer input, explanation, progress, and completion summary.
- [x] T032 Update `/cadernos/[notebookId]` from inspection view to player view while keeping ownership checks, stable ordering, and reload-safe state.
- [ ] T033 Add tests for notebook answer reload behavior, review state, generated feedback, and no duplicate answer history rows for answer replacement scenarios.

## Phase 5: Simulation Attempts

- [ ] T034 Add tests for simulation attempt start/resume, stable question order, answer persistence, timer metadata, finish scoring, and summary reload.
- [x] T035 Implement the additive persistence chosen in T013 for simulation attempt answers if existing fields cannot represent answers unambiguously.
- [x] T036 Implement `src/study/simulation-attempts.ts` for start, resume, answer, finish, score, and summary operations scoped to the current user.
- [x] T037 Add Server Actions for `/simulados/[simulationId]` and `/simulados/[simulationId]/attempts/[attemptId]` to start/resume attempts, save answers, and finish attempts.
- [x] T038 Add `src/app/(private)/simulados/[simulationId]/attempts/[attemptId]/page.tsx` and page-local components for the active attempt player.
- [x] T039 Update `/simulados/[simulationId]` detail to show start/resume controls, previous attempts, latest score, and final summaries without exposing other users' attempts.
- [ ] T040 Add tests proving simulation attempts keep question order stable across reloads and cannot be modified after completion except through an explicit supported path.

## Phase 6: Provider Mode And Admin Diagnostics

- [ ] T041 Add tests for mocked provider default, optional real-provider mode, missing-secret handling, and no client-visible provider secrets.
- [x] T042 Implement a server-side provider mode resolver using environment/admin configuration, with mocked generation as the default complete path.
- [x] T043 Update admin Study Lab diagnostics to display provider mode, last generation status, schema validation errors, and source/context metadata without exposing secrets.
- [x] T044 Ensure deep-search/provider work uses bounded context and source-attributed metadata, preferring curated internal/cached data and official sources before secondary public hints.
- [ ] T045 Audit all new logging through the shared logger and remove any direct production `console` usage introduced by the feature.

## Phase 7: Route Governance And UI Structure

- [x] T046 Audit private route registration and middleware behavior for `/plans`, `/cadernos`, `/simulados`, and `/simulados/[simulationId]/attempts/[attemptId]`.
- [x] T047 Keep reusable UI in PascalCase component folders with `index.tsx`, and keep page-specific repeated UI in local `_components` folders.
- [ ] T048 Add or update local `loading.tsx`, `error.tsx`, and empty-state surfaces where the new flows can suspend, fail, or have no generated artifacts.
- [x] T049 Check the student flows against `docs/reference-ui.md` and `references/ia-provado` so plan, notebook, and simulation screens preserve the intended IA Provado workflow.
- [x] T050 Audit new reads for stable ordering, explicit pagination or bounded result sets, and no broad scans over large question/generation tables during initial render.

## Phase 8: Validation

- [ ] T051 Run `npx.cmd prisma validate` and `npx.cmd prisma generate` after all schema/service changes.
- [ ] T052 Run focused unit/service tests for domain helpers, plan setup, notebook generation/player, and simulation attempts.
- [x] T053 Run the full project test command currently used by the repo.
- [x] T054 Run TypeScript typecheck.
- [x] T055 Run production build.
- [ ] T056 Audit changed Server Actions, services, and pages for client-supplied `userId`; all ownership must derive from authenticated server context.
- [ ] T057 Audit changed files for route privacy, shared logger usage, no secrets in client bundles, and no unsupported public API contract changes.
- [x] T058 Browser-smoke unauthenticated redirects for `/plans`, `/cadernos`, `/simulados`, and the simulation attempt route.
- [ ] T059 Browser-smoke admin Study Lab mocked plan/notebook/simulation generation after migration is applied.
- [ ] T060 Browser-smoke student plan creation, plan detail open, per-segment notebook generation, generate-all-missing idempotency, and notebook opening.
- [ ] T061 Browser-smoke notebook answering, explanation/review behavior, reload persistence, and completion summary.
- [ ] T062 Browser-smoke simulation start/resume, answer persistence, reload stable order, finish, score, and summary.

## Phase 9: Documentation And Closeout

- [x] T063 Update affected product docs, including `docs/architecture.md`, `docs/domain-model.md`, and `docs/reference-ui.md`, for the new student workflows and persistence decisions.
- [x] T064 Update `docs/roadmap.md` with completed spec 004 scope, deferred items, and any known blockers.
- [x] T065 Update `docs/handoff.md` with implementation summary, validation results, smoke results, migration status, and operational caveats.
- [x] T066 Update `docs/next-spec-prompt.md` with the next recommended Spec Kit prompt after implementation closeout.
- [ ] T067 Finalize `specs/004-student-study-experience/tasks.md` by marking completed tasks, leaving blocked tasks open with blocker notes, and confirming all docs/tests/smokes are represented.

## Dependency Notes

- Phase 0 must happen first so migration and browser blockers are known before UX work depends on them.
- Phase 1 should precede feature implementation because later services and Server Actions depend on the contracts and domain behavior.
- Phase 2 can start after T011-T012 and feeds Phase 3 because plan context drives notebook generation.
- Phase 4 depends on Phase 3 notebook artifacts and the existing practice foundation.
- Phase 5 can run after Phase 1 and any schema decision from T013/T014.
- Phase 6 can run alongside Phases 2-5 after the provider contracts exist.
- Phase 8 must run after implementation, with browser smokes gated by Docker/Postgres availability.
- Phase 9 is the required closeout after validation.

## Parallel Work Opportunities

- T006-T010 can be written in parallel before implementation.
- T015-T020, T021-T026, and T034-T040 can be split across plan, notebook, and simulation owners once Phase 1 contracts stabilize.
- T041-T045 can proceed independently of most student UI work after provider schemas exist.
- Documentation updates can be drafted during implementation, but T064-T067 should be finalized only after validation results are known.
## Completed Immediate Corrections - 2026-07-13

- [x] TC01 Make `QuestionCard` answer visibility configurable so admin/review screens can show answer keys while student caderno/simulation screens hide them.
- [x] TC02 Hide answer keys in `/cadernos/[notebookId]` practice display until an answer/review flow exists.
- [x] TC03 Hide answer keys in `/simulados/[simulationId]` preview display until an attempt/result flow exists.
- [x] TC04 Render alternatives with stable labels beside the option text instead of `1. a)` plus a line break.
- [x] TC05 Split caderno detail into `Teoria` and `Pratica` views.
- [x] TC06 Add folder-like caderno navigation by section/subtopic.
- [x] TC07 Update docs/spec/plan/handoff/roadmap/next prompt with the Lovable-like agenda requirement and no-answer-leak rule.
- [x] TC08 Validate this correction with `npm.cmd run typecheck`, `npm.cmd run test`, and `npm.cmd run build`.

## Implementation Status - 2026-07-13

Completed in this run:

- Domain helpers and Zod contracts for contest priorities, banca discovery, context matching, generated-question freshness, notebook answers, simulation attempts and provider diagnostics.
- Additive Prisma migrations with `StudyNotebookAttempt`, `StudyNotebookAnswer`, `SimulationAttemptAnswer`, and cleanup of the obsolete practice-session foundation.
- Student `/plans` setup with authenticated Server Actions, mocked plan creation, bounded banca discovery status and redirect to plan detail.
- Idempotent per-subject notebook generation and generate-all-missing result reporting.
- Notebook player backed by `StudyNotebookAttempt` and `StudyNotebookAnswer`; `UserQuestionState` is updated only as cross-feature question state.
- Simulation attempt service, actions, detail controls and active attempt route.
- Admin provider diagnostics without client-side secrets.
- Closeout docs updated: architecture, domain model, reference UI, roadmap, handoff and next spec prompt.

Validation completed:

- `docker compose ps`: Postgres healthy.
- `npx.cmd prisma validate`: passed.
- `npx.cmd prisma migrate deploy`: applied spec 004 migration.
- `npm.cmd run test -- src/domain/study-orchestration.test.ts src/domain/schemas.test.ts`: project script ran full suite, 103/103 passed.
- `npx.cmd tsc --noEmit`: passed.
- `npm.cmd run build`: passed.
- HTTP smokes: private redirects returned 307 to `/login`; authenticated bootstrap-cookie `/plans`, `/cadernos`, `/simulados`, `/admin/study-lab` returned 200.

Open or partially blocked tasks:

- T002/T051: `prisma validate`, `prisma generate`, and `prisma migrate deploy` passed after the domain correction migration.
- T004/T059-T062: full interactive browser smokes for admin generation clicks and create/generate/answer/finish flows still need a browser run with approved question seed data.
- T021/T027/T033/T034/T040/T041/T052: domain/schema tests passed, but deeper service-specific tests for notebook idempotency, notebook player, sim attempt mutation guards and provider mode should be added in the next hardening pass.
- T045/T056/T057: manual code review was performed while implementing; automated `rg` audits for `userId` and `console` were attempted but blocked by workspace ACL/reviewer timeout in this session.
- T048: route-level loading/error surfaces were not expanded beyond existing app behavior.
- T060-T062: flow-complete browser smokes were not run; only HTTP route-load/redirect smokes completed.
## Domain Correction - 2026-07-13

Correction applied after product review:

- Caderno progress uses `StudyNotebookAttempt` and `StudyNotebookAnswer`.
- Added `StudyNotebookAttempt` and `StudyNotebookAnswer` so progress belongs directly to the caderno generated from the study plan.
- `src/study/notebook-player.ts` now creates/resumes a caderno attempt and stores answers against `StudyNotebookQuestion`.
- Obsolete practice-session code was removed; future casual simulados should use simulado-specific naming, not practice-session naming.
- Simulados continue to use `SimulationAttempt` and `SimulationAttemptAnswer`; the UI/product language can call this a simulado attempt/session, but it is not login session and not practice session.

Validation after correction:

- `npx.cmd prisma validate`: passed.
- `npx.cmd prisma generate`: passed.
- `npx.cmd prisma migrate deploy`: applied `20260713150000_study_notebook_attempt_answers`.
- `npm.cmd run test -- src/domain/schemas.test.ts`: project script ran full suite, 103/103 passed.
- `npx.cmd tsc --noEmit`: passed.
- `npm.cmd run build`: passed on rerun after a transient Next artifact error.