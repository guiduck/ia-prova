# Implementation Plan: Question Bank + RAG Foundation

**Branch**: `001-question-bank-rag-foundation`
**Spec**: `specs/001-question-bank-rag-foundation/spec.md`
**Created**: 2026-06-02
**Status**: Draft

## Summary

Build the first reusable production foundation for IA Prova's question bank and RAG system. This plan turns extracted `.questions.json` files and `.image.json` sidecars into validated PostgreSQL data, stores question images as `BYTEA`, indexes approved questions with `pgvector`, records corpus signatures for safe retrieval reuse, supports OpenAI-backed explanations and generated questions, and exposes a protected admin/lab UI aligned with the Lovable reference.

This is not a disposable playground. It is the first product slice for later student practice, study plans, generated-question reuse, reviews, simulations, and analytics.

## Technical Context

- **Frontend**: Next.js App Router, React, TypeScript, production UI guided by `references/ia-provado`.
- **Backend**: Next.js route handlers/server actions for app-facing operations; domain services for validation, import, RAG, AI logs, and question delivery.
- **Database**: PostgreSQL as source of truth, Prisma preferred ORM, `pgvector` for embeddings.
- **AI**: OpenAI as initial provider, configured through environment variables and app-level model registry.
- **Workers**: TypeScript workers/jobs for long-running import, embedding, corpus snapshot, classification, generated-question quality evaluation, and bulk operations.
- **Existing tooling**: `tools/tecconcursos` remains operational extraction/import tooling; production app schema should learn from but not be limited by the local SQL schema.
- **Image storage**: `.image.json` base64 is import transport only. Production stores decoded bytes in PostgreSQL `BYTEA`, with `storage_kind` to allow later filesystem/object-storage migration.

## Constitution Check

- **Product Direction Lives In Docs**: This plan updates the active spec path and requires closeout updates to `docs/handoff.md`, `docs/roadmap.md`, and `docs/next-spec-prompt.md`.
- **TypeScript Production Stack**: Plan targets Next.js + TypeScript + PostgreSQL + Prisma. Any raw SQL is bounded to `pgvector`, indexes, and binary/aggregate operations Prisma cannot express cleanly.
- **Postgres-Backed RAG Before Model Training**: Embeddings and retrieval stay in PostgreSQL/`pgvector`; no fine-tuning is in scope.
- **AI Outputs Are Application Data**: AI outputs must be schema-validated, logged, and persisted only through app services.
- **Workers Own Long-Running Work**: Import, embeddings, snapshots, classification, and quality evaluation are worker/job responsibilities.
- **Reuse Before Regeneration**: Retrievals, generated questions, explanations, and embeddings are reused before new AI calls when corpus signatures and user novelty rules permit.
- **Prototype Guides UX, Not Architecture**: Admin/lab UI follows Lovable app-shell patterns but does not copy Supabase/Deno architecture.

## Architecture Overview

```text
data/questions-json + .assets/*.image.json
        |
        v
Import Job Worker
  - validate JSON/Zod
  - validate source/license
  - decode base64 sidecars
  - verify sha256/size <= 50 MB
  - upsert catalog/questions/assets
  - mark review/approved states
        |
        v
PostgreSQL + Prisma + pgvector
  - questions + assets + import files/jobs
  - catalog scopes
  - embeddings
  - corpus snapshots
  - RAG retrievals
  - AI logs
  - generated-question feedback
        |
        +--> Admin/Lab UI
        |      inspect import/review/search/RAG/logs
        |
        +--> Backend APIs
               serve images, semantic search,
               explain/generate with OpenAI,
               record feedback and user novelty
```

## Data Model Plan

### Core Catalog

- `exam_scopes`: normalized reusable scope for concurso, cargo, banca, year/editais, and source metadata.
- `subjects`: canonical subject names, optional scope linkage, ordering, active/archive state.
- `topics`: canonical topic/subtopic tree, original imported text retained separately.
- `user_target_scopes`: future-ready user-to-scope preferences for automatic RAG filters.

Plan guidance:

- Preserve raw imported text on question records even when normalized catalog mappings exist.
- Allow many-to-many mapping when a question can belong to multiple scopes/topics later.
- Keep catalog insertions idempotent and reviewable; do not over-normalize at import time if confidence is low.

### Question Bank

- `questions`
  - `origin_type`: `imported`, `ai_generated`, `human_authored`, `curated`
  - `availability_status`: `draft`, `needs_review`, `approved`, `blocked`, `retired`, `deleted`
  - statement, options JSON, answer, type, difficulty, explanation availability, banca/year/source metadata
  - normalized hashes and source identity fields
  - raw imported payload JSONB
- `question_import_jobs`
  - job state, progress, operator/admin, source/license metadata, resumability fields, totals
- `question_import_files`
  - file path/name/hash, parse stats, source metadata, inserted/updated/duplicate/review/rejected counts
- `question_import_file_questions`
  - file-to-question mapping with local/source number and page number
- `question_assets`
  - metadata plus `data BYTEA`, `storage_kind`, `sha256`, `mime_type`, dimensions, `byte_size`, source paths
- `question_asset_associations`
  - question-to-asset link, confidence/review status, page number, parser evidence

Plan guidance:

- Initial image limit: `50 MB` per asset. Exceeding the limit blocks import or sends asset to review as likely extraction error.
- Store `BYTEA` in a table that can later be split/migrated. Keep `storage_kind` and nullable external locator fields from day one.
- Use stable image URLs like `/api/question-assets/{assetId}`. Never expose local paths.

### RAG And AI

- `question_embeddings`
  - question ID, embedding vector, provider, model, dimensions, text recipe version, text hash, source status
- `corpus_snapshots`
  - scope type/id, approved question count, latest approved update/import timestamp, aggregate source/import hashes, embedding model/version, embedding recipe version, license/source filter hash, signature hash
- `rag_retrievals`
  - normalized query hash, scope hash, filter hash, requested use case/quantity, corpus signature, selected question IDs, retrieval settings, embedding model/version
- `ai_generation_logs`
  - purpose, provider/model, prompt version, request summary, context IDs, response raw/sanitized, validated output, cost/latency/status/error
- `question_explanations`
  - reusable explanations tied to questions, prompt/model/version/status
- `generated_question_metadata`
  - generated question ID, source user/job, prompt/context/retrieval IDs, similarity results, reuse status, feedback aggregates
- `generated_question_feedback`
  - user/exposure/question, positive/negative vote, optional reason, timestamp
- `user_question_states`
  - per-user seen/responded state for imported and generated questions

Plan guidance:

- `corpus_snapshots.signature_hash` is the invalidation key. Question count alone is insufficient.
- Retrieval reuse requires equivalent scope/filter/use-case and matching corpus signature.
- Generated questions remain `ai_generated` forever. Promotion only widens reuse eligibility.

## Import Pipeline

### Stage 1: Intake

- Accept local/server-side paths or admin-triggered selected files for `.questions.json`.
- Require source/license metadata before approval-capable import.
- Validate JSON structure with Zod schemas matching current extractor output.
- Create `question_import_job` and file records before processing.

### Stage 2: Validation And Normalization

- Validate question shape: statement, options/true-false structure, answer, source identity, page/source numbers.
- Compute normalized content hash.
- Detect exact duplicates by source identity and normalized hash.
- Detect near-duplicate candidates through embedding/similarity once embeddings are available.
- Normalize catalog candidates for concurso, cargo, banca, subject, and topic while preserving raw text.

### Stage 3: Image Persistence

- Read each referenced `.image.json` sidecar from `data_file_path`.
- Decode base64 to bytes.
- Verify `sha256`, MIME type, dimensions when available, and `byte_size`.
- Block/review asset if missing, corrupt, hash mismatch, unsupported MIME, or above 50 MB.
- Upsert `question_assets` by hash/source and link through `question_asset_associations`.
- Mark candidate image associations as review-required when parser confidence is page-only.

### Stage 4: Availability

- Imported records with complete critical fields, permitted license, no unresolved warnings, and confirmed/correctable assets may become `approved`.
- Records with parse warnings, candidate-only images, missing answers/options, license uncertainty, or duplicate uncertainty become `needs_review`.
- `blocked` or unlicensed sources never enter student delivery or RAG pools.

### Stage 5: Follow-Up Jobs

- Queue embeddings for approved questions.
- Recompute affected corpus snapshots.
- Queue classification/tagging/difficulty normalization when needed.
- Update import totals and expose job status in admin/lab.

## RAG Plan

### Retrieval Inputs

Retrieval requests should be built from:

- user target scopes when available;
- explicit admin/lab filters;
- concurso/cargo/banca/materia/topic;
- requested use case: explanation, similar-question generation, study-plan support, classification, or lab inspection;
- requested quantity and diversity settings.

### Retrieval Flow

1. Normalize query and filters into stable hashes.
2. Resolve relevant corpus scope and current `corpus_snapshots.signature_hash`.
3. Look for `rag_retrievals` with equivalent scope/filter/use-case and matching corpus signature.
4. If reusable, load selected question IDs and verify all remain approved.
5. If not reusable, run vector search through `pgvector`, then diversify by banca/year/topic/difficulty/source.
6. Persist selected context as a new retrieval record.
7. Use selected context for AI calls only through validated backend services.

### Corpus Signature Contents

The first implementation should compute signatures from:

- scope type and scope ID/filter hash;
- approved retrievable question count;
- latest approved question update/import timestamp;
- aggregate hash of relevant import file hashes or question content hashes;
- embedding provider/model/dimensions;
- embedding text recipe version;
- source/license filter hash.

Question count changes must invalidate affected signatures, but equal counts do not prove equivalence.

## AI Plan

### Provider And Model Registry

- Assume OpenAI as initial provider.
- Store model roles in configuration, not hard-coded call sites:
  - `AI_MODEL_STRONG`: explanations, generated questions, study plans, plan recalculation.
  - `AI_MODEL_CHEAP`: classification, tags, normalization, triage, extraction assistance.
  - `AI_MODEL_EMBEDDING`: vector embeddings.
- Before implementation pins model IDs, verify current OpenAI/Vercel AI SDK documentation or installed package docs.

### Structured Output

- Define Zod schemas for:
  - generated explanation;
  - generated question;
  - classification/tagging output;
  - study-plan/recalculation outputs when later wired;
  - AI error/fallback metadata.
- No AI output becomes domain data without schema validation and domain checks.

### Generated Questions

- Generated questions are inserted as `origin_type = ai_generated`.
- Required metadata: prompt version, retrieval ID, selected context IDs, source user/job, provider/model, validation result, similarity result.
- Initial status after validation: eligible for limited delivery/evaluation, not automatically "real" or imported.
- Student practice UI must collect a simple positive/negative quality vote for generated questions.
- Configurable defaults for planning/tasks:
  - minimum rated exposures before decision: start with 20;
  - promote threshold: start with >= 80% positive;
  - retire threshold: start with < 60% positive after minimum exposures;
  - between thresholds: keep evaluating.
- These thresholds should be configuration constants/admin settings, not embedded business logic.

### Similarity Guardrail

- Exact duplicate hash blocks generated question persistence.
- Near-duplicate threshold should be implemented as configurable. Start planning around a conservative similarity cutoff, then calibrate with real imported data.
- Similarity checks compare against imported and generated questions in the relevant corpus before reuse promotion.

## API And Service Contracts

### Admin Import

- `POST /api/admin/import-jobs`
  - Creates import job from input location/manifest metadata.
  - Requires admin auth.
- `GET /api/admin/import-jobs`
  - Lists jobs with status and counts.
- `GET /api/admin/import-jobs/{id}`
  - Job detail, file status, warnings, resumability info.
- `POST /api/admin/import-jobs/{id}/resume`
  - Requeues resumable import.

### Review

- `GET /api/admin/question-review`
  - Filters review queue by warning type, source, license, image candidate, duplicate uncertainty.
- `POST /api/admin/question-review/{questionId}`
  - Approve/block/update metadata/asset association status.

### Assets

- `GET /api/question-assets/{assetId}`
  - Streams binary asset from PostgreSQL with MIME type and cache headers.
  - Requires permission appropriate to the question availability/admin status.

### RAG Lab

- `POST /api/admin/rag/search`
  - Runs or reuses retrieval and returns selected context.
- `POST /api/admin/rag/explain`
  - Generates explanation from selected retrieval context.
- `POST /api/admin/rag/generate-question`
  - Generates a draft question from selected retrieval context.
- `GET /api/admin/ai-logs`
  - Lists AI call logs and validation results.

### Practice Feedback Foundation

- `POST /api/questions/{questionId}/feedback`
  - Records positive/negative quality vote for generated question exposure.
  - May be no-op for imported questions or used later for broader quality telemetry.

## UI Plan

### Admin/Lab Shell

- Use the authenticated app-shell direction from `docs/reference-ui.md`: sidebar, operational pages, compact cards, tables, filters, and clear status badges.
- Protect with auth and admin authorization. A fixed admin login is acceptable only as bootstrap until full auth exists.
- Avoid full dashboard/study-plan/simulado/credit features in this spec.

### Screens

- **Import Jobs**: job list, counts, status, retry/resume, source/license summary.
- **Question Review**: question text, options, answer, metadata, warnings, duplicate hints, image previews, approve/block controls.
- **Question Explorer**: filters by concurso/banca/materia/topic/status/origin, question detail, image rendering.
- **RAG Lab**: query/filter controls, selected context display, corpus signature visibility, explanation/generation actions, AI log link.
- **Generated Quality**: list generated questions by feedback state: evaluating, promoted, retired, blocked.

### Frontend Boundaries

- Server Components should load initial admin data where possible.
- Client components are reserved for interactive filters, review actions, feedback controls, and lab actions.
- Do not put service-role secrets, OpenAI keys, credit logic, or final validation in client code.

## Worker And Operations Plan

### Job Types

- `question_import`
- `question_embedding`
- `corpus_snapshot_recompute`
- `question_classification`
- `generated_question_quality_evaluation`
- `ai_generation_batch` later, if needed

### Job Requirements

- idempotency key for each job;
- retry count and last error;
- progress counters;
- resumable import cursor;
- structured payload validated before execution;
- logs visible in admin/lab;
- no long-running work in normal Next.js request handlers.

### Deployment/Config

- Required env/config categories:
  - `DATABASE_URL`
  - OpenAI API key/provider settings
  - model role settings
  - admin bootstrap credentials or admin seed config
  - maximum image asset bytes defaulting to 50 MB
  - generated-question feedback thresholds
  - worker concurrency/batch sizes
- VPS Postgres in Docker is acceptable for the database, but backups must include binary assets while `BYTEA` is used.

## Migration Strategy

### From Local Tooling Schema

The current local schema under `tools/tecconcursos/db/init/001_question_import_schema.sql` proves the import shape but is not the final production schema. The production migration should:

1. Keep compatibility with current `.questions.json` and sidecar paths.
2. Add first-class tables for assets, asset associations, review states, catalog mapping, embeddings, corpus snapshots, RAG retrievals, AI logs, and generated feedback.
3. Keep existing local importer useful for smoke tests or migrate it to call shared parsing/validation modules.
4. Preserve idempotency by file hash, source identity, and normalized content hash.

### Database Notes

- Enable `pgvector` extension in the production migration.
- Use Prisma migrations for ordinary schema.
- Use bounded raw SQL for `pgvector` extension/indexes if Prisma support is insufficient.
- Consider HNSW/IVFFlat vector indexes after real data volume exists; start with correctness-first search if needed.
- Keep binary asset table isolated enough to migrate out later.

## Validation Plan

### Schema And Unit Validation

- Zod validation for `.questions.json`, `.image.json`, generated question output, explanation output, import job payloads, feedback payloads.
- Unit tests for:
  - base64 decode + SHA-256 verification;
  - normalized question hash;
  - source identity dedupe;
  - availability decisions;
  - corpus signature invalidation;
  - generated-question feedback state transitions.

### Integration Validation

- Import a small sample folder with images into PostgreSQL.
- Verify approved/candidate/review states.
- Verify image route streams bytes matching original hash.
- Generate embeddings for approved questions.
- Run RAG retrieval and save `rag_retrieval`.
- Re-run equivalent request and verify retrieval reuse.
- Add/approve another relevant question and verify corpus signature changes and retrieval is not reused.
- Generate an AI question, validate schema, save as `ai_generated`, record feedback, and transition quality state.

### UI Validation

- Admin can see import jobs, review records, images, RAG selected context, and AI logs.
- Candidate images are visually clear as needing review.
- Generated questions are visibly labeled as generated.
- Lab is inaccessible to non-admin/non-authenticated users.

### Operational Validation

- Worker job can resume failed import.
- Worker logs show progress and error details.
- Database backup process includes `BYTEA` assets.
- Config defaults are documented and safe.

## Phased Implementation

### Phase 0: Production App Bootstrap Prerequisite

- Establish or confirm Next.js app shell, TypeScript, Prisma, PostgreSQL connection, basic auth/admin bootstrap, and worker entrypoint.
- If this is not already present, it must be implemented before or as the first slice of this feature.

### Phase 1: Schema And Contracts

- Add Prisma schema/migrations for question bank, assets, import jobs, catalog, embeddings, snapshots, retrievals, AI logs, generated metadata, feedback, and user question state.
- Add Zod schemas for import payloads and AI outputs.
- Add configuration registry for OpenAI model roles and thresholds.

### Phase 2: Import And Image Persistence

- Build import worker using current extractor output.
- Decode sidecar base64 into `BYTEA`.
- Implement dedupe, review states, asset route, and import job status.
- Validate with representative sample.

### Phase 3: Admin Review And Explorer

- Build protected admin shell pages for import jobs, review queue, question explorer, and image previews.
- Support approve/block/candidate image decisions.

### Phase 4: Embeddings And Corpus Signatures

- Add embedding job for approved questions.
- Add corpus snapshot computation.
- Add vector retrieval service with filters and diversification.

### Phase 5: RAG Lab And AI Logs

- Add RAG lab actions for search, explanation, and question generation.
- Save retrievals and AI logs.
- Show selected context and corpus signature in UI.

### Phase 6: Generated Question Feedback Foundation

- Persist generated questions as `ai_generated`.
- Add simple positive/negative feedback endpoint/control.
- Add quality evaluation job that promotes broader reuse or retires poor generated questions.

## Risks And Mitigations

- **Large binary data in PostgreSQL**: Start with `BYTEA` for simplicity, cap assets at 50 MB, isolate asset table, document backups, keep `storage_kind` for future migration.
- **Licensing/source ambiguity**: Require metadata and availability states; blocked/pending sources cannot enter student/RAG pools.
- **Parser image ambiguity**: Candidate image associations require review before approval.
- **RAG cache staleness**: Corpus signatures include count, timestamps, hashes, source/license filters, embedding model, and recipe versions.
- **Generated question quality**: Use schema validation, similarity checks, explicit generated labeling, feedback-based promotion/retirement.
- **No production app yet**: Phase 0 makes app bootstrap explicit and prevents hiding foundational work inside the RAG feature.
- **AI SDK/model drift**: Do not hard-code guessed model IDs during planning; implementation must verify current package/docs and keep model roles configurable.

## Documentation Closeout

Before implementation is reported complete:

- Update `docs/question-ingestion.md` with final import/image persistence behavior and operational commands.
- Update `docs/domain-model.md` with new question asset, corpus snapshot, retrieval, generated feedback, and quality lifecycle entities.
- Update `docs/architecture.md` with final RAG/cache/signature and OpenAI model-role decisions.
- Update `docs/reference-ui.md` if the admin/lab UI differs materially from the reference direction.
- Update `docs/roadmap.md` with implementation status and gate progress.
- Update `docs/handoff.md` with validation results, commands run, decisions, and remaining work.
- Update `docs/next-spec-prompt.md` to point to `/speckit-tasks` for this feature after the plan is accepted, or to the next spec if this feature is deferred.

## Open Planning Decisions For Tasks

- Final numeric thresholds for generated-question feedback should start from the plan defaults but remain configurable:
  - minimum rated exposures: 20;
  - promote: at least 80% positive;
  - retire: below 60% positive after minimum exposures.
- Exact near-duplicate threshold for generated questions must be calibrated after embeddings exist and sample data is available.
- Worker/queue implementation choice remains open until app bootstrap: simple database-backed worker loop is acceptable for MVP, but queue abstraction should remain replaceable.
