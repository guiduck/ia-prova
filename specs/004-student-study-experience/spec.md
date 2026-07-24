# Feature Specification: Student Study Experience And Players

**Feature Branch**: `004-student-study-experience`
**Created**: 2026-07-13
**Status**: Draft
**Input**: `docs/next-spec-prompt.md` requested the next student-facing increment after the frontend-testable AI Study Orchestration slice from spec 003.

## Product Goal

Transform `/plans`, `/cadernos`, and `/simulados` from inspection pages into a student experience aligned with the Lovable reference: students can create plans for up to three contests, understand didactic ordering, generate or open notebooks per subject/subtopic, answer notebook questions with theory and explanations, start timed simulations, persist answers, and validate the flow through browser smokes after the local migration is applied.

This specification builds on spec 003. It does not replace the implemented study-orchestration foundation; it uses that foundation as the persistence, generation, and audit layer for a fuller student UX.

## Product Context

- Spec 003 implemented Prisma models/migration, Zod contracts, didactic helpers, mockable study services, `/admin/study-lab`, and minimal private pages for `/plans`, `/cadernos`, and `/simulados`.
- `docs/architecture.md`, `docs/domain-model.md`, `docs/reference-ui.md`, `docs/roadmap.md`, and `docs/handoff.md` all point to the same remaining gate: apply the migration, smoke the lab/student routes, wire optional real provider/RAG, persist supplemental generated questions, and polish the student players.
- The Lovable prototype in `references/ia-provado` remains the visual and flow reference, especially `Plano de Estudos`, `Cadernos`, and `Simulados`.
- Auth is still bootstrap; student identity must come from current auth helpers, never from client-supplied `userId`.

## User Scenarios And Testing

### Primary User Story

As a student preparing for Brazilian public contests, I want IA Prova to create and open an ordered study plan, notebook, and simulation experience from my selected contests and constraints, so I can study topics in a didactic sequence, answer relevant questions, and see what to do next without using admin-only lab forms.

### Acceptance Scenarios

1. **Create a plan from assisted contest context**
   - Given a signed-in student opens `/plans`
   - When they select one to three contests, choose priority values `1`, `2`, or `3`, review or edit banca context, optionally enable deep search, add availability/deadline/prompt, and submit
   - Then a structured plan is generated or queued server-side, persisted for the current user, and opened in a plan detail view.

2. **Auto-fill and explain banca**
   - Given a contest has a most recent known exam board
   - When the student selects that contest
   - Then the banca input is auto-filled from the latest known previous exam and shows a warning/note that the value should be manually verified.

3. **Opt in to deep search**
   - Given the student enables deep search near the banca input
   - When the app searches trusted/current sources server-side
   - Then manual banca editing is disabled during search, the next-exam banca is used if confidently found, otherwise the app falls back to the last known previous banca with a warning, or leaves banca unresolved with a recoverable warning/error.

4. **Understand didactic order**
   - Given a generated plan includes subjects/subtopics with dependencies or inferred assumptions
   - When the student opens the plan detail
   - Then prerequisites and accumulated topics appear before dependent material, and each segment shows its reason, contest relevance, priority, and dependency note.

5. **Generate one notebook from a plan segment**
   - Given a plan detail has ordered subject/subtopic segments
   - When the student chooses a segment and requests a notebook
   - Then the app generates or opens a notebook tied to that segment, with short theory blocks, ordered questions, existing/generated source labels, explanations, and answer/review hooks.

6. **Generate all missing notebooks**
   - Given a plan has multiple segments and some do not have notebooks yet
   - When the student chooses a secondary "generate missing notebooks" action
   - Then the app creates only the missing notebooks in plan order, preserves existing notebooks, and reports per-segment success/failure without duplicating work.

7. **Answer inside a notebook player**
   - Given a notebook contains existing approved questions or supplemental generated questions
   - When the student answers each question
   - Then answers, correctness, time, explanation display, review creation for errors, and question exposure state are persisted through the authenticated student context.

8. **Start and finish a simulation**
   - Given a student opens or generates a simulation from `/simulados`
   - When they start an attempt
   - Then the app persists the attempt, stable question order, timer metadata, answers, score/summary, and final recommendations.

9. **Validate admin and student flows in browser**
   - Given Docker/Postgres is running and the spec 003 migration has been applied
   - When browser smokes run for `/admin/study-lab`, `/plans`, `/cadernos`, and `/simulados`
   - Then admin lab generation and private student flows load, mutate, persist, and redirect unauthenticated access correctly.

### Edge Cases

- Student selects zero contests, more than three contests, or duplicate contest entries.
- All selected contests have equal non-1 priority values, such as `2,2,2`; the system normalizes them to equal priority `1`.
- Deep search cannot find a trusted source or times out.
- Latest known banca conflicts with a student manual value.
- A contest has no reliable previous exam metadata.
- A plan segment lacks enough eligible approved questions for the selected contest/cargo/banca/subtopic context.
- Supplemental question generation fails validation or looks too similar to existing questions.
- A notebook or simulation reloads mid-answer or mid-attempt.
- A student tries to access another student's plan, notebook, simulation, or attempt.
- The local database migration is not applied yet when a browser smoke starts.

## Requirements

### Functional Requirements

- **FR-001**: `/plans`, `/cadernos`, and `/simulados` MUST be student-facing workflows, not only persisted-artifact inspection pages.
- **FR-002**: Plan creation MUST support one to three selected contests.
- **FR-003**: Each selected contest MUST support a priority dropdown with values `1`, `2`, and `3`; ties MUST be allowed.
- **FR-004**: If all selected contests use the same non-1 priority, the system MUST normalize the set to equal priority `1`.
- **FR-005**: Plan setup MUST auto-fill banca from the most recent known exam when available and show a clear verification warning.
- **FR-006**: Plan setup MUST allow manual banca editing unless deep search is enabled.
- **FR-007**: Deep search MUST be explicit opt-in through a checkbox or equivalent nearby control and MUST NOT run automatically during normal page render.
- **FR-008**: When deep search is enabled, the banca input MUST be disabled while the server-side search resolves.
- **FR-009**: Deep search MUST prefer a confidently found next-exam banca, fall back to latest known previous banca with warning, or leave banca unresolved with recoverable warning/error when no reliable source exists.
- **FR-010**: Plan generation MUST include contest, cargo when available, banca, request date, known exam recency, parent subject, subtopic, and priority in the generation/retrieval context.
- **FR-011**: Plan ordering MUST prioritize overlapping subtopics across selected contests first, then highest-priority contest-only subtopics, then lower-priority contest-only subtopics, while still respecting didactic dependencies.
- **FR-012**: Parent subject and subtopic MUST be treated as separate context dimensions. Matching only parent subject is insufficient for question reuse.
- **FR-013**: The plan detail MUST show ordered subjects/subtopics with reason, dependency note, priority, contest relevance, and notebook status.
- **FR-014**: The plan detail MUST let the student generate/open a notebook per subject/subtopic segment.
- **FR-015**: The plan detail SHOULD provide a secondary action to generate all missing notebooks without duplicating existing notebooks.
- **FR-016**: Notebook generation MUST reuse eligible approved existing questions before generating supplemental questions.
- **FR-017**: Existing or generated questions MAY be reused only when contest, cargo, banca, parent subject, subtopic, and relevant exam-recency context match the current plan sufficiently.
- **FR-018**: Supplemental generated questions MUST be persisted as `ai_generated` questions with metadata, duplicate/similarity guard results, generation log linkage, and context matching fields.
- **FR-019**: Notebook players MUST present short theory before questions when the section teaches new material.
- **FR-020**: Notebook players MUST persist answer state, correctness, elapsed time when available, explanation display, exposure state, and review scheduling for errors.
- **FR-021**: Simulations MUST start explicit attempts and persist attempt status, stable question order, timer metadata, answers, score, final summary, and recommendations.
- **FR-022**: Simulation question order MUST be stable across reloads and browser navigation during the same attempt.
- **FR-023**: Generation flows MUST support mocked providers for tests/labs and optional real providers only through server-side configuration or an explicit admin toggle.
- **FR-024**: Provider keys, system prompts, unsafe raw context, and provider secrets MUST NOT be exposed client-side.
- **FR-025**: Student mutations MUST derive user identity from auth helpers and MUST reject or ignore client-supplied `userId`.
- **FR-026**: Large corpus access MUST remain bounded through indexed filters, facets, RAG/context builders, snapshots, or explicit jobs; page render MUST NOT perform broad corpus scans.
- **FR-027**: `/admin/study-lab` MUST remain admin-only and continue to expose generation diagnostics for plan, notebook, simulation, and supplemental question validation.
- **FR-028**: Browser smokes MUST cover `/admin/study-lab`, `/plans`, `/cadernos`, and `/simulados` after the local migration is applied.
- **FR-029**: Unauthenticated access to private student/admin routes MUST redirect through centralized middleware behavior.
- **FR-030**: The UI MUST distinguish imported/real, curated, and AI-generated questions.

### Non-Functional Requirements

- **NFR-001**: Student-facing screens should follow the Lovable reference for flow density, app shell behavior, cards/lists, loading states, empty states, and mobile responsiveness.
- **NFR-002**: The implementation must remain additive and preserve spec 001 RAG/question-bank flows, spec 002 route/frontend governance, and spec 003 study orchestration services.
- **NFR-003**: Generation errors must be recoverable and visible to the student without losing already persisted plan/notebook/simulation data.
- **NFR-004**: Domain rules for ordering, context matching, reuse, and generation decisions must live in `src/domain` or explicit application services, not only in page components.
- **NFR-005**: All accepted AI outputs must be schema-validated, cost/status logged when available, and linked to persisted artifacts.

## Data And Service Implications

- Study plans need contest context rich enough to store selected contest, priority, banca source, manual override status, deep-search status/result, cargo, request date, and source notes.
- Question reuse services need context matching beyond subject name: parent subject, subtopic, contest, cargo, banca, year/edition or exam recency when available, plan priority, user novelty, and generated-question freshness.
- Supplemental generation must materialize accepted output into `Question`, `GeneratedQuestionMetadata`, explanation/theory metadata where applicable, and notebook/simulation links.
- Notebook answer flow must use `StudyNotebookAttempt` and `StudyNotebookAnswer`; simulation attempts must keep explicit `SimulationAttempt` and `SimulationAttemptAnswer` state.
- Deep search should be a server-side action/job with cached/source-attributed results, not hidden work during route render.
- Provider mode should be server-controlled. Student UI may request generation, but cannot choose secrets or send provider credentials.

## UI Implications

- `/plans` should include a plan creation workflow with up to three contest selectors, priority dropdowns, banca auto-fill/manual edit, deep-search control, availability/deadline/prompt fields, and clear loading/error states.
- `/plans/[planId]` should be the student's operating view: ordered segments, reasons, dependency warnings, contest overlap, notebook generation actions, and generated/open states.
- `/cadernos` should list student notebooks by plan/subject/status and provide direct resume/open behavior.
- `/cadernos/[notebookId]` should act as a player: theory block, ordered question, answer controls, immediate feedback/explanation, review hook, progress, and completion state.
- `/simulados` should list/generate simulations and expose start/resume attempt actions.
- `/simulados/[simulationId]` should provide simulation detail, start, and resume actions; `/simulados/[simulationId]/attempts/[attemptId]` should provide timer/progress, stable ordered questions, persisted answers, and final summary/recommendations.
- `/admin/study-lab` should remain a diagnostic lab, not the primary student workflow.

## Validation Gates

- Apply the existing study-orchestration Prisma migration against local Postgres before browser smokes.
- Validate schema/client generation after any model changes.
- Run focused unit/service tests for contest priority normalization, banca/deep-search state, context matching, supplemental generation, notebook answer persistence, and simulation attempt persistence.
- Run full `npm.cmd run test`, `npm.cmd run typecheck`, and `npm.cmd run build`.
- Run browser smokes for:
  - unauthenticated redirects for `/plans`, `/cadernos`, `/simulados`, and `/admin/study-lab`;
  - admin Study Lab mocked generation;
  - student plan creation/opening;
  - per-segment notebook generation/opening;
  - notebook answer flow;
  - simulation start/answer/summary flow.

## Success Criteria

- **SC-001**: A student can create a plan from `/plans` without touching `/admin/study-lab`.
- **SC-002**: A plan for up to three contests stores priorities, banca source, deep-search/manual state, and didactic ordering reasons.
- **SC-003**: At least one plan segment can generate/open a notebook that displays theory before questions.
- **SC-004**: Notebook answers persist and wrong answers create review hooks through the authenticated student context.
- **SC-005**: When approved matching questions are insufficient, supplemental generated questions are persisted and linked with `ai_generated` provenance.
- **SC-006**: A student can start a simulation attempt, reload, and continue with the same question order and timer/attempt state.
- **SC-007**: Final simulation summary shows score and actionable recommendations.
- **SC-008**: Browser smokes pass for admin lab and the three student route groups after migration application.

## Non-Goals

- Full production auth/onboarding/LGPD replacement.
- Paid credit debit, checkout, subscriptions, or full ledger enforcement.
- Public ranking production logic.
- Complete Anki spaced-repetition algorithm.
- National curriculum ontology completeness for every contest.
- Automatic background deep search for every page render.
- Copying Lovable prototype code directly into production.
- Replacing existing RAG, question-bank, or study-orchestration foundations.

## Assumptions

- Spec 003 models and services are the base to extend, not discard.
- The local database migration from spec 003 can be applied once Docker/Postgres is running.
- Banca deep search can initially use cached/source-attributed metadata or a bounded server-side search abstraction; perfect public-source coverage is not required for this increment.
- Auth bootstrap remains acceptable as long as private boundaries and current-user ownership are enforced.
- Real provider generation can remain optional if mocked provider paths are complete and real-provider wiring is server-side and testable.

## Clarifications

- **Banca discovery source priority**: Deep search should first use curated internal contest/exam metadata and cached source-attributed results, then official edital or organizer pages when available. Public contest aggregators may be used only as secondary hints that require source notes or manual review; they are not authoritative enough to silently override a trusted official/internal source.
- **Provider execution mode**: This increment should keep mocked provider flows complete for tests and local validation. Real provider execution may be enabled server-side through environment configuration and an explicit admin-controlled toggle, with `/admin/study-lab` exposing diagnostics first. Student flows may call the same server-side generation path only when the server is configured for it; the client never selects provider keys or sends credentials.
- **Notebook answer persistence**: Notebook players persist progress directly with `StudyNotebookAttempt` and `StudyNotebookAnswer`, linked to `StudyNotebookQuestion`.
- **Simulation route shape**: `/simulados/[simulationId]` is the simulation detail/start/resume route. Active attempts use `/simulados/[simulationId]/attempts/[attemptId]` so timer state, persisted answers, reload behavior, and final summary have a stable URL.

## Clarification - 2026-07-13: Schedule, Notebook Structure, And Answer Visibility

- The plan experience must be closer to the Lovable prototype: not only an ordered list of subjects, but a study agenda/grade that uses available study days, hours per available day, target exam date, contest priorities, and expected question incidence by subject/subtopic.
- The plan must still respect cumulative knowledge: a student should not be pushed into questions from material that the plan has not introduced yet.
- A study plan may contain parent subjects repeated in different positions when different subtopics have different priority, dependency, or contest relevance. This applies to any subject, not only the Portuguese example previously discussed.
- Notebook detail must separate `Teoria` and `Pratica`. Theory should be a broader explanatory reading surface for the whole notebook/section, with links to related practice questions; it should not be a short paragraph glued above every question.
- Notebook navigation should behave like folders by subject/subtopic/section so the student knows where they are inside the material.
- Notebook practice and simulation screens must not reveal the answer key before the student answers or completes the intended attempt flow. Imported answer keys remain available for admin/review surfaces, but student practice surfaces must hide them until the answer state allows feedback.
- Multiple-choice alternatives must render as stable labels (`A)`, `B)`, etc.) beside the option text, not as numbered list items plus labels such as `1. a)` with the option body on a new line.
- The short theory currently produced by the mocked provider is acceptable only for schema/frontend validation. Real IA/RAG generation must produce fuller theory content scoped to the caderno and selected subtopics.
