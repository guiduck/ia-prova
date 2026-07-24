# Implementation Plan: Corpus Target Scope Resolver And TecConcursos Filter Harvest

**Branch**: `006-corpus-target-scope-resolver`
**Spec**: `specs/006-corpus-target-scope-resolver/spec.md`
**Created**: 2026-07-17
**Status**: Draft

## Summary

Implement an audit-first target-scope resolver for IA Prova's question corpus. The work starts with a bounded TecConcursos filter harvester that writes reviewable JSON snapshots, then produces an audit report comparing those snapshots with existing raw `Question` metadata and `QuestionFilterFacet` values. Only after that evidence exists should the implementation add compact normalized target-scope persistence and many-to-many question-scope matches.

This plan preserves raw imported question fields as evidence. It does not reimport the corpus, duplicate the `questions` table, replace `QuestionFilterFacet`, or make raw `cargo` a canonical student-facing field. Retrieval remains anchored on materia/topic plus canonical banca; reviewed target scopes are a secondary refinement with visible provenance.

## Current Foundation

Already implemented and preserved:

- TecConcursos authorized automation under `tools/tecconcursos`, with persistent Chromium profile, human-verification pause/resume, JSON helpers, manifest/progress patterns, and bounded caderno/PDF workflows.
- PDF extractor behavior that preserves raw metadata including `banca`, `orgao`, `cargo`, `concurso`, `area_especialidade`, `materia_assunto`, source ids, page numbers and raw payloads.
- Production import services in `src/import/question-import.ts` and bulk import/facet refresh services that keep raw `Question` metadata intact.
- `QuestionFilterFacet` as a raw fast-hint table for `materia`, `cargo`, `ano`, `concurso`, `banca`, and `status`.
- Canonical banca facet normalization in `src/import/question-filter-facets.ts`.
- RAG foundation with `CorpusSnapshot`, `RagRetrieval`, `QuestionEmbedding`, and audit surfaces under `/admin/rag`.
- Study generation lab routes `/plans`, `/cadernos`, `/simulados`, `/admin/questions`, `/admin/rag`, and `/admin/study-lab`, which are operational harnesses rather than final production UX.

## Technical Context

- **Framework**: Next.js App Router, React, TypeScript strict.
- **Persistence**: PostgreSQL + Prisma as authoritative app storage.
- **Automation**: Playwright-based TecConcursos scripts under `tools/tecconcursos`, using local JSON artifacts and authenticated visible browser sessions.
- **RAG**: bounded retrieval, corpus signatures and selected question ids already persisted.
- **Large corpus constraint**: millions of questions require helper tables, indexed lookups, cursors and background/batch jobs; no render-time broad scans.
- **Local disk constraint**: outputs must be compact, resumable and avoid duplicating question bodies/assets.
- **UX boundary**: lab/admin diagnostics only; production onboarding and Lovable-faithful student target selection are deferred.

## Constitution Check

- **Docs as product truth**: plan follows `docs/handoff.md`, `docs/roadmap.md`, `docs/domain-model.md`, `docs/question-ingestion.md`, `docs/reference-ui.md`, and the clarified spec 006.
- **TypeScript production stack**: no stack change; durable app behavior remains Next.js + TypeScript + Prisma + PostgreSQL.
- **RAG before fine-tuning**: target scopes refine retrieval; no model training or full-corpus prompts.
- **AI outputs as application data**: any assisted labels/aliases are candidates with evidence and review status, not authority.
- **Workers own long work**: harvest, audit and backfill are script/worker-style operations with progress and resume.
- **Reuse before regeneration**: existing imported questions remain primary evidence; generated labels cannot bypass review.
- **Prototype guides UX, not architecture**: current lab controls may improve, but production student UX is out of scope.
- **Compatibility and closeout**: changes are additive and must update affected docs, handoff, roadmap and next prompt during implementation.
- **Frontend governance**: private/admin route boundaries, shared logger, page-local components and domain-service boundaries remain required.

## Key Decisions

- `Question` metadata stays raw and immutable for this slice.
- The first accepted artifact is JSON harvest plus audit report, not a migration.
- Harvesting itself must not require the app database; comparison audit may require Postgres/Prisma and must fail with an actionable message if unavailable.
- Full harvest outputs stay untracked under `data/tecconcursos/filter-harvest/`; progress/logs default to `logs/tecconcursos-filter-harvest/`.
- Small sanitized fixtures may be committed only for tests.
- `CorpusTargetScope` and `QuestionTargetScopeMatch` are specification names; final Prisma names may change if the semantics are preserved and documented.
- Review lifecycle defaults to `candidate`, `needs_review`, `approved`, `rejected` unless planning discovers an existing enum pattern that fits better.
- Only approved high-confidence target matches can automatically influence generation retrieval.
- If target-scope evidence conflicts with materia/topic plus canonical banca, keep materia/banca as the anchor, skip or downgrade the target refinement, and show a warning.
- Existing banca normalization remains outside this feature except for comparison/reporting.

## Architecture Overview

```text
TecConcursos Filter UI (/questoes/filtrar)
        |
        v
tools/tecconcursos harvest script
  - authenticated browser context
  - bounded families/search terms/depth/nodes
  - JSON snapshots + progress + diagnostics
        |
        v
Audit builder
  - reads harvest snapshots
  - optionally reads Question + QuestionFilterFacet from Postgres
  - writes JSON + human-readable audit report
        |
        v
Domain resolver dry-run
  - normalization, slash segments, aliases, abbreviations
  - confidence and ambiguity decisions
  - planned scope/match mutations without writes
        |
        v
Additive persistence/backfill
  - CorpusTargetScope-style table
  - QuestionTargetScopeMatch-style table
  - resolver version, evidence, review lifecycle
        |
        v
Lab and RAG diagnostics
  - admin/questions target-scope audit controls
  - admin/rag retrieval evidence cards
  - study/lab search uses approved scopes as secondary refinement
```

## Artifact Plan

### Harvest Output

Default location:

```text
data/tecconcursos/filter-harvest/
```

Recommended file shape:

```text
data/tecconcursos/filter-harvest/
  config.example.json
  runs/<run-id>/snapshot.json
  runs/<run-id>/nodes.json
  runs/<run-id>/summary.md
  latest.json
```

Minimum snapshot fields:

- `schemaVersion`
- `runId`
- `capturedAt`
- `sourceUrl`
- `baseUrl`
- `effectiveBounds`
- `filterFamilies`
- `searchTerms`
- `nodes[]`
- `warnings[]`
- `diagnostics`

Minimum node fields:

- `filterKind`
- `rawLabel`
- `normalizedLabel`
- `path`
- `parentPath`
- `count`
- `searchTerm`
- `sourceUrl`
- `uiKey`
- `capturedAt`
- `diagnostics`

### Progress And Logs

Default location:

```text
logs/tecconcursos-filter-harvest/
```

Persist:

- current run id;
- family/search-term cursor;
- captured node count;
- skipped/duplicate count;
- last URL;
- human-verification pause markers;
- last error and retryable/non-retryable classification.

### Audit Output

Default location:

```text
data/tecconcursos/filter-harvest/audit/
```

The report should include both a JSON artifact and a readable Markdown summary:

```text
audit/<run-id>/target-scope-audit.json
audit/<run-id>/target-scope-audit.md
```

Minimum machine-readable sections:

- `likelyMappings`
- `ambiguousMappings`
- `missingHarvestNodes`
- `missingCorpusFacets`
- `highVolumeAbbreviations`
- `slashSegmentCandidates`
- `candidateDisplayLabels`
- `warnings`
- `sampleQuestionIds`

## Harvester Plan

Implement a new script under `tools/tecconcursos/src`, for example:

```text
tools/tecconcursos/src/harvest-filter-taxonomy.mjs
```

Add package scripts in `tools/tecconcursos/package.json`, for example:

```text
npm run harvest:filters
npm run audit:target-scopes
```

### Required Behavior

- Launch Chromium with the same persistent TecConcursos profile pattern used by `download-cadernos.mjs`.
- Open `/questoes/filtrar` and require operator confirmation that login/session is ready.
- Target first-pass families: `Orgao e cargo`, `Materia e assunto`, `Banca`.
- Capture secondary families only within the same bounded mechanism: `Ano`, `Area (Carreira)`, `Escolaridade`, `Formacao`, `Regiao`, `Enunciados`, `Opcoes`, and other visible families.
- Search configured terms before any tree expansion.
- Print and persist effective bounds for max terms, max nodes per family/term, max depth, delay and output path.
- Stop with a clear warning when bounds are hit.
- Persist snapshots atomically where practical with temp-file write then rename/copy.
- Avoid PDF download, caderno creation, broad full-tree crawl and automatic site-wide deep search.

### Suggested Config

Add a local/example config, not secrets:

```text
tools/tecconcursos/filter-harvest.example.json
```

Fields:

- `baseUrl`
- `profileDir`
- `outputDir`
- `logDir`
- `families`
- `searchTerms`
- `maxNodesPerFamilyTerm`
- `maxDepth`
- `delayMs`
- `resume`
- `headless` default false

## Audit And Resolver Plan

### Audit Service

Implement reusable logic in TypeScript app/domain where it benefits tests, and keep thin CLI wrappers for script execution. Candidate locations:

```text
src/domain/target-scope.ts
src/import/target-scope-audit.ts
src/import/target-scope-resolver.ts
```

Responsibilities:

- Parse and validate harvest snapshot JSON with Zod or deterministic runtime checks.
- Normalize text consistently: case, accents, whitespace, punctuation, slash segments and common mojibake repairs where existing helpers are available.
- Load `QuestionFilterFacet` values and high-volume raw values with bounded queries.
- Load sample questions by indexed ids/source fields only when needed for evidence.
- Compare harvested paths with raw `concurso`, `orgao`, `cargo`, `areaEspecialidade`, `materiaAssunto`, `banca` and facet values.
- Produce likely/missing/ambiguous mappings and candidate display labels.
- Never write durable target-scope tables during audit mode.

### Resolver Rules

Implement domain helpers that can be tested without browser/database:

- `normalizeTargetScopeLabel`
- `splitRawScopeSegments`
- `classifyTargetScopeKind`
- `rankTargetScopeCandidate`
- `resolveQuestionTargetScopeCandidates`
- `isTargetScopeAmbiguous`
- `canApplyTargetScopeToRetrieval`

Ranking order:

1. exact harvested path or stable UI/source key match;
2. exact normalized raw field match;
3. slash-segment match from `concurso`, `orgao_cargo` or `areaEspecialidade`;
4. alias/abbreviation match;
5. weak fuzzy/contains match, review-only.

Abbreviation-only matches default to `needs_review` unless supported by additional evidence such as parent path, orgao, banca or high-volume consistent co-occurrence.

## Data Model Plan

Additive Prisma persistence is planned after harvest/audit gates.

### Enums

Candidate enums:

```prisma
enum CorpusTargetScopeKind {
  orgao
  contest
  cargo
  area
  specialty
  career
  composed_target
}

enum TargetScopeReviewStatus {
  candidate
  needs_review
  approved
  rejected
}
```

If Prisma enum naming conventions require project-specific names, preserve these meanings.

### CorpusTargetScope

Candidate fields:

- `id String @id @default(uuid()) @db.Uuid`
- `kind CorpusTargetScopeKind`
- `displayLabel String`
- `normalizedLabel String`
- `aliases Json? @db.JsonB`
- `abbreviationNotes String?`
- `source String`
- `sourceKey String?`
- `sourcePath Json? @db.JsonB`
- `sourceHash String?`
- `confidence Float @default(0.5)`
- `reviewStatus TargetScopeReviewStatus @default(candidate)`
- `questionCount Int @default(0)`
- `metadata Json? @db.JsonB`
- `createdAt DateTime @default(now())`
- `updatedAt DateTime @updatedAt`

Indexes:

- `[kind, reviewStatus]`
- `[normalizedLabel]`
- `[sourceHash]`
- `[questionCount]`

Uniqueness:

- Prefer `@@unique([kind, normalizedLabel, sourceHash])` when source hash is stable.
- If source hash is optional, enforce uniqueness in resolver/upsert logic and document the choice.

### QuestionTargetScopeMatch

Candidate fields:

- `id String @id @default(uuid()) @db.Uuid`
- `questionId String @db.Uuid`
- `targetScopeId String @db.Uuid`
- `confidence Float`
- `evidence Json @db.JsonB`
- `sourceFields String[]`
- `resolverVersion String`
- `reviewStatus TargetScopeReviewStatus @default(candidate)`
- `createdAt DateTime @default(now())`
- `updatedAt DateTime @updatedAt`

Relations:

- `question Question @relation(fields: [questionId], references: [id], onDelete: Cascade)`
- `targetScope CorpusTargetScope @relation(fields: [targetScopeId], references: [id], onDelete: Cascade)`

Indexes:

- `@@unique([questionId, targetScopeId, resolverVersion])` or a documented equivalent that prevents duplicate resume writes.
- `[questionId]`
- `[targetScopeId, reviewStatus]`
- `[resolverVersion, reviewStatus]`

### Evidence Shape

Evidence JSON must stay compact:

- `rule`
- `sourceFields`
- `rawValues`
- `harvestNodeKeys`
- `path`
- `normalizedComparisons`
- `ambiguityReasons`
- `warnings`

Do not store statement bodies, alternatives, assets, PDFs or long raw payloads in evidence.

## Backfill Plan

Implement a resumable resolver/backfill command through the existing worker/runner style if possible. Candidate command:

```text
npm.cmd run worker -- target_scope_resolve -- --dry-run --limit 1000 --progress-every 100
```

If adding a worker is too heavy for phase one, a standalone TypeScript tool is acceptable if it shares domain helpers and logs progress.

Required behavior:

- `--dry-run` default for first use.
- `--limit`, `--offset` or cursor support.
- `--resolver-version` explicit or defaulted to a constant.
- Batch reads using indexed ordering, preferably `sourceName/sourceQuestionId` or primary key cursor.
- Report planned create/update/skip/review counts.
- Resume without duplicating `QuestionTargetScopeMatch` rows.
- Store only compact scope/match rows.
- Use shared logger when running inside app worker code.

## RAG Integration Plan

Extend study/RAG retrieval only after approved scopes/matches exist.

Candidate changes:

- Add target-scope filters to study RAG request contracts as optional secondary refinement.
- Extend `RagRetrieval.retrievalSettings` to record target-scope evidence without requiring a schema migration unless queryability is needed.
- Include selected target scope id/label, confidence, review status, resolver version, and refinement decision: `applied`, `skipped`, or `downgraded`.
- Keep materia/topic plus canonical banca as primary filter anchors.
- If target evidence conflicts with materia/banca, skip or downgrade target filtering and surface warning.
- Raw cargo or free text never becomes a hard filter without approved mapping or explicit confirmation.
- Exclude or flag questions with confirmed missing required visual assets before generated delivery.

## UI Plan

### Admin Questions

Extend `/admin/questions` only as an operational audit surface:

- Search raw facets and normalized target scopes with bounded APIs.
- Show raw metadata beside candidate normalized scope and review status.
- Show sample questions for a scope/mapping without broad scans.
- Keep primary cards focused on materia, banca, normalized target scope, raw evidence, year, count, warnings and preview.

### Admin RAG

Extend `/admin/rag` retrieval cards:

- show target-scope refinement decision;
- show scope id/label/kind;
- show confidence/review status/resolver version;
- show source fields used;
- show warnings for skipped/downgraded/conflicting scope evidence;
- keep selected question order and materia/banca context visible.

### Study Lab / Student-Shaped Lab Forms

- Continue using bounded searchable controls.
- Preserve free typing and label it as unreviewed when it is not linked to an approved scope.
- Do not build final onboarding confirmation UI in this feature.

### Component Organization

Use page-local `_components` for non-trivial additions:

```text
src/app/(private)/admin/questions/_components/
src/app/(private)/admin/rag/_components/
src/app/(private)/admin/study-lab/_components/
src/app/(private)/plans/_components/
src/app/(private)/simulados/_components/
```

Promote shared controls only when duplication appears across routes.

## API And Service Plan

Candidate internal services:

```text
src/target-scope/harvest-schema.ts
src/target-scope/audit.ts
src/target-scope/resolver.ts
src/target-scope/backfill.ts
src/target-scope/rag-refinement.ts
```

Use `src/domain` for pure business rules if project style prefers domain-central placement:

```text
src/domain/target-scope.ts
src/domain/target-scope.test.ts
```

Candidate route handlers only if UI needs async search/review APIs:

```text
src/app/api/admin/target-scopes/route.ts
src/app/api/admin/target-scopes/[scopeId]/matches/route.ts
```

Server Actions are acceptable for admin review mutations. Route Handlers are preferable for searchable/paginated JSON endpoints.

## Auth, Security, And Operations

- Admin target-scope audit/review APIs require admin auth.
- Student-shaped lab forms remain private and user-owned.
- Harvester uses local authorized operator session and does not store credentials.
- No TecConcursos PDFs are downloaded by this feature.
- No raw local filesystem paths should be exposed in app UI beyond admin operational paths where already accepted.
- Logs should avoid secrets and massive raw payloads.
- Output directories should be gitignored if not already covered.

## Validation Plan

### Unit Tests

- text normalization and accent/case/punctuation handling;
- slash segment extraction from raw `concurso`, `orgao_cargo`, `cargo`, and `areaEspecialidade` style values;
- scope kind classification;
- exact/path/segment/alias/abbreviation ranking;
- ambiguity detection;
- review status eligibility for retrieval;
- conflict behavior when target scope disagrees with materia/banca;
- visual-context flag/exclusion helper if introduced.

### Script/Fixture Tests

- harvest snapshot schema parsing from sanitized fixtures;
- idempotent node deduplication by family/search/path/ui key;
- resume/progress state parsing;
- audit report sections are present;
- audit gracefully reports missing database when comparison requires it.

### Service Tests

- dry-run resolver returns planned scope/match creates without DB mutation;
- backfill upserts scopes/matches without duplicate rows across resume;
- approved high-confidence match can be applied as secondary RAG refinement;
- candidate/needs_review/rejected matches cannot auto-filter retrieval;
- target refinement decision is stored in retrieval settings/audit output.

### Static Validation

- `npx.cmd prisma validate`.
- `npx.cmd prisma generate` after schema changes.
- `npx.cmd prisma migrate deploy` when migrations exist.
- `npm.cmd run test`.
- `npm.cmd run typecheck`.
- `npm.cmd run build` if app/UI/schema code changes.
- `node --check tools/tecconcursos/src/harvest-filter-taxonomy.mjs` for the new script.
- Audit no changed page render performs broad scans over `questions`.
- Audit raw `questions` metadata is not overwritten.

### Operational Smokes

- Run harvester with one or two safe targeted terms and tight limits, confirming JSON output and no PDF download.
- Run audit against harvested fixture without database.
- Run audit against local Postgres when available, confirming facet/sample comparison sections.
- Run resolver dry-run on a small limit and inspect planned counts.
- Run backfill on a small limit only after dry-run report is reviewed.

### Browser Smokes

Run after UI changes:

- `/admin/questions` target-scope search/review surface loads without broad scans.
- `/admin/rag` shows target-scope evidence for retrievals with applied/skipped/downgraded decisions.
- `/plans` and `/simulados` lab inputs still allow free typing and bounded search.
- Private/admin routes preserve middleware auth behavior.

## Phased Implementation

### Phase A: Baseline And Fixtures

- Confirm spec 006 and clarified gates are reflected in plan.
- Add sanitized harvest snapshot fixtures for tests.
- Confirm output/log directories and gitignore behavior.
- Validate current schema health with `npx.cmd prisma validate` when implementation starts.

### Phase B: Harvester Script

- Add `harvest-filter-taxonomy.mjs` and example config.
- Reuse TecConcursos browser/session/human-verification patterns.
- Implement bounded family/search capture and progress state.
- Write snapshot JSON, node JSON and summary report.
- Validate with `node --check` and a tight-limit operational smoke.

### Phase C: Audit And Domain Resolver Dry-Run

- Add snapshot parsing and normalization/domain helpers.
- Build audit report generator with no-DB and DB-backed modes.
- Add resolver dry-run with confidence, ambiguity and planned mutation counts.
- Add tests for normalization, matching, ambiguity and audit shape.

### Phase D: Additive Persistence

- Add Prisma enums/models for target scopes and question-scope matches.
- Generate/apply migration locally.
- Implement compact upsert/backfill with dry-run default and resume-safe uniqueness.
- Add service tests for many-to-many shape and no duplicate resume.

### Phase E: Admin/Lab Surfaces

- Extend `/admin/questions` with bounded target-scope search/audit UI.
- Extend `/admin/rag` cards to show target-scope evidence and refinement decisions.
- Preserve current lab free-typing behavior and mark unreviewed typed values clearly.

### Phase F: RAG Refinement

- Add approved target-scope refinement to study/RAG service contracts.
- Record applied/skipped/downgraded decision in retrieval settings/audit output.
- Keep materia/banca primary and downgrade conflicting target evidence.
- Add tests around retrieval eligibility and conflict behavior.

### Phase G: Validation And Closeout

- Run unit/service/static/script validation.
- Run operational smokes with tight limits.
- Run browser smokes if UI changed.
- Update affected docs plus `docs/handoff.md`, `docs/roadmap.md`, and `docs/next-spec-prompt.md`.

## Risks And Mitigations

- **TecConcursos UI selector drift**: keep diagnostics/screenshots/text dumps for failed harvest runs and use visible-label fallback selectors.
- **Unbounded crawl risk**: require effective bounds in config/output and stop with warnings when limits are reached.
- **Local disk pressure**: store compact JSON only, exclude full harvest outputs from git, avoid question body duplication.
- **Large corpus performance**: use facets/helper tables and cursor batches; forbid render-time scans.
- **False canonical labels**: keep review lifecycle and confidence; abbreviation-only matches default to review.
- **RAG over-filtering**: materia/banca remain anchors; target conflicts downgrade refinement with warnings.
- **Migration before evidence**: enforce JSON harvest/audit gates before accepting durable mappings.
- **Operational auth confusion**: harvester uses local operator session; app review APIs remain admin-private.
- **Windows Prisma locks**: stop Next/Node processes before `prisma generate` if EPERM occurs.

## Documentation Closeout

Before implementation is reported complete, update:

- `docs/domain-model.md` with `CorpusTargetScope` / `QuestionTargetScopeMatch` or final chosen names.
- `docs/question-ingestion.md` with TecConcursos filter harvest/audit workflow and authorization boundary.
- `docs/architecture.md` with target-scope resolver boundaries, no raw metadata mutation, and retrieval refinement rules.
- `docs/reference-ui.md` if admin/lab screens change.
- `docs/roadmap.md` with spec 006 progress and remaining generation-quality gates.
- `docs/handoff.md` with validation commands, smoke results, blockers and next steps.
- `docs/next-spec-prompt.md` with the next Spec Kit command, likely `/speckit-tasks` for this plan or a follow-up generation-quality benchmark spec after implementation.
