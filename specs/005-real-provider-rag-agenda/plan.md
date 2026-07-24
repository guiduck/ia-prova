# Implementation Plan: Real Provider RAG And Rich Study Agenda

**Branch**: `005-real-provider-rag-agenda`
**Spec**: `specs/005-real-provider-rag-agenda/spec.md`
**Created**: 2026-07-13
**Status**: Draft

## Summary

Implement the next study-generation layer on top of the spec 004 student flows. The work should keep the mocked provider as the complete default path while adding a server-side real-provider pipeline, RAG retrieval for plan/notebook/simulation generation, richer agenda scheduling from availability and incidence, structured multi-block notebook theory, job-compatible long operations, and stronger generated-content reuse rules.

This plan is additive. It must not replace the existing `/plans`, caderno attempt, or simulation attempt flows. Instead, those flows become consumers of stricter generation, retrieval, scheduling, and status services.

## Current Foundation

Already implemented and preserved:

- Next.js App Router with private route boundaries in `src/routes` and middleware-managed auth redirects.
- Study services under `src/study`: `generation.ts`, `plans.ts`, `notebooks.ts`, `simulations.ts`, `contest-context.ts`, `notebook-player.ts`, `simulation-attempts.ts`, `provider-mode.ts`.
- Domain helpers in `src/domain/study-orchestration.ts` and Zod contracts in `src/domain/schemas.ts`.
- Prisma models for `StudyPlan`, `StudyPlanSubject`, `StudyPlanScheduleItem`, `StudyNotebook`, `StudyNotebookSection`, `NotebookTheoryBlock`, `StudyNotebookQuestion`, `StudyNotebookAttempt`, `StudyNotebookAnswer`, `Simulation`, `SimulationQuestion`, `SimulationAttempt`, and `SimulationAttemptAnswer`.
- RAG/question-bank foundation: `CorpusSnapshot`, `RagRetrieval`, `QuestionEmbedding`, `AiGenerationLog`, `GeneratedQuestionMetadata`, generated-question feedback, question facets, and worker patterns.
- Spec 004 route surface: `/plans`, `/plans/[planId]`, `/cadernos/[notebookId]`, `/simulados/[simulationId]`, `/simulados/[simulationId]/attempts/[attemptId]`, and `/admin/study-lab`.
- Mock provider remains complete and must continue supporting local tests and demos without credentials.

## Technical Context

- **Framework**: Next.js App Router 15.x, React 19, TypeScript strict.
- **Persistence**: PostgreSQL + Prisma; `pgvector` remains the initial vector store.
- **AI**: server-side providers only, structured output, Zod validation, `AiGenerationLog`, safe request summaries, no client-side secrets.
- **RAG**: `CorpusSnapshot` signatures and `RagRetrieval` cache/reuse semantics already exist and should be extended to study use cases.
- **Jobs**: TypeScript worker/runner style already exists for import, embeddings, snapshots and generated-question quality. Spec 005 long work should follow that pattern.
- **Next.js data pattern**: Server Components read directly from Prisma; Server Actions handle UI mutations; Route Handlers are for external APIs or pollable job endpoints if needed. Client components receive serializable props only, with dates serialized to strings.
- **UX reference**: `docs/reference-ui.md` and `references/ia-provado`, especially Plano de Estudos, Cadernos de Estudo and Simulados.

## Constitution Check

- **Docs as product truth**: plan follows `docs/architecture.md`, `docs/domain-model.md`, `docs/reference-ui.md`, `docs/roadmap.md`, `docs/handoff.md`, and the spec 005 clarifications.
- **TypeScript production stack**: no stack change; Next.js + TypeScript + Prisma + PostgreSQL remains the implementation path.
- **RAG before fine-tuning**: all real generation goes through bounded retrieval and corpus signatures; no full-corpus prompt injection.
- **AI outputs as application data**: provider outputs are schemas, not authority; application services validate and persist.
- **Workers own long work**: deep search, bulk supplemental generation, rich theory for multiple sections, embedding refresh and full agenda recalculation are job-compatible by default.
- **Reuse before regeneration**: approved imported/curated content outranks generated content; generated reuse requires quality, context and freshness checks.
- **Prototype guides UX, not architecture**: Lovable informs workflow density and screens, not Supabase/Deno implementation.
- **Compatibility and closeout**: changes are additive and must close out docs, handoff, roadmap and next prompt.
- **Frontend governance**: public/private route registry, middleware auth redirects, local `_components`, shared logger and readable component boundaries remain required.

## Key Decisions

- Do not silently persist mock output when real provider mode is explicitly active and fails. Failed real-provider attempts are logged and surfaced as recoverable status.
- The first implementation can keep provider mode as server config plus admin diagnostics. A durable admin toggle is needed only if runtime admin-controlled switching is implemented.
- Student UI requests product actions only; it cannot choose provider, model, prompt version, prompt internals or credentials.
- Incidence source precedence is: curated edital/contest metadata, then corpus-derived statistics, then provider-estimated incidence with explicit assumption notes.
- Agenda blocks are subject/subtopic segments. The same parent subject may appear multiple times if subtopics differ by incidence, contest relevance or prerequisite placement.
- Empty/low-confidence RAG is not automatically fatal, but any fallback must be explicit in persisted assumptions and UI warnings.
- Generated questions are reusable for the same contest/cargo/banca/subtopic only when no newer relevant exam is known and the content is less than one year old until richer exam metadata exists.
- Existing JSON fields may carry first-pass context, but query-heavy or status-heavy fields should become additive schema columns/tables.

## Architecture Overview

```text
Student UI / Admin Study Lab
  - Rich plan setup and agenda view
  - Notebook generation and theory/practice view
  - Simulation generation and attempts
  - Provider/RAG diagnostics and job status
        |
        v
Server Components / Server Actions / Optional job status routes
  - Server Components read owned data directly
  - Server Actions start bounded mutations or enqueue long work
  - Optional Route Handlers expose pollable job status only when needed
        |
        v
Application Services in src/study, src/rag, src/workers
  - Provider mode and real/mock generation orchestration
  - RAG context builder and retrieval reuse/invalidation
  - Agenda scheduler and recalculation service
  - Notebook rich theory and question materialization
  - Simulation generation and question selection
  - Job creation/resume/status services
        |
        v
Domain Contracts in src/domain
  - Provider policy and no-silent-mock rules
  - Agenda ranking and capacity warnings
  - Incidence source precedence
  - Context match and generated-content freshness
  - Answer visibility policy
  - Structured output schemas
        |
        v
PostgreSQL + Prisma + pgvector
  - Study artifacts and attempts
  - RAG retrievals, corpus snapshots and embeddings
  - AI logs and generated-question metadata
  - Worker/job state and source-attributed assumptions
```

## Data Model Plan

### Reuse Existing Models First

- `StudyPlan.targetContests`, `StudyPlan.availability`, `StudyPlan.assumptions`, and `StudyPlan.deadline` can carry rich setup context for the first pass.
- `StudyPlanSubject` already stores order, priority, target score, dependency notes and estimated minutes.
- `StudyPlanScheduleItem` already stores date/weekday, duration, status and link to a plan subject.
- `NotebookTheoryBlock.content`, `examples`, `qualityStatus`, `promptVersion` and `generationLogId` can support first-pass rich theory if content is structured JSON encoded or the schema is extended.
- `GeneratedQuestionMetadata.contextHash`, `ragRetrievalId`, `qualityState`, prompt fields and provider/model fields support first-pass provenance.
- `AiGenerationLog` already records provider/model/prompt version/status/error/safe summaries and links to artifacts.

### Additive Schema Needs To Evaluate

Prefer additive changes only where querying, status, or user feedback requires structure:

- Add metadata fields to `StudyPlanScheduleItem` if agenda UI and recalculation need queryable fields beyond `notes`: subject/subtopic label, incidence source/value, capacity status, deferred reason, prerequisite note, contest relevance and recalculation source.
- Add a small `StudyGenerationJob`/`WorkerJob`-style table only if existing job tables cannot represent study generation, deep search and agenda recalculation status with ownership and artifact links.
- Add context/freshness metadata to `GeneratedQuestionMetadata` only if `contextHash` is insufficient for indexed same-context reuse. Candidate fields: contest, cargo, banca, parent subject, subtopic, generatedAt policy version, validUntil or source exam recency hash.
- Add structured theory fields to `NotebookTheoryBlock` only if storing structured blocks in `examples`/JSON metadata is too awkward. Candidate fields: `contentBlocks Json`, `mediaHints Json`, `practiceLinks Json`.
- Avoid renaming or replacing `StudyNotebookAttempt`, `StudyNotebookAnswer`, `SimulationAttempt`, or `SimulationAttemptAnswer`.

### Migration Notes

- Start with `npx.cmd prisma validate` to confirm current schema health.
- If adding migrations, keep them additive, with defaults/backfills that preserve spec 001-004 data.
- Run `npx.cmd prisma generate` after schema changes; if Windows locks the Prisma query-engine DLL, stop Node/Next processes and retry.
- Run `npx.cmd prisma migrate deploy` against local Postgres before browser smokes.

## Domain And Contract Plan

### Domain Helpers

Add or split focused helpers under `src/domain` when `study-orchestration.ts` becomes too broad:

- `resolveStudyProviderPolicy`: decides mock vs real availability, no-silent-mock behavior, missing-secret states and student-visible status.
- `buildStudyRagScope`: normalizes contest, cargo, banca, parent subject, subtopic, priority, request date, exam recency, source quality and user novelty into retrieval filters/hashes.
- `canReuseStudyRetrieval`: compares use case, query hash, scope/filter context and corpus signature.
- `rankAgendaSegments`: combines contest priority, common subtopics, incidence, weaknesses/progress and prerequisites.
- `buildAgendaCapacityPlan`: produces included blocks, deferred blocks and constrained-plan warnings from availability and deadline.
- `resolveIncidenceSignal`: applies curated metadata > corpus stats > provider estimate precedence with source notes.
- `canReuseGeneratedStudyQuestion`: enforces quality, same-context, no-newer-exam and one-year freshness rules.
- `canRevealAnswerKey`: centralizes active attempt vs completed/review/admin visibility decisions.

### Zod Schemas

Extend `src/domain/schemas.ts` with versioned contracts for:

- Real/mock provider policy diagnostics and failure states.
- RAG context request/result for study plan, notebook and simulation generation.
- Rich agenda request/output including availability days, hours per day, target date, incidence signals, capacity warnings and deferred segments.
- Rich notebook theory blocks/pages with objective, explanation, examples, practice links and optional media metadata.
- Supplemental generated-question context and freshness metadata.
- Study generation job payload/result/status if a new job type/table is introduced.

### Contract Rules

- Student Server Actions derive `userId` from auth helpers, never client input.
- Server Actions return serializable results; redirects stay outside catch blocks or rethrow Next navigation errors.
- Client components receive strings/plain objects only; serialize dates and avoid passing class instances/Maps/Sets.
- Safe request summaries include context and source notes, but omit secrets and unsafe raw context.
- Generation outputs must include prompt/schema version so old artifacts remain interpretable.

## Service Plan

### Provider Orchestration

Extend `src/study/generation.ts` and `src/study/provider-mode.ts`:

- Keep `createMockStudyGenerationProvider` as the complete default.
- Add a real provider adapter behind server-side environment config, likely using existing OpenAI wrappers under `src/lib/ai` if available.
- Return explicit provider policy states: `mock`, `real_available`, `real_missing_config`, `real_failed`, `fallback_allowed`, `fallback_blocked`.
- Record real-provider failures in `AiGenerationLog`; do not persist mock artifacts as real failures unless fallback is explicitly allowed by environment/admin policy.
- Keep `/admin/study-lab` as the first diagnostic surface for provider, prompt version, log IDs, validation failures and RAG context summaries.

### RAG Context Builder

Add a study-specific retrieval service, for example `src/study/study-rag.ts` or extend existing `src/rag` services:

- Build context from contest/cargo/banca/subject/subtopic/priority/exam recency/user novelty.
- Reuse `CorpusSnapshot` and `RagRetrieval` only when use case, query/scope/filter hashes and corpus signature match.
- Prefer approved imported/curated/human-authored questions; allow promoted generated questions only after freshness/context checks.
- Return low-context warnings instead of hiding empty retrieval.
- Keep all broad corpus statistics in prepared facets/snapshots/jobs, never initial page render.

### Agenda Generation And Recalculation

Add agenda services around `StudyPlan`/`StudyPlanScheduleItem`:

- Parse rich availability: available weekdays/dates, hours per day, target date, contest priorities, weaknesses and optional prompt.
- Build subject/subtopic segments with incidence, prerequisite dependencies and contest relevance.
- Allocate blocks to available days with capacity warnings and deferred segments.
- Persist schedule items with stable ordering and status.
- Recalculate from progress, completed notebooks, simulation results and wrong/unanswered topics when available.
- Preserve existing plan subjects and notebooks where possible; avoid regenerating artifacts unnecessarily.

### Notebook Generation And Rich Theory

Extend `src/study/notebooks.ts`:

- Use the study RAG context builder before provider calls.
- Generate theory as structured blocks/pages for the caderno/section, not a paragraph per question.
- Link theory blocks to practice questions through section context and optional practice-link metadata.
- Materialize supplemental generated questions only after existing suitable content is insufficient.
- Persist all generated questions as `ai_generated` with log/retrieval/context/freshness metadata.
- Preserve `StudyNotebookAttempt`/`StudyNotebookAnswer` and no-answer-leak behavior from spec 004.

### Simulation Generation

Extend `src/study/simulations.ts`:

- Select existing questions via RAG/context first, preserving stable `SimulationQuestion.position`.
- Use supplemental generation only for gaps, with the same provenance/freshness rules.
- Keep attempt answering in `SimulationAttempt`/`SimulationAttemptAnswer` and answer keys hidden until completion/review.
- Add final analysis generation only if bounded and validated; otherwise preserve deterministic scoring summary.

### Jobs And Long Work

Add worker/job support for long-running operations:

- Job-compatible by default: external deep search, bulk supplemental generation, rich theory generation for multiple sections, embedding refresh and full agenda recalculation.
- Use an idempotency key derived from user/artifact/purpose/context hash.
- Persist owner, payload summary, status, progress, last error, started/completed timestamps and artifact links.
- Server Actions should enqueue or resume jobs and return status, not block on long operations.
- UI should show pending/running/succeeded/failed, retry where safe and links to generated artifacts.

## UI Plan

### Component Organization

Use page-local `_components` before promoting abstractions:

```text
src/app/(private)/plans/_components/
src/app/(private)/plans/[planId]/_components/
src/app/(private)/cadernos/[notebookId]/_components/
src/app/(private)/simulados/[simulationId]/_components/
src/app/(private)/admin/study-lab/_components/
```

Use `types.ts`, `constants.ts`, `skeleton.tsx`, `error.tsx` or route-level `loading.tsx`/`error.tsx` where flows suspend, enqueue work or fail.

### `/plans`

- Add available days and hours-per-day controls alongside target date, contests, priorities, banca/deep-search state, weaknesses and prompt.
- Keep creation mutation as a Server Action.
- Show provider mode and queued-generation status only as product-facing status, not implementation details or secrets.
- Keep existing plan list bounded and user-owned.

### `/plans/[planId]`

- Replace subject-list emphasis with a dense agenda/grid or grouped schedule surface.
- Show scheduled date/day, duration, subject/subtopic, incidence/source, prerequisite note, contest relevance, capacity warnings and completion state.
- Include deferred segments when the plan is constrained.
- Keep notebook actions tied to agenda/plan segments and preserve idempotency.
- Surface RAG/low-context assumptions in student-safe language.

### `/cadernos/[notebookId]`

- Preserve `Teoria` and `Pratica` modes.
- Render theory as a richer reading surface with blocks/pages, examples and links to practice questions.
- Preserve folder-like navigation by section/subtopic.
- Keep answer keys hidden in active practice until the allowed answer/review state.

### `/simulados/[simulationId]` And Attempts

- Preserve start/resume/finish flow.
- Hide answer keys in preview and active attempt.
- Show generation/source labels and low-context warnings without exposing raw prompt/retrieval internals.

### `/admin/study-lab`

- Preserve admin-only diagnostics.
- Add provider mode, RAG context/retrieval IDs, corpus signature, validated output summaries, queued job status, and failure messages.
- Do not make admin lab the student workflow.

## Auth, Security, And Ownership

- Reads and mutations must scope by `userId` or admin permission.
- Route/page auth redirects remain centralized in middleware/route registry.
- Provider keys, raw prompts, unsafe raw RAG context and source credentials stay server-only.
- Logs go through `src/lib/logger`; no direct production `console` usage.
- Generated artifacts must link to `AiGenerationLog`/job state without exposing sensitive internals to students.
- Job status reads must enforce owner/admin checks.

## Validation Plan

### Unit Tests

- provider policy: mock default, real available, missing secret, real failure, fallback blocked/allowed;
- incidence precedence: curated > corpus stats > provider estimate;
- agenda ranking and capacity warnings;
- RAG scope hashing and retrieval reuse/invalidation;
- generated-question context/freshness reuse;
- no-answer-leak policy for admin, active attempt, answered question, completed attempt and history/review;
- job idempotency key generation and status transitions.

### Service Tests

- real-provider adapter mocked at boundary records `AiGenerationLog` success/failure correctly;
- study RAG context builder returns bounded context and low-context warnings;
- plan generation persists rich availability, agenda items, assumptions and deferred segments;
- notebook generation persists structured theory and materializes supplemental questions only after reuse fails;
- simulation generation produces stable positions and preserves attempt behavior;
- queued jobs can be created, resumed/retried and linked to generated artifacts;
- student ownership prevents cross-user plan/notebook/simulation/job access.

### Static Validation

- `npx.cmd prisma validate`.
- `npx.cmd prisma generate` after schema changes.
- `npx.cmd prisma migrate deploy` when migrations exist.
- `npm.cmd run test`.
- `npm.cmd run typecheck`.
- `npm.cmd run build`.
- Audit no changed student mutation trusts client-supplied `userId`.
- Audit no direct `console.*` outside logger/test allowances.
- Audit no broad corpus scans during page render.
- Audit no provider secrets or unsafe raw prompts in client components.

### Browser Smokes

Run after local Postgres is migrated and enough approved question data exists:

- unauthenticated private routes redirect through middleware;
- admin Study Lab mocked generation still works;
- admin Study Lab real-provider diagnostic shows missing-config or success depending on env, without secrets;
- student creates plan with days/hours/date and sees agenda/deferred warnings if constrained;
- plan detail opens/generates a notebook from a segment without duplication;
- caderno theory renders as rich blocks and practice keeps answer hidden before submission;
- caderno answer persists and reloads;
- simulation generation/start/resume/answer/finish remains stable;
- queued generation/deep-search status transitions are visible if the implementation includes jobs.

## Phased Implementation

### Phase A: Baseline And Audit

- Confirm current schema/migrations with `npx.cmd prisma validate` and local Postgres migration status.
- Run or record the pending spec 004 interactive browser smokes as baseline.
- Audit current provider/RAG/job services and decide exact reuse vs extension points.
- Record blockers such as Windows Prisma DLL locks or missing provider credentials before implementation.

### Phase B: Domain Contracts

- Add provider policy, RAG scope, incidence, agenda ranking/capacity, generated freshness and answer visibility helpers.
- Extend Zod schemas for provider diagnostics, study RAG context, rich agenda output, theory blocks, generated-question context and job payload/status.
- Add unit tests before service changes.

### Phase C: Data And Job Foundation

- Decide whether JSON fields are sufficient or add additive migrations for agenda metadata, theory blocks, generated context and study generation jobs.
- Implement migration and backfill/defaults if needed.
- Add job creation/status/idempotency services if long operations need persisted status beyond existing job models.

### Phase D: Provider And RAG Services

- Implement real provider adapter behind server config while preserving mock default.
- Extend `generateStudyArtifact` to distinguish validation failure, provider failure and fallback policy.
- Build study RAG context service with corpus signature reuse, bounded selection and low-context warnings.
- Update Admin Study Lab diagnostics for provider/RAG/job visibility.

### Phase E: Agenda Generation

- Implement rich agenda scheduler and recalculation service.
- Extend plan generation to persist availability, incidence source notes, capacity warnings, deferred segments and agenda blocks.
- Update `/plans` and `/plans/[planId]` UI to collect availability and render agenda/grid states.

### Phase F: Notebook And Simulation Generation

- Update notebook generation to use RAG/reuse before supplemental generation.
- Persist rich theory blocks/pages and practice links.
- Update simulation generation to use RAG/reuse/freshness rules with stable question ordering.
- Preserve spec 004 attempt/player state and no-answer-leak policy.

### Phase G: Queue And Status UX

- Route long deep-search/generation/recalculation through jobs where required.
- Add status UI and retry/recoverable failure states.
- Ensure job status reads are owner/admin scoped and serializable.

### Phase H: Validation And Closeout

- Run unit/service/static validation and browser smokes.
- Update affected docs, `docs/handoff.md`, `docs/roadmap.md`, and `docs/next-spec-prompt.md`.
- Prepare `docs/next-spec-prompt.md` for `/speckit-tasks` or `/speckit-implement` depending on the next command.

## Risks And Mitigations

- **Provider secrets/cost leak**: keep provider selection server-only, log safe summaries, expose diagnostics only in admin.
- **Silent fake real output**: enforce no-silent-mock when real mode is active; show retry/failure status instead.
- **RAG empty context**: persist low-context assumptions and use explicit fallback/generation status.
- **Large corpus performance**: rely on snapshots/facets/indexes/jobs; forbid render-time broad scans.
- **Agenda over-modeling**: start with JSON/context metadata where acceptable; add columns/tables only for query-heavy fields.
- **Long request timeouts**: enqueue job-compatible operations and expose status.
- **Regression in spec 004 flows**: keep browser smokes from spec 004 as baseline validation.
- **Windows Prisma DLL lock**: stop Node/Next processes before `prisma generate` if EPERM returns.
- **RSC serialization bugs**: serialize dates, keep client components non-async, and use Server Actions for mutations.

## Documentation Closeout

Before implementation is reported complete, update:

- `docs/architecture.md` with provider policy, study RAG, agenda scheduling, rich theory and job-compatible generation.
- `docs/domain-model.md` with any new fields/tables or explicit JSON-field reuse.
- `docs/reference-ui.md` with final agenda/caderno/simulation behavior and any divergence from Lovable.
- `docs/roadmap.md` with spec 005 progress and remaining gates.
- `docs/handoff.md` with validation commands, smoke results, provider credential status, blockers and next steps.
- `docs/next-spec-prompt.md` with the next Spec Kit command.
## Implementation Decisions

### 2026-07-13 Phase 1 Domain Contracts

- Phase 1 was implemented as pure domain helpers and Zod contracts before service/persistence changes.
- Existing JSON/context fields are sufficient for this first implementation slice; no Prisma migration was added.
- Additive schema changes should be introduced only when Phase 3-7 services prove that agenda metadata, rich theory pages, generated-question freshness context, or study-generation jobs need queryable/indexed persistence.
- Interactive browser smoke from spec 004 remains the main baseline gate before wiring real provider/RAG behavior into UI flows.