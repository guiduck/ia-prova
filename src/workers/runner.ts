import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createImportJob, runQuestionImportJob } from "@/import/question-import";
import { hydrateQuestionAssets } from "@/import/question-assets-hydrate";
import { runBulkQuestionImportJob } from "@/import/question-bulk-import";
import { refreshQuestionFilterFacets } from "@/import/question-filter-facets";
import { createOpenAIEmbeddingProvider } from "@/lib/ai/openai-embedding";
import { log, logError } from "@/lib/logger";
import { computeCorpusSnapshot } from "@/rag/corpus-snapshot";
import { evaluateGeneratedQuestionQualityBatch } from "@/rag/generated-quality";
import { generateQuestionEmbeddings } from "@/rag/question-embedding";
import { runQuestionSearchValuesBackfill } from "@/search/question-search-backfill";

type WorkerName =
  | "noop"
  | "question_import"
  | "question_import_bulk"
  | "question_assets_hydrate"
  | "question_filter_facets"
  | "question_search_values"
  | "question_embedding"
  | "corpus_snapshot_recompute"
  | "generated_question_quality_evaluation";

type WorkerContext = {
  args: string[];
};

const workers: Record<WorkerName, (context: WorkerContext) => Promise<void>> = {
  noop: async () => {
    log("worker.runner", "ia-prova worker noop completed", { event: "worker_noop_completed" });
  },
  question_import: async ({ args }) => {
    const parsed = parseQuestionImportArgs(args);
    const jobId =
      parsed.jobId ||
      (
        await createImportJob({
          inputPath: parsed.inputPath,
          sourceName: parsed.sourceName,
          sourceUrl: parsed.sourceUrl,
          sourceType: parsed.sourceType,
          licenseStatus: parsed.licenseStatus,
          notes: parsed.notes,
          operatorUserId: parsed.operatorUserId
        })
      ).id;

    const job = await runQuestionImportJob({
      jobId,
      limit: parsed.limit,
      force: parsed.force
    });

    log("worker.runner", {
      event: "question_import_completed",
      context: importJobSummary(job)
    });
  },
  question_import_bulk: async ({ args }) => {
    const parsed = parseQuestionImportArgs(args);
    const jobId =
      parsed.jobId ||
      (
        await createImportJob({
          inputPath: parsed.inputPath,
          sourceName: parsed.sourceName,
          sourceUrl: parsed.sourceUrl,
          sourceType: parsed.sourceType,
          licenseStatus: parsed.licenseStatus,
          notes: parsed.notes,
          operatorUserId: parsed.operatorUserId
        })
      ).id;

    const job = await runBulkQuestionImportJob({
      jobId,
      offset: parsed.offset,
      limit: parsed.limit,
      progressEveryFiles: parsed.progressEveryFiles,
      force: parsed.force
    });

    log("worker.runner", {
      event: "question_import_bulk_completed",
      context: {
        mode: "bulk",
        ...importJobSummary(job)
      }
    });
  },
  question_assets_hydrate: async ({ args }) => {
    const parsed = parseQuestionAssetsHydrateArgs(args);
    const result = await hydrateQuestionAssets({
      inputPath: parsed.inputPath,
      sourceName: parsed.sourceName,
      offset: parsed.offset,
      limit: parsed.limit,
      progressEveryFiles: parsed.progressEveryFiles
    });

    log("worker.runner", {
      event: "question_assets_hydrate_completed",
      context: {
        ok: true,
        ...result
      }
    });
  },
  question_filter_facets: async ({ args }) => {
    const parsed = parseQuestionFilterFacetArgs(args);
    const result = await refreshQuestionFilterFacets(undefined, {
      batchSize: parsed.batchSize,
      progressEveryBatches: parsed.progressEveryBatches,
      resume: parsed.resume,
      stateFile: parsed.stateFile
    });

    log("worker.runner", {
      event: "question_filter_facets_completed",
      context: {
        ok: true,
        mode: "question_filter_facets",
        ...result
      }
    });
  },
  question_search_values: async ({ args }) => {
    const parsed = parseQuestionSearchValuesArgs(args);
    const result = await runQuestionSearchValuesBackfill(parsed);

    log("worker.runner", {
      event: "question_search_values_completed",
      context: {
        ok: true,
        mode: "question_search_values",
        ...result
      }
    });
  },
  question_embedding: async ({ args }) => {
    const parsed = parseGenericWorkerArgs(args);
    const provider = createOpenAIEmbeddingProvider();
    const result = await generateQuestionEmbeddings({
      provider,
      limit: parsed.limit
    });

    log("worker.runner", { event: "question_embedding_completed", context: result });
  },
  corpus_snapshot_recompute: async ({ args }) => {
    const parsed = parseGenericWorkerArgs(args);
    const provider = createOpenAIEmbeddingProvider();
    const snapshot = await computeCorpusSnapshot({
      filters: parsed.filters,
      embeddingProvider: provider.provider,
      embeddingModel: provider.model,
      embeddingDimensions: parsed.dimensions ?? provider.dimensions
    });

    log("worker.runner", {
      event: "corpus_snapshot_recomputed",
      context: {
        snapshotId: snapshot.id,
        signatureHash: snapshot.signatureHash,
        approvedQuestionCount: snapshot.approvedQuestionCount
      }
    });
  },
  generated_question_quality_evaluation: async ({ args }) => {
    const parsed = parseGenericWorkerArgs(args);
    const result = await evaluateGeneratedQuestionQualityBatch({ limit: parsed.limit });

    log("worker.runner", { event: "generated_question_quality_evaluation_completed", context: result });
  }
};

async function main() {
  loadLocalEnv();

  const requested = (process.argv[2] || "noop") as WorkerName;
  const worker = workers[requested];

  if (!worker) {
    const available = Object.keys(workers).join(", ");
    throw new Error(`Unknown worker "${requested}". Available workers: ${available}`);
  }

  await worker({ args: process.argv.slice(3) });
}

main().catch((error) => {
  logError("worker.runner", error, { event: "worker_failed" });
  process.exitCode = 1;
});

function importJobSummary(job: {
  id: string;
  status: string;
  totalFiles: number;
  processedFiles: number;
  insertedCount: number;
  updatedCount: number;
  duplicateCount: number;
  reviewCount: number;
  rejectedCount: number;
  imageCount: number;
}) {
  return {
    ok: true,
    jobId: job.id,
    status: job.status,
    totalFiles: job.totalFiles,
    processedFiles: job.processedFiles,
    insertedCount: job.insertedCount,
    updatedCount: job.updatedCount,
    duplicateCount: job.duplicateCount,
    reviewCount: job.reviewCount,
    rejectedCount: job.rejectedCount,
    imageCount: job.imageCount
  };
}

function loadLocalEnv() {
  const envPath = path.join(process.cwd(), ".env");

  if (!existsSync(envPath)) {
    return;
  }

  const content = readFileSync(envPath, "utf8");

  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const separatorIndex = trimmed.indexOf("=");

    if (separatorIndex <= 0) {
      continue;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    const rawValue = trimmed.slice(separatorIndex + 1).trim();
    const value = rawValue.replace(/^(['"])(.*)\1$/, "$2");

    process.env[key] ??= value;
  }
}

function parseQuestionImportArgs(args: string[]) {
  const parsed: {
    jobId?: string;
    inputPath?: string;
    sourceName: string;
    sourceUrl?: string;
    sourceType: "official_public" | "licensed_partner" | "user_export" | "authored" | "ai_generated";
    licenseStatus: "permitted" | "pending_review" | "blocked";
    notes?: string;
    operatorUserId?: string;
    offset?: number;
    limit?: number;
    progressEveryFiles?: number;
    force?: boolean;
  } = {
    sourceName: "TecConcursos",
    sourceType: "user_export",
    licenseStatus: "permitted"
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];

    if (arg === "--job-id") {
      parsed.jobId = requireValue(args, ++index, arg);
    } else if (arg === "--input") {
      parsed.inputPath = requireValue(args, ++index, arg);
    } else if (arg === "--source-name") {
      parsed.sourceName = requireValue(args, ++index, arg);
    } else if (arg === "--source-url") {
      parsed.sourceUrl = requireValue(args, ++index, arg);
    } else if (arg === "--source-type") {
      parsed.sourceType = requireValue(args, ++index, arg) as typeof parsed.sourceType;
    } else if (arg === "--license-status") {
      parsed.licenseStatus = requireValue(args, ++index, arg) as typeof parsed.licenseStatus;
    } else if (arg === "--notes") {
      parsed.notes = requireValue(args, ++index, arg);
    } else if (arg === "--operator-user-id") {
      parsed.operatorUserId = requireValue(args, ++index, arg);
    } else if (arg === "--offset") {
      parsed.offset = Number(requireValue(args, ++index, arg));
    } else if (arg === "--limit") {
      parsed.limit = Number(requireValue(args, ++index, arg));
    } else if (arg === "--progress-every") {
      parsed.progressEveryFiles = Number(requireValue(args, ++index, arg));
    } else if (arg === "--force") {
      parsed.force = true;
    } else if (arg === "--") {
      continue;
    } else {
      throw new Error(`Unknown question_import argument: ${arg}`);
    }
  }

  if (!parsed.jobId && !parsed.inputPath) {
    throw new Error("question_import_requires_job_id_or_input");
  }

  return parsed as typeof parsed & { inputPath: string };
}

function parseQuestionAssetsHydrateArgs(args: string[]) {
  const parsed: {
    inputPath?: string;
    sourceName: string;
    offset?: number;
    limit?: number;
    progressEveryFiles?: number;
  } = {
    sourceName: "TecConcursos"
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];

    if (arg === "--input") {
      parsed.inputPath = requireValue(args, ++index, arg);
    } else if (arg === "--source-name") {
      parsed.sourceName = requireValue(args, ++index, arg);
    } else if (arg === "--offset") {
      parsed.offset = Number(requireValue(args, ++index, arg));
    } else if (arg === "--limit") {
      parsed.limit = Number(requireValue(args, ++index, arg));
    } else if (arg === "--progress-every") {
      parsed.progressEveryFiles = Number(requireValue(args, ++index, arg));
    } else if (arg === "--") {
      continue;
    } else {
      throw new Error(`Unknown question_assets_hydrate argument: ${arg}`);
    }
  }

  if (!parsed.inputPath) {
    throw new Error("question_assets_hydrate_requires_input");
  }

  return parsed as typeof parsed & { inputPath: string };
}

function parseQuestionFilterFacetArgs(args: string[]) {
  const parsed: {
    batchSize?: number;
    progressEveryBatches?: number;
    resume?: boolean;
    stateFile?: string;
  } = {};

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];

    if (arg === "--batch-size") {
      parsed.batchSize = Number(requireValue(args, ++index, arg));
    } else if (arg === "--progress-every") {
      parsed.progressEveryBatches = Number(requireValue(args, ++index, arg));
    } else if (arg === "--resume") {
      parsed.resume = true;
    } else if (arg === "--state-file") {
      parsed.stateFile = requireValue(args, ++index, arg);
    } else if (arg === "--") {
      continue;
    } else {
      throw new Error(`Unknown question_filter_facets argument: ${arg}`);
    }
  }

  return parsed;
}

function parseQuestionSearchValuesArgs(args: string[]) {
  const parsed: {
    dryRun?: boolean;
    limit?: number;
    offset?: number;
    cursor?: string;
    resume?: boolean;
    helperVersion?: string;
    progressEvery?: number;
  } = { dryRun: true };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];

    if (arg === "--dry-run") {
      parsed.dryRun = true;
    } else if (arg === "--apply") {
      parsed.dryRun = false;
    } else if (arg === "--limit") {
      parsed.limit = Number(requireValue(args, ++index, arg));
    } else if (arg === "--offset") {
      parsed.offset = Number(requireValue(args, ++index, arg));
    } else if (arg === "--cursor") {
      parsed.cursor = requireValue(args, ++index, arg);
    } else if (arg === "--resume") {
      parsed.resume = true;
    } else if (arg === "--helper-version") {
      parsed.helperVersion = requireValue(args, ++index, arg);
    } else if (arg === "--progress-every") {
      parsed.progressEvery = Number(requireValue(args, ++index, arg));
    } else if (arg === "--") {
      continue;
    } else {
      throw new Error(`Unknown question_search_values argument: ${arg}`);
    }
  }

  return parsed;
}
function requireValue(args: string[], index: number, flag: string) {
  const value = args[index];

  if (!value) {
    throw new Error(`Missing value for ${flag}`);
  }

  return value;
}

function parseGenericWorkerArgs(args: string[]) {
  const parsed: {
    limit?: number;
    dimensions?: number;
    filters: Record<string, string>;
  } = {
    filters: {}
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];

    if (arg === "--limit") {
      parsed.limit = Number(requireValue(args, ++index, arg));
    } else if (arg === "--dimensions") {
      parsed.dimensions = Number(requireValue(args, ++index, arg));
    } else if (arg === "--concurso") {
      parsed.filters.concurso = requireValue(args, ++index, arg);
    } else if (arg === "--cargo") {
      parsed.filters.cargo = requireValue(args, ++index, arg);
    } else if (arg === "--banca") {
      parsed.filters.banca = requireValue(args, ++index, arg);
    } else if (arg === "--materia") {
      parsed.filters.materia = requireValue(args, ++index, arg);
    } else if (arg === "--topic") {
      parsed.filters.topic = requireValue(args, ++index, arg);
    } else if (arg === "--") {
      continue;
    } else {
      throw new Error(`Unknown worker argument: ${arg}`);
    }
  }

  return parsed;
}






