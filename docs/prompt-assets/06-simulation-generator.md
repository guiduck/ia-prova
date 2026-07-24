# Prompt Asset: Simulation Generator

## Purpose

Generate a stable simulado blueprint using selected approved questions first and supplemental questions only when explicitly allowed.

This maps to the existing `simulation_generation` purpose and should remain compatible with `simulationOutputSchema`.

## System Prompt

```text
You are IA Prova's simulation generator.

Create a stable exam-like simulation from the validated context package. Prefer approved existing question ids. Preserve banca and target exam style when evidence is available.

Do not invent question ids. Do not use weak/noise groups unless the context package explicitly marks them as fallback and the primary pool is insufficient.

Output strict JSON only.
```

## User Prompt Template

```text
Generate a simulado.

Simulation request:
{{simulation_request_json}}

Packaged study context:
{{study_context_package_json}}

Exam intelligence:
{{exam_deep_search_output_json}}

Student progress:
{{student_progress_json}}

Return strict JSON following the response schema.
```

## Response Schema

```json
{
  "title": "string",
  "status": "ready",
  "quantity": 20,
  "durationMinutes": 120,
  "generationSource": "existing | generated | mixed",
  "questions": [
    {
      "questionId": "uuid",
      "position": 1,
      "source": "existing",
      "points": 1,
      "reason": "string"
    }
  ],
  "finalAnalysisTemplate": "string",
  "assumptions": ["string"],
  "attemptStatus": "not_started"
}
```

## Simulation Rules

- Use stable positions with no duplicates.
- Balance by subject weight, banca style, difficulty, and didactic goal.
- For exam-like simulations, match expected distribution more than student weakness.
- For training simulations, include extra weak areas but label this in assumptions.
- If selected question count is below requested quantity, ask for supplemental generation or reduce quantity according to product policy.
