import type { PrismaClient } from "@prisma/client";
import { QUESTION_SEARCH_HELPER_VERSION } from "@/domain/filter-search";
import { prisma as defaultPrisma } from "@/lib/prisma";
import { log } from "@/lib/logger";
import { extractQuestionSearchValueDrafts, type QuestionSearchSource } from "@/search/question-search-values";

export type QuestionSearchBackfillOptions = {
  prisma?: PrismaClient;
  dryRun?: boolean;
  limit?: number;
  offset?: number;
  cursor?: string;
  resume?: boolean;
  helperVersion?: string;
  progressEvery?: number;
};

export type QuestionSearchBackfillResult = {
  dryRun: boolean;
  helperVersion: string;
  scannedQuestions: number;
  plannedRows: number;
  createdRows: number;
  updatedRows: number;
  skippedRows: number;
  lastQuestionId: string | null;
};

const questionSelect = {
  id: true,
  banca: true,
  orgao: true,
  cargo: true,
  concurso: true,
  areaEspecialidade: true,
  materiaAssunto: true,
  rawPayload: true
} as const;

export async function runQuestionSearchValuesBackfill(options: QuestionSearchBackfillOptions = {}): Promise<QuestionSearchBackfillResult> {
  const client = options.prisma ?? defaultPrisma;
  const helperVersion = options.helperVersion ?? QUESTION_SEARCH_HELPER_VERSION;
  const dryRun = options.dryRun ?? true;
  const progressEvery = Math.max(1, options.progressEvery ?? 250);
  const questions = await client.question.findMany({
    where: options.cursor ? { id: { gt: options.cursor } } : {},
    orderBy: { id: "asc" },
    skip: options.offset,
    take: options.limit ?? 1000,
    select: questionSelect
  });

  let plannedRows = 0;
  let createdRows = 0;
  let updatedRows = 0;
  let skippedRows = 0;

  for (let index = 0; index < questions.length; index += 1) {
    const question = questions[index] as QuestionSearchSource;
    const drafts = extractQuestionSearchValueDrafts(question, { helperVersion });
    plannedRows += drafts.length;

    if (!dryRun) {
      for (const draft of drafts) {
        const existing = await (client as any).questionSearchValue.findUnique({
          where: {
            questionId_sourceField_normalizedValueHash_helperVersion: {
              questionId: draft.questionId,
              sourceField: draft.sourceField,
              normalizedValueHash: draft.normalizedValueHash,
              helperVersion: draft.helperVersion
            }
          },
          select: { id: true, rawValue: true, aliases: true, evidence: true }
        });

        await (client as any).questionSearchValue.upsert({
          where: {
            questionId_sourceField_normalizedValueHash_helperVersion: {
              questionId: draft.questionId,
              sourceField: draft.sourceField,
              normalizedValueHash: draft.normalizedValueHash,
              helperVersion: draft.helperVersion
            }
          },
          create: toPrismaData(draft),
          update: toPrismaData(draft)
        });

        if (existing) updatedRows += 1;
        else createdRows += 1;
      }
    } else {
      skippedRows += drafts.length;
    }

    if ((index + 1) % progressEvery === 0) {
      log("question-search.backfill", {
        event: "question_search_values_backfill_progress",
        context: { scannedQuestions: index + 1, plannedRows, dryRun, helperVersion }
      });
    }
  }

  return {
    dryRun,
    helperVersion,
    scannedQuestions: questions.length,
    plannedRows,
    createdRows,
    updatedRows,
    skippedRows,
    lastQuestionId: questions.at(-1)?.id ?? null
  };
}

function toPrismaData(draft: ReturnType<typeof extractQuestionSearchValueDrafts>[number]) {
  return {
    questionId: draft.questionId,
    sourceField: draft.sourceField,
    rawValue: draft.rawValue,
    normalizedValue: draft.normalizedValue,
    normalizedValueHash: draft.normalizedValueHash,
    tokens: draft.tokens,
    aliases: draft.aliases,
    sourcePriority: draft.sourcePriority,
    officialEvidence: draft.officialEvidence ?? undefined,
    evidence: draft.evidence,
    helperVersion: draft.helperVersion
  };
}
