# Tasks: Real Provider RAG And Rich Study Agenda

**Spec**: `specs/005-real-provider-rag-agenda/spec.md`  
**Plan**: `specs/005-real-provider-rag-agenda/plan.md`  
**Created**: 2026-07-13  
**Status**: In Progress

## Task Format

- `[ ]` means not started.
- `[P]` means the task can run in parallel with other tasks in the same phase after its listed dependencies are satisfied.
- Mark a task complete only after implementation and local validation are done.
- If Docker/Postgres, browser automation, provider credentials, or seeded approved questions are unavailable, keep the task open and record the blocker in `docs/handoff.md`.

## Phase 0: Baseline And Current-State Audit

- [x] T001 Confirm local Postgres and migration status with `docker compose ps`, `npx.cmd prisma validate`, and `npx.cmd prisma migrate deploy`; record any blocker before deeper work.
- [x] T002 Retry `npx.cmd prisma generate` before schema work; if Windows locks the Prisma query-engine DLL, stop Node/Next processes, retry, and document the exact blocker if it remains.
- [ ] T003 Run or record the pending spec 004 interactive browser-smoke baseline: create plan, generate/open notebook, answer caderno question, start/finish simulation attempt, and admin mocked generation diagnostics.
- [x] T004 [P] Audit existing provider code in `src/study/generation.ts` and `src/study/provider-mode.ts`; record exact extension points for mock default, real provider, missing config, and no-silent-mock behavior.
- [x] T005 [P] Audit existing RAG services, `CorpusSnapshot`, `RagRetrieval`, question facets, and generated-question metadata; record exact extension points for study-generation retrieval.
- [x] T006 [P] Audit existing worker/job patterns in `src/workers`, import jobs, embeddings, snapshots, and generated-quality workers; decide whether spec 005 needs a new study-generation job table or can reuse existing job infrastructure.
- [x] T007 [P] Audit `/plans`, `/plans/[planId]`, `/cadernos/[notebookId]`, `/simulados/[simulationId]`, `/simulados/[simulationId]/attempts/[attemptId]`, and `/admin/study-lab` for current loading/error/status surfaces.

## Phase 1: Domain Rules And Contract Tests

- [x] T008 [P] Add unit tests for provider policy resolution: mock default, real available, missing secret, real provider failure, fallback blocked, fallback allowed only by explicit policy, and no silent mock in real mode.
- [x] T009 [P] Add unit tests for incidence source precedence: curated edital/contest metadata, corpus-derived statistics, provider-estimated fallback, and no silent overwrite of curated metadata.
- [x] T010 [P] Add unit tests for agenda ranking: contest priority, common subtopics across contests, incidence weight, known weaknesses/progress, prerequisites, and stable tie-breaking.
- [x] T011 [P] Add unit tests for agenda capacity: insufficient availability, constrained-plan warning, prioritized included blocks, deferred/excluded blocks, and reasons for deferral.
- [x] T012 [P] Add unit tests for study RAG scope hashing and retrieval reuse/invalidation across contest, cargo, banca, parent subject, subtopic, priority, request date, exam recency, source quality, and corpus signature.
- [x] T013 [P] Add unit tests for generated-question reuse freshness: same context, promoted quality, no newer relevant exam, one-year max age default, user novelty, and mismatch rejection.
- [x] T014 [P] Add unit tests for answer visibility policy: admin/review/history allowed, active caderno attempt hidden before answer, answered caderno question allowed, active simulation hidden, completed simulation allowed.
- [x] T015 [P] Add unit tests for study-generation job idempotency keys, owner scoping, pending/running/succeeded/failed transitions, retry eligibility, and artifact links.
- [x] T016 Implement or extract domain helpers under `src/domain` for provider policy, incidence precedence, agenda ranking/capacity, study RAG scope, retrieval reuse, generated freshness, answer visibility, and job idempotency.
- [x] T017 Extend `src/domain/schemas.ts` with Zod contracts for provider diagnostics, study RAG context/result, rich agenda request/output, rich theory blocks/pages, generated-question context/freshness metadata, and study-generation job payload/status if jobs are modeled.

## Phase 2: Data Model And Migration Safety

- [x] T018 Decide whether existing JSON fields are enough for the first implementation; document the decision in `specs/005-real-provider-rag-agenda/plan.md` or implementation notes if no migration is needed.
- [ ] T019 If agenda metadata needs queryable fields, add an additive Prisma migration for `StudyPlanScheduleItem` metadata such as subtopic label, incidence source/value, capacity status, deferred reason, prerequisite note, contest relevance, and recalculation source.
- [ ] T020 If rich theory cannot fit cleanly in existing fields, add an additive Prisma migration for `NotebookTheoryBlock` structured content blocks/pages, media hints, and practice links.
- [ ] T021 If generated-question reuse needs indexed context, add additive fields to `GeneratedQuestionMetadata` for contest, cargo, banca, parent subject, subtopic, policy version, freshness/valid-until, or exam recency hash.
- [ ] T022 If no existing job model can represent study generation/deep search/recalculation, add an additive study generation job model with owner, type, payload summary, idempotency key, status, progress, error, timestamps, and artifact links.
- [ ] T023 After any schema changes, run `npx.cmd prisma validate`, `npx.cmd prisma generate`, and `npx.cmd prisma migrate deploy`; record Windows DLL lock handling if needed.
- [ ] T024 Add model/service tests proving migrations preserve existing spec 001-004 data and do not rename or replace caderno/simulation attempt models.

## Phase 3: Provider Policy And Real-Provider Boundary

- [x] T025 Add a real-provider adapter behind server-side config, reusing existing `src/lib/ai` wrappers if available; keep mock provider as the complete default.
- [ ] T026 Extend `generateStudyArtifact` to distinguish provider failure, validation failure, missing configuration, succeeded output, and policy-blocked fallback while preserving `AiGenerationLog` linkage.
- [x] T027 Ensure real-provider failures write safe `AiGenerationLog` records without persisting mocked artifacts as real results when fallback is blocked.
- [ ] T028 Add service tests for mocked default, real-provider success with a mocked adapter, missing-secret diagnostics, validation failure, real failure, and no client-visible provider secrets.
- [x] T029 Update `src/study/provider-mode.ts` to return student-safe and admin-diagnostic provider states without exposing keys, raw system prompts, or unsafe context.
- [ ] T030 Update `/admin/study-lab` diagnostics to show provider mode, missing config, last provider errors, generation log ids, validated-output summaries, and fallback policy state.

## Phase 4: Study RAG Context And Reuse

- [x] T031 Implement a study RAG context service, for example `src/study/study-rag.ts`, that builds bounded retrieval context for plan, notebook, simulation, and supplemental generation.
- [x] T032 Include contest, cargo, banca, parent subject, subtopic, priority, request date, exam recency, origin/source quality, and user novelty in retrieval scope/filter hashes.
- [x] T033 Reuse `CorpusSnapshot` and `RagRetrieval` only when use case, query hash, scope hash, filter hash, and corpus signature are equivalent.
- [ ] T034 Prefer approved imported/curated/human-authored questions before generated questions; allow generated reuse only after quality/context/freshness checks.
- [x] T035 Return explicit low-context warnings for empty or weak retrieval instead of failing silently.
- [ ] T036 Add service tests for retrieval cache reuse, corpus-signature invalidation, low-context warnings, generated freshness, and no broad corpus scan during page render.
- [ ] T037 Add or update worker/facet/snapshot tasks if incidence statistics or retrieval support requires background-prepared data.

## Phase 5: Rich Agenda Generation

- [x] T038 Extend plan setup contracts and UI data shape to accept available days, hours per available day, target exam date, contest priorities, banca/deep-search state, weaknesses, and prompt.
- [x] T039 Implement an agenda scheduler service that builds subject/subtopic segments, applies incidence precedence, respects prerequisites, allocates blocks to availability, and produces constrained-plan warnings/deferred segments.
- [x] T040 Extend plan generation to persist rich availability, incidence source notes, capacity warnings, deferred segments, agenda blocks, and assumptions.
- [ ] T041 Implement plan recalculation hooks that can account for completed notebooks, simulation results, unanswered/wrong topics, and progress where those signals exist.
- [ ] T042 Add service tests for plan generation with sufficient capacity, insufficient capacity, repeated parent subjects for different subtopics, prerequisite ordering, and deferred segment reporting.
- [ ] T043 Update `/plans` page-local components to collect days/hours/date and show validation/loading/error states without exposing provider internals.
- [x] T044 Update `/plans/[planId]` page-local components to render agenda/grid or grouped schedule with date/day, duration, subject/subtopic, incidence source, prerequisite note, contest relevance, capacity warning, completion state, deferred blocks, and notebook/simulation actions.
- [x] T045 Ensure `/plans` and `/plans/[planId]` reads stay user-owned, bounded, stably ordered, and free of broad corpus scans during initial render.

## Phase 6: Notebook Rich Theory And Supplemental Generation

- [x] T046 Extend notebook generation to call the study RAG context service before provider calls and to record retrieval ids, corpus signature, and low-context assumptions.
- [ ] T047 Update notebook output schemas and persistence to support structured theory blocks/pages with objectives, explanation, examples, practice links, quality status, and optional media metadata.
- [ ] T048 Materialize supplemental generated questions only after suitable existing content is insufficient, preserving `ai_generated` provenance, retrieval/log linkage, context metadata, duplicate/similarity guard evidence, and freshness policy.
- [ ] T049 Add service tests for notebook generation with enough existing questions, insufficient existing questions requiring supplemental generation, low-context warning persistence, and rich theory block persistence.
- [ ] T050 Update `/cadernos/[notebookId]` theory UI to render rich blocks/pages and practice links while preserving `Teoria`/`Pratica` modes and folder-like section navigation.
- [x] T051 Revalidate caderno practice answer visibility: active attempt hides answer key before answer; answered/review states show only allowed feedback.

## Phase 7: Simulation Generation And Attempt Preservation

- [x] T052 Extend simulation generation to call the study RAG context service and select existing questions before supplemental generation.
- [ ] T053 Apply generated-question freshness/context rules to simulation supplemental generation and persist source reasons for stable `SimulationQuestion.position` ordering.
- [ ] T054 Add service tests for simulation generation with existing-only questions, mixed existing/generated questions, low-context warnings, stable positions, and unchanged attempt answer behavior.
- [x] T055 Preserve `/simulados/[simulationId]` and `/simulados/[simulationId]/attempts/[attemptId]` start/resume/answer/finish behavior from spec 004 while adding generation/source/low-context status where useful.
- [x] T056 Revalidate simulation answer visibility: preview and active attempts hide answer keys; completed attempts/review states can show allowed answers.

## Phase 8: Jobs, Status, And Recovery UX

- [ ] T057 Implement or extend job services for external deep search, bulk supplemental generation, rich theory generation for multiple sections, embedding refresh, and full agenda recalculation when they exceed a bounded server action.
- [ ] T058 Add worker handlers and runner registration for any new study-generation job types.
- [ ] T059 Add Server Actions to enqueue/resume/retry study generation jobs with owner-scoped idempotency keys and serializable status responses.
- [ ] T060 Add optional pollable Route Handlers only if client-side status polling cannot be handled cleanly through Server Components/revalidation; enforce owner/admin checks.
- [ ] T061 Add UI status surfaces for pending/running/succeeded/failed job states on `/plans`, `/plans/[planId]`, `/cadernos/[notebookId]`, `/simulados/[simulationId]`, and `/admin/study-lab` where applicable.
- [ ] T062 Add tests for job enqueue, retry, owner scoping, progress updates, failure recovery, and artifact-link display.

## Phase 9: Admin Diagnostics And Operational Hardening

- [ ] T063 Update Admin Study Lab to inspect study RAG context, retrieval ids, corpus signatures, prompt/schema versions, generation logs, queued jobs, validation failures, and generated artifact ids.
- [ ] T064 Ensure Admin Study Lab remains admin-only and does not become the primary student UX.
- [ ] T065 Add admin/service tests for diagnostics with mock provider, missing real-provider config, validation failure, low-context retrieval, and queued job status.
- [ ] T066 Add operational notes for configuring real provider env vars and running a missing-config diagnostic without committing secrets.

## Phase 10: Route Governance, RSC Boundaries, And UI Structure

- [x] T067 Audit route registry and middleware behavior for all touched private student/admin routes; keep redirects centralized.
- [x] T068 Ensure new client components are not async and receive only serializable props, with dates converted to strings.
- [x] T069 Keep non-trivial reusable components in PascalCase component folders; keep page-specific repeated UI in local `_components` folders with `types.ts`, `constants.ts`, `skeleton.tsx`, or `error.tsx` where useful.
- [ ] T070 Add or update route-level `loading.tsx`, `error.tsx`, empty states, and recoverable action-error states for new agenda/job/provider surfaces.
- [x] T071 Compare final student screens against `docs/reference-ui.md` and `references/ia-provado` for plan agenda density, caderno theory/practice separation, and simulation attempt flow.

## Phase 11: Static Validation And Audits

- [x] T072 Run `npx.cmd prisma validate`.
- [x] T073 Run `npx.cmd prisma generate`; if EPERM/DLL lock occurs, stop Node/Next processes, retry, and document the result.
- [ ] T074 Run `npx.cmd prisma migrate deploy` when migrations exist.
- [x] T075 Run focused unit/service tests for provider policy, RAG scope, agenda, generated reuse, answer visibility, jobs, notebook generation, and simulation generation.
- [x] T076 Run the full project test command currently used by the repo.
- [x] T077 Run TypeScript typecheck.
- [x] T078 Run production build.
- [x] T079 Audit changed student mutations and job status reads for client-supplied `userId`; all ownership must derive from authenticated server context.
- [x] T080 Audit changed files for direct `console.*`; app/worker/provider logs must go through `src/lib/logger` or existing logger boundaries.
- [x] T081 Audit changed pages/services for broad corpus scans during render; any large corpus work must use snapshots, facets, indexed queries, pagination, or jobs.
- [x] T082 Audit client bundles/components for provider secrets, raw system prompts, unsafe raw RAG context, or provider credentials.
- [x] T083 Audit answer-key visibility in caderno and simulation active attempt screens.

## Phase 12: Browser Smokes

- [ ] T084 Browser-smoke unauthenticated redirects for `/plans`, `/plans/[planId]`, `/cadernos/[notebookId]`, `/simulados/[simulationId]`, `/simulados/[simulationId]/attempts/[attemptId]`, and `/admin/study-lab`.
- [ ] T085 Browser-smoke admin Study Lab mocked generation still works and persists/logs artifacts.
- [ ] T086 Browser-smoke admin Study Lab real-provider diagnostic: missing-config state when credentials are absent, or successful real-provider diagnostic when credentials are configured locally.
- [ ] T087 Browser-smoke student plan creation with days/hours/date/priorities and agenda display, including constrained-plan/deferred warning if test data triggers it.
- [ ] T088 Browser-smoke plan detail per-segment notebook generation/opening without duplicate notebook creation.
- [ ] T089 Browser-smoke caderno rich theory rendering, practice answer submission, answer-key hidden before submission, feedback after answer, and reload persistence.
- [ ] T090 Browser-smoke simulation generation/start/resume/answer/finish, stable question order, hidden answers during active attempt, and final summary.
- [ ] T091 Browser-smoke queued generation/deep-search status transitions if jobs are implemented in this slice.

## Phase 13: Documentation And Closeout

- [x] T092 Update `docs/architecture.md` with provider policy, study RAG, agenda scheduling, rich theory, and job-compatible generation.
- [x] T093 Update `docs/domain-model.md` with any new fields/tables or explicit JSON-field reuse for agenda, theory, generated context, and jobs.
- [x] T094 Update `docs/reference-ui.md` with final agenda/caderno/simulation behavior and any divergence from Lovable.
- [x] T095 Update `docs/roadmap.md` with spec 005 progress, completed scope, remaining gates, and any deferred items.
- [x] T096 Update `docs/handoff.md` with implementation summary, validation commands/results, browser-smoke results, provider credential status, migration status, blockers, and next steps.
- [x] T097 Update `docs/next-spec-prompt.md` with the next recommended Spec Kit command after implementation closeout.
- [ ] T098 Finalize this `tasks.md` by marking completed tasks, leaving blocked tasks open with blocker notes, and confirming all docs/tests/smokes are represented.

## Dependency Notes

- Phase 0 must happen first so migration, provider credential, browser, and approved-question-data blockers are visible.
- Phase 1 should precede service/UI implementation because provider, RAG, agenda, freshness, answer visibility, and job behavior need stable contracts.
- Phase 2 depends on Phase 1 contracts and must finish before services rely on new persisted fields.
- Phase 3 and Phase 4 can proceed in parallel after provider/RAG contracts exist, but generation services should not call real provider without Phase 3 policy rules.
- Phase 5 depends on agenda domain contracts and any schema decision for schedule metadata.
- Phase 6 and Phase 7 depend on study RAG and generated-question freshness rules from Phase 4.
- Phase 8 depends on the job data decision from Phase 2 and the long-work decisions from Phases 3-7.
- Phases 11-12 must run after implementation; browser smokes require migrated DB, running app, and enough approved question data.
- Phase 13 is required closeout before reporting implementation complete.

## Parallel Work Opportunities

- T008-T015 can be written in parallel once the expected contracts are agreed.
- T004-T007 audits can run in parallel during Phase 0.
- T025-T030 provider work and T031-T037 RAG work can split across owners after schemas stabilize.
- T043-T045 plan UI work can run alongside T046-T056 notebook/simulation service work once data contracts are available.
- T063-T066 admin diagnostics can proceed in parallel with student UI after provider/RAG/job status contracts exist.
- Documentation drafts can start during implementation, but T095-T098 should be finalized only after validation and smokes.

## 2026-07-14 Validation Blocker Note

- T003 and T084-T090 remain open because interactive browser smokes could not run with only about 0.13 GB free on C:.
- T073 initially failed with ENOSPC/EPERM, then passed after disk recovery and stopping the Next dev process that held the DLL.
- T078 passed after disk space recovered; the final production build completed successfully.
- T074 is not required for this slice because no Prisma migration was added; the previously run migrate deploy reported no pending migrations.
- Remaining open provider, RAG freshness, rich theory, jobs, admin diagnostics, and recovery-UX tasks are intentionally deferred and not being represented as complete.


## 2026-07-14 Final Validation Update

- T073 is complete: prisma generate passed after stopping the Next dev process that held the Windows query-engine DLL.
- T078 is complete: the final production build passed.
- T089 remains open as a whole, although answer submission, A) answer/gabarito display, and reload persistence passed against an existing caderno; real rich-theory generation was not exercised.
- T090 remains open as a whole, although active-answer hiding and post-finalization A) gabarito display passed against an existing simulado; new real simulation generation was not exercised.
- Real strict-schema OpenAI output passed with a synthetic payload. The final full real-plan click remains manual because automation policy blocked sending local RAG/user context to the external provider.


## Implementation Evidence Update - 2026-07-15

- T026/T028 remain open as full tasks: provider failures are now safely classified and null-normalization is tested, but the complete adapter matrix named by those tasks is not yet covered.
- T043/T070 remain open as full tasks: validation and recoverable action errors are implemented, but complete loading/error surfaces for every listed route/job state are not.
- T084-T090 gained browser evidence after disk recovery: real simulado generation, real per-segment caderno generation, answer visibility/persistence, attempt history, facets, and recoverable provider errors passed. Their checkboxes remain open where the exact task also requires admin, duplicate-generation, rich-theory, unauthenticated-route, or complete multi-step coverage not exercised in one repeatable suite.
- T057-T066 and T091 remain open because deep-search/bulk-generation job orchestration and complete Admin Study Lab diagnostics are not implemented.
- T098 remains open. Spec 005 is integration-proven but not quality-gate complete.
