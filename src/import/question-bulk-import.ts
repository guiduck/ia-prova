import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { Prisma, type PrismaClient } from "@prisma/client";
import type { AssetAssociationStatus, LicenseStatus, SourceType } from "@/domain/constants";
import { decideImportAvailability } from "@/domain/import-availability";
import { buildNormalizedQuestionHash, buildSourceIdentityHash } from "@/domain/question-hash";
import { parseQuestionsJsonText } from "@/domain/questions-json";
import type { QuestionsJson } from "@/domain/schemas";
import {
  discoverQuestionJsonFiles,
  normalizeOptionText,
  sanitizeForPostgres,
  sha256Text
} from "@/import/question-import";
import { log } from "@/lib/logger";
import { prisma as defaultPrisma } from "@/lib/prisma";

export type RunBulkQuestionImportJobOptions = {
  jobId: string;
  offset?: number;
  limit?: number;
  force?: boolean;
  prisma?: PrismaClient;
  batchSize?: number;
  progressEveryFiles?: number;
};

type BulkQuestionRow = {
  id: string;
  sourceQuestionId: string;
  localNumber?: number | null;
  sourceNumber?: number | null;
  pageNumber?: number | null;
  availability: string;
  normalizedHash: string;
  sourceIdentityHash: string | null;
  question: QuestionsJson["questions"][number];
  optionTexts: string[];
};

type InsertedQuestionRow = {
  id: string;
  source_question_id: string;
  inserted: boolean;
};

type BulkTotals = {
  inserted: number;
  updated: number;
  duplicate: number;
  review: number;
  rejected: number;
  image: number;
};

const BULK_TRANSIENT_DB_RETRY_ATTEMPTS = 20;

export async function runBulkQuestionImportJob(options: RunBulkQuestionImportJobOptions) {
  const client = options.prisma ?? defaultPrisma;
  const batchSize = options.batchSize ?? 1000;
  const progressEveryFiles = options.progressEveryFiles ?? 10;
  const explicitOffset = options.offset;
  const limit = options.limit;
  const startedAtMs = Date.now();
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
      lastError: null
    }
  });

  try {
    logBulkImportEvent({
      event: "bulk_import_discovery_started",
      jobId: job.id,
      inputPath: job.inputPath
    });

    const discoveredFiles = await discoverQuestionJsonFiles(job.inputPath || "");
    const fullJobMode = explicitOffset === undefined && limit === undefined;
    const resumeOffset = fullJobMode && !options.force ? getBulkResumeOffset(job.progressCursor) : 0;
    const effectiveOffset = clampBulkOffset(explicitOffset ?? resumeOffset, discoveredFiles.length);
    const files = typeof limit === "number" && Number.isInteger(limit)
      ? discoveredFiles.slice(effectiveOffset, effectiveOffset + limit)
      : discoveredFiles.slice(effectiveOffset);
    const totalFilesForJob = fullJobMode ? discoveredFiles.length : files.length;

    logBulkImportEvent({
      event: "bulk_import_discovery_completed",
      jobId: job.id,
      discoveredFiles: discoveredFiles.length,
      selectedFiles: files.length,
      elapsedSeconds: elapsedSeconds(startedAtMs)
    });

    const shouldResumeTotals = fullJobMode && effectiveOffset > 0 && !options.force;
    const totals: BulkTotals = {
      inserted: shouldResumeTotals ? job.insertedCount : 0,
      updated: shouldResumeTotals ? job.updatedCount : 0,
      duplicate: shouldResumeTotals ? job.duplicateCount : 0,
      review: shouldResumeTotals ? job.reviewCount : 0,
      rejected: shouldResumeTotals ? job.rejectedCount : 0,
      image: shouldResumeTotals ? job.imageCount : 0
    };

    await client.questionImportJob.update({
      where: { id: job.id },
      data: {
        totalFiles: totalFilesForJob,
        progressCursor: {
          mode: "bulk",
          stage: "files_discovered",
          totalFiles: totalFilesForJob,
          nextFileIndex: fullJobMode ? effectiveOffset : 0,
          offset: effectiveOffset,
          remainingFiles: files.length
        }
      }
    });

    logBulkImportEvent({
      event: "bulk_import_started",
      jobId: job.id,
      inputPath: job.inputPath,
      batchSize,
      progressEveryFiles,
      offset: effectiveOffset,
      limit: limit ?? null,
      force: Boolean(options.force),
      resumed: shouldResumeTotals
    });

    logBulkImportEvent({
      event: "bulk_import_files_discovered",
      jobId: job.id,
      discoveredFiles: discoveredFiles.length,
      offset: effectiveOffset,
      totalFiles: totalFilesForJob,
      remainingFiles: files.length,
      limited: !fullJobMode
    });

    if (shouldResumeTotals) {
      logBulkImportEvent({
        event: "bulk_import_resuming",
        jobId: job.id,
        nextFileIndex: effectiveOffset,
        totalFiles: totalFilesForJob,
        insertedCount: totals.inserted,
        updatedCount: totals.updated,
        reviewCount: totals.review,
        rejectedCount: totals.rejected,
        imageCount: totals.image
      });
    }

    for (const [index, filePath] of files.entries()) {
      const rawText = await readFile(filePath, "utf8");
      const fileHash = sha256Text(rawText);
      const parsedFile = parseQuestionsJsonText(rawText);
      const relativeFilePath = path.relative(process.cwd(), filePath);

      await withTransientDatabaseRetry({
        client,
        jobId: job.id,
        label: `process_file:${relativeFilePath}`
      }, async () => {
        const importFile = await upsertBulkImportFile({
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

        if (!importFile.wasAlreadyImported || options.force) {
          const fileResult = await processBulkImportFile({
            client,
            importFileId: importFile.id,
            parsedFile,
            sourceName: job.sourceName,
            sourceUrl: job.sourceUrl,
            licenseStatus: job.licenseStatus,
            batchSize
          });

          totals.inserted += fileResult.inserted;
          totals.updated += fileResult.updated;
          totals.duplicate += fileResult.duplicate;
          totals.review += fileResult.review;
          totals.rejected += fileResult.rejected;
          totals.image += fileResult.image;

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
      });

      if ((index + 1) % progressEveryFiles === 0 || index + 1 === files.length) {
        const processedFiles = fullJobMode ? effectiveOffset + index + 1 : index + 1;

        await withTransientDatabaseRetry({
          client,
          jobId: job.id,
          label: "update_progress"
        }, () =>
          updateBulkJobProgress({
            client,
            jobId: job.id,
            processedFiles,
            totalFiles: totalFilesForJob,
            currentFilePath: filePath,
            totals
          })
        );

        logBulkImportProgress({
          jobId: job.id,
          processedFiles,
          totalFiles: totalFilesForJob,
          currentFilePath: filePath,
          totals,
          startedAtMs
        });
      }
    }

    const completedJob = await withTransientDatabaseRetry({
      client,
      jobId: job.id,
      label: "complete_job"
    }, () =>
      client.questionImportJob.update({
        where: { id: job.id },
        data: {
          status: "completed",
          completedAt: new Date(),
          progressCursor: {
            mode: "bulk",
            stage: "completed",
            totalFiles: totalFilesForJob,
            nextFileIndex: fullJobMode ? effectiveOffset + files.length : files.length,
            offset: effectiveOffset
          }
        }
      })
    );

    logBulkImportEvent({
      event: "bulk_import_completed",
      jobId: job.id,
      totalFiles: totalFilesForJob,
      processedFiles: fullJobMode ? effectiveOffset + files.length : files.length,
      elapsedSeconds: elapsedSeconds(startedAtMs),
      insertedCount: totals.inserted,
      updatedCount: totals.updated,
      reviewCount: totals.review,
      rejectedCount: totals.rejected,
      imageCount: totals.image
    });

    return completedJob;
  } catch (error) {
    try {
      await withTransientDatabaseRetry({
        client,
        jobId: job.id,
        label: "mark_failed"
      }, () =>
        client.questionImportJob.update({
          where: { id: job.id },
          data: {
            status: "failed",
            lastError: error instanceof Error ? error.message : String(error)
          }
        })
      );
    } catch (statusError) {
      logBulkImportEvent({
        event: "bulk_import_failed_status_update_failed",
        jobId: job.id,
        error: statusError instanceof Error ? statusError.message : String(statusError)
      });
    }

    logBulkImportEvent({
      event: "bulk_import_failed",
      jobId: job.id,
      elapsedSeconds: elapsedSeconds(startedAtMs),
      error: error instanceof Error ? error.message : String(error)
    });

    throw error;
  }
}

async function withTransientDatabaseRetry<T>(
  input: {
    client: PrismaClient;
    jobId: string;
    label: string;
    maxAttempts?: number;
  },
  operation: () => Promise<T>
): Promise<T> {
  const maxAttempts = input.maxAttempts ?? BULK_TRANSIENT_DB_RETRY_ATTEMPTS;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (!isTransientDatabaseError(error) || attempt === maxAttempts) {
        throw error;
      }

      const delayMs = Math.min(1000 * 2 ** (attempt - 1), 30000);

      logBulkImportEvent({
        event: "bulk_import_db_retry",
        jobId: input.jobId,
        label: input.label,
        attempt,
        maxAttempts,
        delayMs,
        error: error instanceof Error ? error.message : String(error)
      });

      await input.client.$disconnect().catch(() => undefined);
      await sleep(delayMs);
    }
  }

  throw new Error(`bulk_import_retry_exhausted:${input.label}`);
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

function getBulkResumeOffset(progressCursor: Prisma.JsonValue | null): number {
  if (!progressCursor || typeof progressCursor !== "object" || Array.isArray(progressCursor)) {
    return 0;
  }

  const cursor = progressCursor as Record<string, unknown>;

  if (cursor.mode !== "bulk" || typeof cursor.nextFileIndex !== "number") {
    return 0;
  }

  return Number.isInteger(cursor.nextFileIndex) ? Math.max(cursor.nextFileIndex, 0) : 0;
}

function clampBulkOffset(offset: number, fileCount: number): number {
  if (!Number.isInteger(offset) || offset < 0) {
    return 0;
  }

  return Math.min(offset, fileCount);
}

async function upsertBulkImportFile(input: {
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

  if (existing && !input.force) {
    return {
      id: existing.id,
      wasAlreadyImported: true
    };
  }

  const data = {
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
    const updated = await input.client.questionImportFile.update({
      where: { id: existing.id },
      data
    });

    return {
      id: updated.id,
      wasAlreadyImported: false
    };
  }

  const created = await input.client.questionImportFile.create({
    data: {
      ...data,
      importJobId: input.jobId,
      fileHash: input.fileHash
    }
  });

  return {
    id: created.id,
    wasAlreadyImported: false
  };
}

async function processBulkImportFile(input: {
  client: PrismaClient;
  importFileId: string;
  parsedFile: QuestionsJson;
  sourceName: string;
  sourceUrl: string | null;
  licenseStatus: LicenseStatus;
  batchSize: number;
}): Promise<BulkTotals> {
  const totals: BulkTotals = {
    inserted: 0,
    updated: 0,
    duplicate: 0,
    review: 0,
    rejected: 0,
    image: 0
  };
  const rows = input.parsedFile.questions.map((question) =>
    buildBulkQuestionRow({
      question,
      sourceName: input.sourceName,
      sourceUrl: input.sourceUrl,
      licenseStatus: input.licenseStatus
    })
  );

  for (let start = 0; start < rows.length; start += input.batchSize) {
    const batch = dedupeQuestionRowsForInsert(rows.slice(start, start + input.batchSize));
    const insertedQuestions = await insertQuestionBatch(input.client, batch, input.sourceName, input.sourceUrl);
    const questionIdsBySourceId = new Map(insertedQuestions.map((row) => [row.source_question_id, row.id]));

    totals.inserted += insertedQuestions.filter((row) => row.inserted).length;
    totals.updated += insertedQuestions.filter((row) => !row.inserted).length;
    totals.review += batch.filter((row) => row.availability === "needs_review").length;
    totals.rejected += batch.filter((row) => row.availability === "blocked" || row.availability === "deleted").length;
    totals.image += batch.reduce((sum, row) => sum + row.question.imagens.length, 0);

    const links = dedupeImportFileQuestionLinks(
      batch.map((row) => ({
        id: randomUUID(),
        importFileId: input.importFileId,
        questionId: questionIdsBySourceId.get(row.sourceQuestionId) || row.id,
        localNumber: row.localNumber,
        sourceNumber: row.sourceNumber,
        pageNumber: row.pageNumber
      }))
    );

    await insertImportFileQuestionLinks(input.client, links);
  }

  return totals;
}

function dedupeQuestionRowsForInsert(rows: BulkQuestionRow[]) {
  const bySourceQuestionId = new Map<string, BulkQuestionRow>();

  for (const row of rows) {
    bySourceQuestionId.set(row.sourceQuestionId, row);
  }

  return [...bySourceQuestionId.values()];
}

function dedupeImportFileQuestionLinks(
  rows: Array<{
    id: string;
    importFileId: string;
    questionId: string;
    localNumber?: number | null;
    sourceNumber?: number | null;
    pageNumber?: number | null;
  }>
) {
  const byImportFileAndQuestion = new Map<string, (typeof rows)[number]>();

  for (const row of rows) {
    byImportFileAndQuestion.set(`${row.importFileId}:${row.questionId}`, row);
  }

  return [...byImportFileAndQuestion.values()];
}

function buildBulkQuestionRow(input: {
  question: QuestionsJson["questions"][number];
  sourceName: string;
  sourceUrl: string | null;
  licenseStatus: LicenseStatus;
}): BulkQuestionRow {
  const question = sanitizeForPostgres(input.question) as QuestionsJson["questions"][number];
  const optionTexts = (question.opcoes || []).map(normalizeOptionText);
  const normalizedHash = buildNormalizedQuestionHash({
    statement: question.pergunta,
    options: optionTexts,
    answer: question.gabarito ?? null,
    banca: question.banca,
    ano: question.ano,
    sourceName: input.sourceName
  });
  const effectiveSourceQuestionId = question.source_question_id || question.source_url || normalizedHash;
  const sourceIdentityHash = buildSourceIdentityHash({
    sourceName: input.sourceName,
    sourceQuestionId: effectiveSourceQuestionId,
    sourceUrl: question.source_url || input.sourceUrl
  });
  const availability = decideImportAvailability({
    licenseStatus: input.licenseStatus,
    statement: question.pergunta,
    options: optionTexts,
    answer: question.gabarito,
    parseWarnings: question.parse_warnings,
    assetAssociationStatuses: question.imagens.map((image) => image.association_status || "candidate") as AssetAssociationStatus[]
  });

  return {
    id: randomUUID(),
    sourceQuestionId: effectiveSourceQuestionId,
    localNumber: question.local_number,
    sourceNumber: question.source_number,
    pageNumber: question.page_number,
    availability,
    normalizedHash,
    sourceIdentityHash,
    question,
    optionTexts
  };
}

async function insertQuestionBatch(
  client: PrismaClient,
  rows: BulkQuestionRow[],
  sourceName: string,
  sourceUrl: string | null
): Promise<InsertedQuestionRow[]> {
  if (rows.length === 0) {
    return [];
  }

  return client.$queryRaw<InsertedQuestionRow[]>`
    INSERT INTO questions (
      id,
      origin_type,
      availability_status,
      type,
      statement,
      statement_html,
      options,
      answer,
      banca,
      orgao,
      cargo,
      concurso,
      area_especialidade,
      ano,
      materia_assunto,
      source_name,
      source_url,
      source_question_id,
      source_file_path,
      source_file_name,
      page_number,
      local_number,
      source_number,
      normalized_hash,
      source_identity_hash,
      parse_warnings,
      raw_payload,
      updated_at
    )
    VALUES ${Prisma.join(rows.map((row) => questionValueSql(row, sourceName, sourceUrl)))}
    ON CONFLICT (source_name, source_question_id)
    DO UPDATE SET
      availability_status = EXCLUDED.availability_status,
      type = EXCLUDED.type,
      statement = EXCLUDED.statement,
      statement_html = EXCLUDED.statement_html,
      options = EXCLUDED.options,
      answer = EXCLUDED.answer,
      banca = EXCLUDED.banca,
      orgao = EXCLUDED.orgao,
      cargo = EXCLUDED.cargo,
      concurso = EXCLUDED.concurso,
      area_especialidade = EXCLUDED.area_especialidade,
      ano = EXCLUDED.ano,
      materia_assunto = EXCLUDED.materia_assunto,
      source_url = EXCLUDED.source_url,
      source_file_path = EXCLUDED.source_file_path,
      source_file_name = EXCLUDED.source_file_name,
      page_number = EXCLUDED.page_number,
      local_number = EXCLUDED.local_number,
      source_number = EXCLUDED.source_number,
      normalized_hash = EXCLUDED.normalized_hash,
      source_identity_hash = EXCLUDED.source_identity_hash,
      parse_warnings = EXCLUDED.parse_warnings,
      raw_payload = EXCLUDED.raw_payload,
      updated_at = now()
    RETURNING id::text, source_question_id, (xmax = 0) AS inserted
  `;
}

function questionValueSql(row: BulkQuestionRow, sourceName: string, sourceUrl: string | null) {
  const question = row.question;

  return Prisma.sql`(
    ${row.id}::uuid,
    ${"imported"}::"QuestionOriginType",
    ${row.availability}::"QuestionAvailabilityStatus",
    ${question.tipo || null},
    ${question.pergunta},
    ${question.pergunta_html || null},
    ${JSON.stringify(question.opcoes || row.optionTexts)}::jsonb,
    ${JSON.stringify(question.gabarito ?? null)}::jsonb,
    ${question.banca || null},
    ${question.orgao || null},
    ${question.cargo || question.orgao_cargo || null},
    ${question.concurso || null},
    ${question.area_especialidade || null},
    ${question.ano ?? null},
    ${question.materia_assunto || null},
    ${sourceName},
    ${question.source_url || sourceUrl},
    ${row.sourceQuestionId},
    ${question.source_url || null},
    ${null},
    ${question.page_number ?? null},
    ${question.local_number ?? null},
    ${question.source_number ?? null},
    ${row.normalizedHash},
    ${row.sourceIdentityHash},
    ${JSON.stringify(question.parse_warnings || [])}::jsonb,
    ${JSON.stringify(question)}::jsonb,
    now()
  )`;
}

async function insertImportFileQuestionLinks(
  client: PrismaClient,
  rows: Array<{
    id: string;
    importFileId: string;
    questionId: string;
    localNumber?: number | null;
    sourceNumber?: number | null;
    pageNumber?: number | null;
  }>
) {
  if (rows.length === 0) {
    return;
  }

  await client.$executeRaw`
    INSERT INTO question_import_file_questions (
      id,
      import_file_id,
      question_id,
      local_number,
      source_number,
      page_number
    )
    VALUES ${Prisma.join(
      rows.map(
        (row) => Prisma.sql`(
          ${row.id}::uuid,
          ${row.importFileId}::uuid,
          ${row.questionId}::uuid,
          ${row.localNumber ?? null},
          ${row.sourceNumber ?? null},
          ${row.pageNumber ?? null}
        )`
      )
    )}
    ON CONFLICT (import_file_id, question_id)
    DO UPDATE SET
      local_number = EXCLUDED.local_number,
      source_number = EXCLUDED.source_number,
      page_number = EXCLUDED.page_number
  `;
}

async function updateBulkJobProgress(input: {
  client: PrismaClient;
  jobId: string;
  processedFiles: number;
  totalFiles: number;
  currentFilePath: string;
  totals: BulkTotals;
}) {
  await input.client.questionImportJob.update({
    where: { id: input.jobId },
    data: {
      processedFiles: input.processedFiles,
      insertedCount: input.totals.inserted,
      updatedCount: input.totals.updated,
      duplicateCount: input.totals.duplicate,
      reviewCount: input.totals.review,
      rejectedCount: input.totals.rejected,
      imageCount: input.totals.image,
      progressCursor: {
        mode: "bulk",
        stage: "processing_files",
        totalFiles: input.totalFiles,
        nextFileIndex: input.processedFiles,
        currentFilePath: input.currentFilePath
      }
    }
  });
}

function logBulkImportProgress(input: {
  jobId: string;
  processedFiles: number;
  totalFiles: number;
  currentFilePath: string;
  totals: BulkTotals;
  startedAtMs: number;
}) {
  const elapsed = elapsedSeconds(input.startedAtMs);
  const processedQuestions = input.totals.inserted + input.totals.updated;
  const filesPerSecond = elapsed > 0 ? input.processedFiles / elapsed : 0;
  const questionsPerSecond = elapsed > 0 ? processedQuestions / elapsed : 0;
  const remainingFiles = Math.max(input.totalFiles - input.processedFiles, 0);

  logBulkImportEvent({
    event: "bulk_import_progress",
    jobId: input.jobId,
    processedFiles: input.processedFiles,
    totalFiles: input.totalFiles,
    percent: input.totalFiles > 0 ? Number(((input.processedFiles / input.totalFiles) * 100).toFixed(2)) : 100,
    elapsedSeconds: elapsed,
    estimatedRemainingSeconds: filesPerSecond > 0 ? Math.round(remainingFiles / filesPerSecond) : null,
    filesPerSecond: Number(filesPerSecond.toFixed(2)),
    questionsPerSecond: Number(questionsPerSecond.toFixed(2)),
    insertedCount: input.totals.inserted,
    updatedCount: input.totals.updated,
    reviewCount: input.totals.review,
    rejectedCount: input.totals.rejected,
    imageCount: input.totals.image,
    currentFilePath: path.relative(process.cwd(), input.currentFilePath)
  });
}

function logBulkImportEvent(payload: Record<string, unknown>) {
  log("import.question_bulk", payload, {
    event: typeof payload.event === "string" ? payload.event : "bulk_import_event"
  });
}

function elapsedSeconds(startedAtMs: number) {
  return Number(((Date.now() - startedAtMs) / 1000).toFixed(3));
}

function collectFileWarnings(file: QuestionsJson): string[] {
  return file.questions.flatMap((question) => question.parse_warnings || []);
}

function toJson(value: unknown): Prisma.InputJsonValue {
  return sanitizeForPostgres(value ?? {}) as Prisma.InputJsonValue;
}

