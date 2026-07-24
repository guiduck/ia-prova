-- CreateEnum
CREATE TYPE "StudyArtifactStatus" AS ENUM ('draft', 'generating', 'ready', 'failed', 'archived');

-- CreateEnum
CREATE TYPE "StudyPlanSubjectStatus" AS ENUM ('pending', 'in_progress', 'completed', 'skipped');

-- CreateEnum
CREATE TYPE "SubjectDependencyRelationType" AS ENUM ('prerequisite', 'recommended_before', 'same_track');

-- CreateEnum
CREATE TYPE "SubjectDependencySource" AS ENUM ('curated', 'ai_inferred', 'imported');

-- CreateEnum
CREATE TYPE "StudyGenerationSource" AS ENUM ('existing', 'generated', 'mixed');

-- CreateEnum
CREATE TYPE "SimulationAttemptStatus" AS ENUM ('not_started', 'in_progress', 'completed', 'abandoned');

-- CreateTable
CREATE TABLE "study_plans" (
    "id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "source_prompt" TEXT,
    "target_contests" JSONB NOT NULL,
    "availability" JSONB,
    "deadline" TIMESTAMP(3),
    "status" "StudyArtifactStatus" NOT NULL DEFAULT 'ready',
    "assumptions" JSONB,
    "generation_log_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "archived_at" TIMESTAMP(3),
    CONSTRAINT "study_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "study_plan_subjects" (
    "id" UUID NOT NULL,
    "study_plan_id" UUID NOT NULL,
    "subject_id" UUID,
    "topic_id" UUID,
    "name" TEXT NOT NULL,
    "order_index" INTEGER NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "target_score" INTEGER,
    "reason" TEXT NOT NULL,
    "dependency_notes" TEXT,
    "estimated_minutes" INTEGER,
    "status" "StudyPlanSubjectStatus" NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "completed_at" TIMESTAMP(3),
    CONSTRAINT "study_plan_subjects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "study_plan_schedule_items" (
    "id" UUID NOT NULL,
    "study_plan_id" UUID NOT NULL,
    "study_plan_subject_id" UUID,
    "title" TEXT NOT NULL,
    "scheduled_for" TIMESTAMP(3),
    "weekday" INTEGER,
    "duration_minutes" INTEGER NOT NULL,
    "notes" TEXT,
    "status" "StudyPlanSubjectStatus" NOT NULL DEFAULT 'pending',
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "study_plan_schedule_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subject_dependencies" (
    "id" UUID NOT NULL,
    "source_name" TEXT NOT NULL,
    "target_name" TEXT NOT NULL,
    "relation_type" "SubjectDependencyRelationType" NOT NULL,
    "source" "SubjectDependencySource" NOT NULL DEFAULT 'ai_inferred',
    "confidence" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    "reason" TEXT NOT NULL,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "subject_dependencies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "study_notebooks" (
    "id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "study_plan_id" UUID,
    "study_plan_subject_id" UUID,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "source_prompt" TEXT,
    "scope" JSONB NOT NULL,
    "status" "StudyArtifactStatus" NOT NULL DEFAULT 'ready',
    "generation_source" "StudyGenerationSource" NOT NULL DEFAULT 'mixed',
    "generation_log_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "archived_at" TIMESTAMP(3),
    CONSTRAINT "study_notebooks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "study_notebook_sections" (
    "id" UUID NOT NULL,
    "study_notebook_id" UUID NOT NULL,
    "order_index" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "subject" TEXT,
    "topic" TEXT,
    "objective" TEXT NOT NULL,
    "dependency_reason" TEXT,
    "status" "StudyPlanSubjectStatus" NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "study_notebook_sections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notebook_theory_blocks" (
    "id" UUID NOT NULL,
    "study_notebook_section_id" UUID NOT NULL,
    "content" TEXT NOT NULL,
    "examples" JSONB,
    "prompt_version" TEXT NOT NULL,
    "generation_log_id" UUID,
    "quality_status" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "notebook_theory_blocks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "study_notebook_questions" (
    "id" UUID NOT NULL,
    "study_notebook_section_id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "order_index" INTEGER NOT NULL,
    "source" "StudyGenerationSource" NOT NULL DEFAULT 'existing',
    "reason" TEXT,
    "difficulty" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "study_notebook_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "simulations" (
    "id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "scope" JSONB NOT NULL,
    "quantity" INTEGER NOT NULL,
    "duration_minutes" INTEGER NOT NULL,
    "source_prompt" TEXT,
    "status" "StudyArtifactStatus" NOT NULL DEFAULT 'ready',
    "generation_source" "StudyGenerationSource" NOT NULL DEFAULT 'mixed',
    "generation_log_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "archived_at" TIMESTAMP(3),
    CONSTRAINT "simulations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "simulation_questions" (
    "id" UUID NOT NULL,
    "simulation_id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "source" "StudyGenerationSource" NOT NULL DEFAULT 'existing',
    "points" INTEGER NOT NULL DEFAULT 1,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "simulation_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "simulation_attempts" (
    "id" UUID NOT NULL,
    "simulation_id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "status" "SimulationAttemptStatus" NOT NULL DEFAULT 'not_started',
    "started_at" TIMESTAMP(3),
    "finished_at" TIMESTAMP(3),
    "elapsed_ms" INTEGER,
    "correct_count" INTEGER NOT NULL DEFAULT 0,
    "total_questions" INTEGER NOT NULL,
    "score" DOUBLE PRECISION,
    "final_analysis" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "simulation_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "study_plans_user_id_status_updated_at_idx" ON "study_plans"("user_id", "status", "updated_at");
CREATE INDEX "study_plans_user_id_created_at_idx" ON "study_plans"("user_id", "created_at");
CREATE INDEX "study_plans_generation_log_id_idx" ON "study_plans"("generation_log_id");
CREATE UNIQUE INDEX "study_plan_subjects_study_plan_id_order_index_key" ON "study_plan_subjects"("study_plan_id", "order_index");
CREATE INDEX "study_plan_subjects_study_plan_id_status_idx" ON "study_plan_subjects"("study_plan_id", "status");
CREATE INDEX "study_plan_subjects_subject_id_idx" ON "study_plan_subjects"("subject_id");
CREATE INDEX "study_plan_schedule_items_study_plan_id_scheduled_for_idx" ON "study_plan_schedule_items"("study_plan_id", "scheduled_for");
CREATE INDEX "study_plan_schedule_items_study_plan_subject_id_idx" ON "study_plan_schedule_items"("study_plan_subject_id");
CREATE UNIQUE INDEX "subject_dependencies_source_name_target_name_relation_type_key" ON "subject_dependencies"("source_name", "target_name", "relation_type");
CREATE INDEX "subject_dependencies_target_name_idx" ON "subject_dependencies"("target_name");
CREATE INDEX "study_notebooks_user_id_status_updated_at_idx" ON "study_notebooks"("user_id", "status", "updated_at");
CREATE INDEX "study_notebooks_study_plan_id_idx" ON "study_notebooks"("study_plan_id");
CREATE INDEX "study_notebooks_generation_log_id_idx" ON "study_notebooks"("generation_log_id");
CREATE UNIQUE INDEX "study_notebook_sections_study_notebook_id_order_index_key" ON "study_notebook_sections"("study_notebook_id", "order_index");
CREATE INDEX "study_notebook_sections_study_notebook_id_status_idx" ON "study_notebook_sections"("study_notebook_id", "status");
CREATE UNIQUE INDEX "notebook_theory_blocks_study_notebook_section_id_key" ON "notebook_theory_blocks"("study_notebook_section_id");
CREATE INDEX "notebook_theory_blocks_generation_log_id_idx" ON "notebook_theory_blocks"("generation_log_id");
CREATE UNIQUE INDEX "study_notebook_questions_study_notebook_section_id_question_id_key" ON "study_notebook_questions"("study_notebook_section_id", "question_id");
CREATE UNIQUE INDEX "study_notebook_questions_study_notebook_section_id_order_index_key" ON "study_notebook_questions"("study_notebook_section_id", "order_index");
CREATE INDEX "study_notebook_questions_question_id_idx" ON "study_notebook_questions"("question_id");
CREATE INDEX "simulations_user_id_status_updated_at_idx" ON "simulations"("user_id", "status", "updated_at");
CREATE INDEX "simulations_generation_log_id_idx" ON "simulations"("generation_log_id");
CREATE UNIQUE INDEX "simulation_questions_simulation_id_question_id_key" ON "simulation_questions"("simulation_id", "question_id");
CREATE UNIQUE INDEX "simulation_questions_simulation_id_position_key" ON "simulation_questions"("simulation_id", "position");
CREATE INDEX "simulation_questions_question_id_idx" ON "simulation_questions"("question_id");
CREATE INDEX "simulation_attempts_user_id_status_updated_at_idx" ON "simulation_attempts"("user_id", "status", "updated_at");
CREATE INDEX "simulation_attempts_simulation_id_idx" ON "simulation_attempts"("simulation_id");

-- AddForeignKey
ALTER TABLE "study_plans" ADD CONSTRAINT "study_plans_generation_log_id_fkey" FOREIGN KEY ("generation_log_id") REFERENCES "ai_generation_logs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "study_plan_subjects" ADD CONSTRAINT "study_plan_subjects_study_plan_id_fkey" FOREIGN KEY ("study_plan_id") REFERENCES "study_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "study_plan_subjects" ADD CONSTRAINT "study_plan_subjects_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "study_plan_subjects" ADD CONSTRAINT "study_plan_subjects_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "topics"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "study_plan_schedule_items" ADD CONSTRAINT "study_plan_schedule_items_study_plan_id_fkey" FOREIGN KEY ("study_plan_id") REFERENCES "study_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "study_plan_schedule_items" ADD CONSTRAINT "study_plan_schedule_items_study_plan_subject_id_fkey" FOREIGN KEY ("study_plan_subject_id") REFERENCES "study_plan_subjects"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "study_notebooks" ADD CONSTRAINT "study_notebooks_study_plan_id_fkey" FOREIGN KEY ("study_plan_id") REFERENCES "study_plans"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "study_notebooks" ADD CONSTRAINT "study_notebooks_study_plan_subject_id_fkey" FOREIGN KEY ("study_plan_subject_id") REFERENCES "study_plan_subjects"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "study_notebooks" ADD CONSTRAINT "study_notebooks_generation_log_id_fkey" FOREIGN KEY ("generation_log_id") REFERENCES "ai_generation_logs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "study_notebook_sections" ADD CONSTRAINT "study_notebook_sections_study_notebook_id_fkey" FOREIGN KEY ("study_notebook_id") REFERENCES "study_notebooks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "notebook_theory_blocks" ADD CONSTRAINT "notebook_theory_blocks_study_notebook_section_id_fkey" FOREIGN KEY ("study_notebook_section_id") REFERENCES "study_notebook_sections"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "notebook_theory_blocks" ADD CONSTRAINT "notebook_theory_blocks_generation_log_id_fkey" FOREIGN KEY ("generation_log_id") REFERENCES "ai_generation_logs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "study_notebook_questions" ADD CONSTRAINT "study_notebook_questions_study_notebook_section_id_fkey" FOREIGN KEY ("study_notebook_section_id") REFERENCES "study_notebook_sections"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "study_notebook_questions" ADD CONSTRAINT "study_notebook_questions_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "simulations" ADD CONSTRAINT "simulations_generation_log_id_fkey" FOREIGN KEY ("generation_log_id") REFERENCES "ai_generation_logs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "simulation_questions" ADD CONSTRAINT "simulation_questions_simulation_id_fkey" FOREIGN KEY ("simulation_id") REFERENCES "simulations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "simulation_questions" ADD CONSTRAINT "simulation_questions_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "simulation_attempts" ADD CONSTRAINT "simulation_attempts_simulation_id_fkey" FOREIGN KEY ("simulation_id") REFERENCES "simulations"("id") ON DELETE CASCADE ON UPDATE CASCADE;