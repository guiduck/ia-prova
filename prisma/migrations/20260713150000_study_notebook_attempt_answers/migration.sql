CREATE TABLE IF NOT EXISTS "study_notebook_attempts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "study_notebook_id" UUID NOT NULL,
  "user_id" TEXT NOT NULL,
  "status" "PracticeSessionStatus" NOT NULL DEFAULT 'active',
  "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completed_at" TIMESTAMP(3),
  "elapsed_ms" INTEGER NOT NULL DEFAULT 0,
  "total_questions" INTEGER NOT NULL DEFAULT 0,
  "answered_count" INTEGER NOT NULL DEFAULT 0,
  "correct_count" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "study_notebook_attempts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "study_notebook_answers" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "study_notebook_attempt_id" UUID NOT NULL,
  "study_notebook_question_id" UUID NOT NULL,
  "question_id" UUID NOT NULL,
  "user_id" TEXT NOT NULL,
  "selected_answer" JSONB NOT NULL,
  "correct" BOOLEAN NOT NULL,
  "elapsed_ms" INTEGER NOT NULL DEFAULT 0,
  "answered_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "study_notebook_answers_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "study_notebook_attempts_user_id_status_updated_at_idx"
  ON "study_notebook_attempts"("user_id", "status", "updated_at");
CREATE INDEX IF NOT EXISTS "study_notebook_attempts_study_notebook_id_idx"
  ON "study_notebook_attempts"("study_notebook_id");
CREATE UNIQUE INDEX IF NOT EXISTS "study_notebook_answers_study_notebook_attempt_id_study_notebook_question_id_key"
  ON "study_notebook_answers"("study_notebook_attempt_id", "study_notebook_question_id");
CREATE INDEX IF NOT EXISTS "study_notebook_answers_user_id_answered_at_idx"
  ON "study_notebook_answers"("user_id", "answered_at");
CREATE INDEX IF NOT EXISTS "study_notebook_answers_question_id_idx"
  ON "study_notebook_answers"("question_id");

ALTER TABLE "study_notebook_attempts"
  ADD CONSTRAINT "study_notebook_attempts_study_notebook_id_fkey"
  FOREIGN KEY ("study_notebook_id") REFERENCES "study_notebooks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "study_notebook_answers"
  ADD CONSTRAINT "study_notebook_answers_study_notebook_attempt_id_fkey"
  FOREIGN KEY ("study_notebook_attempt_id") REFERENCES "study_notebook_attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "study_notebook_answers"
  ADD CONSTRAINT "study_notebook_answers_study_notebook_question_id_fkey"
  FOREIGN KEY ("study_notebook_question_id") REFERENCES "study_notebook_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "study_notebook_answers"
  ADD CONSTRAINT "study_notebook_answers_question_id_fkey"
  FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;