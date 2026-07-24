# Feature Specification: Corpus Target Scope Resolver And TecConcursos Filter Harvest

**Feature Branch**: `006-corpus-target-scope-resolver`
**Created**: 2026-07-17
**Status**: Draft
**Input**: `docs/next-spec-prompt.md` requested the next IA Prova lab slice: harvest TecConcursos filter taxonomy into reviewable JSON, preserve raw imported question metadata, add a compact normalized target-scope layer, and expose diagnostics before using target scopes in study generation.

## Product Goal

Make contest, orgao, cargo, area and specialty selection explainable before those values influence study plans, cadernos, simulations, onboarding, or generation-quality benchmarks.

The system already has millions of imported questions, raw metadata, materialized raw facets, canonicalized banca facets, RAG retrieval logs, and operational lab routes. This slice adds the missing audit bridge between messy source labels and user-readable target scopes. The first step is JSON-first TecConcursos filter harvesting and reporting; durable database mappings come only after reviewable evidence exists.

## Product Context

- `Question` rows currently preserve imported fields such as `orgao`, `cargo`, `concurso`, `areaEspecialidade`, `banca`, and `materiaAssunto`.
- `tools/tecconcursos/src/extract-pdf-questions.mjs` derives some fields by splitting PDF header text around `/`, so useful human-readable role or specialty text may appear in `concurso` or `areaEspecialidade` while `cargo` may be an abbreviation such as `Ana`, `Tec`, `PPNS`, `TST`, `AJ`, or `Ag`.
- `QuestionFilterFacet` is a fast raw hint layer materialized from `questions`; it remains useful for diagnostics but is not canonical student-facing target data.
- Recent handoff, roadmap, and domain-model updates supersede the older README "next step" that still points to auth/onboarding. The coherent current direction is to resolve corpus target scope before production onboarding or student UX expansion.
- Current `/plans`, `/cadernos`, `/simulados`, `/admin/questions`, `/admin/rag`, and `/admin/study-lab` routes are operational lab harnesses, not final production student UX.
- Retrieval remains anchored on materia/topic plus canonical banca. Resolved target scopes refine retrieval only when confidence is high and evidence is inspectable.

## User Scenarios And Testing

### Primary User Story

As an IA Prova product owner or admin operator, I want to see how TecConcursos filter paths and imported question metadata map into normalized target scopes, so I can approve whether contest/cargo/orgao context is reliable enough before it affects generated study artifacts.

### Acceptance Scenarios

1. **Harvest TecConcursos filter taxonomy into JSON**
   - Given the operator has an authorized TecConcursos browser session
   - When the filter harvester opens `/questoes/filtrar` and searches configured filter families
   - Then it saves bounded JSON snapshots with raw label, path, parent path, count, filter kind, search term, capture timestamp, source URL, and available UI ids/keys.

2. **Run targeted, resumable searches**
   - Given search terms such as `petrobras`, `bacen`, `banco`, `pref boa`, `analista`, `sistemas operacionais`, `cesgranrio`, and `cespe`
   - When harvesting starts or resumes
   - Then it processes bounded terms/families, records progress, skips already captured results when valid, and never crawls the full site tree blindly.

3. **Audit before migration**
   - Given harvested JSON snapshots and current raw corpus facets exist
   - When the audit report is produced
   - Then it compares TecConcursos nodes with `Question` metadata and `QuestionFilterFacet` values, highlighting likely mappings, missing mappings, ambiguous mappings, high-volume abbreviations, slash-separated segments, and candidate normalized display labels.

4. **Preserve raw question metadata**
   - Given imported `Question` rows have raw `orgao`, `cargo`, `concurso`, `areaEspecialidade`, `banca`, and `materiaAssunto`
   - When the resolver derives target scopes
   - Then those raw fields remain unchanged and are used as evidence, not overwritten or redefined.

5. **Represent one question in multiple target scopes**
   - Given one question plausibly belongs to multiple target scopes
   - When durable mappings are created
   - Then it can link to more than one normalized scope with separate confidence, evidence, source fields, resolver version, and review status.

6. **Surface ambiguity instead of guessing**
   - Given multiple TecConcursos paths or raw field segments could match the same abbreviation or label
   - When resolver candidates are evaluated
   - Then ambiguous candidates are marked for review rather than silently choosing one scope.

7. **Use target scopes as secondary retrieval refinement**
   - Given materia/topic plus canonical banca already produce a retrieval candidate set
   - When a reviewed high-confidence target scope is available
   - Then RAG may refine the candidate set with that scope and log which normalized scope and raw evidence influenced the retrieval.

8. **Keep lab selection searchable**
   - Given corpus target values are large and long-tail
   - When an operator uses lab dropdowns for concurso/orgao, cargo/area/especialidade, banca, or materia
   - Then the controls support string search with bounded incremental/infinite loading, while free typing remains allowed when no option matches.

9. **Exclude or flag missing visual context**
   - Given a selected question depends on a missing diagram, image, table, or candidate-only visual association
   - When it appears in a retrieval or generation-quality audit
   - Then it is excluded or clearly flagged before delivery.

### Edge Cases

- TecConcursos shows a filter family in the UI but no results for a configured search term.
- TecConcursos requires human verification mid-harvest.
- A filter node has a visible count but no stable UI id/key.
- The same raw label appears under multiple parent paths.
- The same question has `cargo` as an abbreviation and `concurso` or `areaEspecialidade` as the useful human-readable role.
- Slash-separated PDF header segments conflict with TecConcursos filter paths.
- Imported rows contain mojibake, casing differences, accents, or abbreviations.
- `QuestionFilterFacet` contains a high-volume raw value that has no harvested node.
- A target scope mapping has high lexical similarity but low evidence confidence.
- Local disk space is low and a broad backfill or JSON dump would exceed available capacity.
- A retrieval includes correct subject/banca but wrong target scope.
- A durable backfill is interrupted and must resume without duplicating mappings.

## Requirements

### Functional Requirements

- **FR-001**: The feature MUST keep current `Question` metadata immutable as raw imported evidence unless a later approved migration explicitly changes compatibility needs.
- **FR-002**: The feature MUST NOT duplicate question body, alternatives, assets, PDF content, or the large `questions` table to normalize target labels.
- **FR-003**: The first deliverable MUST be a TecConcursos filter-harvest script or worker plan that saves JSON snapshots before any durable target-scope migration or backfill is required.
- **FR-004**: The harvester MUST reuse the authorized browser automation family under `tools/tecconcursos`, including persistent authenticated browser context and human-verification pause/resume behavior.
- **FR-005**: The harvester MUST inspect visible filter families on `/questoes/filtrar`, including at minimum `Orgao e cargo`, `Materia e assunto`, `Banca`, `Ano`, `Area (Carreira)`, `Escolaridade`, `Formacao`, `Regiao`, `Enunciados`, `Opcoes`, and any other useful families visible during caderno filtering.
- **FR-006**: The harvester MUST support targeted search terms before broad traversal, starting with product-owner useful terms such as `petrobras`, `bacen`, `banco`, `pref boa`, `analista`, `sistemas operacionais`, `cesgranrio`, and `cespe`.
- **FR-007**: Harvest output MUST be bounded, resumable, timestamped, and idempotent by filter family, search term, source URL, and captured node identity/path.
- **FR-008**: Harvest snapshots MUST include stable fields: raw label, normalized label, path, parent path, count when visible, filter kind, search term used, captured timestamp, source URL, and UI id/key when available.
- **FR-009**: Harvest snapshots SHOULD include diagnostics for UI selectors, missing counts, duplicate labels, hidden/disabled nodes, and human-verification pauses without storing secrets.
- **FR-010**: The audit report MUST compare harvested nodes with existing `Question` fields and `QuestionFilterFacet` values for `materia`, `banca`, `concurso`, `cargo`, `ano`, and any useful derived raw field segments.
- **FR-011**: The audit report MUST identify likely mappings, missing mappings, ambiguous mappings, high-volume abbreviations, slash-separated segments, candidate display labels, and candidate aliases.
- **FR-012**: The audit report MUST be readable and reviewable before any Prisma migration, durable mapping table, or backfill is applied.
- **FR-013**: The normalized target-scope model MUST be additive and compact.
- **FR-014**: The target-scope model MUST support scope kinds such as orgao, contest, cargo, area, specialty, career, composed_target, or equivalent project-approved labels.
- **FR-015**: Each normalized target scope MUST store display label, normalized search label, aliases or abbreviation descriptions, raw source labels/paths or hashes, source/provenance, confidence, review status, aggregate counts, and timestamps.
- **FR-016**: The question-to-target-scope mapping MUST be many-to-many.
- **FR-017**: Each question-scope match MUST store question id, target scope id, match confidence, compact evidence JSON or text, source fields used, resolver version, review status, and timestamps.
- **FR-018**: The resolver MUST inspect raw `orgao`, `concurso`, `cargo`, `areaEspecialidade`, and relevant `rawPayload`/`materiaAssunto` evidence because useful role data can appear in different imported fields.
- **FR-019**: The resolver MUST prioritize exact or strong path matches, then slash-segment matches, then alias/abbreviation matches.
- **FR-020**: The resolver MUST surface ambiguity for operator review when multiple plausible target scopes exist.
- **FR-021**: The resolver MUST record why a match was created, including which raw fields or harvested paths supported it.
- **FR-022**: Durable backfill MUST be batched, resumable, observable, and safe under low local disk space.
- **FR-023**: Lab dropdowns for concurso/orgao, cargo/area/especialidade, banca, and materia MUST support string search with bounded incremental or infinite loading where useful.
- **FR-024**: Lab dropdowns MUST preserve free typing when no option matches, with clear diagnostic provenance when a typed value is not linked to a reviewed target scope.
- **FR-025**: RAG and audit screens MUST show normalized target scopes, raw evidence fields, confidence/review status, and warnings that influenced a retrieval.
- **FR-026**: Primary audit cards SHOULD prioritize materia, canonical banca, normalized target scope, raw evidence, year, count, warnings, and question preview over less useful source/page metadata.
- **FR-027**: Retrieval for cadernos and simulations MUST remain anchored on materia/topic plus canonical banca.
- **FR-028**: Resolved target scopes MAY refine retrieval only when confidence is high or the target was explicitly confirmed.
- **FR-029**: Raw cargo alone MUST NOT become a hard retrieval filter unless explicitly confirmed or mapped with high confidence.
- **FR-030**: Plan generation MAY use deep search for official syllabus, cut score, or evidence, but question selection MUST remain explainable through corpus mappings.
- **FR-031**: Questions whose meaning depends on missing diagrams/images MUST be excluded or flagged before generation-quality delivery.
- **FR-032**: Tests MUST cover parser/mapping rules, ambiguity behavior, many-to-many shape, bounded harvest/audit output, and retrieval refinement rules.

### Non-Functional Requirements

- **NFR-001**: The feature MUST avoid broad page-render scans or unindexed aggregations over the million-row `questions` table.
- **NFR-002**: Large corpus operations MUST use prepared facets, indexed/helper tables, batches, cursors, or background jobs.
- **NFR-003**: Browser automation MUST remain within the documented authorized use boundaries and MUST NOT download PDFs or crawl the full platform as part of this feature.
- **NFR-004**: All scripts/workers and app services MUST log through the shared logger boundary when inside the app; tool scripts SHOULD produce structured JSON reports and concise operator console output.
- **NFR-005**: The feature MUST preserve existing public/private route boundaries and admin protection for lab/audit screens.
- **NFR-006**: Domain rules for scope normalization, confidence, ambiguity, and retrieval refinement MUST live in `src/domain` or explicit application services, not page-only UI logic.
- **NFR-007**: The UI SHOULD remain operational and diagnostic. Lovable-faithful production student UX remains a later slice after generation quality is approved.
- **NFR-008**: Additive schema changes MUST preserve existing APIs, import jobs, RAG retrieval logs, question facets, and study generation flows.

## Key Entities

- **TecConcursosFilterSnapshot**: JSON artifact representing a bounded harvest run with filter families, search terms, captured nodes, source URL, timestamp, progress, warnings, and selector diagnostics.
- **TecConcursosFilterNode**: JSON record for one harvested filter node with raw label, normalized label, path, parent path, count, filter kind, search term, source URL, and optional UI id/key.
- **TargetScopeAuditReport**: JSON/Markdown-readable report comparing harvested nodes to imported raw metadata and `QuestionFilterFacet` values, including likely, missing, ambiguous, high-volume, and review-required candidates.
- **CorpusTargetScope**: Durable normalized target candidate such as orgao, contest, cargo, area, specialty, career, or composed target. Stores display label, search label, aliases, abbreviation notes, source/provenance, confidence, review status, counts, raw source path hashes, and timestamps.
- **QuestionTargetScopeMatch**: Durable many-to-many link from a question to a target scope with confidence, evidence, source fields, resolver version, review status, and timestamps.
- **QuestionFilterFacet**: Existing raw fast-hint layer. It remains the source for bounded search and audit comparison, not the canonical target model.
- **RagRetrieval**: Existing retrieval log that must be extended or enriched through settings/audit presentation to explain normalized target-scope refinement when used.

## Data And Service Implications

- Additive persistence is expected for `CorpusTargetScope` and `QuestionTargetScopeMatch`, but implementation planning may choose the exact enum names, indexes, and JSON fields.
- New persistence should index normalized search labels, scope kind, review status, confidence, counts, resolver version, and question/scope ids.
- Evidence JSON must be compact. It should store source field names, short values, harvested path ids/hashes, match rule, and confidence rationale, not full question content.
- `QuestionFilterFacet` remains the fast raw-facet table. It may be extended later, but this spec does not replace it.
- RAG filters should accept reviewed target-scope ids or normalized scope evidence as secondary refinement while preserving materia/banca as primary keys.
- Existing study generation services should not depend on raw `cargo` as canonical; they should consume resolved scope diagnostics when available and keep warnings when not.
- Backfill services must support dry-run/audit mode before mutation.

## UI Implications

- `/admin/questions` should let operators search and compare raw facets, harvested nodes, normalized scopes, and sample questions without broad table scans.
- `/admin/rag` should show target-scope evidence in retrieval audit cards when scope refinement was applied.
- `/admin/study-lab` and student-shaped lab forms should use bounded searchable controls for contest/orgao, cargo/area/especialidade, banca, and materia, preserving free text.
- Primary cards should focus on review-useful fields: materia, banca, normalized target scope, raw evidence, year, count, warning state, and question preview.
- Final production onboarding and student target selection remain non-goals, but this feature must leave a clean path for assisted onboarding where the learner types a desired contest/role and confirms proposed target scopes.

## Validation Gates

- Unit tests for text normalization, slash-segment extraction, alias/abbreviation rules, exact/path match priority, ambiguity handling, and confidence thresholds.
- Unit or service tests for many-to-many scope matching and review status transitions.
- Script tests or fixture tests for TecConcursos filter snapshot schema, resume state, deduplication, and audit report output.
- Prisma validation for additive schema changes: `npx.cmd prisma validate` and `npx.cmd prisma generate` when schema is changed.
- App validation: `npm.cmd run test`, `npm.cmd run typecheck`, and `npm.cmd run build` when implementation touches app code.
- Browser smoke for bounded lab search controls in `/plans`, `/simulados`, `/admin/questions`, and `/admin/rag` when UI changes are implemented.
- Operational smoke for harvester dry-run/limited targeted terms without downloading PDFs.
- Audit that no broad corpus scan runs during page render.
- Audit that raw `questions` metadata is not overwritten by the resolver.

## Go/No-Go Criteria For Generation Quality Benchmarks

- **GO** when harvested filter snapshots exist for representative search terms and filter families.
- **GO** when the audit report explains top mappings, missing mappings, abbreviations, ambiguous cases, and sample evidence.
- **GO** when normalized scopes and question matches, if persisted, are compact, many-to-many, reviewable, and linked to raw evidence.
- **GO** when RAG audit cards show materia, banca, target-scope evidence, confidence, and selected questions clearly enough for product-owner review.
- **GO** when target-scope refinement demonstrably improves or narrows retrieval without dropping relevant materia/banca context.
- **NO-GO** if raw `cargo` or `concurso` values are used as hard filters without reviewed confidence.
- **NO-GO** if mappings require duplicating the full `questions` table or reimporting the corpus.
- **NO-GO** if the harvester performs uncontrolled broad crawling or downloads PDFs.
- **NO-GO** if ambiguity is hidden from the operator.
- **NO-GO** if retrieved/generated artifacts include questions that depend on missing visual assets without a warning or exclusion.

## Success Criteria

- **SC-001**: A bounded TecConcursos filter harvest produces reviewable JSON snapshots for high-value filter families and targeted terms.
- **SC-002**: An audit report compares harvested taxonomy with current raw question metadata and facets, showing likely, missing, and ambiguous mappings.
- **SC-003**: Raw `Question` metadata remains unchanged and continues to serve as audit evidence.
- **SC-004**: The proposed durable model supports one question linked to multiple target scopes with confidence, evidence, resolver version, and review status.
- **SC-005**: Lab search/dropdown behavior can handle long-tail target values without relying on preloaded top-N facets only.
- **SC-006**: RAG audit surfaces explain which normalized scopes and raw fields influenced retrieval.
- **SC-007**: Study retrieval continues to prioritize materia/topic plus canonical banca and only applies target scopes as reviewed secondary refinement.
- **SC-008**: Product owner has explicit go/no-go evidence for whether target scopes are ready to participate in generation-quality benchmarks.

## Non-Goals

- Final production student UX or onboarding.
- Full adaptive learning loop.
- Full crawl of all TecConcursos filters.
- Reimporting the full question corpus.
- Duplicating the `questions` table or question assets.
- Replacing `QuestionFilterFacet`.
- Physically renaming or redefining raw imported question columns.
- Treating generated or inferred labels as official truth without evidence and review status.
- Deep-searching every official edital or cut score.
- Building final payments, Anki, revisions, ranking, or statistics.

## Assumptions

- The operator has authorized access to the TecConcursos filter UI under the same constraints documented for `tools/tecconcursos`.
- Search-driven filter snapshots are enough for the first resolver review; full taxonomy coverage can be added later only with explicit bounds.
- Current canonical banca normalization remains a strong retrieval key.
- Materia/topic plus banca will remain stronger than target scope for the next generation-quality slice.
- Low disk space is a real local constraint, so backfills and JSON artifacts must be compact and resumable.
- Prisma remains the preferred ORM for durable app schema, with raw SQL acceptable only for bounded indexed backfill/query cases justified in planning.

## Clarifications

- **Raw fields**: Existing `Question` fields keep their current names and meanings as imported evidence. The resolver does not "fix" them in place.
- **JSON-first**: Harvest and audit artifacts must be inspectable before durable database mutation.
- **Review status**: A high lexical match is not enough. Review status and confidence determine whether a target scope can influence retrieval.
- **Target scope role**: Target scopes are secondary corpus refinements. They are not a replacement for materia/topic and banca retrieval.
- **Free typing**: Lab users may type values that are not yet normalized. Those values should be treated as unreviewed evidence, not canonical scopes.
- **Images/diagrams**: Missing visual context is a retrieval/generation quality risk and must be excluded or visible in audit before delivery.

## Clarifications - 2026-07-17

- **Active artifact**: This clarification applies to `specs/006-corpus-target-scope-resolver/spec.md`; older roadmap/README references to auth/onboarding do not change this slice's scope.
- **Implementation sequence**: Plan/tasks should split the work into explicit gates: first bounded TecConcursos JSON harvest, then audit report, then resolver dry-run/domain rules, then additive Prisma persistence/backfill, then lab/RAG UI usage. Later phases may be planned in the same feature, but no durable mapping may be treated as accepted before harvest and audit artifacts exist.
- **Harvest priority**: `Orgao e cargo`, `Materia e assunto`, and `Banca` are mandatory first-pass filter families. `Ano`, `Area (Carreira)`, `Escolaridade`, `Formacao`, `Regiao`, `Enunciados`, `Opcoes`, and other visible families are captured as secondary metadata only when the same bounded/search-driven mechanism can inspect them safely.
- **Harvest bounds**: The default harvest mode is targeted search by configured terms/families. Recursive expansion is allowed only behind explicit per-run limits such as max terms, max nodes per family/term, max depth, and resume cursor; unbounded "open every tree node" behavior is out of scope.
- **Artifact storage**: Harvest snapshots and audit reports are local operational artifacts under a deterministic data/log output path, not app seed data by default. They should be small enough for review and may be regenerated; implementation planning decides whether representative fixtures, not full local harvests, belong in version control.
- **Durable migration gate**: Additive Prisma tables for `CorpusTargetScope` and `QuestionTargetScopeMatch` are allowed in this spec, but the implementation must include a dry-run/audit path that can run before any backfill writes matches.
- **Review statuses**: Planning should use an explicit lifecycle such as `candidate`, `needs_review`, `approved`, and `rejected` for both scopes and matches unless an existing project enum pattern suggests a better equivalent. Only `approved` high-confidence matches may influence generation retrieval automatically.
- **Confidence threshold ownership**: Exact numeric thresholds belong in domain constants/tests during planning. The qualitative rule is fixed here: exact harvested path/source-id matches rank above slash-segment matches, which rank above alias/abbreviation matches; abbreviation-only matches default to review unless disambiguated by additional evidence.
- **Conflict behavior**: If target-scope evidence conflicts with materia/topic plus canonical banca, retrieval must keep materia/banca as the anchor, skip or downgrade the target refinement, and surface a warning in the RAG audit rather than silently narrowing to the conflicting scope.
- **Confirmed target versus typed text**: Free-typed lab values and raw facets are diagnostics. A target is "confirmed" only after it maps to an approved target scope or the operator/user explicitly selects a proposed scope in a confirmation flow.
- **Missing visual context**: Questions with confirmed missing required visual assets are excluded from generated delivery. Questions with candidate-only or uncertain visual associations may appear in admin audit but must be flagged before any product-owner quality decision.
- **Production UX boundary**: This feature may improve operational lab controls, but it must not implement final production onboarding or student target selection. It should only prepare the evidence and model required for that later UX.

## Clarifications - 2026-07-17 Pass 2

- **Default artifact paths**: Planning should default harvest snapshots to `data/tecconcursos/filter-harvest/` and transient logs/progress to `logs/tecconcursos-filter-harvest/` unless implementation discovers an existing project convention that is clearly better. Full local harvest outputs should stay untracked; small sanitized fixtures may live under tests or tool fixtures.
- **Initial bounded defaults**: The first implementation should expose configurable bounds and use conservative defaults: target only configured search terms, cap captured nodes per filter family/search term, cap tree depth, and stop with a clear report when limits are hit. Exact numeric defaults may be set in plan/tasks, but every run must print and persist the effective bounds.
- **Minimum audit report shape**: The audit report must include a human-readable summary plus machine-readable sections for `likelyMappings`, `ambiguousMappings`, `missingHarvestNodes`, `missingCorpusFacets`, `highVolumeAbbreviations`, `slashSegmentCandidates`, `candidateDisplayLabels`, `warnings`, and `sampleQuestionIds` when database evidence is used.
- **Database dependency for audit**: Harvesting itself must not require the app database. The comparison audit may require Postgres/Prisma when it uses `Question` or `QuestionFilterFacet`; it must fail with an actionable message rather than silently producing an incomplete comparison.
- **Backfill acceptance**: A durable backfill is accepted only if it can be run in dry-run mode, reports planned create/update/skip/review counts, stores a resolver version, and can resume without duplicating `QuestionTargetScopeMatch` rows.
- **RAG integration acceptance**: Target-scope refinement is considered integrated only when the retrieval/audit record exposes the selected scope id or label, match confidence, review status, source fields, resolver version, and whether the refinement was applied, skipped, or downgraded.
- **User-facing confirmation deferred**: The later onboarding confirmation flow may use these scopes, but this spec only needs operator/lab confirmation states. Do not block the resolver on building production learner confirmation UI.
- **Banca normalization boundary**: Existing canonical banca normalization remains in the raw facet/RAG layer. This spec may compare harvested banca nodes and existing banca facets, but it should not broaden into a full banca normalization rewrite unless planning identifies a narrow compatibility fix.
- **Schema naming flexibility**: `CorpusTargetScope` and `QuestionTargetScopeMatch` are specification names. The plan may choose final Prisma model/enum names if they preserve the same semantics and are documented in the plan.
- **Clarification closeout**: No further user clarification is required before `/speckit-plan` unless implementation planning discovers that TecConcursos filter UI access, local disk space, or database availability makes the JSON-first/audit-first sequence impossible.
