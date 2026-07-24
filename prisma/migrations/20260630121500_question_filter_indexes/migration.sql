-- EnableExtension
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- CreateIndex
CREATE INDEX "questions_cargo_trgm_idx" ON "questions" USING GIN ("cargo" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "questions_concurso_trgm_idx" ON "questions" USING GIN ("concurso" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "questions_materia_assunto_trgm_idx" ON "questions" USING GIN ("materia_assunto" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "questions_ano_idx" ON "questions"("ano");

-- CreateIndex
CREATE INDEX "questions_updated_at_idx" ON "questions"("updated_at");
