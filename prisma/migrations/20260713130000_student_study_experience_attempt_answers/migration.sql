ALTER TYPE "PracticeDeliverySource" ADD VALUE IF NOT EXISTS 'notebook';
ALTER TYPE "PracticeDeliverySource" ADD VALUE IF NOT EXISTS 'simulation';

CREATE TABLE IF NOT EXISTS "simulation_attempt_answers" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "simulation_attempt_id" UUID NOT NULL,
  "simulation_question_id" UUID NOT NULL,
  "question_id" UUID NOT NULL,
  "user_id" TEXT NOT NULL,
  "selected_answer" JSONB NOT NULL,
  "correct" BOOLEAN NOT NULL,
  "elapsed_ms" INTEGER NOT NULL DEFAULT 0,
  "answered_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "simulation_attempt_answers_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "simulation_attempt_answers_simulation_attempt_id_simulation_question_id_key"
  ON "simulation_attempt_answers"("simulation_attempt_id", "simulation_question_id");
CREATE INDEX IF NOT EXISTS "simulation_attempt_answers_user_id_answered_at_idx"
  ON "simulation_attempt_answers"("user_id", "answered_at");
CREATE INDEX IF NOT EXISTS "simulation_attempt_answers_question_id_idx"
  ON "simulation_attempt_answers"("question_id");

ALTER TABLE "simulation_attempt_answers"
  ADD CONSTRAINT "simulation_attempt_answers_simulation_attempt_id_fkey"
  FOREIGN KEY ("simulation_attempt_id") REFERENCES "simulation_attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "simulation_attempt_answers"
  ADD CONSTRAINT "simulation_attempt_answers_simulation_question_id_fkey"
  FOREIGN KEY ("simulation_question_id") REFERENCES "simulation_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "simulation_attempt_answers"
  ADD CONSTRAINT "simulation_attempt_answers_question_id_fkey"
  FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;