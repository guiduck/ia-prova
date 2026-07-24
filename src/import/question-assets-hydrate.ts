import { readFile } from "node:fs/promises";
import path from "node:path";
import type { PrismaClient } from "@prisma/client";
import { getAppConfig } from "@/config";
import { decodeImageSidecar } from "@/domain/image-sidecar";
import { parseQuestionsJsonText } from "@/domain/questions-json";
import type { QuestionsJson } from "@/domain/schemas";
import { discoverQuestionJsonFiles } from "@/import/question-import";
import { log } from "@/lib/logger";
import { prisma as defaultPrisma } from "@/lib/prisma";

const HYDRATE_TRANSIENT_DB_RETRY_ATTEMPTS = 12;

export type HydrateQuestionAssetsOptions = {
  inputPath: string;
  sourceName?: string;
  limit?: number;
  offset?: number;
  progressEveryFiles?: number;
  prisma?: PrismaClient;
};

type HydrateQuestionAssetsResult = {
  files: number;
  questionsWithImageRefs: number;
  assetsUpserted: number;
  associationsUpserted: number;
  missingQuestions: number;
  missingSidecars: number;
};

export async function hydrateQuestionAssets(options: HydrateQuestionAssetsOptions): Promise<HydrateQuestionAssetsResult> {
  const client = options.prisma ?? defaultPrisma;
  const sourceName = options.sourceName ?? "TecConcursos";
  const offset = Number.isInteger(options.offset) ? Math.max(options.offset ?? 0, 0) : 0;
  const progressEveryFiles = options.progressEveryFiles ?? 25;
  const discovered = await discoverQuestionJsonFiles(options.inputPath);
  const selected = Number.isInteger(options.limit)
    ? discovered.slice(offset, offset + Number(options.limit))
    : discovered.slice(offset);
  const totals: HydrateQuestionAssetsResult = {
    files: 0,
    questionsWithImageRefs: 0,
    assetsUpserted: 0,
    associationsUpserted: 0,
    missingQuestions: 0,
    missingSidecars: 0
  };

  log("import.question_assets", {
    event: "question_assets_hydrate_started",
    context: {
      inputPath: options.inputPath,
      sourceName,
      discoveredFiles: discovered.length,
      selectedFiles: selected.length,
      offset,
      limit: options.limit ?? null
    }
  });

  for (const [index, filePath] of selected.entries()) {
    const parsedFile = parseQuestionsJsonText(await readFile(filePath, "utf8"));
    const result = await withTransientDatabaseRetry({
      client,
      label: path.relative(process.cwd(), filePath)
    }, () => hydrateQuestionAssetsFromFile({
      client,
      sourceName,
      filePath,
      parsedFile
    }));

    totals.files += 1;
    totals.questionsWithImageRefs += result.questionsWithImageRefs;
    totals.assetsUpserted += result.assetsUpserted;
    totals.associationsUpserted += result.associationsUpserted;
    totals.missingQuestions += result.missingQuestions;
    totals.missingSidecars += result.missingSidecars;

    if ((index + 1) % progressEveryFiles === 0 || index + 1 === selected.length) {
      log("import.question_assets", {
        event: "question_assets_hydrate_progress",
        context: {
          processedFiles: index + 1,
          selectedFiles: selected.length,
          totals
        }
      });
    }
  }

  log("import.question_assets", {
    event: "question_assets_hydrate_completed",
    context: {
      totals
    }
  });

  return totals;
}

async function withTransientDatabaseRetry<T>(
  input: {
    client: PrismaClient;
    label: string;
    maxAttempts?: number;
  },
  operation: () => Promise<T>
): Promise<T> {
  const maxAttempts = input.maxAttempts ?? HYDRATE_TRANSIENT_DB_RETRY_ATTEMPTS;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (!isTransientDatabaseError(error) || attempt === maxAttempts) {
        throw error;
      }

      const delayMs = Math.min(1000 * 2 ** (attempt - 1), 60000);

      log("import.question_assets", {
        event: "question_assets_hydrate_db_retry",
        context: {
          label: input.label,
          attempt,
          maxAttempts,
          delayMs
        },
        error,
        level: "warn"
      });

      await input.client.$disconnect().catch(() => undefined);
      await sleep(delayMs);
    }
  }

  throw new Error(`question_assets_hydrate_retry_exhausted:${input.label}`);
}

function isTransientDatabaseError(error: unknown) {
  const code = typeof error === "object" && error && "code" in error
    ? String((error as { code?: unknown }).code)
    : "";
  const message = error instanceof Error ? error.message : String(error);

  return (
    code === "P1001" ||
    code === "P1017" ||
    message.includes("Server has closed the connection") ||
    message.includes("Can't reach database server") ||
    message.includes("database system is in recovery mode") ||
    message.includes("the database system is starting up") ||
    message.includes("the database system is not yet accepting connections") ||
    message.includes("Consistent recovery state has not been yet reached") ||
    message.includes("terminating connection due to administrator command") ||
    message.includes("Connection terminated") ||
    message.includes("ECONNRESET")
  );
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function hydrateQuestionAssetsFromFile(input: {
  client: PrismaClient;
  sourceName: string;
  filePath: string;
  parsedFile: QuestionsJson;
}): Promise<Omit<HydrateQuestionAssetsResult, "files">> {
  const baseDir = path.dirname(input.filePath);
  const result = {
    questionsWithImageRefs: 0,
    assetsUpserted: 0,
    associationsUpserted: 0,
    missingQuestions: 0,
    missingSidecars: 0
  };

  for (const question of input.parsedFile.questions) {
    if (question.imagens.length === 0) {
      continue;
    }

    result.questionsWithImageRefs += 1;

    const sourceQuestionId = question.source_question_id || question.source_url;

    if (!sourceQuestionId) {
      result.missingQuestions += 1;
      continue;
    }

    const savedQuestion = await input.client.question.findUnique({
      where: {
        sourceName_sourceQuestionId: {
          sourceName: input.sourceName,
          sourceQuestionId
        }
      },
      select: { id: true }
    });

    if (!savedQuestion) {
      result.missingQuestions += 1;
      continue;
    }

    for (const imageRef of question.imagens) {
      const assetRecord = input.parsedFile.assets.images.find((asset) => asset.id === imageRef.id);
      const sidecarPath = imageRef.data_file_path || assetRecord?.data_file_path;

      if (!sidecarPath) {
        result.missingSidecars += 1;
        continue;
      }

      const resolvedSidecarPath = path.resolve(baseDir, sidecarPath);
      let rawSidecar: string;

      try {
        rawSidecar = await readFile(resolvedSidecarPath, "utf8");
      } catch {
        result.missingSidecars += 1;
        continue;
      }

      const loaded = decodeImageSidecar(JSON.parse(rawSidecar), getAppConfig().MAX_IMAGE_ASSET_BYTES);
      const existingAsset = await input.client.questionAsset.findUnique({
        where: { sha256: loaded.sha256 },
        select: { id: true }
      });
      const savedAsset = existingAsset ?? await input.client.questionAsset.create({
        data: {
          storageKind: "postgres_bytea",
          data: new Uint8Array(loaded.bytes),
          mimeType: loaded.sidecar.mime_type,
          byteSize: loaded.bytes.byteLength,
          sha256: loaded.sha256,
          width: loaded.sidecar.width,
          height: loaded.sidecar.height,
          sourceFilePath: assetRecord?.file_path || loaded.sidecar.file_path || imageRef.file_path,
          sourceSidecarPath: sidecarPath,
          pageNumber: loaded.sidecar.page_number || assetRecord?.page_number || imageRef.page_number,
          metadata: {
            extractorAssetId: imageRef.id,
            name: assetRecord?.name,
            kind: assetRecord?.kind,
            hydratedFrom: path.relative(process.cwd(), input.filePath)
          }
        },
        select: { id: true }
      });

      result.assetsUpserted += 1;

      await input.client.questionAssetAssociation.upsert({
        where: {
          questionId_assetId: {
            questionId: savedQuestion.id,
            assetId: savedAsset.id
          }
        },
        create: {
          questionId: savedQuestion.id,
          assetId: savedAsset.id,
          status: imageRef.association_status || "candidate",
          pageNumber: imageRef.page_number || assetRecord?.page_number,
          evidence: {
            source: "question_assets_hydrate",
            imageRef,
            jsonPath: path.relative(process.cwd(), input.filePath)
          }
        },
        update: {
          status: imageRef.association_status || "candidate",
          pageNumber: imageRef.page_number || assetRecord?.page_number,
          evidence: {
            source: "question_assets_hydrate",
            imageRef,
            jsonPath: path.relative(process.cwd(), input.filePath)
          }
        }
      });

      result.associationsUpserted += 1;
    }
  }

  return result;
}
