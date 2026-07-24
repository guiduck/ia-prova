# Feature Specification: Indexed Filter Search And Analysis Pipeline

**Feature Branch**: `007-indexed-filter-search-analysis-pipeline`
**Created**: 2026-07-23
**Status**: Draft
**Input**: `docs/next-spec-prompt.md` requested a normalized, indexed filter-search helper layer plus an LLM-assisted filter/deep-search analysis pipeline that turns TecConcursos official filters, IA Prova question metadata, exam evidence, and study goals into auditable candidate groups for study planning, caderno generation, simulations, and question filtering.

## Product Goal

Make free-text contest, banca, cargo, orgao, area, specialty, materia, and raw metadata search fast, explainable, and usable by study generation without relying on overlapping facet counts or broad scans of the multi-million-row `questions` table.

The system should produce deterministic candidate groups with distinct question counts, ranked evidence, and fast sample examples. Only after those deterministic candidates exist should an analyzer model classify groups as primary, secondary, fallback, or noise. Study plan, caderno, simulado, and supplemental-question generators must then consume compact, validated context packages instead of raw noisy facet dumps.

## Product Context

- `Question` raw imported fields remain immutable evidence: `banca`, `orgao`, `cargo`, `concurso`, `areaEspecialidade`, `materiaAssunto`, and `rawPayload`.
- `QuestionFilterFacet` currently helps diagnostics, but its counts overlap and are not distinct question counts.
- Spec 006 introduced the audit-first target-scope direction, TecConcursos filter harvest, resolver helpers, and review gates. This feature builds the indexed/searchable helper and model contracts needed after that evidence.
- Recent filter-resolution evaluators support `free_all`, `orgao_cargo_banca`, and `materia_banca`, but examples and distinct counts timed out when they depended on direct `questions` scans.
- Official TecConcursos harvest artifacts are local operational inputs, not source-code fixtures: `D:\ia-prova-data\tecconcursos\filter-harvest\state\orgao-e-cargo.json` and the banca snapshot.
- Prompt playbook and prompt assets exist under `docs/prompt-playbook-filter-study-generation.md` and `docs/prompt-assets/`; this spec must turn them into production prompt-builder and schema requirements.
- Current student-shaped generation routes are lab-quality diagnostic harnesses. Production student UX remains blocked until generation context quality is benchmarked and approved.
- README still contains an older onboarding next step, but `docs/handoff.md`, `docs/roadmap.md`, and `docs/next-spec-prompt.md` supersede it for the current Phase 7 search/generation-quality milestone.

## User Scenarios And Testing

### Primary User Story

As an IA Prova operator, I want to type a target like `Petrobras`, `BB`, `Receita Federal`, `Bacen`, `materia + banca`, or a free study goal and receive auditable candidate question groups with distinct counts, sample examples, official filter evidence, and analyzer classification, so I can approve whether the context is good enough before study generation uses it.

### Acceptance Scenarios

1. **Free inclusive search across all evidence fields**
   - Given the indexed helper has been backfilled
   - When an operator searches `Petrobras`
   - Then the system searches banca, orgao, cargo, concurso, area/especialidade, materia/assunto, raw `orgao_cargo`-like metadata, aliases, and official filter evidence without scanning `questions` directly.

2. **Guided orgao/cargo/concurso search with banca constraint**
   - Given an operator searches `Banco do Brasil` with banca `Cesgranrio`
   - When strategy `orgao_cargo_banca` is evaluated
   - Then candidates from orgao/cargo/concurso/area-like fields are OR-matched, banca is applied as an AND constraint, and distinct question counts reflect the constrained set.

3. **Guided materia+banca study notebook search**
   - Given an operator searches materia `Direito Constitucional` with banca `FGV`
   - When strategy `materia_banca` is evaluated
   - Then materia/assunto is the primary dimension, banca is an AND constraint, and examples are sampled quickly for human validation.

4. **Distinct counts without facet summing**
   - Given one question appears under multiple raw fields or aliases
   - When the search helper computes candidate totals
   - Then the count is based on distinct `question_id`, not summed `QuestionFilterFacet` rows.

5. **Rank broad and compound official entities correctly**
   - Given a query `Petrobras`
   - When candidates include direct `PETROBRAS - Petroleo Brasileiro S.A.`, parenthetical cargo aliases, `PBIO`, `TRANSPETRO`, and `BR - Petrobras Distribuidora`
   - Then direct Petrobras entities rank above subsidiaries/related entities, while related entities remain visible as secondary candidates.

6. **Treat short acronyms carefully**
   - Given a query `BB`
   - When candidates include institutional `BB` evidence and accidental `Bb` subject or child-label matches
   - Then parenthetical or official-path anchored institutional matches rank high, while accidental musical/generic matches rank low or noise.

7. **Analyzer classifies deterministic candidates**
   - Given deterministic candidate groups include counts, examples, ranking reasons, aliases, official paths, and warnings
   - When the filter analyzer model runs
   - Then it returns strict JSON with primary, secondary, fallback, and noise groups, without inventing counts or hiding ambiguity.

8. **Deep-search analyzer produces source-attributed study evidence**
   - Given a target contest/study goal requires external exam context
   - When deep-search evidence is collected and analyzed
   - Then the analyzer outputs banca confidence, edital/syllabus evidence, subject incidence, cut-score evidence, target accuracy, comfort accuracy, and time-to-points priority with source attribution and freshness/conflict notes.

9. **Generators consume selected context packages**
   - Given analyzer outputs have been validated and packaged
   - When study plan, caderno, simulado, or supplemental-question generation runs
   - Then generators receive compact selected context, deduplicated question ids, counts, examples, warnings, and prompt versions, not raw broad facet dumps.

10. **Admin review blocks student rollout**
   - Given analyzer output or examples are weak, ambiguous, or mismatched
   - When the operator reviews the report
   - Then the context is rejected or marked needs-review before it can drive student-facing generation.

### Edge Cases

- Query has no reliable official TecConcursos match but has raw corpus evidence.
- Query has official filter evidence but zero local imported questions.
- Banca value conflicts with the selected official orgao/cargo/concurso path.
- Materia-like nodes appear under `Orgao e cargo` and must remain searchable but lower priority.
- A short acronym appears as part of a word, musical notation, or unrelated child label.
- A compound query such as `Petrobras Distribuidora` should promote a related entity that is secondary for broad `Petrobras`.
- One question matches several helper rows and aliases but must count once.
- Helper backfill is interrupted and must resume without duplicate rows.
- Local D: harvest files are missing or stale.
- Postgres lacks the required trigram/tsvector/index support.
- Examples include questions that depend on missing visual assets.
- Analyzer JSON is invalid, overconfident, or references candidate ids that were not provided.
- Deep-search evidence sources disagree about banca, edital contents, or cut scores.
- Prompt assets and production prompt builders drift in version or schema.

## Requirements

### Functional Requirements

- **FR-001**: The feature MUST add an additive, rebuildable search helper/read-model for normalized searchable values per question.
- **FR-002**: The helper MUST store `question_id`, source field, raw value, normalized value, tokens, aliases, source priority, match/evidence metadata, resolver version, and optional official TecConcursos path/link evidence.
- **FR-003**: The helper MUST cover at minimum banca, orgao, cargo, concurso, area/especialidade, materia/assunto, raw `orgao_cargo`-like metadata, and approved target-scope evidence when available.
- **FR-004**: The helper MUST NOT overwrite raw `Question` metadata and MUST NOT duplicate question body, alternatives, assets, or PDF contents.
- **FR-005**: The helper MUST support indexed lookup suitable for free text, normalized phrase matching, token matching, aliases, and constrained strategy filters.
- **FR-006**: The helper MUST compute distinct question counts by `question_id`.
- **FR-007**: The helper MUST provide fast sample question examples per query, strategy, and candidate group for human validation.
- **FR-008**: The backfill MUST be batched, resumable, idempotent, observable, and safe to rerun by resolver/helper version.
- **FR-009**: The backfill MUST support dry-run or audit mode reporting planned insert/update/delete/skip counts before mutating large helper data.
- **FR-010**: The backfill MUST keep large harvested official snapshots on D: storage or configurable local paths and MUST NOT commit huge harvest artifacts to git.
- **FR-011**: The search API/service MUST support `free_all`, `orgao_cargo_banca`, and `materia_banca`.
- **FR-012**: Strategy `free_all` MUST OR-match across all supported helper fields and preserve lower-priority context matches in the report.
- **FR-013**: Strategy `orgao_cargo_banca` MUST OR-match orgao/cargo/concurso/area-like evidence and apply banca as AND when provided.
- **FR-014**: Strategy `materia_banca` MUST use materia/assunto as primary evidence and apply banca as AND when provided.
- **FR-015**: Ranking MUST include exact match, starts-with full phrase, contains full phrase, official filter match, parenthetical alias, namespaced official acronym, short acronym, substring, and token-only signals.
- **FR-016**: Complete normalized phrase matches MUST rank above isolated token or substring matches.
- **FR-017**: Official direct-entity matches MUST rank above related subsidiary/alias entities for broad queries; compound queries MAY promote the related entity.
- **FR-018**: Short acronyms MUST require stronger anchoring, such as parenthetical/institutional occurrence or official path evidence, before ranking as primary.
- **FR-019**: Ranking output MUST expose the matched value/alias, match tier, score, source field, source priority, official path evidence when available, and warning flags.
- **FR-020**: Search results MUST expose distinct count, example question ids, example metadata, and count/query warnings per candidate group.
- **FR-021**: The filter analyzer model contract MUST receive deterministic candidate groups, distinct counts, sample evidence, ranking reasons, query context, and warnings.
- **FR-022**: The filter analyzer model MUST return strict validated JSON with primary, secondary, fallback, and noise groups.
- **FR-023**: The filter analyzer model MUST reference only candidate ids supplied by deterministic search.
- **FR-024**: The filter analyzer model MUST NOT invent counts, official evidence, source URLs, or question ids.
- **FR-025**: The analyzer output MUST include rationale, confidence, ambiguity notes, and operator-review flags.
- **FR-026**: The deep-search analyzer model contract MUST return strict JSON for banca confidence, edital/syllabus evidence, subject incidence, cut-score evidence, target accuracy, comfort accuracy, time-to-points priority, source freshness, and conflicts.
- **FR-027**: Deep-search evidence MUST be source-attributed and dated when available.
- **FR-028**: Deep-search evidence MUST distinguish verified historical facts from IA estimates and lab assumptions.
- **FR-029**: Study context packaging MUST be deterministic application logic that consumes validated analyzer outputs and selected question ids.
- **FR-030**: Study plan, caderno, simulado, and supplemental-question generator contracts MUST consume packaged analyzer outputs instead of raw broad facet dumps.
- **FR-031**: Prompt assets under `docs/prompt-assets/` MUST be converted or mirrored into production prompt builders/source templates with explicit `promptVersion`s.
- **FR-032**: Prompt builders MUST keep schemas, prompt versions, safe request summaries, and `AiGenerationLog` purpose values aligned.
- **FR-033**: Analyzer and generator outputs MUST use Zod or equivalent strict structured validation before persistence or downstream use.
- **FR-034**: Analyzer decisions, deep-search evidence, selected candidate groups, prompt version, provider/model, validation status, and review status MUST be persisted or logged for audit.
- **FR-035**: Admin/lab diagnostics MUST display deterministic candidates, analyzer classification, distinct counts, examples, warnings, prompt version, and approval/rejection notes.
- **FR-036**: Student-facing generation MUST remain blocked or lab-only until representative benchmark reports pass product-owner quality review.
- **FR-037**: Benchmark reports MUST compare local distinct helper counts against TecConcursos official counts where available and explain divergences.
- **FR-038**: Questions with missing required visual assets MUST be excluded or flagged before they appear in generated study delivery.
- **FR-039**: Existing `AiGenerationLog`, `RagRetrieval`, study generation contracts, and raw question import flows MUST remain backward compatible.
- **FR-040**: The feature MUST provide tests for normalization, ranking tiers, short acronym handling, distinct counting, strategy constraints, schema validation, prompt-version alignment, and backfill idempotency.

### Non-Functional Requirements

- **NFR-001**: No product page or admin initial render may execute broad scans or unindexed OR/ILIKE queries over the full `questions` table.
- **NFR-002**: Large operations MUST run through workers/scripts with progress, retry, idempotency, and resumable cursors.
- **NFR-003**: Helper queries MUST use indexed PostgreSQL structures first; Elastic/OpenSearch remains deferred unless planning proves Postgres cannot meet the benchmark.
- **NFR-004**: All app logs MUST use the shared logger boundary; standalone tools SHOULD emit structured reports and concise console output.
- **NFR-005**: Prompt and analyzer data MUST avoid storing secrets, raw provider credentials, or unnecessary full prompt/RAG payloads in client-visible surfaces.
- **NFR-006**: Analyzer decisions MUST be auditable and reversible; an LLM classification must never be the only relevance gate.
- **NFR-007**: Schema changes MUST be additive and preserve existing imports, RAG retrieval logs, generation logs, and study artifacts.
- **NFR-008**: Local operational artifacts and reports MUST default to configurable paths and keep huge files out of git.

## Key Entities

- **QuestionSearchValue**: Additive helper row containing one searchable value for one question, including source field, raw value, normalized value, token set, aliases, source priority, official path evidence, resolver/helper version, and timestamps.
- **QuestionSearchCandidateGroup**: Deterministic search result grouping helper rows into a candidate concept with distinct question count, examples, match tiers, ranking score, source fields, aliases, and warnings.
- **FilterAnalyzerRun**: Auditable analyzer execution that records input candidate group ids, prompt version, provider/model, validated output, status, cost/latency where available, and review state. Implementation may map this to `AiGenerationLog` plus a domain table if that preserves review needs.
- **FilterAnalyzerDecision**: Strict output classification of candidate groups into primary, secondary, fallback, or noise with rationale, confidence, warnings, and selected group ids.
- **ExamDeepSearchEvidence**: Source-attributed evidence for banca, edital/syllabus, incidence, cut score, target accuracy, comfort accuracy, time-to-points priority, freshness, and conflicts.
- **StudyContextPackage**: Deterministic package passed into study generators, containing selected groups, distinct counts, deduplicated question ids/examples, deep-search evidence, warnings, source versions, and prompt versions.
- **QuestionFilterFacet**: Existing diagnostic facet table. It remains useful input evidence but is not sufficient for distinct counts or production search by itself.
- **RagRetrieval**: Existing retrieval log that should link to or summarize selected context packages when study generation uses analyzer-backed search.

## Data And Service Implications

- Add a compact helper table or materialized read-model with indexes for normalized value, tokens/search vector, source field, source priority, official path evidence, resolver version, and `question_id`.
- Use PostgreSQL indexes suitable for prefix/phrase/token search and distinct question counting. Planning may choose trigram, tsvector, btree, GIN/GIST, generated columns, or a combination.
- Avoid storing large arrays of question ids in long-lived rows unless bounded and justified. Candidate groups can be computed from indexed helper rows and persist only summary/evidence where practical.
- Keep backfill versioned. A new resolver/helper version should be able to rebuild affected helper rows without touching raw questions.
- Deep-search evidence may require a new durable table or structured JSON linked to generation logs; planning should choose the smallest auditable additive model.
- Prompt builders should live in code with explicit versions derived from or synchronized with `docs/prompt-assets/`.
- Existing generation contracts for `study_plan_generation`, `study_notebook_generation`, and `simulation_generation` may be extended additively to accept selected context packages and warnings.

## UI And Lab Implications

- Admin/lab search diagnostics should show candidate groups, distinct counts, examples, ranking reasons, official path evidence, analyzer classification, and review controls.
- Existing evaluator reports should be updated or complemented so product-owner review can compare deterministic ranking versus analyzer decisions.
- Study Lab should expose analyzer-backed context before generating a plan, caderno, or simulado.
- RAG audit cards should show selected context package details when analyzer-backed retrieval is used.
- Final production student search/onboarding UI remains a non-goal. Lab UX may remain operational and dense.

## Validation Gates

- Unit tests for normalization, accent/case handling, tokenization, aliases, ranking tiers, official acronym namespacing, parenthetical aliases, broad versus compound entity ranking, and short acronym suppression.
- Unit/service tests for strategy filtering and distinct `question_id` counts.
- Backfill tests or fixture tests for idempotency, version rebuild behavior, dry-run reporting, and resume cursors.
- Schema validation tests for filter analyzer, deep-search analyzer, study context package, and generator inputs.
- Prompt-version tests ensuring prompt builders and Zod contracts remain aligned with docs/prompt-assets versions.
- Evaluator smoke that runs standard queries with examples enabled without timing out.
- Benchmark report comparing local distinct helper counts with TecConcursos official counts for representative queries.
- Prisma validation and generation if schema changes: `npx.cmd prisma validate` and `npx.cmd prisma generate`.
- App validation when implementation touches code: `npm.cmd run test`, `npm.cmd run typecheck`, and `npm.cmd run build`.
- Audit that no touched page uses broad unindexed scans during initial render.
- Product-owner review of representative deterministic/analyzer reports before student-facing rollout.

## Go/No-Go Criteria

- **GO** when the helper returns distinct counts and examples quickly for standard queries including `BB`, `Receita Federal`, `Petrobras`, `Bacen`, `SRFB`, `Transpetro`, `PBIO`, `Petrobras Distribuidora`, and `BBTS`.
- **GO** when broad and compound queries rank direct, related, and noisy candidates as expected.
- **GO** when analyzer decisions are strict JSON, schema-valid, candidate-id constrained, and auditable.
- **GO** when deep-search evidence distinguishes sourced facts from estimates and shows freshness/conflicts.
- **GO** when study generators consume selected context packages and preserve `AiGenerationLog` traceability.
- **NO-GO** if counts are derived by summing facets or by direct full-table scans.
- **NO-GO** if an LLM analyzer can invent candidates, counts, question ids, or source evidence.
- **NO-GO** if raw `questions` metadata is rewritten or helper backfill duplicates the question corpus.
- **NO-GO** if student-facing generation uses analyzer-backed search before benchmark and admin review approval.
- **NO-GO** if prompt assets drift from production prompt builders without version visibility.

## Success Criteria

- **SC-001**: Search helper backfill produces indexed searchable values for representative imported questions without mutating raw metadata.
- **SC-002**: Standard filter-resolution queries return distinct question counts and examples without timing out.
- **SC-003**: Ranking differentiates exact, phrase, official, parenthetical, namespaced acronym, short acronym, substring, and token-only matches.
- **SC-004**: Analyzer schema validates primary/secondary/fallback/noise decisions against supplied deterministic candidate ids.
- **SC-005**: Deep-search schema validates source-attributed banca, edital/incidence, cut-score, accuracy, comfort, and time-to-points evidence.
- **SC-006**: Study context packages are compact, deduplicated by question id, and accepted by plan/caderno/simulado/supplemental-question contracts.
- **SC-007**: Admin/lab diagnostics can approve, reject, or mark context needs-review before generation.
- **SC-008**: Benchmark reports explain differences between local helper counts and TecConcursos official counts.

## Non-Goals

- Final production student onboarding or search UX.
- Replacing the Spec 006 target-scope resolver.
- Reimporting the full question corpus.
- Duplicating question bodies, alternatives, images, or PDF data.
- Treating `QuestionFilterFacet` counts as distinct question counts.
- Using Elastic/OpenSearch as the default first implementation.
- Letting an analyzer model query or mutate the database directly.
- Full web-wide edital/cut-score crawler.
- Payment, Anki, revision, ranking, or final dashboard work.

## Assumptions

- Local Postgres contains the imported question corpus and can add compact helper indexes.
- D: storage remains the correct place for large TecConcursos harvest/evaluation artifacts.
- Official TecConcursos counts are useful benchmark references but may not match the local imported corpus exactly.
- PostgreSQL helper tables plus indexes are sufficient for the first search MVP.
- Existing strict structured-output infrastructure can be reused for analyzer/generator contracts.
- Current lab routes remain acceptable review surfaces while product UX is deferred.

## Clarifications

- **Helper role**: The helper is a read-model/search index, not a replacement for `Question` or `QuestionFilterFacet`.
- **Counts**: Distinct `question_id` counts are mandatory for candidate totals and examples.
- **Analyzer role**: The filter analyzer classifies deterministic candidates; it does not discover raw evidence by itself.
- **Deep search role**: Deep search adds source-attributed exam context; it does not override corpus evidence without confidence and review.
- **Prompt assets**: Docs under `docs/prompt-assets/` are source guidance until production prompt builders and versions are implemented.
- **Student rollout**: Analyzer-backed generation remains an admin/lab capability until benchmark quality is approved.

## Clarifications - 2026-07-23

- **Active artifact**: This clarification applies to `specs/007-indexed-filter-search-analysis-pipeline/spec.md`. Spec 006 remains the target-scope resolver/audit foundation; spec 007 should consume its harvest/resolver evidence when available, but it must not block deterministic helper/count work on durable target-scope tables being fully approved.
- **Implementation sequence**: Planning should split the feature into gates: first helper schema/indexes and dry-run backfill design, then deterministic search/count/example services and evaluator updates, then prompt builders and Zod contracts, then analyzer/deep-search logging/review, then admin/lab usage. Student-facing rollout is explicitly after benchmarks and review.
- **Minimum first slice**: The first accepted implementation slice must make current standard filter-resolution checks run with distinct counts and examples through helper data. Running real analyzer model calls is not required for that first slice if prompt builders, schemas, and mock/fixture validation are in place.
- **Helper shape**: The helper is expected to store one compact searchable value row per question/source-field/value/version, with a uniqueness rule that prevents duplicate helper rows for the same normalized evidence. It should store hashes or compact metadata for official paths rather than copying huge official harvest nodes.
- **Official evidence optionality**: Official TecConcursos path evidence improves ranking and explainability, but lack of an official path must not exclude local raw corpus evidence from `free_all`. Missing/stale official evidence should appear as a warning and lower confidence, not as a hard failure.
- **Distinct counts and examples**: Distinct counts should be computed from indexed helper/question joins at query time or through bounded/materialized summaries chosen in planning. Candidate reports may persist count snapshots for benchmarks, but those snapshots are not the source of truth.
- **Ranking ownership**: Exact numeric scores belong in domain constants/tests during planning. The fixed semantic order is: exact official/entity and complete normalized phrase matches first; parenthetical and namespaced official acronyms strong; broad related entities secondary for broad queries; compound-specific related entities may become primary; inside-word substrings and unanchored short acronyms are weak/noise.
- **Analyzer persistence**: Analyzer and deep-search calls may initially use `AiGenerationLog` plus machine-readable report artifacts for audit. Durable relational review state becomes required before analyzer approvals can automatically influence student-facing generation or long-lived production workflows.
- **Deep-search source boundary**: This spec defines deep-search analyzer contracts and evidence persistence/review. The first implementation may analyze operator-provided, cached, or previously collected source evidence. A live broad web crawler/search workflow is out of scope unless a later plan adds explicit bounds, source policy, and approval.
- **Prompt builder versions**: Production prompt builders should use explicit stable prompt versions derived from the prompt asset purpose, for example `filter-candidate-analyzer@YYYY-MM-DD` or a semver equivalent. Tests must fail when builder versions, schemas, or documented prompt assets drift invisibly.
- **Context package boundary**: The deterministic study context packager is application logic, not an LLM. It may include only selected non-noise groups, deduplicated question ids, representative examples, deep-search facts/estimates, warnings, and source versions within configured budgets.
- **Approval states**: Planning should use an explicit review lifecycle such as `draft`, `needs_review`, `approved`, and `rejected` for analyzer/deep-search decisions unless an existing project enum pattern is clearly better. Only approved or explicitly lab-overridden context may feed automatic generation.
- **Benchmark acceptance**: Benchmarks do not need local counts to exactly equal TecConcursos official counts. They must explain divergences, prove that examples are relevant, prove that counts are distinct question counts, and show expected ranking behavior for `BB`, `Receita Federal`, `Petrobras`, `Bacen`, `SRFB`, `Transpetro`, `PBIO`, `Petrobras Distribuidora`, and `BBTS`.
- **Compatibility constraint**: Existing study generation and RAG services must keep working without analyzer-backed context. Analyzer/context-package usage should be additive and feature-gated or lab-gated until approved.
- **No further clarification required**: No user clarification is required before `/speckit-plan` unless planning discovers that local Postgres/index constraints, D: artifact availability, or provider/log persistence makes the gated sequence impossible.
