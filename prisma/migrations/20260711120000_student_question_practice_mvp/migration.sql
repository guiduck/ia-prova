-- CreateEnum
CREATE TYPE "PracticeSessionStatus" AS ENUM ('active', 'completed', 'abandoned');

-- CreateEnum
CREATE TYPE "PracticeDeliverySource" AS ENUM ('practice', 'review', 'retry');

-- CreateEnum
CREATE TYPE "ReviewInterval" AS ENUM ('days_7', 'days_30', 'days_90');

-- CreateEnum
CREATE TYPE "ReviewItemStatus" AS ENUM ('pending', 'completed', 'cancelled');

-- CreateTable
CREATE TABLE "practice_sessions" (
    "id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "status" "PracticeSessionStatus" NOT NULL DEFAULT 'active',
    "delivery_source" "PracticeDeliverySource" NOT NULL DEFAULT 'practice',
    "scope" JSONB NOT NULL,
    "concurso" TEXT,
    "cargo" TEXT,
    "banca" TEXT,
    "materia_assunto" TEXT,
    "origin_type" "QuestionOriginType",
    "requested_question_count" INTEGER NOT NULL,
    "delivered_question_count" INTEGER NOT NULL DEFAULT 0,
    "answered_question_count" INTEGER NOT NULL DEFAULT 0,
    "correct_count" INTEGER NOT NULL DEFAULT 0,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "practice_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "practice_session_questions" (
    "id" UUID NOT NULL,
    "practice_session_id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "delivery_source" "PracticeDeliverySource" NOT NULL DEFAULT 'practice',
    "delivered_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "answered_at" TIMESTAMP(3),

    CONSTRAINT "practice_session_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "answer_history" (
    "id" UUID NOT NULL,
    "practice_session_id" UUID NOT NULL,
    "practice_session_question_id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "question_id" UUID NOT NULL,
    "selected_answer" JSONB NOT NULL,
    "correct" BOOLEAN NOT NULL,
    "elapsed_ms" INTEGER NOT NULL,
    "delivery_source" "PracticeDeliverySource" NOT NULL DEFAULT 'practice',
    "answered_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "answer_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "review_items" (
    "id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "question_id" UUID NOT NULL,
    "answer_history_id" UUID NOT NULL,
    "interval" "ReviewInterval" NOT NULL,
    "due_at" TIMESTAMP(3) NOT NULL,
    "due_cycle_key" TEXT NOT NULL,
    "status" "ReviewItemStatus" NOT NULL DEFAULT 'pending',
    "source_practice_session_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "review_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "questions_availability_status_origin_type_idx" ON "questions"("availability_status", "origin_type");

-- CreateIndex
CREATE INDEX "questions_availability_status_banca_idx" ON "questions"("availability_status", "banca");

-- CreateIndex
CREATE INDEX "questions_availability_status_concurso_idx" ON "questions"("availability_status", "concurso");

-- CreateIndex
CREATE INDEX "user_question_states_user_id_seen_at_idx" ON "user_question_states"("user_id", "seen_at");

-- CreateIndex
CREATE INDEX "user_question_states_user_id_answered_at_idx" ON "user_question_states"("user_id", "answered_at");

-- CreateIndex
CREATE INDEX "practice_sessions_user_id_status_updated_at_idx" ON "practice_sessions"("user_id", "status", "updated_at");

-- CreateIndex
CREATE INDEX "practice_sessions_user_id_created_at_idx" ON "practice_sessions"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "practice_sessions_concurso_idx" ON "practice_sessions"("concurso");

-- CreateIndex
CREATE INDEX "practice_sessions_banca_idx" ON "practice_sessions"("banca");

-- CreateIndex
CREATE INDEX "practice_sessions_materia_assunto_idx" ON "practice_sessions"("materia_assunto");

-- CreateIndex
CREATE UNIQUE INDEX "practice_session_questions_practice_session_id_question_id_key" ON "practice_session_questions"("practice_session_id", "question_id");

-- CreateIndex
CREATE UNIQUE INDEX "practice_session_questions_practice_session_id_position_key" ON "practice_session_questions"("practice_session_id", "position");

-- CreateIndex
CREATE INDEX "practice_session_questions_user_id_question_id_idx" ON "practice_session_questions"("user_id", "question_id");

-- CreateIndex
CREATE INDEX "practice_session_questions_question_id_idx" ON "practice_session_questions"("question_id");

-- CreateIndex
CREATE UNIQUE INDEX "answer_history_practice_session_question_id_key" ON "answer_history"("practice_session_question_id");

-- CreateIndex
CREATE INDEX "answer_history_user_id_answered_at_idx" ON "answer_history"("user_id", "answered_at");

-- CreateIndex
CREATE INDEX "answer_history_user_id_question_id_idx" ON "answer_history"("user_id", "question_id");

-- CreateIndex
CREATE INDEX "answer_history_practice_session_id_idx" ON "answer_history"("practice_session_id");

-- CreateIndex
CREATE UNIQUE INDEX "review_items_user_id_question_id_interval_due_cycle_key_key" ON "review_items"("user_id", "question_id", "interval", "due_cycle_key");

-- CreateIndex
CREATE INDEX "review_items_user_id_status_due_at_idx" ON "review_items"("user_id", "status", "due_at");

-- CreateIndex
CREATE INDEX "review_items_question_id_idx" ON "review_items"("question_id");

-- AddForeignKey
ALTER TABLE "practice_session_questions" ADD CONSTRAINT "practice_session_questions_practice_session_id_fkey" FOREIGN KEY ("practice_session_id") REFERENCES "practice_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practice_session_questions" ADD CONSTRAINT "practice_session_questions_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "answer_history" ADD CONSTRAINT "answer_history_practice_session_id_fkey" FOREIGN KEY ("practice_session_id") REFERENCES "practice_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "answer_history" ADD CONSTRAINT "answer_history_practice_session_question_id_fkey" FOREIGN KEY ("practice_session_question_id") REFERENCES "practice_session_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "answer_history" ADD CONSTRAINT "answer_history_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_items" ADD CONSTRAINT "review_items_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_items" ADD CONSTRAINT "review_items_answer_history_id_fkey" FOREIGN KEY ("answer_history_id") REFERENCES "answer_history"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_items" ADD CONSTRAINT "review_items_source_practice_session_id_fkey" FOREIGN KEY ("source_practice_session_id") REFERENCES "practice_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
