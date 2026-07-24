import type { PrismaClient } from "@prisma/client";
import { getAppConfig } from "@/config";
import { evaluateGeneratedQuestionQuality } from "@/domain/generated-feedback";
import { prisma as defaultPrisma } from "@/lib/prisma";
import { log } from "@/lib/logger";

export async function evaluateGeneratedQuestionQualityBatch(input: { prisma?: PrismaClient; limit?: number } = {}) {
  const client = input.prisma ?? defaultPrisma;
  const config = getAppConfig();
  const items = await client.generatedQuestionMetadata.findMany({
    orderBy: { updatedAt: "asc" },
    take: input.limit ?? 100
  });
  let updatedCount = 0;

  for (const item of items) {
    const qualityState = evaluateGeneratedQuestionQuality({
      positiveVotes: item.positiveVotes,
      negativeVotes: item.negativeVotes,
      thresholds: {
        minRatedExposures: config.GENERATED_QUESTION_MIN_RATED_EXPOSURES,
        promotePositiveRatio: config.GENERATED_QUESTION_PROMOTE_POSITIVE_RATIO,
        retirePositiveRatio: config.GENERATED_QUESTION_RETIRE_POSITIVE_RATIO
      }
    });

    if (qualityState !== item.qualityState) {
      await client.generatedQuestionMetadata.update({
        where: { id: item.id },
        data: {
          qualityState,
          lastEvaluatedAt: new Date()
        }
      });
      updatedCount += 1;
    }
  }

  log("rag.generated_quality", { selectedCount: items.length, updatedCount }, { event: "generated_quality_evaluated" });

  return { selectedCount: items.length, updatedCount };
}
