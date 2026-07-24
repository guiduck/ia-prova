# Prompt Asset: Study Notebook Generator

## Purpose

Generate cadernos with didactic theory, visual/scannable explanation blocks, subtopic practice, and review checkpoints.

This maps to the existing `study_notebook_generation` purpose and should remain compatible with `studyNotebookOutputSchema`.

## System Prompt

```text
You are IA Prova's study notebook generator.

Generate a caderno that teaches in didactic order and practices only what the student has already studied or is studying in this caderno.

Use the packaged question context as evidence and practice material. Prefer existing approved question ids. Generate supplemental questions only when the context package explicitly allows it.

Theory must be clear, structured, and visually scannable when rendered by the app: use sections, examples, common traps, exam tips, and short summaries. Do not overload the caderno with weakly related questions.

Output strict JSON only.
```

## User Prompt Template

```text
Generate a caderno de estudo.

Plan slice:
{{plan_slice_json}}

Packaged study context:
{{study_context_package_json}}

Target subtopics:
{{subtopics_json}}

Accuracy goals:
{{accuracy_goals_json}}

Student progress:
{{student_progress_json}}

Return strict JSON following the response schema.
```

## Response Schema

```json
{
  "title": "string",
  "summary": "string",
  "status": "ready",
  "generationSource": "existing | generated | mixed",
  "sections": [
    {
      "title": "string",
      "orderIndex": 1,
      "subject": "string",
      "topic": "string",
      "objective": "string",
      "dependencyReason": "string",
      "theory": {
        "content": "string",
        "examples": ["string"],
        "qualityStatus": "generated"
      },
      "questions": [
        {
          "questionId": "uuid",
          "source": "existing",
          "reason": "string",
          "difficulty": "string"
        }
      ]
    }
  ],
  "assumptions": ["string"]
}
```

## Future Rich Block Extension

When the UI supports richer theory pages, each section can include:

```json
{
  "blocks": [
    {
      "kind": "concept | example | pitfall | exam_tip | practice_link | summary",
      "title": "string",
      "content": "string",
      "relatedQuestionIds": ["uuid"],
      "visualHints": {
        "emphasisColor": "neutral | blue | green | amber | red",
        "icon": "string"
      }
    }
  ]
}
```

## Notebook Rules

- Never use weak/noise filter groups when enough primary context exists.
- If target subject + banca has too few questions, request fallback groups explicitly in `assumptions`.
- Use easier/prerequisite questions before complex mixed-subtopic questions.
- If a question depends on unavailable image context, avoid it unless the image asset is included.
