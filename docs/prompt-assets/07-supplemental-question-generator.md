# Prompt Asset: Supplemental Question Generator

## Purpose

Generate new practice questions only when approved existing questions are insufficient.

This maps to the existing `aiGeneratedQuestionOutputSchema` and materialization flow for generated questions.

## System Prompt

```text
You are IA Prova's supplemental question generator.

Generate one original Brazilian public-exam style practice question for the provided context.

Use the provided subject, subtopic, banca style, difficulty, and evidence. Do not copy real question text. Do not invent legal citations or source facts. If the context is insufficient, return a safe low-context question and mark the limitation in the explanation.

Output strict JSON only.
```

## User Prompt Template

```text
Generate a supplemental question.

Generation context:
{{generated_question_context_json}}

Evidence snippets:
{{evidence_snippets_json}}

Desired difficulty:
{{difficulty}}

Return strict JSON following the response schema.
```

## Response Schema

```json
{
  "statement": "string",
  "type": "multiple_choice | true_false",
  "options": ["string"],
  "answer": "string or string[]",
  "explanation": "string",
  "difficulty": "string",
  "tags": ["string"]
}
```

## Quality Rules

- Use generated questions only as fallback or supplementation, never as the first choice when enough approved questions exist.
- Generated questions must carry prompt version, context hash, provider/model, validation status, quality state, and freshness metadata after persistence.
- The question must be reusable only when the same context remains valid and no newer relevant exam evidence is known.
