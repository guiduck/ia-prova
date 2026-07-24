-- CreateTable
CREATE TABLE "lead_interests" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "target_concurso" TEXT NOT NULL,
    "notes" TEXT,
    "source_path" TEXT,
    "consent_accepted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lead_interests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "lead_interests_email_idx" ON "lead_interests"("email");

-- CreateIndex
CREATE INDEX "lead_interests_created_at_idx" ON "lead_interests"("created_at");
