CREATE EXTENSION IF NOT EXISTS "pg_trgm";

CREATE TABLE "question_search_values" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "question_id" UUID NOT NULL,
  "source_field" TEXT NOT NULL,
  "raw_value" TEXT NOT NULL,
  "normalized_value" TEXT NOT NULL,
  "normalized_value_hash" TEXT NOT NULL,
  "tokens" TEXT[] NOT NULL,
  "aliases" JSONB,
  "source_priority" INTEGER NOT NULL DEFAULT 0,
  "official_evidence" JSONB,
  "evidence" JSONB,
  "helper_version" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "question_search_values_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "question_search_values"
  ADD CONSTRAINT "question_search_values_question_id_fkey"
  FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE UNIQUE INDEX "question_search_values_question_id_source_field_normalized_va_key"
  ON "question_search_values"("question_id", "source_field", "normalized_value_hash", "helper_version");
CREATE INDEX "question_search_values_question_id_idx" ON "question_search_values"("question_id");
CREATE INDEX "question_search_values_source_field_helper_version_idx" ON "question_search_values"("source_field", "helper_version");
CREATE INDEX "question_search_values_normalized_value_hash_idx" ON "question_search_values"("normalized_value_hash");
CREATE INDEX "question_search_values_helper_version_source_priority_idx" ON "question_search_values"("helper_version", "source_priority");
CREATE INDEX "question_search_values_helper_question_idx" ON "question_search_values"("helper_version", "question_id");
CREATE INDEX "question_search_values_source_hash_helper_idx" ON "question_search_values"("source_field", "normalized_value_hash", "helper_version");
CREATE INDEX "question_search_values_normalized_value_trgm_idx"
  ON "question_search_values" USING GIN ("normalized_value" gin_trgm_ops);
CREATE INDEX "question_search_values_tokens_gin_idx"
  ON "question_search_values" USING GIN ("tokens");
