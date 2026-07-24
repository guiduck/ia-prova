-- CreateEnum
CREATE TYPE "QuestionFacetKind" AS ENUM ('materia', 'cargo', 'ano', 'concurso', 'status');

-- CreateTable
CREATE TABLE "question_filter_facets" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "kind" "QuestionFacetKind" NOT NULL,
    "value" TEXT NOT NULL,
    "question_count" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "question_filter_facets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "question_filter_facets_kind_count_idx" ON "question_filter_facets"("kind", "question_count");

-- CreateIndex
CREATE UNIQUE INDEX "question_filter_facets_kind_value_key" ON "question_filter_facets"("kind", "value");
