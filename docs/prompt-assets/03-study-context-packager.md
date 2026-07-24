# Prompt Asset: Study Context Packager

## Purpose

This is deterministic application logic, not an LLM call.

The packager takes selected filter groups, distinct question ids, sample evidence, exam intelligence, and student constraints, then builds the compact context package sent to generation models.

## Inputs

```json
{
  "schemaVersion": 1,
  "filterAnalyzerOutput": {},
  "examDeepSearchOutput": {},
  "studentProfile": {
    "userId": "string",
    "availableWeekdays": [1, 2, 3],
    "hoursPerDay": 0,
    "knownWeaknesses": ["string"],
    "completedSubjects": ["string"],
    "completedSubtopics": ["string"]
  },
  "questionPools": [
    {
      "poolId": "string",
      "groupId": "string",
      "priority": "primary | secondary | fallback",
      "distinctQuestionCount": 0,
      "questionIds": ["uuid"],
      "representativeQuestions": [
        {
          "questionId": "uuid",
          "banca": "string",
          "concurso": "string",
          "cargo": "string",
          "materiaAssunto": "string",
          "statementPreview": "string",
          "difficulty": "string or null",
          "updatedAt": "ISO datetime"
        }
      ]
    }
  ],
  "budgets": {
    "maxQuestionIds": 0,
    "maxRepresentativeQuestions": 0,
    "maxTheoryEvidenceItems": 0
  }
}
```

## Output Shape

```json
{
  "schemaVersion": 1,
  "contextHash": "string",
  "retrievalId": "uuid or null",
  "target": {
    "contest": "string or null",
    "cargo": "string or null",
    "banca": "string or null",
    "subject": "string or null",
    "subtopic": "string or null"
  },
  "selectedQuestionGroups": [
    {
      "groupId": "string",
      "label": "string",
      "priority": "primary | secondary | fallback",
      "distinctQuestionCount": 0,
      "usedQuestionIds": ["uuid"],
      "selectionReason": "string",
      "excludedWeakGroups": ["string"]
    }
  ],
  "examPlanningFacts": {},
  "accuracyTargets": [
    {
      "subject": "string",
      "targetAccuracyPercent": 0,
      "comfortAccuracyPercent": 0,
      "cutScoreBasis": "string"
    }
  ],
  "studentConstraints": {},
  "warnings": ["string"]
}
```

## Selection Rules

- Deduplicate by `question_id` before totals.
- If primary candidate count is within budget, include all primary questions.
- If primary candidate count exceeds budget, sample by ranking, banca, subject/subtopic alignment, recency, and diversity.
- Secondary groups may enter when they improve useful coverage.
- Fallback groups enter only when primary/secondary context is insufficient.
- Noise groups do not feed generators.
- Existing imported/curated questions are preferred over generated questions.
- Supplemental generation is allowed only after approved real questions are insufficient.
