# Implementation Plan: Student Study Experience And Players

**Branch**: `004-student-study-experience`
**Spec**: `specs/004-student-study-experience/spec.md`
**Created**: 2026-07-13
**Status**: Draft

## Summary

Turn the implemented study-orchestration inspection surfaces into student workflows. The next implementation should let a signed-in student create a plan from assisted contest context, open an ordered plan detail, generate/open notebooks per plan segment, answer notebook questions through the existing practice foundation, start stable simulation attempts, persist answers and summaries, and browser-smoke the admin/student routes after applying the existing migration.

This plan is additive. Spec 003 remains the backend/data foundation: study plans, subjects, notebooks, sections, simulations, attempts, generation logs, mocked provider services, and minimal student pages already exist. Spec 004 layers richer contracts, domain rules, server actions, UI states, attempt/player flows, and validation on top of those artifacts.

## Current Foundation

Already implemented and preserved:

- Prisma models for `StudyPlan`, `StudyPlanSubject`, `StudyPlanScheduleItem`, `SubjectDependency`, `StudyNotebook`, `StudyNotebookSection`, `NotebookTheoryBlock`, `StudyNotebookQuestion`, `Simulation`, `SimulationQuestion`, and `SimulationAttempt`.
- Guided study persistence: `StudyNotebookAttempt`, `StudyNotebookAnswer`, `SimulationAttempt`, `SimulationAttemptAnswer`, `UserQuestionState`, answer correctness, explanations, and generated-question feedback.
- Study services under `src/study`: `generation.ts`, `plans.ts`, `notebooks.ts`, `simulations.ts`, `supplemental-questions.ts`.
- Domain helpers in `src/domain/study-orchestration.ts` and schemas in `src/domain/schemas.ts`.
- Private route prefixes for `/plans`, `/cadernos`, and `/simulados` are already registered in `src/routes/constants.ts`.
- Minimal pages already exist for `/plans`, `/plans/[planId]`, `/cadernos`, `/cadernos/[notebookId]`, `/simulados`, `/simulados/[simulationId]`, plus admin `/admin/study-lab`.
- Migration was created but still needs to be applied to local Postgres before browser smoke.

## Technical Context

- **Framework**: Next.js App Router 15.x, React 19, TypeScript strict.
- **Data**: PostgreSQL + Prisma; `pgvector` remains the RAG substrate.
- **AI**: server-side providers only, structured Zod output, `AiGenerationLog`, and mockable generation paths.
- **UX reference**: `docs/reference-ui.md` and `references/ia-provado`, especially Plano de Estudos, Cadernos de Estudo, and Simulados.
- **Route governance**: public/private boundaries remain centralized in `src/routes` and middleware.
- **Data fetching pattern**: Server Components read directly from Prisma; Server Actions handle UI mutations; Route Handlers are reserved for external/client API needs.
- **RSC boundary**: Client components receive serializable props only. Dates become strings; interactive player state stays in client components fed by server-loaded snapshots and Server Actions.

## Constitution Check

- **Docs as product truth**: plan follows `docs/architecture.md`, `docs/domain-model.md`, `docs/reference-ui.md`, `docs/roadmap.md`, `docs/handoff.md`, and spec 004 clarifications.
- **TypeScript production stack**: no stack change; Next.js + TypeScript + Prisma + PostgreSQL remains the implementation path.
- **RAG before fine-tuning**: plan uses bounded context builders, facets, snapshots, and retrievals; no full-corpus prompt scan.
- **AI outputs as application data**: provider output remains schema-validated and persisted only by services.
- **Workers own long work**: deep search and future long generation should be job-compatible; this slice may use bounded synchronous server actions only for small mocked/explicit generation.
- **Reuse before regeneration**: question matching must reuse suitable existing/imported/curated questions before materializing `ai_generated` questions.
- **Prototype guides UX, not architecture**: Lovable informs screens and workflow, not Supabase/Deno implementation choices.
- **Compatibility and closeout**: implementation tasks must include docs, handoff, roadmap, next prompt, and validation results.
- **Frontend governance**: route privacy, logger, component structure, and page-local `_components` remain required.

## Key Decisions

- Do not reopen spec 003 as an implementation target; spec 004 is the student UX/player increment over the 003 foundation.
- Use `/simulados/[simulationId]` for simulation detail/start/resume and `/simulados/[simulationId]/attempts/[attemptId]` for active attempts.
- Use `StudyNotebookAttempt`, `StudyNotebookAnswer`, and `UserQuestionState` for notebook answer/progress semantics. Caderno progress belongs to the caderno.
- Use `SimulationAttempt` as the authoritative simulation attempt state and `SimulationAttemptAnswer` for answers; do not route simulado answers through generic practice tables.
- Deep search prioritizes curated internal/cached source-attributed metadata, then official edital/organizer pages. Public aggregators are secondary hints only.
- Real provider generation remains server-side and optional. Admin can toggle/diagnose provider mode; client never sends provider keys or chooses secrets.

## Architecture Overview

```text
Student UI / Admin Lab
  - Plan setup and detail
  - Notebook generation and player
  - Simulation detail and attempt player
  - Admin diagnostics and provider toggle
        |
        v
Server Components / Server Actions
  - Read current-user artifacts directly through Prisma
  - Mutate through authenticated actions
  - Revalidate affected routes after mutations
        |
        v
Application Services
  - Plan setup/context service
  - Contest/banca discovery service
  - Notebook run/player service
  - Simulation attempt service
  - Generation provider orchestration
        |
        v
Domain Rules
  - Contest priority normalization
  - Banca source state
  - Context matching/reuse rules
  - Didactic ordering and dependency reasons
  - Answer correctness/review cadence
        |
        v
PostgreSQL + Prisma + pgvector
  - Study artifacts
  - Practice/exposure/answers/reviews
  - Questions/generated metadata/explanations
  - RAG retrievals and AI logs
```

## Data Model Plan

### Reuse Existing Models

- `StudyPlan`, `StudyPlanSubject`, `StudyPlanScheduleItem` for plan persistence.
- `StudyNotebook`, `StudyNotebookSection`, `NotebookTheoryBlock`, `StudyNotebookQuestion` for caderno structure.
- `Simulation`, `SimulationQuestion`, `SimulationAttempt` for simulado structure and attempts.
- `StudyNotebookAttempt`, `StudyNotebookAnswer`, and `UserQuestionState` for notebook delivery/answers/progress.
- `Question`, `GeneratedQuestionMetadata`, `QuestionExplanation`, `GeneratedQuestionFeedback`, `RagRetrieval`, and `AiGenerationLog` for content provenance and AI audit.

### Additive Schema Needs To Evaluate

Prefer JSON-compatible additions before new tables unless repeated querying requires indexes.

- Add richer plan setup context to `StudyPlan.targetContests`, `StudyPlan.availability`, or a small companion table if planning shows query pressure:
  - contest label/id, cargo, priority, normalized priority, banca value, banca source, manual override flag, deep-search status/result, source notes, request date, exam recency.
- Add notebook progress/completion fields only if `StudyNotebookSection.status` and `StudyPlanSubject.status` are insufficient.
- Use `SimulationAttemptAnswer` with `simulationAttemptId`, `simulationQuestionId`, `questionId`, `selectedAnswer`, `correct`, `elapsedMs`, `answeredAt`.
- Consider adding nullable context columns or metadata to `GeneratedQuestionMetadata` only if generated-question reuse needs indexed querying beyond current `Question` columns and `contextHash`.

### Migration Notes

- First implementation step must apply the existing spec 003 migration locally with `npx.cmd prisma migrate deploy` once Docker/Postgres is running.
- Any new migration must be additive, avoid renaming practice tables, and preserve current admin/RAG/import behavior.
- Prisma `validate` and `generate` are required after schema changes.

## Domain And Contract Plan

### Domain Helpers

Extend `src/domain/study-orchestration.ts` or split focused modules when it becomes too large:

- `normalizeContestPriorities`: accepts 1-3 contests, allows ties, normalizes all-equal non-1 priorities to `1`.
- `resolveBancaState`: models manual, latest-known, deep-search-resolved, fallback, unresolved, warning/error states.
- `buildStudyContextMatch`: compares parent subject, subtopic, contest, cargo, banca, exam recency/request date, priority, and user novelty.
- `rankPlanSegments`: combines common-subtopic priority, contest priority, and didactic dependencies.
- `canReuseGeneratedQuestion`: allows reuse for same contest/cargo/banca context when no newer relevant exam exists and freshness rules pass.

### Zod Schemas

Extend `src/domain/schemas.ts` with:

- plan setup request schema with up to three contest entries, priorities, banca/deep-search state, availability, deadline, weaknesses, and prompt.
- deep search request/result schema with source attribution and confidence.
- notebook player answer schema that points to a `StudyNotebookAttempt` and `StudyNotebookQuestion`.
- simulation start/resume schema and simulation answer schema.
- provider mode/admin toggle schema if admin UI controls real/mock mode.

### Contract Rules

- Student actions never accept trusted `userId`; current user comes from `requireCurrentUserId()`.
- Server Actions return serializable results. Redirects happen outside catch blocks or rethrow Next navigation errors.
- Dates passed to client components are strings.
- Generation request summaries must include context but omit secrets and raw unsafe payloads.

## Service Plan

### Contest/Banca Context

Create an application service, for example `src/study/contest-context.ts`:

- load latest known exam metadata from internal/cached data first;
- optionally run bounded deep search through a server-side abstraction;
- return source-attributed `banca` state with warning/error status;
- cache result metadata where possible;
- never run deep search during initial page render.

### Plan Creation

Extend `src/study/plans.ts` or add a plan setup service:

- parse rich plan setup request;
- normalize priorities;
- build target contest context and availability payload;
- call mocked or server-configured real provider;
- persist plan with source notes and assumptions;
- redirect/revalidate to `/plans/[planId]`.

### Notebook Generation And Player

Extend plan subject actions and notebook services:

- generate/open one notebook per plan segment;
- generate all missing notebooks idempotently in plan order;
- use stricter context matching before selecting existing questions;
- materialize supplemental generated questions with richer context metadata;
- create or reuse a `StudyNotebookAttempt` for notebook answering;
- persist answers through existing answer service;
- update caderno/section progress without duplicating answer history.

### Simulation Attempts

Add `src/study/simulation-attempts.ts`:

- start attempt for current user and simulation owner;
- resume active attempt;
- persist each answer with stable `SimulationQuestion.position`;
- update `SimulationAttempt.elapsedMs`, `correctCount`, `score`, `status`, and `finalAnalysis`;
- prevent answer mutation after completion except explicit future review/reset flow;
- keep question order stable across reloads.

### Provider Mode

Extend generation provider selection:

- default to mocked provider for tests/local smoke;
- support real provider only through server config and explicit admin toggle;
- keep admin lab as first diagnostic surface for prompt/output/log inspection;
- student UI calls the same server-side service without exposing keys or provider internals.

## UI Plan

### Component Organization

Use page-local `_components` for non-trivial workflow pieces before promoting shared components:

```text
src/app/(private)/plans/_components/
src/app/(private)/plans/[planId]/_components/
src/app/(private)/cadernos/[notebookId]/_components/
src/app/(private)/simulados/[simulationId]/_components/
src/app/(private)/simulados/[simulationId]/attempts/[attemptId]/_components/
```

Include `types.ts`, `constants.ts`, `skeleton.tsx`, and `error.tsx` when the component surface warrants it.

### `/plans`

- Replace inspection-only empty state with plan creation workflow.
- Support up to three contest rows, priority dropdowns, banca auto-fill/manual edit, deep-search checkbox/control, availability/deadline/prompt, loading and recoverable error states.
- Keep existing list of plans below or alongside the creation surface.
- Reads happen in Server Component; interactive form can be a client component with Server Actions.

### `/plans/[planId]`

- Keep ordered segment view and dependency reasons.
- Add contest relevance, banca source/warning, normalized priority, notebook status, and per-segment actions.
- Make generate-all-missing action report per-segment result rather than silently looping.
- Preserve existing notebook links and avoid duplicate generation by default.

### `/cadernos`

- List notebooks by plan/subject/status with resume/open behavior.
- Show generated/imported/mixed source labels.
- Keep page server-rendered with paginated or bounded user-owned results if list grows.

### `/cadernos/[notebookId]`

- Convert from static question display into player experience:
  - theory first;
  - one ordered question at a time or section-grouped progression;
  - answer controls;
  - immediate feedback/explanation;
  - generated-question feedback when applicable;
  - review hook for wrong answers;
  - completion/progress state.
- Use client component only for transient interaction/timer/progress; submit answers through Server Actions.

### `/simulados`

- List simulations and expose generate/start/resume actions.
- Keep ranking as non-goal/placeholder unless already present.

### `/simulados/[simulationId]`

- Detail route with metadata, stable question set preview, attempt history, and start/resume action.
- Do not answer questions here; active answering happens in attempt route.

### `/simulados/[simulationId]/attempts/[attemptId]`

- Timed player route with stable ordered questions.
- Persist answers incrementally.
- Survive reload by reading attempt state from server.
- Show final score, summary, recommendations, and next actions after completion.

### `/admin/study-lab`

- Keep admin-only.
- Add or preserve diagnostics for provider mode, prompt/output/log IDs, generated supplemental question IDs, and failures.
- Do not turn admin lab into student UX.

## RAG And Context Plan

- Page render must not scan the corpus or run deep search.
- Use existing `QuestionFilterFacet`, question indexes, `CorpusSnapshot`, and `RagRetrieval` where relevant.
- Retrieval filters must include the most specific available context: contest, cargo, banca, parent subject, subtopic/topic, origin, year/recency if available.
- Existing approved/imported/curated questions outrank generated questions.
- Generated questions can be reused only when context/freshness rules pass and user novelty is preserved.
- Record assumptions and source notes when context is inferred or incomplete.

## Auth, Security, And Ownership

- All student mutations derive user identity from `requireCurrentUserId()`.
- All reads use `where: { id, userId }` or equivalent ownership checks.
- Admin routes remain behind admin auth/route prefix.
- Provider keys, prompts, and unsafe raw context remain server-only.
- Application logs go through `src/lib/logger`; no direct console use in app code.
- Route/page auth redirects remain centralized in middleware/route registry.

## Validation Plan

### Unit Tests

- priority normalization for 1-3 contests, ties, and all-equal non-1 cases;
- banca state transitions for latest-known, manual override, deep-search success, fallback, unresolved;
- context matching for parent subject/subtopic/contest/cargo/banca/recency/priority;
- generated-question reuse freshness and mismatch rejection;
- simulation attempt scoring and completion rules;
- notebook progress state without duplicate answer ledger.

### Service Tests

- plan creation persists rich contest/banca context and opens plan detail;
- generate one notebook for a segment and skip/replace behavior is explicit;
- generate all missing notebooks is idempotent and reports per-segment results;
- notebook answer submission creates answer history, user question state, review items for wrong answers, and generated-question feedback paths;
- simulation start creates a stable attempt and resumes the same active attempt;
- simulation answer persistence updates attempt summary and blocks mutation after completion;
- provider mode selection uses mock by default and real provider only when server config/admin toggle allow it.

### Static Validation

- `npx.cmd prisma validate`.
- `npx.cmd prisma generate` after schema changes.
- `npm.cmd run test`.
- `npm.cmd run typecheck`.
- `npm.cmd run build`.
- Audit no student mutation trusts client-supplied `userId`.
- Audit app logging uses shared logger.

### Migration And Browser Smokes

Required order:

1. Start Docker/Postgres if needed.
2. Run `npx.cmd prisma migrate deploy`.
3. Start the app.
4. Run or manually execute browser smokes.

Smoke coverage:

- unauthenticated `/admin/study-lab`, `/plans`, `/cadernos`, `/simulados`, and attempt routes redirect correctly;
- admin Study Lab mocked plan/notebook/simulation generation persists artifacts;
- student creates plan from `/plans`;
- student opens plan detail and generates one notebook;
- generate all missing notebooks does not duplicate existing notebooks;
- notebook player answers at least one existing/generated question and creates review on wrong answer;
- student starts a simulation attempt, reloads, answers, completes, and sees summary.

## Phased Implementation

### Phase A: Operational Baseline

- Apply pending migration locally when Docker/Postgres is available.
- Smoke current `/admin/study-lab`, `/plans`, `/cadernos`, and `/simulados` before UX changes.
- Record any migration/browser blockers before editing deeper flows.

### Phase B: Domain Contracts And Context

- Add priority normalization, banca/deep-search state, and context matching helpers/tests.
- Extend Zod schemas for plan setup, deep-search result, notebook answer, simulation attempt, and provider mode.
- Decide whether schema migration is needed for rich context fields or whether current JSON fields are sufficient for the first implementation.

### Phase C: Plan Setup UX And Services

- Build student plan creation workflow on `/plans`.
- Add server actions for create plan, deep-search opt-in, and revalidation/redirect.
- Persist source notes/warnings and normalized priority context.

### Phase D: Notebook Generation And Player

- Harden per-segment notebook generation and generate-all-missing result reporting.
- Implement notebook practice-session creation/reuse.
- Build caderno player UI with theory, answer flow, explanation, feedback, and review creation.

### Phase E: Simulation Attempts

- Add attempt route and services.
- Persist answers and timer/elapsed metadata.
- Add completion scoring, final summary, and recommendations.

### Phase F: Provider And Admin Diagnostics

- Add server-side provider mode selection and admin toggle/diagnostics.
- Keep mock path complete for tests and local smoke.
- Validate real-provider boundary without exposing secrets client-side.

### Phase G: Validation And Closeout

- Run unit/service/static/browser validation.
- Update affected docs, handoff, roadmap, and next spec prompt.
- Prepare `docs/next-spec-prompt.md` for `speckit.tasks` or implementation follow-up, depending on next command.

## Risks And Mitigations

- **Migration not applied locally**: make migration deploy the first gate; do not trust browser smoke before DB is current.
- **Schema overreach**: prefer existing JSON fields and additive helpers unless indexes or stable queries require new columns/tables.
- **Random-question regression**: enforce context matching and per-plan segment generation; avoid generic subject-only selection.
- **Provider cost/secrets leak**: keep real provider behind server config/admin toggle; mock remains default for tests.
- **Long-running deep search**: keep it explicit, bounded, cached, and job-compatible; never run during initial render.
- **Duplicate answer ledgers**: reuse practice foundation for notebook answers; introduce simulation answer persistence only where attempt semantics require it.
- **RSC/client boundary bugs**: keep reads in Server Components, pass serializable props, and use Server Actions for mutations.
- **Large corpus performance**: rely on indexed filters, facets, snapshots, retrieval settings, and bounded query limits.

## Documentation Closeout

Before implementation is reported complete, update:

- `docs/architecture.md` with student plan setup, deep search, provider mode, notebook player, and simulation attempt services.
- `docs/domain-model.md` with any new fields/tables or explicit reuse of existing JSON fields.
- `docs/reference-ui.md` if final routes/players diverge from Lovable reference.
- `docs/roadmap.md` with spec 004 progress and remaining gates.
- `docs/handoff.md` with commands, validation results, blockers, and next steps.
- `docs/next-spec-prompt.md` with the next Spec Kit command after planning/tasks/implementation.

## Product Correction - 2026-07-13

The student UX correction splits immediate implementation from the remaining Lovable-grade workflow:

- Immediate correction: hide answer keys on student notebook/simulation displays, fix multiple-choice option layout, and split caderno detail into `Teoria` and `Pratica` with section/folder navigation.
- Next implementation block: replace inspection-like plan detail with an agenda builder that uses available days, hours per day, target exam date, priority values, subject/subtopic incidence, and cumulative prerequisites.
- The agenda builder should not schedule only parent subjects. It should schedule subject/subtopic segments, allowing the same parent subject to appear more than once when different subtopics have different priority, dependency, or contest relevance.
- The caderno theory surface should become a real learning material page for the selected materia/submaterias, with links to practice questions and enough depth to teach the scope instead of merely introducing the question list.
- Simulation detail should become a start/resume surface; answer visibility belongs to the attempt result/feedback state, not to the pre-attempt question preview.
