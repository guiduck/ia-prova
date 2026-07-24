INSERT INTO "question_filter_facets" (
  "id",
  "kind",
  "value",
  "question_count",
  "created_at",
  "updated_at"
)
SELECT
  gen_random_uuid(),
  'banca'::"QuestionFacetKind",
  BTRIM("banca"),
  COUNT(*)::int,
  NOW(),
  NOW()
FROM "questions"
WHERE "banca" IS NOT NULL
  AND BTRIM("banca") <> ''
GROUP BY BTRIM("banca")
ON CONFLICT ("kind", "value")
DO UPDATE SET
  "question_count" = EXCLUDED."question_count",
  "updated_at" = NOW();
