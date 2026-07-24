CREATE TYPE "StudyNotebookAttemptStatus" AS ENUM ('active', 'completed', 'abandoned');

ALTER TABLE "study_notebook_attempts"
  ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "study_notebook_attempts"
  ALTER COLUMN "status" TYPE "StudyNotebookAttemptStatus"
  USING "status"::text::"StudyNotebookAttemptStatus";
ALTER TABLE "study_notebook_attempts"
  ALTER COLUMN "status" SET DEFAULT 'active';

ALTER TABLE "user_question_states"
  RENAME COLUMN "session_id" TO "source_attempt_id";

DROP TABLE IF EXISTS "review_items" CASCADE;
DROP TABLE IF EXISTS "answer_history" CASCADE;
DROP TABLE IF EXISTS "practice_session_questions" CASCADE;
DROP TABLE IF EXISTS "practice_sessions" CASCADE;

DROP TYPE IF EXISTS "ReviewItemStatus";
DROP TYPE IF EXISTS "ReviewInterval";
DROP TYPE IF EXISTS "PracticeDeliverySource";
DROP TYPE IF EXISTS "PracticeSessionStatus";