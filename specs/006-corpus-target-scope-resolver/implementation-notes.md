# Spec 006 Implementation Notes

## Phase 0 Baseline Audit - 2026-07-17

- Active artifacts confirmed: `specs/006-corpus-target-scope-resolver/spec.md`, `plan.md`, and `tasks.md`.
- TecConcursos automation reuse points from `tools/tecconcursos/src/download-cadernos.mjs`: persistent Chromium profile, explicit operator confirmation, human-verification pause, atomic JSON writes, backup/progress files, bounded iteration, and visible-browser operation.
- Raw imported metadata that must remain immutable: `orgao`, `cargo`, `concurso`, `areaEspecialidade`, `materiaAssunto`, `banca`, source identity, raw payload, statements, options, answers, image references, and import file links.
- `QuestionFilterFacet` is a raw fast-hint table for bounded search/comparison. It canonicalizes banca values, but does not make cargo/concurso official target data.
- RAG extension points: `studyRagContextRequestSchema`, `buildStudyRagContext`, `RagFilters`, `computeCorpusSnapshot`, `RagRetrieval.retrievalSettings`, and `/admin/rag` retrieval cards can carry target-scope refinement later.
- UI surfaces needing later target-scope work: `/admin/questions`, `/admin/rag`, `/plans`, `/simulados`, and `/admin/study-lab`. Any additions must stay paginated/private and avoid broad question scans.
- `data/` and `logs/` are already ignored, so `data/tecconcursos/filter-harvest/` and `logs/tecconcursos-filter-harvest/` are safe for local untracked outputs.
- Baseline `npx.cmd prisma validate` passed on 2026-07-17 before persistence changes.

## Implemented Slice

- Added sanitized harvest/raw corpus fixtures and target-scope domain tests.
- Added pure target-scope helpers for normalization, segment extraction, kind classification, ranking, ambiguity, retrieval eligibility, snapshot parsing, and audit report shape.
- Added bounded TecConcursos filter-harvest config and CLI with list-config, dry-run, visible browser profile reuse, operator confirmation, human-verification pause, progress state, atomic JSON outputs, and package script.

## Deferred

- DB-backed audit, Prisma persistence, resolver backfill, RAG service integration, admin/lab UI changes, browser smokes, and operational live TecConcursos harvest remain open tasks.