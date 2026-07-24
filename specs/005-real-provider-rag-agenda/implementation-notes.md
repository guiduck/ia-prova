# Implementation Notes: Real Provider RAG And Rich Study Agenda

## 2026-07-13 Phase 0/1 Slice

### Baseline

- Local Postgres was healthy via `docker compose ps`.
- Prisma validation passed with `npx.cmd prisma validate`.
- Migrations were current via `npx.cmd prisma migrate deploy`.
- Prisma client generation passed with `npx.cmd prisma generate`; no Windows DLL lock blocked this run.

### Provider Extension Points

- `src/study/provider-mode.ts` is the current diagnostics boundary. It previously downgraded real mode to mock when the server key was absent; the new domain policy in `src/domain/study-generation.ts` makes no-silent-mock behavior explicit so service/UI layers can show missing configuration instead of persisting fake real output.
- `src/study/generation.ts` remains the artifact-generation shell around provider calls, Zod validation, and `AiGenerationLog`. Later provider work should distinguish missing configuration, provider failure, validation failure, policy-blocked fallback, and explicit fallback.
- Mock remains the complete default provider for local/demo flows.

### RAG And Generated-Question Extension Points

- `src/rag/retrieval.ts` already supports query/filter/scope/corpus-signature reuse and approved-question filtering. Study generation now has pure scope hashing/reuse helpers that include priority, request date, exam recency, and source quality before any service-level retrieval changes.
- `src/rag/corpus-snapshot.ts` remains the right place for approved-corpus signatures.
- `src/study/supplemental-questions.ts` persists generated supplemental questions and metadata. Later work should move the new context/freshness metadata into persisted fields only if query patterns require it.

### Worker/Job Extension Points

- `src/workers/runner.ts` has import, embedding, corpus snapshot, and generated-question quality worker patterns, but no study-generation job yet.
- Phase 1 added idempotency-key and conservative transition helpers in `src/domain/study-generation.ts` so a future persisted job table/service can share owner-scoped semantics.

### UI Surface Audit

- `/plans`, `/plans/[planId]`, `/cadernos/[notebookId]`, `/simulados/[simulationId]`, `/simulados/[simulationId]/attempts/[attemptId]`, and `/admin/study-lab` already have the spec 004 student/admin shells.
- Browser smoke for create/generate/answer/finish/admin diagnostics is still pending and remains open as T003.

### Data Model Decision

- No Prisma migration is needed for this Phase 1 slice. Existing JSON/context fields are sufficient while rules are pure domain contracts and Zod payloads.
- Additive migrations should wait until the service implementation proves a query/index need for agenda metadata, structured theory blocks, generated-question freshness metadata, or persisted study-generation jobs.

### Validation

- `npm.cmd run test -- src/domain/study-generation.test.ts src/domain/schemas.test.ts` passed. Because the project script always runs `src/**/*.test.ts`, this validated the current full unit suite: 80/80 passing.
- `npm.cmd run typecheck` passed.

## 2026-07-14 Provider/RAG/Agenda Slice

### Implemented

- Added a configured OpenAI study provider with Zod-validated structured output, safe generation logs, explicit fallback policy, and a successful minimal live diagnostic.
- Added bounded study RAG retrieval with stable scope/filter/query/corpus signatures, persisted retrieval ids, approved-question preference, reuse, and low-context warnings.
- Wired RAG/provider context into plan, per-subtopic caderno, and student simulado generation.
- Added rich plan availability and dated agenda generation with capacity handling, INSS-oriented parent subject/subtopic detail, and existing-JSON persistence.
- Added a persistent private student shell aligned with the local Lovable reference.
- Corrected caderno completed-attempt reload behavior and added reusable selected/correct option feedback for caderno and simulado.
- Added student simulado generation and pagination.

### Validation

- Full project tests: 87/87 passing.
- TypeScript typecheck: passed.
- Prisma schema validation: passed.
- Minimal live OpenAI structured-output diagnostic: passed.
- No migration was added; schedule detail reuses existing scheduledFor, notes, and availability JSON.

### Blocker

C: had only about 0.13 GB free. Prisma client generation failed with ENOSPC; build/dev server/browser smokes were not run to avoid consuming additional space. These gates remain open and must be rerun after freeing at least 5 GB.


## 2026-07-14 Final Validation And Strict Provider Correction

- Added zod-to-json-schema 3.25.2 and strict Chat Completions response_format json_schema.
- Normalized legacy boolean exclusive numeric limits to the numeric form accepted by OpenAI.
- Full tests passed: 88/88.
- Typecheck passed.
- Prisma client generation passed after stopping the Next dev process that held the Windows engine DLL.
- Production build passed.
- Browser smoke confirmed persistent sidebar, plan agenda/trail rendering, caderno feedback plus reload persistence, and simulado hidden-before-finalization/revealed-after-finalization behavior.
- A live synthetic strict-schema OpenAI call passed.
- Full real plan generation was not rerun after the strict-schema fix because the automation environment blocked sending local RAG/user context to the external provider. Manual verification remains required.
