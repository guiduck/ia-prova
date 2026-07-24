import { createHash } from "node:crypto";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { Prisma, type PrismaClient } from "@prisma/client";
import { getAppConfig } from "@/config";
import type { AssetAssociationStatus, LicenseStatus, SourceType } from "@/domain/constants";
import { decodeImageSidecar } from "@/domain/image-sidecar";
import { decideImportAvailability } from "@/domain/import-availability";
import { buildNormalizedQuestionHash, buildSourceIdentityHash } from "@/domain/question-hash";
import { parseQuestionsJsonText } from "@/domain/questions-json";
import { importJobPayloadSchema, type QuestionsJson } from "@/domain/schemas";
import { prisma as defaultPrisma } from "@/lib/prisma";

type ImportJobPayload = {
  inputPath: string;
  sourceName: string;
  sourceUrl?: string;
  sourceType: SourceType;
  licenseStatus: LicenseStatus;
  notes?: string;
};

export type CreateImportJobInput = ImportJobPayload & {
  operatorUserId?: string;
};

export type RunImportJobOptions = {
  jobId: string;
  limit?: number;
  force?: boolean;
  prisma?: PrismaClient;
};

type PersistedImportFile = Awaited<ReturnType<typeof upsertImportFile>>;

type ImportFileProcessResult = {
  inserted: number;
  updated: number;
  duplicate: number;
  review: number;
  rejected: number;
  image: number;
};

export function sha256Text(value: string | Buffer): string {
  return createHash("sha256").update(value).digest("hex");
}

type ExtractedQuestionOption = NonNullable<QuestionsJson["questions"][number]["opcoes"]>[number];

export function normalizeOptionText(option: ExtractedQuestionOption): string {
  if (typeof option === "string") {
    return option;
  }

  return option.label ? `${option.label}) ${option.text}` : option.text;
}

export async function createImportJob(input: CreateImportJobInput, client: PrismaClient = defaultPrisma) {
  const parsed = importJobPayloadSchema.parse(input);

  return client.questionImportJob.create({
    data: {
      inputPath: path.resolve(parsed.inputPath),
      sourceName: parsed.sourceName,
      sourceUrl: parsed.sourceUrl,
      sourceType: parsed.sourceType,
      licenseStatus: parsed.licenseStatus,
      operatorUserId: input.operatorUserId,
      notes: parsed.notes,
      progressCursor: {
        stage: "created",
        nextFileIndex: 0
      }
    }
  });
}

export async function discoverQuestionJsonFiles(inputPath: string): Promise<string[]> {
  const resolved = path.resolve(inputPath);
  const info = await stat(resolved);

  if (info.isFile()) {
    if (!resolved.endsWith(".questions.json")) {
      throw new Error(`input_file_must_end_with_questions_json:${resolved}`);
    }

    return [resolved];
  }

  if (!info.isDirectory()) {
    throw new Error(`input_path_must_be_file_or_directory:${resolved}`);
  }

  const entries = await readdir(resolved, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const entryPath = path.join(resolved, entry.name);

      if (entry.isDirectory()) {
        if (entry.name.endsWith(".assets") || entry.name.endsWith(".questions.assets")) {
          return [];
        }

        return discoverQuestionJsonFiles(entryPath);
      }

      return entry.isFile() && entry.name.endsWith(".questions.json") ? [entryPath] : [];
    })
  );

  return files.flat().sort((a, b) => a.localeCompare(b));
}

export async function runQuestionImportJob(options: RunImportJobOptions) {
  const client = options.prisma ?? defaultPrisma;
  const job = await client.questionImportJob.findUnique({
    where: { id: options.jobId }
  });

  if (!job) {
    throw new Error(`import_job_not_found:${options.jobId}`);
  }

  if (job.status === "completed" && !options.force) {
    throw new Error(`import_job_already_completed:${options.jobId}`);
  }

  await client.questionImportJob.update({
    where: { id: job.id },
    data: {
      status: "running",
      startedAt: job.startedAt ?? new Date(),
      lastError: null,
      progressCursor: {
        stage: "discovering_files",
        nextFileIndex: 0
      }
    }
  });

  try {
    const discoveredFiles = await discoverQuestionJsonFiles(job.inputPath || "");
    const files = Number.isInteger(options.limit) ? discoveredFiles.slice(0, options.limit) : discoveredFiles;

    await client.questionImportJob.update({
      where: { id: job.id },
      data: {
        totalFiles: files.length,
        progressCursor: {
          stage: "files_discovered",
          totalFiles: files.length,
          nextFileIndex: 0
        }
      }
    });

    const totals: ImportFileProcessResult = {
      inserted: 0,
      updated: 0,
      duplicate: 0,
      review: 0,
      rejected: 0,
      image: 0
    };

    for (const [index, filePath] of files.entries()) {
      const rawText = await readFile(filePath, "utf8");
      const fileHash = sha256Text(rawText);
      const parsedFile = parseQuestionsJsonText(rawText);
      const importFile = await upsertImportFile({
        client,
        jobId: job.id,
        filePath,
        fileHash,
        parsedFile,
        sourceName: job.sourceName,
        sourceUrl: job.sourceUrl,
        sourceType: job.sourceType,
        licenseStatus: job.licenseStatus,
        force: options.force
      });

      const skippedAlreadyImported = importFile.wasAlreadyImported && !options.force;
      const fileResult = skippedAlreadyImported
        ? emptyFileResult()
        : await processImportFile({
            client,
            job,
            importFile,
            filePath,
            parsedFile
          });

      totals.inserted += fileResult.inserted;
      totals.updated += fileResult.updated;
      totals.duplicate += fileResult.duplicate;
      totals.review += fileResult.review;
      totals.rejected += fileResult.rejected;
      totals.image += fileResult.image;

      if (!skippedAlreadyImported) {
        await client.questionImportFile.update({
          where: { id: importFile.id },
          data: {
            insertedCount: fileResult.inserted,
            updatedCount: fileResult.updated,
            duplicateCount: fileResult.duplicate,
            reviewCount: fileResult.review,
            rejectedCount: fileResult.rejected,
            imageCount: fileResult.image
          }
        });
      }

      await client.questionImportJob.update({
        where: { id: job.id },
        data: {
          processedFiles: index + 1,
          insertedCount: totals.inserted,
          updatedCount: totals.updated,
          duplicateCount: totals.duplicate,
          reviewCount: totals.review,
          rejectedCount: totals.rejected,
          imageCount: totals.image,
          progressCursor: {
            stage: "processing_files",
            totalFiles: files.length,
            nextFileIndex: index + 1,
            currentFilePath: filePath
          }
        }
      });
    }

    return client.questionImportJob.update({
      where: { id: job.id },
      data: {
        status: "completed",
        completedAt: new Date(),
        progressCursor: {
          stage: "completed",
          totalFiles: files.length,
          nextFileIndex: files.length
        }
      }
    });
  } catch (error) {
    await client.questionImportJob.update({
      where: { id: job.id },
      data: {
        status: "failed",
        lastError: error instanceof Error ? error.message : String(error)
      }
    });

    throw error;
  }
}

async function upsertImportFile(input: {
  client: PrismaClient;
  jobId: string;
  filePath: string;
  fileHash: string;
  parsedFile: QuestionsJson;
  sourceName: string;
  sourceUrl: string | null;
  sourceType: SourceType;
  licenseStatus: LicenseStatus;
  force?: boolean;
}) {
  const existing = await input.client.questionImportFile.findUnique({
    where: { fileHash: input.fileHash }
  });

  const commonData = {
    filePath: input.filePath,
    fileName: path.basename(input.filePath),
    sourceName: input.sourceName,
    sourceUrl: input.sourceUrl,
    sourceType: input.sourceType,
    licenseStatus: input.licenseStatus,
    stats: toJson(input.parsedFile.stats),
    warningCount: collectFileWarnings(input.parsedFile).length
  };

  if (existing) {
    if (existing.importJobId !== input.jobId && !input.force) {
      return {
        ...existing,
        wasAlreadyImported: true
      };
    }

    const updated = await input.client.questionImportFile.update({
      where: { id: existing.id },
      data: commonData
    });

    return {
      ...updated,
      wasAlreadyImported: false
    };
  }

  const created = await input.client.questionImportFile.create({
    data: {
      ...commonData,
      importJobId: input.jobId,
      fileHash: input.fileHash
    }
  });

  return {
    ...created,
    wasAlreadyImported: false
  };
}

async function processImportFile(input: {
  client: PrismaClient;
  job: {
    id: string;
    sourceName: string;
    sourceUrl: string | null;
    sourceType: SourceType;
    licenseStatus: LicenseStatus;
  };
  importFile: PersistedImportFile;
  filePath: string;
  parsedFile: QuestionsJson;
}): Promise<ImportFileProcessResult> {
  const result = emptyFileResult();
  const baseDir = path.dirname(input.filePath);

  for (const question of input.parsedFile.questions) {
    const optionTexts = (question.opcoes || []).map(normalizeOptionText);
    const imageStatuses = question.imagens.map((image) => image.association_status || "candidate");
    const duplicate = await findDuplicateQuestion({
      client: input.client,
      sourceName: input.job.sourceName,
      sourceQuestionId: question.source_question_id,
      sourceUrl: question.source_url,
      normalizedHash: buildNormalizedQuestionHash({
        statement: question.pergunta,
        options: optionTexts,
        answer: question.gabarito ?? null,
        banca: question.banca,
        ano: question.ano,
        sourceName: input.job.sourceName
      })
    });
    const normalizedHash = duplicate.normalizedHash;
    const sourceIdentityHash = buildSourceIdentityHash({
      sourceName: input.job.sourceName,
      sourceQuestionId: question.source_question_id,
      sourceUrl: question.source_url
    });
    const availability = decideImportAvailability({
      licenseStatus: input.job.licenseStatus,
      statement: question.pergunta,
      options: optionTexts,
      answer: question.gabarito,
      parseWarnings: question.parse_warnings,
      assetAssociationStatuses: imageStatuses as AssetAssociationStatus[],
      duplicateUncertainty: duplicate.duplicateUncertainty
    });

    const existingQuestion = duplicate.question;
    const savedQuestion = existingQuestion
      ? await input.client.question.update({
          where: { id: existingQuestion.id },
          data: buildQuestionData({
            question,
            optionTexts,
            availability,
            normalizedHash,
            sourceIdentityHash,
            sourceName: input.job.sourceName,
            sourceUrl: input.job.sourceUrl
          })
        })
      : await input.client.question.create({
          data: buildQuestionData({
            question,
            optionTexts,
            availability,
            normalizedHash,
            sourceIdentityHash,
            sourceName: input.job.sourceName,
            sourceUrl: input.job.sourceUrl
          })
        });

    if (existingQuestion) {
      result.updated += 1;
      if (duplicate.duplicateUncertainty) {
        result.duplicate += 1;
      }
    } else {
      result.inserted += 1;
    }

    if (availability === "needs_review") {
      result.review += 1;
    } else if (availability === "blocked" || availability === "deleted") {
      result.rejected += 1;
    }

    await input.client.questionImportFileQuestion.upsert({
      where: {
        importFileId_questionId: {
          importFileId: input.importFile.id,
          questionId: savedQuestion.id
        }
      },
      create: {
        importFileId: input.importFile.id,
        questionId: savedQuestion.id,
        localNumber: question.local_number,
        sourceNumber: question.source_number,
        pageNumber: question.page_number
      },
      update: {
        localNumber: question.local_number,
        sourceNumber: question.source_number,
        pageNumber: question.page_number
      }
    });

    for (const imageRef of question.imagens) {
      const assetRecord = input.parsedFile.assets.images.find((asset) => asset.id === imageRef.id);
      const sidecarPath = imageRef.data_file_path || assetRecord?.data_file_path;

      if (!sidecarPath) {
        continue;
      }

      const resolvedSidecarPath = path.resolve(baseDir, sidecarPath);
      const loaded = decodeImageSidecar(
        JSON.parse(await readFile(resolvedSidecarPath, "utf8")),
        getAppConfig().MAX_IMAGE_ASSET_BYTES
      );
      const savedAsset = await input.client.questionAsset.upsert({
        where: { sha256: loaded.sha256 },
        create: {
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
          metadata: toJson({
            extractorAssetId: imageRef.id,
            name: assetRecord?.name,
            kind: assetRecord?.kind
          })
        },
        update: {
          data: new Uint8Array(loaded.bytes),
          mimeType: loaded.sidecar.mime_type,
          byteSize: loaded.bytes.byteLength,
          width: loaded.sidecar.width,
          height: loaded.sidecar.height,
          sourceFilePath: assetRecord?.file_path || loaded.sidecar.file_path || imageRef.file_path,
          sourceSidecarPath: sidecarPath,
          pageNumber: loaded.sidecar.page_number || assetRecord?.page_number || imageRef.page_number
        }
      });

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
          evidence: toJson({
            source: "extractor",
            imageRef
          })
        },
        update: {
          status: imageRef.association_status || "candidate",
          pageNumber: imageRef.page_number || assetRecord?.page_number,
          evidence: toJson({
            source: "extractor",
            imageRef
          })
        }
      });

      result.image += 1;
    }
  }

  return result;
}

async function findDuplicateQuestion(input: {
  client: PrismaClient;
  sourceName: string;
  sourceQuestionId?: string;
  sourceUrl?: string;
  normalizedHash: string;
}) {
  if (input.sourceQuestionId) {
    const bySource = await input.client.question.findUnique({
      where: {
        sourceName_sourceQuestionId: {
          sourceName: input.sourceName,
          sourceQuestionId: input.sourceQuestionId
        }
      }
    });

    if (bySource) {
      return {
        question: bySource,
        duplicateUncertainty: false,
        normalizedHash: input.normalizedHash
      };
    }
  }

  const byHash = await input.client.question.findFirst({
    where: {
      normalizedHash: input.normalizedHash
    }
  });

  return {
    question: byHash,
    duplicateUncertainty: Boolean(byHash),
    normalizedHash: input.normalizedHash
  };
}

export function buildQuestionData(input: {
  question: QuestionsJson["questions"][number];
  optionTexts: string[];
  availability: string;
  normalizedHash: string;
  sourceIdentityHash: string | null;
  sourceName: string;
  sourceUrl: string | null;
}): Prisma.QuestionUncheckedCreateInput {
  const question = sanitizeForPostgres(input.question) as QuestionsJson["questions"][number];
  const optionTexts = sanitizeForPostgres(input.optionTexts) as string[];
  const sourceName = sanitizeTextForPostgres(input.sourceName);
  const sourceUrl = sanitizeNullableTextForPostgres(input.sourceUrl);

  return {
    originType: "imported",
    availabilityStatus: input.availability as Prisma.QuestionUncheckedCreateInput["availabilityStatus"],
    type: sanitizeNullableTextForPostgres(question.tipo),
    statement: sanitizeTextForPostgres(question.pergunta),
    statementHtml: sanitizeNullableTextForPostgres(question.pergunta_html),
    options: toJson(question.opcoes || []),
    answer: toJson(question.gabarito ?? null),
    banca: sanitizeNullableTextForPostgres(question.banca),
    orgao: sanitizeNullableTextForPostgres(question.orgao),
    cargo: sanitizeNullableTextForPostgres(question.cargo),
    concurso: sanitizeNullableTextForPostgres(question.concurso),
    areaEspecialidade: sanitizeNullableTextForPostgres(question.area_especialidade),
    ano: question.ano,
    materiaAssunto: sanitizeNullableTextForPostgres(question.materia_assunto),
    sourceName,
    sourceUrl: sanitizeNullableTextForPostgres(question.source_url) || sourceUrl,
    sourceQuestionId: sanitizeNullableTextForPostgres(question.source_question_id),
    sourceFilePath: undefined,
    sourceFileName: undefined,
    pageNumber: question.page_number,
    localNumber: question.local_number,
    sourceNumber: question.source_number,
    normalizedHash: input.normalizedHash,
    sourceIdentityHash: input.sourceIdentityHash,
    parseWarnings: toJson(question.parse_warnings || []),
    rawPayload: toJson({
      ...question,
      normalized_option_texts: optionTexts
    })
  };
}

function collectFileWarnings(parsedFile: QuestionsJson): string[] {
  return parsedFile.questions.flatMap((question) => question.parse_warnings || []);
}

function emptyFileResult(): ImportFileProcessResult {
  return {
    inserted: 0,
    updated: 0,
    duplicate: 0,
    review: 0,
    rejected: 0,
    image: 0
  };
}

function toJson(value: unknown): Prisma.InputJsonValue {
  return sanitizeForPostgres(value) as Prisma.InputJsonValue;
}

export function sanitizeTextForPostgres(value: string): string {
  return value.replace(/\u0000/g, "");
}

function sanitizeNullableTextForPostgres(value: string | null | undefined): string | null | undefined {
  return typeof value === "string" ? sanitizeTextForPostgres(value) : value;
}

export function sanitizeForPostgres(value: unknown): unknown {
  if (typeof value === "string") {
    return sanitizeTextForPostgres(value);
  }

  if (Array.isArray(value)) {
    return value.map(sanitizeForPostgres);
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, nested]) => [key, sanitizeForPostgres(nested)])
    );
  }

  return value;
}

