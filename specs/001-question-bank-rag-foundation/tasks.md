# Tasks: Question Bank + RAG Foundation

**Spec**: `specs/001-question-bank-rag-foundation/spec.md`
**Plan**: `specs/001-question-bank-rag-foundation/plan.md`
**Created**: 2026-06-02
**Status**: Implemented

## Task Format

- `[ ]` pending, `[x]` completed.
- `[P]` can run in parallel after its dependency group is satisfied.
- Each task should be completed with its listed validation before marking done.

## Phase 0: Bootstrap Prerequisite

- [x] T001 Verify whether a production Next.js app already exists in the repository and document the chosen app path/package layout in the implementation notes.
  - Validation: `rg --files`/directory inspection confirms app presence or absence.

- [x] T002 If no production app exists, scaffold the minimal Next.js App Router + TypeScript app structure using the project's chosen package manager and preserve the existing repo docs/tooling.
  - Depends on: T001.
  - Validation: app starts locally and TypeScript config is present.

- [x] T003 Configure Prisma with PostgreSQL connection support and a baseline migration directory for the production app.
  - Depends on: T001/T002.
  - Validation: Prisma schema loads and migration command can be dry-run/generated.

- [x] T004 Add the minimal worker entrypoint/runner convention for TypeScript jobs.
  - Depends on: T001/T002.
  - Validation: worker command runs a no-op job and exits successfully.

- [x] T005 Add interim admin bootstrap authentication configuration.
  - Depends on: T001/T002.
  - Validation: admin-only route can distinguish authenticated admin from unauthenticated access.

## Phase 1: Schema, Contracts, And Config

- [x] T006 Add Prisma models/enums for `questions`, `question_import_jobs`, `question_import_files`, and `question_import_file_questions`.
  - Depends on: T003.
  - Validation: Prisma migration generated.

- [x] T007 Add Prisma models/enums for `question_assets` and `question_asset_associations`, including `data BYTEA`, `storage_kind`, hash, MIME, dimensions, byte size, and association status.
  - Depends on: T003.
  - Validation: Prisma migration generated and supports nullable future external locator fields.

- [x] T008 Add Prisma models/enums for catalog scope entities: `exam_scopes`, `subjects`, `topics`, and future-ready `user_target_scopes`.
  - Depends on: T003.
  - Validation: Prisma migration generated.

- [x] T009 Add `pgvector` migration support and models/tables for `question_embeddings`.
  - Depends on: T003.
  - Validation: migration enables `vector` extension or includes bounded raw SQL for it.

- [x] T010 Add Prisma models/enums for `corpus_snapshots`, `rag_retrievals`, `ai_generation_logs`, `question_explanations`, `generated_question_metadata`, `generated_question_feedback`, and `user_question_states`.
  - Depends on: T003, T009.
  - Validation: Prisma migration generated.

- [x] T011 Define Zod schemas for `.questions.json`, `.image.json`, import job payloads, review actions, RAG search requests, AI explanation output, AI generated question output, and generated-question feedback.
  - Depends on: T001/T002.
  - Validation: schema unit tests cover valid and invalid samples.

- [x] T012 Add application config for OpenAI provider settings, model roles, max image asset bytes defaulting to 50 MB, feedback thresholds, and worker batch sizes.
  - Depends on: T001/T002.
  - Validation: config validates missing/invalid values and exposes safe defaults.

- [x] T013 Add shared domain constants for origin types, availability statuses, association statuses, retrieval use cases, and generated-question quality states.
  - Depends on: T006, T007, T010.
  - Validation: constants match Prisma enums/Zod schemas.

## Phase 2: Unit Tests Before Import Implementation

- [x] T014 Add unit tests for base64 image decode, byte-size limit, and SHA-256 verification.
  - Depends on: T011, T012.
  - Validation: tests fail before implementation and pass after image utility implementation.

- [x] T015 Add unit tests for normalized question content hash and source identity dedupe keys.
  - Depends on: T011.
  - Validation: equivalent question text/options produce stable hashes.

- [x] T016 Add unit tests for import availability decisions: approved, needs review, blocked, and rejected.
  - Depends on: T011, T013.
  - Validation: parse warnings, missing answer/options, candidate image, and blocked license cases covered.

- [x] T017 Add unit tests for corpus signature creation and invalidation when count, timestamps, aggregate hashes, embedding model, or recipe version changes.
  - Depends on: T010, T012.
  - Validation: same inputs produce same signature; any meaningful input change changes signature.

- [x] T018 Add unit tests for generated-question feedback lifecycle using configurable defaults.
  - Depends on: T010, T012.
  - Validation: evaluating, promoted, and retired states covered.

## Phase 3: Import And Image Persistence

- [x] T019 Implement shared JSON import parser using the Zod schemas and current extractor output shape.
  - Depends on: T011.
  - Validation: parses representative `.questions.json` sample.

- [x] T020 Implement image sidecar loader that decodes base64 into bytes, verifies SHA-256, enforces 50 MB max, and returns metadata for persistence.
  - Depends on: T014.
  - Validation: T014 passes.

- [x] T021 Implement normalized question hash/source identity helpers.
  - Depends on: T015.
  - Validation: T015 passes.

- [x] T022 Implement import availability decision service.
  - Depends on: T016.
  - Validation: T016 passes.

- [x] T023 Implement import job creation and resumable job state persistence.
  - Depends on: T006, T011, T013.
  - Validation: job can be created with required source/license metadata.

- [x] T024 Implement import worker stage for file discovery and `question_import_files` persistence.
  - Depends on: T023.
  - Validation: dry run/sample import records file hashes and stats.

- [x] T025 Implement import worker stage for question upsert, duplicate detection, raw payload preservation, and file-question links.
  - Depends on: T019, T021, T022, T024.
  - Validation: re-running the same import is idempotent.

- [x] T026 Implement import worker stage for image asset upsert and `question_asset_associations`.
  - Depends on: T020, T025.
  - Validation: sidecar bytes saved as `BYTEA`; decoded hash matches original.

- [x] T027 Implement import worker progress counters and final job summary.
  - Depends on: T024, T025, T026.
  - Validation: inserted/updated/duplicate/review/rejected/image counts are populated.

## Phase 4: Asset Serving And Admin APIs

- [x] T028 Implement admin guard/helper for route handlers and server actions.
  - Depends on: T005.
  - Validation: protected endpoints reject unauthenticated/non-admin requests.

- [x] T029 Implement `POST /api/admin/import-jobs`.
  - Depends on: T023, T028.
  - Validation: creates job with valid payload and rejects missing source/license metadata.

- [x] T030 Implement `GET /api/admin/import-jobs` and `GET /api/admin/import-jobs/{id}`.
  - Depends on: T027, T028.
  - Validation: returns job list/detail with counts and file warnings.

- [x] T031 Implement `POST /api/admin/import-jobs/{id}/resume`.
  - Depends on: T027, T028.
  - Validation: requeues resumable job and rejects completed/nonexistent jobs.

- [x] T032 Implement `GET /api/question-assets/{assetId}` to stream `BYTEA` assets with MIME type and cache headers.
  - Depends on: T026.
  - Validation: response bytes match stored SHA-256 and local paths are not exposed.

- [x] T033 Implement review queue query API for questions needing review.
  - Depends on: T025, T026, T028.
  - Validation: filters by warning type, source, license, image candidate, duplicate uncertainty.

- [x] T034 Implement review action API for approving/blocking questions and updating image association status.
  - Depends on: T033.
  - Validation: approved questions become eligible for embedding; blocked records do not.

## Phase 5: Admin UI Foundation

- [x] T035 Build protected admin/lab app shell following the Lovable reference direction.
  - Depends on: T005, T028.
  - Validation: admin-only shell renders; non-admin access blocked.

- [x] T036 Build Import Jobs admin page.
  - Depends on: T030, T031, T035.
  - Validation: shows jobs, status, counts, details, and resume action.

- [x] T037 Build Question Review page.
  - Depends on: T032, T033, T034, T035.
  - Validation: shows question text/options/answer, warnings, duplicate hints, image previews, approve/block controls.

- [x] T038 Build Question Explorer page.
  - Depends on: T032, T035.
  - Validation: filters by concurso/banca/materia/topic/status/origin and renders question images.

## Phase 6: Embeddings, Corpus Signatures, And Retrieval

- [x] T039 Implement embedding text recipe builder for approved questions.
  - Depends on: T025, T034.
  - Validation: generated text includes relevant metadata and changes when recipe version changes.

- [x] T040 Implement OpenAI embedding provider wrapper using configurable model role.
  - Depends on: T012, T039.
  - Validation: wrapper can be mocked in tests; no model ID guessed without config.

- [x] T041 Implement `question_embedding` worker job for approved questions.
  - Depends on: T009, T039, T040.
  - Validation: approved sample question receives vector metadata.

- [x] T042 Implement corpus snapshot computation service.
  - Depends on: T017, T041.
  - Validation: T017 passes against implementation.

- [x] T043 Implement `corpus_snapshot_recompute` worker job for affected scopes.
  - Depends on: T042.
  - Validation: approving/importing a question updates affected signatures.

- [x] T044 Implement vector retrieval service with filters, corpus signature lookup, and diversification.
  - Depends on: T041, T042.
  - Validation: returns approved questions only and includes signature metadata.

- [x] T045 Implement retrieval cache/reuse service backed by `rag_retrievals`.
  - Depends on: T044.
  - Validation: equivalent request reuses retrieval when signature matches; changed signature forces fresh retrieval.

## Phase 7: RAG Lab And AI Logs

- [x] T046 Define Zod schemas and prompt versions for AI explanation and generated-question lab calls.
  - Depends on: T011, T012.
  - Validation: malformed AI output rejected in tests.

- [x] T047 Implement OpenAI text generation wrapper for strong/cheap model roles.
  - Depends on: T012, T046.
  - Validation: wrapper mock supports success, schema failure, and provider error.

- [x] T048 Implement `POST /api/admin/rag/search`.
  - Depends on: T028, T045.
  - Validation: returns selected context, retrieval ID, and corpus signature.

- [x] T049 Implement `POST /api/admin/rag/explain`.
  - Depends on: T028, T045, T047.
  - Validation: saves AI log and validated explanation output.

- [x] T050 Implement `POST /api/admin/rag/generate-question`.
  - Depends on: T028, T045, T047.
  - Validation: saves generated question as `ai_generated` with metadata and AI log.

- [x] T051 Implement `GET /api/admin/ai-logs`.
  - Depends on: T049, T050.
  - Validation: lists purpose/model/prompt/status/context IDs without leaking secrets.

- [x] T052 Build RAG Lab UI page.
  - Depends on: T048, T049, T050, T051, T035.
  - Validation: admin can search, inspect selected context/signature, request explanation, generate draft, and open AI logs.

## Phase 8: Generated Question Feedback

- [x] T053 Implement generated-question similarity guardrail placeholder/configuration using exact hash first and configurable near-duplicate threshold for later calibration.
  - Depends on: T050.
  - Validation: exact duplicates are blocked from generated-question persistence.

- [x] T054 Implement generated-question feedback endpoint `POST /api/questions/{questionId}/feedback`.
  - Depends on: T010, T028.
  - Validation: records positive/negative vote for generated question exposure and rejects invalid question/user cases.

- [x] T055 Implement generated-question quality evaluation service using configurable thresholds.
  - Depends on: T018, T054.
  - Validation: T018 passes against implementation.

- [x] T056 Implement `generated_question_quality_evaluation` worker job.
  - Depends on: T055.
  - Validation: promoted questions get broader reuse eligibility; retired questions leave future delivery.

- [x] T057 Add generated-question feedback control to the appropriate practice/lab question rendering surface available in this feature.
  - Depends on: T054.
  - Validation: positive/negative vote can be submitted and reflected in metadata.

- [x] T058 Build Generated Quality admin page or section.
  - Depends on: T056, T035.
  - Validation: shows evaluating, promoted, retired, and blocked generated questions.

## Phase 9: Integration And Smoke Validation

- [x] T059 Run Prisma migration against local PostgreSQL and verify `pgvector` availability.
  - Depends on: T006-T010.
  - Validation: migration succeeds and vector extension is present.

- [x] T060 Run sample import with at least one `.questions.json` containing a valid image sidecar.
  - Depends on: T027, T059.
  - Validation: questions and `BYTEA` assets persist; import summary matches expected counts.

- [x] T061 Verify image serving smoke test.
  - Depends on: T032, T060.
  - Validation: downloaded API response hash matches stored/original SHA-256.

- [x] T062 Verify review smoke test.
  - Depends on: T037, T060.
  - Validation: candidate/warning question can be approved or blocked and status persists.

- [x] T063 Verify RAG cache invalidation smoke test.
  - Depends on: T043, T045, T060.
  - Validation: repeated equivalent retrieval reuses cache; approving a new relevant question changes signature and prevents reuse.

- [x] T064 Verify AI lab smoke test with mocked provider or real provider when credentials are available.
  - Depends on: T052.
  - Validation: explanation/generation logs are saved; schema failures are handled.

- [x] T065 Verify generated-question feedback lifecycle smoke test.
  - Depends on: T056, T057.
  - Validation: votes move generated question through evaluating/promoted/retired states based on configured thresholds.

- [x] T066 Verify admin access control manually.
  - Depends on: T035, T052, T058.
  - Validation: unauthenticated/non-admin cannot access lab/admin pages or endpoints.

## Phase 10: Documentation Closeout

- [x] T067 Update `docs/question-ingestion.md` with final production import/image persistence behavior, `BYTEA` storage, review states, and operational notes.
  - Depends on: T059-T066.

- [x] T068 Update `docs/domain-model.md` with question assets, corpus snapshots, RAG retrievals, generated feedback, and generated-question quality lifecycle.
  - Depends on: T059-T066.

- [x] T069 Update `docs/architecture.md` with final RAG/cache/signature, OpenAI model-role, worker, and image storage decisions.
  - Depends on: T059-T066.

- [x] T070 Update `docs/reference-ui.md` if the admin/lab UI materially differs from the reference direction.
  - Depends on: T035-T058.

- [x] T071 Update `docs/roadmap.md` with implementation status, completed gates, and remaining risks.
  - Depends on: T067-T070.

- [x] T072 Update `docs/handoff.md` with commands run, validation results, implementation decisions, and remaining work.
  - Depends on: T067-T071.

- [x] T073 Update `docs/next-spec-prompt.md` to point to the next useful Spec Kit step after implementation.
  - Depends on: T067-T072.

- [x] T074 Run final validation commands for the implemented app/tooling and record results in `docs/handoff.md`.
  - Depends on: T059-T073.
  - Validation: build/test/typecheck/migration/smoke commands appropriate to the implemented stack have been run or explicitly documented if unavailable.

## Dependency Summary

- Start with T001-T005.
- Schema/contracts T006-T013 must precede most backend work.
- Tests T014-T018 should be written before matching implementation.
- Import/image persistence T019-T027 unlocks APIs/UI and smoke imports.
- RAG T039-T045 depends on approved imported data.
- AI lab T046-T052 depends on retrieval.
- Generated feedback T053-T058 depends on generated-question persistence.
- Closeout T067-T074 happens only after implementation validation.

## Parallel Work Opportunities

- After T006-T013, tests T014-T018 can be split across agents.
- After T028, admin API tasks T029-T034 can progress in parallel with UI shell T035.
- After T039-T045, AI wrapper/log work T046-T047 can progress in parallel with RAG endpoint T048.
- Documentation updates T067-T070 can be drafted in parallel after final behavior is known, then reconciled before T071-T073.
