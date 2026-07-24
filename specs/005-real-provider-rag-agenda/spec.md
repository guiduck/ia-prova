# Feature Specification: Real Provider RAG And Rich Study Agenda

**Feature Branch**: `005-real-provider-rag-agenda`
**Created**: 2026-07-13
**Status**: Draft
**Input**: `docs/next-spec-prompt.md` requested the next slice after spec 004: optional real AI provider generation with RAG for plans, cadernos and simulations, plus a richer study agenda based on availability, exam date, incidence, subtopics and contest priorities.

## Product Goal

Move the study experience from a complete mocked-provider path to a production-shaped generation flow that can optionally use a real server-side AI provider and RAG while preserving the mock as a full fallback. The student should receive a richer plan agenda that explains what to study on each available day, why that segment is prioritized, which contest/subtopic context drove it, and which notebooks or simulations should be generated from it.

This specification builds on spec 004. It does not replace the student plan, caderno attempt, or simulation attempt flows already implemented; it defines the next generation and scheduling layer those flows should call.

## Product Context

- Spec 004 implemented frontend-testable student flows: `/plans` setup, persisted plans, idempotent caderno generation per subject, `StudyNotebookAttempt`/`StudyNotebookAnswer`, persisted simulation attempts, and admin provider diagnostics.
- The mocked provider remains the complete default path and must keep working for tests, local demos and environments without credentials.
- The next product gap is real provider/RAG orchestration, richer caderno theory, context-aware reuse/generation, background-safe long work, and an agenda that uses days available, hours per day, target exam date, contest priorities and subtopic incidence.
- `docs/architecture.md`, `docs/domain-model.md`, `docs/reference-ui.md`, `docs/roadmap.md`, `.specify/memory/constitution.md`, and spec 004 all require server-side provider secrets, validated structured AI outputs, reuse before regeneration, no broad corpus scans during render, and centralized route/auth boundaries.

## User Scenarios And Testing

### Primary User Story

As a student preparing for one or more public contests, I want IA Prova to build a realistic study agenda and generate plan/caderno/simulado content from the best matching existing corpus before using AI generation, so my daily study path is specific to my available time, target exam date, contest priorities, banca context and subtopic weaknesses.

### Acceptance Scenarios

1. **Generate with mock when no real provider is configured**
   - Given the server has no real provider credentials or the real provider is disabled
   - When a student creates or extends a plan, notebook or simulation
   - Then the mocked provider path produces valid persisted artifacts, logs provider mode clearly, and does not block the student flow.

2. **Use real provider only server-side**
   - Given an admin enables real provider mode and valid server-side credentials exist
   - When a generation request is accepted
   - Then the app calls the provider only from server/application services, validates structured output, persists accepted artifacts, writes `AiGenerationLog`, and never exposes keys, system prompts or unsafe raw context to the client.

3. **Retrieve bounded RAG context for a plan**
   - Given a plan has contest, cargo, banca, subject, subtopic, priority, request date and known exam recency
   - When generation needs context
   - Then retrieval uses indexed filters, corpus snapshots/signatures and diversity rules to select a bounded subset of matching questions/explanations/theory, not a full corpus scan.

4. **Reuse before generating**
   - Given enough approved imported/curated or previously generated suitable questions exist for the same context
   - When a caderno or simulation is generated
   - Then the system reuses eligible content before spending provider calls, while preserving user-specific novelty and answer history.

5. **Generate supplemental questions safely**
   - Given matching existing content is insufficient
   - When supplemental generation is allowed
   - Then generated questions are validated, checked for duplicate/similarity risk, persisted as `ai_generated`, linked to generation logs/retrievals, and made reusable only when freshness and quality rules pass.

6. **Create a rich agenda from availability**
   - Given the student supplies available days, hours per day, a target exam date and up to three prioritized contests
   - When a plan is generated or recalculated
   - Then the plan includes scheduled study blocks by date/day, subject/subtopic segment, duration, priority reason, expected incidence, prerequisite/dependency note and completion state.

7. **Prioritize by subtopic incidence and dependencies**
   - Given subtopics differ by contest priority, estimated incidence and prerequisite order
   - When the agenda is built
   - Then common/high-incidence/high-priority subtopics are scheduled earlier when pedagogically valid, while prerequisites are placed before dependent material with an explicit reason.

8. **Generate richer notebook theory**
   - Given a notebook is generated for one or more plan segments
   - When theory content is created
   - Then theory is persisted as structured multi-block or multi-page content with objectives, examples, links to practice questions, and optional future media metadata instead of a single paragraph attached to each question.

9. **Protect answer visibility**
   - Given a student is in an active caderno or simulation attempt
   - When questions are rendered before submission/completion
   - Then answer keys remain hidden; admin and finalized history/review states may show answers where authorized.

10. **Queue long generation or deep search work**
    - Given retrieval, deep search or generation may exceed a short server action
    - When the student requests it
    - Then the app creates an observable background job or queued workflow and the UI can display status, retry/failure state and final artifact links.

11. **Run browser smokes from spec 004 as baseline**
    - Given local Postgres is migrated and the app is running
    - When validation runs for this slice
    - Then the existing spec 004 interactive flows still pass: create plan, generate notebook, answer caderno question, start/finish simulation attempt, and admin mocked generation diagnostics.

### Edge Cases

- Real provider credentials are missing, malformed, rate-limited or return invalid JSON.
- Provider succeeds but Zod validation rejects output.
- RAG retrieval finds no matching questions for a narrow contest/cargo/banca/subtopic.
- A newer relevant exam makes a previously generated question stale.
- User has already seen most otherwise suitable questions.
- Available days/hours cannot fit all high-priority content before the target date.
- Target exam date is in the past or too close for the requested scope.
- All selected contests have equal non-1 priority and must normalize to equal priority `1`.
- Deep search times out or finds conflicting sources.
- Background job completes after the user leaves and returns later.
- Student attempts to access another student's generation job, plan, caderno, simulation or attempt.

## Requirements

### Functional Requirements

- **FR-001**: Generation flows MUST keep the mocked provider as a complete fallback for plans, notebooks, simulations and supplemental question generation.
- **FR-002**: Real provider execution MUST be optional, server-configured, and never selected by client-supplied credentials.
- **FR-003**: Admin diagnostics MUST show current provider mode, missing configuration, last provider errors, generation log ids and validated output summaries without exposing secrets.
- **FR-004**: Every accepted AI output MUST be schema-validated before persistence and linked to `AiGenerationLog` with prompt version, model/provider mode, purpose, status, error when present and safe request summary.
- **FR-005**: RAG retrieval for study generation MUST include the most specific available context: contest, cargo, banca, parent subject, subtopic, priority, request date, exam recency, origin/source quality and corpus signature.
- **FR-006**: Retrieval MUST use indexed queries, snapshots, caches or background-prepared data; initial page render MUST NOT run broad scans or aggregations over the question corpus.
- **FR-007**: `RagRetrieval` reuse MUST require equivalent request/scope/filter context and a matching relevant corpus signature.
- **FR-008**: Approved imported/real/curated questions MUST be preferred before generated questions when they match the current plan context and user novelty rules.
- **FR-009**: Previously generated questions MAY be reused only when quality state, freshness, context match and user novelty rules pass.
- **FR-010**: If a newer relevant exam exists, or if the generated content is stale by configured recency policy, the system MUST prefer fresh retrieval/generation over reuse.
- **FR-011**: Supplemental generated questions MUST persist as `ai_generated` with context metadata, retrieval/log linkage, duplicate/similarity guard results and quality state.
- **FR-012**: Question reuse MUST NOT match only by parent subject when subtopic, contest, cargo, banca or recency context differs materially.
- **FR-013**: Plan setup/generation MUST accept available days, hours per available day, target exam date, up to three contests, priority values, banca context, known exam recency, weaknesses and free-form student prompt.
- **FR-014**: Agenda generation MUST schedule subject/subtopic segments, not only parent subject labels.
- **FR-015**: Agenda blocks MUST include date or recurring day, planned duration, subject/subtopic, contest relevance, estimated incidence or priority signal, prerequisite/dependency note, status and reason.
- **FR-016**: Agenda ranking MUST combine contest priority, common subtopics across contests, estimated incidence by subject/subtopic, student weaknesses/progress and didactic dependencies.
- **FR-017**: When available time is insufficient for all requested scope, the plan MUST surface a constrained-schedule warning and prioritize the highest-value segments rather than silently dropping context.
- **FR-018**: Plan recalculation MUST account for progress, completed notebooks, simulation results and unanswered/wrong topics when those signals exist.
- **FR-019**: Notebook theory MUST support structured multi-block or multi-page content with objectives, explanations, examples, references to related practice questions and future media/illustration metadata.
- **FR-020**: Notebook practice MUST keep answer keys hidden until the student answers that question or enters an allowed completed/review state.
- **FR-021**: Simulation previews and active attempts MUST hide answer keys until completion or an authorized review/finalized state.
- **FR-022**: Admin/review/history views MAY show answer keys only when the route and ownership/permission rules allow it.
- **FR-023**: Long-running deep search, bulk generation, rich theory creation, embeddings or recalculation work MUST be job-compatible with observable status, retries and idempotency.
- **FR-024**: Student-facing generation requests MUST derive `userId` from authenticated server helpers and reject access to artifacts owned by other users.
- **FR-025**: Generation status UI MUST expose pending/running/succeeded/failed states and recoverable retry paths for queued work.
- **FR-026**: Existing spec 004 student flows and smokes MUST remain valid after provider/RAG/agenda changes.

### Non-Functional Requirements

- **NFR-001**: The feature MUST preserve existing public/private route boundaries and centralized middleware redirects.
- **NFR-002**: Domain rules for provider mode, RAG context, content reuse, agenda ranking and answer visibility MUST live in `src/domain` or explicit application services, not page-only logic.
- **NFR-003**: Provider and retrieval logs MUST use the shared logger boundary and avoid direct production console output.
- **NFR-004**: The implementation MUST prefer additive schema changes and preserve existing RAG/question-bank/admin/student contracts.
- **NFR-005**: The UX SHOULD follow the Lovable reference for plan agenda density, caderno theory/practice separation and simulation attempt flow without copying prototype architecture.

## Data And Service Implications

- `StudyPlan` and related plan context must persist availability, target date, contest priorities, banca source state, exam recency and constrained-schedule warnings either in existing JSON fields or additive queryable structures.
- `StudyPlanScheduleItem` may need richer fields for date/weekday, duration, subtopic segment, incidence signal, prerequisite note, completion state and recalculation metadata.
- `NotebookTheoryBlock` may need structured content blocks/pages, examples, references to questions and future media metadata.
- Generated-question metadata must be sufficient to evaluate context match, quality, freshness and duplicate/similarity guard results.
- RAG retrieval and corpus snapshot services must expose reusable context for plan, caderno and simulation generation.
- Background jobs or worker records must represent long-running deep search/generation/recalculation with ownership, idempotency key, status, progress and artifact links.
- Provider mode should be resolved server-side from configuration and admin-controlled state; student requests should call generation use cases without knowing provider internals.

## UI Implications

- `/plans` should collect available days, hours per day, target exam date, contest priorities, banca/deep-search state, weaknesses and prompt in a concise setup workflow.
- `/plans/[planId]` should show an agenda/grid with scheduled blocks, segment reasons, incidence/dependency notes, completion state and links/actions for notebooks and simulations.
- `/cadernos/[notebookId]` should keep `Teoria` and `Pratica`, with theory rendered as a richer reading surface and practice preserving answer-key visibility rules.
- `/simulados/[simulationId]` and attempt routes should preserve start/resume/finish flows and keep answer keys hidden until completion.
- `/admin/study-lab` should remain the first place to inspect provider mode, RAG context, generated artifacts, validation failures and logs.
- Queued generation should show job status and avoid leaving students wondering whether work was accepted.

## Validation Gates

- Unit tests for provider mode resolution, contest priority normalization, schedule capacity warnings, agenda ranking, context matching, generated-question freshness and answer visibility policies.
- Service tests for RAG retrieval reuse/invalidation, plan agenda generation, notebook theory generation, supplemental question materialization, simulation generation and queued-job status.
- Static validation: `npx.cmd prisma validate`, `npx.cmd prisma generate` after schema changes, `npm.cmd run test`, `npm.cmd run typecheck`, and `npm.cmd run build`.
- Audit that no student mutation trusts client-supplied `userId`.
- Audit that broad corpus scans do not run during page render.
- Browser smokes:
  - unauthenticated redirects for private student/admin routes;
  - admin mocked generation diagnostics;
  - optional real-provider diagnostic when credentials are configured;
  - student plan creation with rich availability;
  - agenda display;
  - per-segment notebook generation/opening;
  - caderno answer flow without answer leak;
  - simulation start/resume/answer/finish flow.

## Success Criteria

- **SC-001**: The app can generate or queue a plan agenda from availability, exam date, contest priorities, banca context and subtopic/incidence signals.
- **SC-002**: Mock provider remains fully usable when real provider is unavailable.
- **SC-003**: Real provider execution, when enabled, is server-only, validated, logged and observable.
- **SC-004**: RAG context is bounded, source/context-specific, cacheable by corpus signature and reused only when equivalent.
- **SC-005**: Cadernos and simulations reuse suitable existing content before generating supplemental questions.
- **SC-006**: Generated supplemental questions are persisted with `ai_generated` provenance, quality/freshness metadata and duplicate/similarity guard evidence.
- **SC-007**: Notebook theory is richer than a single short paragraph and remains linked to practice questions.
- **SC-008**: Student active attempts do not expose answer keys before allowed answer/completion states.
- **SC-009**: Existing spec 004 browser flows remain valid after the new generation/scheduling layer is added.

## Non-Goals

- Full production auth/onboarding/LGPD replacement.
- Payment, subscription, credit debit or ledger enforcement for provider usage.
- Complete legal sourcing strategy for all real questions.
- Fine-tuning models.
- Perfect public-source deep search coverage for every contest.
- Full Anki or revision algorithm implementation.
- Public ranking production logic.
- Copying Lovable prototype code or Supabase/Deno architecture into production.

## Assumptions

- Spec 004 models and services are the base and should be extended, not replaced.
- Mocked provider output can continue to seed deterministic tests while real provider contracts mature.
- Existing PostgreSQL/Prisma/RAG foundations can support the first version with additive schema or JSON-field extensions.
- Incidence by subject/subtopic may initially come from available corpus statistics, curated metadata or provider-produced estimates with explicit source/assumption notes.
- Rich theory media can start as metadata/placeholders; actual generated images or hosted media are future work unless the implementation plan explicitly scopes them.

## Clarifications

- **Provider fallback**: Real provider failure should not destroy the workflow. The user should see a recoverable failure or a mock/fallback path only when the environment explicitly allows fallback behavior.
- **No silent mock in real mode**: If real provider mode is explicitly enabled for a student-facing generation and the provider call fails, the app must not silently persist mocked artifacts as if they were real. It should persist/log the failed attempt, show a recoverable status, and offer retry or an explicit admin/development fallback path.
- **Provider toggle scope**: The first implementation may keep provider mode as server configuration plus admin diagnostics instead of building a durable multi-tenant toggle. A durable admin toggle is required only if the implementation lets admins change real/mock behavior at runtime.
- **Student real-provider access**: Student flows may use the same server-side real-provider pipeline after admin/server configuration allows it, but students cannot choose the provider, model, prompt version, or credentials. Student UI should only request the product action, such as generating an agenda or caderno.
- **Incidence source precedence**: Incidence should prefer curated edital/contest metadata when available, then corpus-derived statistics from approved/imported questions, then provider-estimated incidence with an explicit assumption note. Provider-estimated incidence must not overwrite curated metadata silently.
- **Agenda capacity behavior**: If availability cannot cover all relevant segments before the target date, the agenda should still be created with a constrained-plan warning, prioritized included segments, deferred/excluded segments, and the reason each lower-priority segment was deferred.
- **RAG empty-result behavior**: Empty or low-confidence retrieval is not a hard failure by itself. The generation service should continue only with an explicit low-context warning, narrower fallback context, or queued supplemental generation, and the persisted artifact must record that assumption.
- **Generated content reuse freshness**: The first planning pass should define a conservative freshness policy by context. Until more exam metadata exists, content generated for the same contest/cargo/banca/subtopic should be considered reusable only when no newer relevant exam is known and the generation is less than one year old.
- **Job threshold default**: Planning should treat external deep search, bulk supplemental generation, rich theory generation for multiple sections, embedding refresh, and full agenda recalculation as job-compatible by default. Short synchronous server actions are acceptable only for bounded mocked generation, single-artifact operations, or already-cached retrieval.
- **Agenda granularity**: Agenda blocks are subject/subtopic segments. Repeating the same parent subject is allowed when subtopics differ by contest relevance, incidence or prerequisite placement.
- **Answer visibility**: The rule is state-based, not source-based. Imported questions may have answer keys in the database, but active student attempts cannot render them before the allowed feedback/completion state.
- **Long work threshold**: The implementation plan should decide exact thresholds, but any generation/deep search likely to exceed a short server action must be queued or job-compatible.


## Product Boundary Clarification - 2026-07-15

- **Lab versus production UX**: The current `/plans`, `/cadernos`, and `/simulados` routes are operational generation-test harnesses. They must be usable enough to validate provider/RAG/persistence behavior, but they are not accepted production student UX. A later student slice must use `references/ia-provado/` as its visual and workflow acceptance reference.
- **Target-score evidence**: A provider-generated target is an unverified `Meta IA`. It must not be represented as a historical cut score. A factual cut-score target requires source-attributed deep-search or curated evidence with date, freshness, and conflict handling.
- **Quality before student expansion**: Repeated, rubric-based generation evaluation is a gate before adaptive-review features or production student UI. One successful provider call proves integration, not pedagogical quality.
