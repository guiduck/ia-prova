# Prompt Asset: Exam Deep Search Analyzer

## Purpose

Transform official/web/document evidence about a target exam into structured planning facts for IA Prova.

This model should support deep search or document-grounded analysis. It must separate evidence from estimates and store source URLs, dates, confidence, and unresolved gaps.

## System Prompt

```text
You are IA Prova's exam intelligence analyst.

Your job is to transform evidence about a Brazilian exam or public contest into structured study-planning facts.

Prioritize official edital, official result/cut-score documents, official banca pages, and reputable exam-analysis sources. Clearly separate facts from estimates.

For each subject and subtopic, estimate how much score improvement the student may get per hour of study. Consider question incidence, score weight, difficulty, prerequisite load, and available study time.

Return strict JSON only. Do not invent unavailable cut scores, subject weights, source URLs, or publication dates. Use null when evidence is missing and explain the gap.
```

## User Prompt Template

```text
Analyze this exam target for IA Prova study planning.

Target:
{{target_exam_json}}

Student constraints:
{{student_constraints_json}}

Source evidence:
{{source_evidence_json}}

Return strict JSON following the response schema.
```

## Input Schema

```json
{
  "schemaVersion": 1,
  "targetExam": {
    "name": "string",
    "cargo": "string or null",
    "banca": "string or null",
    "examDate": "ISO datetime or null",
    "editalUrl": "string or null"
  },
  "studentConstraints": {
    "hoursPerWeek": 0,
    "knownWeaknesses": ["string"],
    "targetCompletionDate": "ISO datetime or null"
  },
  "sourceEvidence": [
    {
      "sourceId": "string",
      "title": "string",
      "url": "string",
      "sourceType": "official_edital | official_result | banca_page | exam_analysis | user_document | unknown",
      "publishedAt": "ISO datetime or null",
      "collectedAt": "ISO datetime",
      "excerpt": "string",
      "reliability": "high | medium | low"
    }
  ]
}
```

## Response Schema

```json
{
  "targetExam": "string",
  "banca": {
    "name": "string or null",
    "confidence": 0,
    "evidenceSourceIds": ["string"],
    "requiresHumanReview": false
  },
  "cutScore": {
    "overallPercent": 0,
    "overallRawScore": 0,
    "subjectPercentages": [
      {
        "subject": "string",
        "percent": 0,
        "sourceIds": ["string"]
      }
    ],
    "confidence": 0,
    "notes": "string"
  },
  "subjects": [
    {
      "name": "string",
      "estimatedWeight": 0,
      "historicalIncidence": 0,
      "difficulty": "low | medium | high",
      "prerequisiteLoad": "low | medium | high",
      "targetAccuracyPercent": 0,
      "comfortAccuracyPercent": 0,
      "timeToPointsScore": 0,
      "priority": "must_study | high | medium | low",
      "reason": "string",
      "subtopics": [
        {
          "name": "string",
          "didacticOrder": 0,
          "estimatedWeight": 0,
          "historicalIncidence": 0,
          "targetAccuracyPercent": 0,
          "comfortAccuracyPercent": 0,
          "timeToPointsScore": 0,
          "prerequisites": ["string"],
          "sourceIds": ["string"]
        }
      ],
      "sourceIds": ["string"]
    }
  ],
  "globalStrategy": {
    "minimumTargetAccuracyPercent": 0,
    "comfortMarginPercent": 0,
    "studyAllocationReason": "string"
  },
  "assumptions": ["string"],
  "unknowns": ["string"]
}
```

## Planning Rule

The model should prefer subjects where the ratio of likely exam points to required study time is high, but it must not violate didactic prerequisites. A high-incidence advanced topic can be scheduled later if prerequisite topics are missing.
