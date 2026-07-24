# Next Spec Kit Prompt

## Command

/speckit-specify

## Objective

Specify the next Spec 007 follow-up gate: official numeric count sourcing plus admin review diagnostics for helper-backed filter search.

## Source Request / Context

Use the current implementation slice from `specs/007-indexed-filter-search-analysis-pipeline/tasks.md` and the latest handoff notes. `QuestionSearchValue`, helper backfill, deterministic search, smoke tool, and helper evaluator are implemented and testable. The latest standard helper report is:

`D:\ia-prova-data\tecconcursos\filter-harvest\helper-filter-search-evaluations\helper-filter-search-2026-07-24T03-35-03-543Z\summary.md`

## Project Context

- `QuestionSearchValue` is the compact indexed helper read model.
- Raw `Question` metadata remains immutable evidence.
- `QuestionFilterFacet.count` is diagnostic only; benchmark/product counts must be distinct `question_id` counts from helper rows.
- The helper evaluator now loads TecConcursos official path snapshots and explains when official numeric counts are unavailable.
- Current TecConcursos official path snapshots contain paths but no per-filter question-count fields.
- Local helper coverage is currently a 10k-question sample; counts are not whole-corpus product counts yet.
- Real analyzer provider calls remain lab-gated and must not feed student-facing generation before benchmark/admin approval.
- Large TecConcursos and benchmark artifacts stay under D: or configured local paths, not git.

## Requirements

- Define how to obtain, harvest, import, or explicitly defer official TecConcursos per-filter question counts for `Orgao e cargo` and `Banca`.
- Preserve the existing helper evaluator and extend it only additively if numeric official counts become available.
- Specify admin-only diagnostics/API for searching helper candidates, inspecting official path evidence, local distinct counts, examples, warnings, and divergence explanations without broad scans.
- Include pagination, stable ordering, admin auth, and bounded examples for any API/UI surface.
- Define operator review states or a lightweight review workflow for approving/rejecting helper/analyzer context before generation.
- Keep study/RAG generation backward compatible when analyzer/helper-approved context is absent.

## Artifact Considerations

- Reuse `src/search/*`, `src/domain/filter-search.ts`, `tools/evaluate-filter-search-helper.ts`, and the current report JSON/Markdown shape.
- If official numeric counts require new harvest artifacts, keep them under D: storage and document refresh/staleness behavior.
- Add tests for report shape/API shape and browser-smoke requirements for admin diagnostics.
- Do not commit large official snapshots or benchmark outputs.

## Risks / Assumptions

- TecConcursos may not expose stable per-filter count data in the current harvested tree; the spec must allow an explicit unavailable/deferred state.
- Helper indexes may need tuning after larger backfills.
- Current 10k helper sample is useful for relevance smoke, not final count quality.
- Product-owner review remains required before student-facing rollout.

## Expected Output

A Spec Kit feature spec ready for `/speckit-plan`, focused on official numeric count sourcing and admin review diagnostics, with clear non-goals around production student UX and automatic analyzer approval.
