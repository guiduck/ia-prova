-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- EnableExtension
CREATE EXTENSION IF NOT EXISTS vector;

-- CreateEnum
CREATE TYPE "QuestionOriginType" AS ENUM ('imported', 'ai_generated', 'human_authored', 'curated');

-- CreateEnum
CREATE TYPE "QuestionAvailabilityStatus" AS ENUM ('draft', 'needs_review', 'approved', 'blocked', 'retired', 'deleted');

-- CreateEnum
CREATE TYPE "ImportJobStatus" AS ENUM ('pending', 'running', 'completed', 'failed', 'paused', 'cancelled');

-- CreateEnum
CREATE TYPE "SourceType" AS ENUM ('official_public', 'licensed_partner', 'user_export', 'authored', 'ai_generated');

-- CreateEnum
CREATE TYPE "LicenseStatus" AS ENUM ('permitted', 'pending_review', 'blocked');

-- CreateEnum
CREATE TYPE "AssetStorageKind" AS ENUM ('postgres_bytea', 'filesystem', 'object_storage');

-- CreateEnum
CREATE TYPE "AssetAssociationStatus" AS ENUM ('confirmed', 'candidate', 'rejected');

-- CreateEnum
CREATE TYPE "RagUseCase" AS ENUM ('lab_search', 'explanation', 'generate_question', 'study_plan', 'classification');

-- CreateEnum
CREATE TYPE "AiGenerationStatus" AS ENUM ('pending', 'succeeded', 'failed', 'validation_failed');

-- CreateEnum
CREATE TYPE "GeneratedQuestionQualityState" AS ENUM ('evaluating', 'promoted', 'retired', 'blocked');

-- CreateEnum
CREATE TYPE "QuestionFeedbackVote" AS ENUM ('positive', 'negative');

-- CreateTable
CREATE TABLE "exam_scopes" (
    "id" UUID NOT NULL,
    "concurso" TEXT,
    "cargo" TEXT,
    "banca" TEXT,
    "edital_ano" INTEGER,
    "source_text" TEXT,
    "metadata" JSONB,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exam_scopes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subjects" (
    "id" UUID NOT NULL,
    "exam_scope_id" UUID,
    "name" TEXT NOT NULL,
    "source_text" TEXT,
    "order_index" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subjects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "topics" (
    "id" UUID NOT NULL,
    "subject_id" UUID,
    "parent_topic_id" UUID,
    "name" TEXT NOT NULL,
    "source_text" TEXT,
    "order_index" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "topics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_target_scopes" (
    "id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "exam_scope_id" UUID NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_target_scopes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "questions" (
    "id" UUID NOT NULL,
    "origin_type" "QuestionOriginType" NOT NULL,
    "availability_status" "QuestionAvailabilityStatus" NOT NULL DEFAULT 'draft',
    "type" TEXT,
    "statement" TEXT NOT NULL,
    "options" JSONB,
    "answer" JSONB,
    "explanation_status" TEXT,
    "banca" TEXT,
    "orgao" TEXT,
    "cargo" TEXT,
    "concurso" TEXT,
    "area_especialidade" TEXT,
    "ano" INTEGER,
    "materia_assunto" TEXT,
    "source_name" TEXT,
    "source_url" TEXT,
    "source_question_id" TEXT,
    "source_file_path" TEXT,
    "source_file_name" TEXT,
    "page_number" INTEGER,
    "local_number" INTEGER,
    "source_number" INTEGER,
    "normalized_hash" TEXT NOT NULL,
    "source_identity_hash" TEXT,
    "parse_warnings" JSONB,
    "raw_payload" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "question_import_jobs" (
    "id" UUID NOT NULL,
    "status" "ImportJobStatus" NOT NULL DEFAULT 'pending',
    "source_name" TEXT NOT NULL,
    "source_url" TEXT,
    "source_type" "SourceType" NOT NULL,
    "license_status" "LicenseStatus" NOT NULL,
    "input_path" TEXT,
    "operator_user_id" TEXT,
    "notes" TEXT,
    "progress_cursor" JSONB,
    "total_files" INTEGER NOT NULL DEFAULT 0,
    "processed_files" INTEGER NOT NULL DEFAULT 0,
    "inserted_count" INTEGER NOT NULL DEFAULT 0,
    "updated_count" INTEGER NOT NULL DEFAULT 0,
    "duplicate_count" INTEGER NOT NULL DEFAULT 0,
    "review_count" INTEGER NOT NULL DEFAULT 0,
    "rejected_count" INTEGER NOT NULL DEFAULT 0,
    "image_count" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "question_import_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "question_import_files" (
    "id" UUID NOT NULL,
    "import_job_id" UUID NOT NULL,
    "file_path" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "file_hash" TEXT NOT NULL,
    "source_name" TEXT,
    "source_url" TEXT,
    "source_type" "SourceType",
    "license_status" "LicenseStatus",
    "stats" JSONB,
    "warning_count" INTEGER NOT NULL DEFAULT 0,
    "inserted_count" INTEGER NOT NULL DEFAULT 0,
    "updated_count" INTEGER NOT NULL DEFAULT 0,
    "duplicate_count" INTEGER NOT NULL DEFAULT 0,
    "review_count" INTEGER NOT NULL DEFAULT 0,
    "rejected_count" INTEGER NOT NULL DEFAULT 0,
    "image_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "question_import_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "question_import_file_questions" (
    "id" UUID NOT NULL,
    "import_file_id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "local_number" INTEGER,
    "source_number" INTEGER,
    "page_number" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "question_import_file_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "question_assets" (
    "id" UUID NOT NULL,
    "storage_kind" "AssetStorageKind" NOT NULL DEFAULT 'postgres_bytea',
    "data" BYTEA,
    "external_url" TEXT,
    "filesystem_path" TEXT,
    "mime_type" TEXT NOT NULL,
    "byte_size" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "source_file_path" TEXT,
    "source_sidecar_path" TEXT,
    "page_number" INTEGER,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "question_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "question_asset_associations" (
    "id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "asset_id" UUID NOT NULL,
    "status" "AssetAssociationStatus" NOT NULL DEFAULT 'candidate',
    "page_number" INTEGER,
    "evidence" JSONB,
    "reviewed_by" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "question_asset_associations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "question_embeddings" (
    "id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "dimensions" INTEGER NOT NULL,
    "text_recipe_version" TEXT NOT NULL,
    "text_hash" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "vector" vector NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "question_embeddings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "corpus_snapshots" (
    "id" UUID NOT NULL,
    "scope_type" TEXT NOT NULL,
    "exam_scope_id" UUID,
    "subject_id" UUID,
    "topic_id" UUID,
    "filter_hash" TEXT NOT NULL,
    "approved_question_count" INTEGER NOT NULL,
    "latest_approved_at" TIMESTAMP(3),
    "aggregate_hash" TEXT NOT NULL,
    "embedding_provider" TEXT NOT NULL,
    "embedding_model" TEXT NOT NULL,
    "embedding_dimensions" INTEGER NOT NULL,
    "text_recipe_version" TEXT NOT NULL,
    "source_license_hash" TEXT NOT NULL,
    "signature_hash" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "corpus_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rag_retrievals" (
    "id" UUID NOT NULL,
    "use_case" "RagUseCase" NOT NULL,
    "normalized_query" TEXT,
    "query_hash" TEXT NOT NULL,
    "scope_hash" TEXT NOT NULL,
    "filter_hash" TEXT NOT NULL,
    "requested_quantity" INTEGER,
    "corpus_snapshot_id" UUID NOT NULL,
    "corpus_signature" TEXT NOT NULL,
    "selected_question_ids" TEXT[],
    "retrieval_settings" JSONB,
    "embedding_provider" TEXT NOT NULL,
    "embedding_model" TEXT NOT NULL,
    "exam_scope_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rag_retrievals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_generation_logs" (
    "id" UUID NOT NULL,
    "purpose" TEXT NOT NULL,
    "status" "AiGenerationStatus" NOT NULL DEFAULT 'pending',
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "prompt_version" TEXT NOT NULL,
    "request_summary" JSONB,
    "raw_response" JSONB,
    "validated_output" JSONB,
    "cost_cents" INTEGER,
    "latency_ms" INTEGER,
    "error" TEXT,
    "rag_retrieval_id" UUID,
    "user_id" TEXT,
    "job_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_generation_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "question_explanations" (
    "id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "explanation_type" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "provider" TEXT,
    "model" TEXT,
    "prompt_version" TEXT,
    "quality_status" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "question_explanations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "generated_question_metadata" (
    "id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "source_user_id" TEXT,
    "source_job_id" TEXT,
    "prompt_version" TEXT NOT NULL,
    "prompt_hash" TEXT NOT NULL,
    "context_hash" TEXT NOT NULL,
    "rag_retrieval_id" UUID,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "validation_status" TEXT NOT NULL,
    "similarity_status" TEXT,
    "quality_state" "GeneratedQuestionQualityState" NOT NULL DEFAULT 'evaluating',
    "positive_votes" INTEGER NOT NULL DEFAULT 0,
    "negative_votes" INTEGER NOT NULL DEFAULT 0,
    "last_evaluated_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "generated_question_metadata_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "generated_question_feedback" (
    "id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "exposure_id" TEXT,
    "vote" "QuestionFeedbackVote" NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "generated_question_feedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_question_states" (
    "id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "question_id" UUID NOT NULL,
    "seen_at" TIMESTAMP(3),
    "answered_at" TIMESTAMP(3),
    "correct" BOOLEAN,
    "delivery_source" TEXT,
    "session_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_question_states_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "exam_scopes_banca_idx" ON "exam_scopes"("banca");

-- CreateIndex
CREATE INDEX "exam_scopes_concurso_idx" ON "exam_scopes"("concurso");

-- CreateIndex
CREATE INDEX "subjects_exam_scope_id_idx" ON "subjects"("exam_scope_id");

-- CreateIndex
CREATE INDEX "subjects_name_idx" ON "subjects"("name");

-- CreateIndex
CREATE INDEX "topics_subject_id_idx" ON "topics"("subject_id");

-- CreateIndex
CREATE INDEX "topics_parent_topic_id_idx" ON "topics"("parent_topic_id");

-- CreateIndex
CREATE INDEX "topics_name_idx" ON "topics"("name");

-- CreateIndex
CREATE INDEX "user_target_scopes_user_id_idx" ON "user_target_scopes"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_target_scopes_user_id_exam_scope_id_key" ON "user_target_scopes"("user_id", "exam_scope_id");

-- CreateIndex
CREATE INDEX "questions_availability_status_idx" ON "questions"("availability_status");

-- CreateIndex
CREATE INDEX "questions_origin_type_idx" ON "questions"("origin_type");

-- CreateIndex
CREATE INDEX "questions_normalized_hash_idx" ON "questions"("normalized_hash");

-- CreateIndex
CREATE INDEX "questions_source_identity_hash_idx" ON "questions"("source_identity_hash");

-- CreateIndex
CREATE INDEX "questions_banca_ano_idx" ON "questions"("banca", "ano");

-- CreateIndex
CREATE UNIQUE INDEX "questions_source_name_source_question_id_key" ON "questions"("source_name", "source_question_id");

-- CreateIndex
CREATE INDEX "question_import_jobs_status_idx" ON "question_import_jobs"("status");

-- CreateIndex
CREATE INDEX "question_import_files_import_job_id_idx" ON "question_import_files"("import_job_id");

-- CreateIndex
CREATE UNIQUE INDEX "question_import_files_file_hash_key" ON "question_import_files"("file_hash");

-- CreateIndex
CREATE INDEX "question_import_file_questions_question_id_idx" ON "question_import_file_questions"("question_id");

-- CreateIndex
CREATE UNIQUE INDEX "question_import_file_questions_import_file_id_question_id_key" ON "question_import_file_questions"("import_file_id", "question_id");

-- CreateIndex
CREATE INDEX "question_assets_storage_kind_idx" ON "question_assets"("storage_kind");

-- CreateIndex
CREATE UNIQUE INDEX "question_assets_sha256_key" ON "question_assets"("sha256");

-- CreateIndex
CREATE INDEX "question_asset_associations_asset_id_idx" ON "question_asset_associations"("asset_id");

-- CreateIndex
CREATE INDEX "question_asset_associations_status_idx" ON "question_asset_associations"("status");

-- CreateIndex
CREATE UNIQUE INDEX "question_asset_associations_question_id_asset_id_key" ON "question_asset_associations"("question_id", "asset_id");

-- CreateIndex
CREATE INDEX "question_embeddings_question_id_idx" ON "question_embeddings"("question_id");

-- CreateIndex
CREATE UNIQUE INDEX "question_embeddings_question_id_provider_model_text_recipe__key" ON "question_embeddings"("question_id", "provider", "model", "text_recipe_version", "text_hash");

-- CreateIndex
CREATE INDEX "corpus_snapshots_signature_hash_idx" ON "corpus_snapshots"("signature_hash");

-- CreateIndex
CREATE UNIQUE INDEX "corpus_snapshots_scope_type_filter_hash_embedding_provider__key" ON "corpus_snapshots"("scope_type", "filter_hash", "embedding_provider", "embedding_model", "text_recipe_version", "source_license_hash");

-- CreateIndex
CREATE INDEX "rag_retrievals_use_case_query_hash_scope_hash_filter_hash_idx" ON "rag_retrievals"("use_case", "query_hash", "scope_hash", "filter_hash");

-- CreateIndex
CREATE INDEX "rag_retrievals_corpus_signature_idx" ON "rag_retrievals"("corpus_signature");

-- CreateIndex
CREATE INDEX "ai_generation_logs_purpose_status_idx" ON "ai_generation_logs"("purpose", "status");

-- CreateIndex
CREATE INDEX "ai_generation_logs_rag_retrieval_id_idx" ON "ai_generation_logs"("rag_retrieval_id");

-- CreateIndex
CREATE INDEX "question_explanations_question_id_idx" ON "question_explanations"("question_id");

-- CreateIndex
CREATE UNIQUE INDEX "generated_question_metadata_question_id_key" ON "generated_question_metadata"("question_id");

-- CreateIndex
CREATE INDEX "generated_question_metadata_quality_state_idx" ON "generated_question_metadata"("quality_state");

-- CreateIndex
CREATE INDEX "generated_question_metadata_rag_retrieval_id_idx" ON "generated_question_metadata"("rag_retrieval_id");

-- CreateIndex
CREATE INDEX "generated_question_feedback_user_id_idx" ON "generated_question_feedback"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "generated_question_feedback_question_id_user_id_exposure_id_key" ON "generated_question_feedback"("question_id", "user_id", "exposure_id");

-- CreateIndex
CREATE INDEX "user_question_states_question_id_idx" ON "user_question_states"("question_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_question_states_user_id_question_id_key" ON "user_question_states"("user_id", "question_id");

-- AddForeignKey
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_exam_scope_id_fkey" FOREIGN KEY ("exam_scope_id") REFERENCES "exam_scopes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "topics" ADD CONSTRAINT "topics_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "topics" ADD CONSTRAINT "topics_parent_topic_id_fkey" FOREIGN KEY ("parent_topic_id") REFERENCES "topics"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_target_scopes" ADD CONSTRAINT "user_target_scopes_exam_scope_id_fkey" FOREIGN KEY ("exam_scope_id") REFERENCES "exam_scopes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_import_files" ADD CONSTRAINT "question_import_files_import_job_id_fkey" FOREIGN KEY ("import_job_id") REFERENCES "question_import_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_import_file_questions" ADD CONSTRAINT "question_import_file_questions_import_file_id_fkey" FOREIGN KEY ("import_file_id") REFERENCES "question_import_files"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_import_file_questions" ADD CONSTRAINT "question_import_file_questions_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_asset_associations" ADD CONSTRAINT "question_asset_associations_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_asset_associations" ADD CONSTRAINT "question_asset_associations_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "question_assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_embeddings" ADD CONSTRAINT "question_embeddings_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "corpus_snapshots" ADD CONSTRAINT "corpus_snapshots_exam_scope_id_fkey" FOREIGN KEY ("exam_scope_id") REFERENCES "exam_scopes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rag_retrievals" ADD CONSTRAINT "rag_retrievals_corpus_snapshot_id_fkey" FOREIGN KEY ("corpus_snapshot_id") REFERENCES "corpus_snapshots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rag_retrievals" ADD CONSTRAINT "rag_retrievals_exam_scope_id_fkey" FOREIGN KEY ("exam_scope_id") REFERENCES "exam_scopes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_generation_logs" ADD CONSTRAINT "ai_generation_logs_rag_retrieval_id_fkey" FOREIGN KEY ("rag_retrieval_id") REFERENCES "rag_retrievals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_explanations" ADD CONSTRAINT "question_explanations_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generated_question_metadata" ADD CONSTRAINT "generated_question_metadata_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generated_question_metadata" ADD CONSTRAINT "generated_question_metadata_rag_retrieval_id_fkey" FOREIGN KEY ("rag_retrieval_id") REFERENCES "rag_retrievals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generated_question_feedback" ADD CONSTRAINT "generated_question_feedback_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_question_states" ADD CONSTRAINT "user_question_states_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

