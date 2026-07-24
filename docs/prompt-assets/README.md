# IA Prova Prompt Assets

These prompt assets define the model contracts for the next IA Prova study-generation pipeline. They are documentation-first artifacts for the next Spec Kit slice; production code should later copy these contracts into validated Zod/JSON schemas and versioned prompt builders.

## Pipeline

1. `01-filter-candidate-analyzer.md`
   Receives deterministic filter/facet candidates and decides which groups should feed search, RAG, study planning, cadernos, and simulations.

2. `02-exam-deep-search-analyzer.md`
   Receives official/web/document evidence about an exam and returns banca, syllabus, incidence, cut-score, accuracy targets, and time-to-points estimates.

3. `03-study-context-packager.md`
   Describes deterministic application logic that converts analyzer outputs into a compact context package for generators.

4. `04-study-plan-generator.md`
   Generates a didactic study plan from selected context, student availability, exam evidence, dependencies, and target accuracy.

5. `05-study-notebook-generator.md`
   Generates a caderno with theory-first sections, subtopic order, practice blocks, and context-quality warnings.

6. `06-simulation-generator.md`
   Generates a stable simulado blueprint and question selection from approved context.

7. `07-supplemental-question-generator.md`
   Generates supplemental questions only when real approved questions are insufficient.

## Common Envelope

All model calls should receive a compact envelope with:

```json
{
  "schemaVersion": 1,
  "promptVersion": "string",
  "requestId": "string",
  "locale": "pt-BR",
  "generatedAt": "ISO datetime",
  "userIntent": {
    "freeText": "string",
    "mode": "free_search | study_plan | study_notebook | simulation | admin_audit",
    "targetContest": "string or null",
    "targetBanca": "string or null",
    "targetCargo": "string or null",
    "targetSubject": "string or null"
  },
  "constraints": {
    "maxQuestionGroups": 0,
    "maxQuestionsForGenerator": 0,
    "mustUseExistingQuestionsFirst": true,
    "allowSupplementalGeneration": false
  },
  "provenance": {
    "officialFilterState": "local path or version",
    "facetResolverVersion": "string",
    "corpusSnapshotHash": "string",
    "retrievalId": "uuid or null"
  }
}
```

## Non-Negotiables

- Output strict JSON only when used by code.
- Never invent counts, question ids, official filter paths, source URLs, or cut scores.
- Preserve raw evidence and separate facts from estimates.
- Treat current `question_filter_facets` counts as upper bounds until a distinct-question helper table exists.
- Use `question_id` deduplication before claiming totals.
- Weak partial matches may appear as lower-priority context, but should not feed generators unless primary evidence is insufficient.
- Imported TecConcursos metadata remains immutable; normalized mappings are additive and rebuildable.
