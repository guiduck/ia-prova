# Feature Specification: Question Bank + RAG Foundation

**Feature Branch**: `001-question-bank-rag-foundation`
**Created**: 2026-06-02
**Status**: Draft
**Input**: User asked to create the first Spec Kit specification for importing authorized question JSONs with images, persisting them in PostgreSQL, preparing reusable RAG context, and supporting reuse of imported and AI-generated questions in the future app.

## User Scenarios & Testing

### Primary User Story

As an IA Prova admin/operator, I want to import authorized `.questions.json` files and their image sidecars into the production data model, validate and review their quality, index them for semantic retrieval, and test RAG-backed explanations or question generation in a lightweight admin/lab screen so that the future student app can reuse real questions, generated questions, explanations, embeddings, and retrieval context safely.

### Acceptance Scenarios

1. **Import authorized JSON with images**
   - **Given** a valid `.questions.json` file with `questions[]`, `assets.images`, and sidecar `.image.json` files
   - **When** an admin starts an import with required source/license metadata
   - **Then** the system validates the file, decodes image sidecar base64 into binary data, persists images in PostgreSQL, links assets to their questions, records import status and counts, and keeps the source traceability.

2. **Reject or quarantine unsafe/questionable imports**
   - **Given** a JSON file with missing answers, malformed alternatives, missing sidecar data, license metadata marked as blocked, or parse warnings
   - **When** the import runs
   - **Then** invalid records are rejected or placed in review status without becoming available in the student question player.

3. **Serve imported question images**
   - **Given** an approved question has one or more image assets stored in PostgreSQL
   - **When** the app renders the question
   - **Then** the frontend receives stable image URLs from the backend and the backend streams the binary image with correct MIME type, cache headers, and authorization rules.

4. **Index approved questions for RAG**
   - **Given** approved imported questions exist for a concurso, banca, materia, or topic
   - **When** the embedding job runs
   - **Then** the system stores reusable embeddings with model/version metadata and marks the relevant corpus version as updated.

5. **Reuse retrieval only when the corpus is still valid**
   - **Given** a previous RAG retrieval was saved for a similar query and filters
   - **When** another user asks for a similar explanation or generation
   - **Then** the system may reuse the saved retrieval only if the normalized query/scope match and the relevant corpus signature has not changed since that retrieval.

6. **Reuse AI-generated questions safely**
   - **Given** the system generated a question for one user from a validated RAG context
   - **When** the generated question passes schema/similarity checks and remains eligible under student quality feedback rules
   - **Then** it is saved as `ai_generated`, can be shown to other users as a new-to-them generated question, and remains distinct from imported/real questions.

7. **Lab screen follows the Lovable reference without copying architecture**
   - **Given** an admin opens the initial Question Bank/RAG lab
   - **When** they search by concurso, banca, materia, topic, or free text
   - **Then** they can inspect questions, images, warnings, similar retrieved questions, generated explanations/questions, and AI logs using a simplified production UI aligned with `references/ia-provado`.

### Edge Cases

- A `.questions.json` references a sidecar `.image.json` that does not exist.
- A sidecar base64 decodes to bytes whose SHA-256 does not match the declared hash.
- The same image hash appears in more than one imported question or file.
- A question has image candidates because the parser associated images by page, not by precise layout.
- A question has no options, no answer, duplicated alternatives, or a malformed true/false structure.
- A question appears in multiple files with the same source ID or a near-identical normalized hash.
- The question corpus receives new imports after a retrieval cache entry was created.
- Embeddings were generated with an older model or prompt text recipe.
- An AI-generated question is too similar to an imported question.
- A generated question is valid for one concurso/banca but not for another user's active target scope.
- An image is too large for the configured database storage limit.
- The import job is interrupted and later resumed.
- A generated question receives insufficient positive student feedback after enough exposures.
- A generated question receives too few votes to make a quality decision within the configured evaluation window.

## Requirements

### Functional Requirements

- **FR-001**: The system MUST support importing `.questions.json` files produced by the current extractor, including `source`, `stats`, `assets.images`, `questions[]`, `questions[].imagens`, `parse_warnings`, and image sidecar paths.
- **FR-002**: The system MUST require source and license metadata before an import can make questions available to users, including source name, source type, license status, source URL or file path, concurso/banca/materia context when available, and operator notes.
- **FR-003**: The system MUST treat base64 image data in `.image.json` sidecars as an import transport format only.
- **FR-004**: During import, the system MUST decode sidecar base64 image data and persist the image as binary data in PostgreSQL, initially using `BYTEA`.
- **FR-005**: The system MUST store image metadata alongside the binary asset: MIME type, byte size, SHA-256, dimensions when available, source file path, sidecar path, PDF page number, and association status.
- **FR-006**: The system MUST support a storage abstraction field such as `storage_kind` so future migrations from PostgreSQL binary storage to filesystem or object storage do not require changing question-domain relationships.
- **FR-007**: The system MUST reject, quarantine, or require review for assets whose decoded bytes do not match the sidecar hash.
- **FR-008**: The system MUST mark image associations as `confirmed`, `candidate`, `rejected`, or equivalent, based on parser confidence and human review.
- **FR-009**: The system MUST provide a backend route/API for serving question images from PostgreSQL with correct content type and stable IDs, instead of exposing local VPS paths.
- **FR-010**: The system MUST preserve imported question source fields, including `source_question_id`, `source_url`, source file name/path, page number, local/source numbers, banca, orgao, cargo, concurso, area/especialidade, ano, materia/assunto, raw payload, and parse warnings.
- **FR-011**: The system MUST distinguish question origin types at the data level: imported/real, AI-generated, human-authored, or curated.
- **FR-012**: The system MUST keep imported/real questions separate from AI-generated questions in audit data, UI labels, reuse rules, and generation logs.
- **FR-013**: The system MUST deduplicate imported questions by source identity when available and by normalized content hash using statement, alternatives, answer, banca, year, and source context.
- **FR-014**: The system MUST detect likely near-duplicates for human review when exact hashes do not match but content appears highly similar.
- **FR-015**: The system MUST record import jobs with status, progress, file hash, counts, warning counts, inserted/updated/duplicate/rejected/review totals, timestamps, and resumability metadata.
- **FR-016**: The system MUST expose a review queue for questions with parse warnings, missing critical fields, candidate-only image associations, duplicate uncertainty, license uncertainty, or validation failures that can be fixed by an operator.
- **FR-017**: The system MUST define availability states so only approved questions can appear in the student player or RAG retrieval pool.
- **FR-018**: The system MUST normalize or map concurso, banca, materia, and topic data into reusable catalog entities without losing the original imported text.
- **FR-019**: The system MUST let a user profile reference one or more target concursos/scopes so later RAG calls can use those preferences automatically.
- **FR-020**: The system MUST generate embeddings only for questions and text snippets that are approved for retrieval.
- **FR-021**: Each embedding MUST store model name, model version, dimensions, text recipe/version, text hash, created timestamp, and vector data in PostgreSQL using `pgvector`.
- **FR-022**: The system MUST maintain a corpus version/signature for each relevant retrieval scope, such as global corpus, concurso, banca, materia, and topic.
- **FR-023**: A corpus signature MUST include more than a raw question count. It MUST account for enough data to detect meaningful changes, such as approved question count, latest approved import/update timestamp, aggregate import/file hashes, embedding text recipe version, embedding model version, and relevant source/license filters.
- **FR-024**: RAG retrieval cache entries MUST include scope hash, normalized query hash, filter hash, corpus signature/version, selected question IDs, retrieval parameters, embedding model/version, and creation timestamp.
- **FR-025**: The system MAY reuse a saved retrieval for a later request only when the generation/retrieval scope is equivalent enough, including same concurso/cargo/banca/materia/topic filters where applicable, compatible requested quantity/use case, and matching corpus signature.
- **FR-026**: If the corpus signature changed, the system MUST run retrieval again instead of blindly reusing the old selected context.
- **FR-027**: The RAG lab MUST show which questions/context were selected for a request so admins can inspect retrieval quality.
- **FR-028**: The system MUST log AI calls used by the lab or later app features, including purpose, model, prompt version, context IDs, response, validation status, cost/latency when available, and error details.
- **FR-029**: AI-generated explanations and questions MUST be validated with schemas before being saved or shown as reusable content.
- **FR-030**: AI-generated questions MUST store their generation source: prompt version, source user/job when relevant, RAG retrieval/context IDs, model, validation outcome, similarity checks, and reuse status.
- **FR-031**: AI-generated questions MUST be individually trackable per user through a user-question state, so a globally reused generated question can still be new for another user.
- **FR-032**: AI-generated questions MUST collect student quality feedback during practice, at minimum a simple positive/negative rating control associated with the question exposure.
- **FR-033**: AI-generated questions MUST have a quality lifecycle that can promote sufficiently well-rated generated questions to broader reuse, keep uncertain questions in evaluation, or retire/delete generated questions that fail the configured feedback threshold.
- **FR-034**: A promoted AI-generated question MUST remain labeled and audited as `ai_generated`; promotion means broader reuse eligibility, not conversion into an imported/real/legacy question.
- **FR-035**: Generated questions that fail quality thresholds after enough rated exposures MUST be automatically removed from future delivery or marked retired/deleted according to audit requirements.
- **FR-036**: The initial AI provider assumption MUST be OpenAI, with configuration boundaries that still allow provider/model changes later.
- **FR-037**: The model strategy MUST include a stronger model for explanations, high-quality generated questions, study-plan generation, and study-plan recalculation; a cheaper model for classification, tagging, normalization, triage, and simple extraction assistance; and a dedicated embedding model for vector search.
- **FR-038**: The initial frontend MUST be an authenticated admin/lab experience aligned with the Lovable reference UI, but scoped to question bank inspection, import/review status, image rendering, semantic search, explanation, and similar-question generation.
- **FR-039**: The admin/lab experience MUST be protected by authentication and an admin-only authorization mechanism. If full production auth is not yet implemented, a fixed/admin bootstrap login may be used only as an interim protected access path.
- **FR-040**: Long-running imports, embedding generation, corpus-signature recomputation, and bulk AI generation MUST be represented as worker/job workflows rather than normal request/response work.
- **FR-041**: The system MUST preserve compatibility with the planned Next.js App Router, React, TypeScript, PostgreSQL, Prisma, Zod, workers TypeScript, and `pgvector` architecture.

### Non-Functional Requirements

- **NFR-001**: Imports must be idempotent and resumable.
- **NFR-002**: Importing a large folder must not require a single long HTTP request.
- **NFR-003**: Binary image storage must have a broad configurable maximum size, initially `50 MB` per asset. Assets above the limit are treated as likely extraction/import errors and must be blocked or sent to operator review.
- **NFR-004**: The image serving route must avoid exposing raw local filesystem paths.
- **NFR-005**: RAG prompts must receive a curated subset of context, not the entire corpus for a topic.
- **NFR-006**: Retrieval and AI logs must support audit/debug without storing secrets or unsafe personal data.
- **NFR-007**: The design must allow future movement of image storage to object storage or filesystem without invalidating question records.
- **NFR-008**: The UI must remain operational and focused, reusing the prototype's app-shell direction without implementing unrelated product features in this spec.

## Key Entities

- **QuestionImportJob**: A resumable operation that validates and imports JSON files, assets, metadata, warnings, counts, and review decisions.
- **QuestionImportFile**: A source `.questions.json` file with file hash, source metadata, license metadata, parse stats, and import result counts.
- **Question**: An imported, AI-generated, human-authored, or curated question with statement, options, answer, metadata, origin type, availability state, duplicate hashes, and raw source payload.
- **QuestionAsset**: A binary asset associated with one or more questions. Initially stored in PostgreSQL as `BYTEA`, with metadata and association status.
- **QuestionAssetAssociation**: Link between a question and asset, carrying confidence/review status when one image may be candidate-linked to multiple questions.
- **CatalogScope**: Reusable normalized entities for concurso, banca, cargo, materia, topic/subtopic, and combinations used for retrieval.
- **UserTargetScope**: User preference linking a student to concursos/scopes of interest for future automatic filtering.
- **QuestionEmbedding**: Vector representation of a question or approved text snippet with model/version/text recipe metadata.
- **CorpusSnapshot**: Version/signature for a retrieval scope, used to determine whether cached retrieval context is still valid.
- **RagRetrieval**: Saved retrieval result with query/scope/filter hashes, corpus signature, selected question IDs, retrieval parameters, and embedding version.
- **AIGenerationLog**: Audit record for AI calls, validation, costs, model/prompt versions, and linked retrieval context.
- **GeneratedQuestionMetadata**: Extra metadata for AI-generated questions, including generation prompt/context hashes, reuse status, similarity checks, quality feedback counts/ratio, and source job/user.
- **GeneratedQuestionFeedback**: Per-user rating signal for generated questions, initially supporting a simple positive/negative quality vote from the practice UI.
- **UserQuestionState**: Per-user exposure/answer state so reused questions can remain new to each user.

## Success Criteria

- **SC-001**: A representative sample import with image sidecars persists questions and binary images in PostgreSQL, and the app can render those images through backend URLs.
- **SC-002**: Questions with parse/image ambiguity are visible in review status and unavailable to student/RAG pools until approved.
- **SC-003**: An approved imported question can be embedded and retrieved by semantic search with concurso/banca/materia filters.
- **SC-004**: A repeated compatible RAG request can reuse a saved retrieval only while the relevant corpus signature matches.
- **SC-005**: After a new approved import changes the relevant corpus signature, the same RAG request performs fresh retrieval.
- **SC-006**: An AI-generated question is saved separately from imported questions, traceable to its prompt/context/model, eligible for broader reuse only after validation and student feedback rules pass, and never relabeled as imported/real content.
- **SC-007**: The initial lab screen can demonstrate import status, question/image display, similar-question retrieval, AI explanation, generated-question draft, selected context, and AI logs without requiring the full student MVP.
- **SC-008**: A generated question with enough negative student feedback is removed from future delivery or marked retired, while a sufficiently well-rated generated question becomes eligible for broader reuse.

## Non-Goals

- Building the full student dashboard, study plan flow, review notebooks, Anki, simulations, payments, or gamification.
- Fine-tuning or training a custom model.
- Moving images to a bucket or external object storage in the first implementation.
- Building a complete legal/licensing workflow beyond required metadata, blocking states, and audit notes.
- Automatically publishing all imported questions without validation/review gates.
- Letting AI directly query or mutate the database.
- Reusing cached retrieval when the corpus signature has changed.
- Treating student-curated AI-generated questions as imported/real questions.

## Assumptions

- PostgreSQL is the only required persistent storage for the first implementation.
- Storing question images as `BYTEA` is acceptable for MVP scale because images are expected to be small or moderate question assets, not large media files. The initial maximum asset size is intentionally broad at `50 MB` to catch likely extraction errors without blocking normal question figures.
- Base64 image sidecars are temporary import artifacts generated by the extraction tool, not the production serving format.
- The app will use Next.js full-stack with TypeScript, Prisma, Zod, PostgreSQL, `pgvector`, and TypeScript workers.
- The Lovable prototype remains the visual/domain reference, but the production architecture follows this repository's docs and constitution.
- Users can have multiple target concursos/scopes, and those scopes will drive default retrieval filters later.
- OpenAI is the assumed initial AI provider for planning, explanations, question generation, classification/normalization, and embeddings, while keeping model names configurable.
- Student quality feedback is the primary first-release mechanism for promoting or retiring generated questions after they pass initial automatic validation.

## Clarifications

- **Image storage limit**: Use PostgreSQL `BYTEA` initially with a broad `50 MB` per-asset limit. Exceeding this limit is treated as likely extraction/import error and must be blocked or reviewed.
- **Generated question curation**: Generated questions remain `ai_generated`. They become eligible for broader reuse through student positive/negative quality feedback after automatic validation, not by being converted into real/imported questions.
- **Generated question retirement**: Generated questions that fail the configured feedback percentage after enough votes/exposures should be automatically removed from future delivery or retired/deleted according to audit needs.
- **RAG cache reuse**: Reuse retrieval context when filters/scopes are equivalent, such as same concurso, cargo, banca, materia/topic, requested use case/quantity where relevant, and unchanged corpus signature. A changed relevant question count is one signal, but the signature must also account for hashes/timestamps and embedding/model/text versions.
- **Initial AI provider**: Assume OpenAI for the first implementation, with model selection configurable.
- **Model roles**: Use a stronger model for study planning, plan recalculation, explanations, and generated questions; a cheaper model for classification, tagging, normalization, triage, and extraction assistance; and a dedicated embedding model for vector search.
- **Lab access**: Protect the lab/admin area with auth and admin-only authorization. If full auth is not available yet, allow an interim fixed admin login only as a protected bootstrap path.

## Remaining Open Questions

- What exact vote threshold and minimum exposure count should promote, keep evaluating, retire, or delete AI-generated questions?
- What exact similarity threshold should mark AI-generated questions as too similar to imported or existing generated questions?
