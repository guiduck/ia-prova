import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { PrismaClient, type QuestionFacetKind } from "@prisma/client";
import { log } from "@/lib/logger";
import { prisma as defaultPrisma } from "@/lib/prisma";

type FacetRefreshSummary = {
  kind: QuestionFacetKind;
  values: number;
  questionCount: number;
};

type FacetRefreshOptions = {
  batchSize?: number;
  progressEveryBatches?: number;
  resume?: boolean;
  stateFile?: string;
};

type QuestionFacetScanRow = {
  source_name: string;
  source_question_id: string;
  materia_assunto: string | null;
  cargo: string | null;
  ano: number | null;
  concurso: string | null;
  banca: string | null;
  availability_status: string;
};

type FacetRecord = {
  kind: QuestionFacetKind;
  value: string;
  count: number;
};

type FacetMaps = Record<QuestionFacetKind, Map<string, number>>;

type FacetScanCursor = {
  sourceName: string;
  sourceQuestionId: string;
};

type SerializedFacetRefreshState = {
  version: 1;
  cursor: FacetScanCursor | null;
  scannedQuestions: number;
  batchCount: number;
  maps: Record<QuestionFacetKind, Array<[string, number]>>;
};

const DEFAULT_BATCH_SIZE = 10_000;
const DEFAULT_PROGRESS_EVERY_BATCHES = 10;
const FACET_INSERT_BATCH_SIZE = 1_000;
const DEFAULT_STATE_FILE = path.join(process.cwd(), "logs", "question-filter-facets-state.json");
const FACET_SCAN_MAX_RETRIES = 60;
const FACET_SCAN_RETRY_DELAY_MS = 5_000;
const facetKinds: QuestionFacetKind[] = ["materia", "cargo", "ano", "concurso", "banca", "status"];

export async function refreshQuestionFilterFacets(
  client: PrismaClient = defaultPrisma,
  options: FacetRefreshOptions = {}
) {
  const startedAt = Date.now();
  const batchSize = options.batchSize ?? DEFAULT_BATCH_SIZE;
  const progressEveryBatches = options.progressEveryBatches ?? DEFAULT_PROGRESS_EVERY_BATCHES;
  const stateFile = options.stateFile ?? DEFAULT_STATE_FILE;
  const resumedState = options.resume ? await loadFacetRefreshState(stateFile) : null;
  const maps = resumedState?.maps ?? createFacetMaps();
  let cursor: FacetScanCursor | null = resumedState?.cursor ?? null;
  let scannedQuestions = resumedState?.scannedQuestions ?? 0;
  let batchCount = resumedState?.batchCount ?? 0;

  log(
    "import.question_filter_facets",
    {
      batchSize,
      progressEveryBatches,
      resume: Boolean(options.resume),
      resumed: Boolean(resumedState),
      stateFile,
      cursor,
      scannedQuestions,
      batchCount
    },
    { event: "question_filter_facets_refresh_started" }
  );

  while (true) {
    const rows = await fetchFacetScanRowsWithRetry(client, cursor, batchSize, {
      attempt: 0,
      batchCount,
      scannedQuestions,
      stateFile
    });

    if (rows.length === 0) {
      break;
    }

    batchCount += 1;
    scannedQuestions += rows.length;
    const lastRow = rows[rows.length - 1];
    cursor = lastRow
      ? {
          sourceName: lastRow.source_name,
          sourceQuestionId: lastRow.source_question_id
        }
      : cursor;

    for (const row of rows) {
      addFacetValue(maps.materia, row.materia_assunto);
      addFacetValue(maps.cargo, row.cargo);
      addFacetValue(maps.ano, row.ano === null ? null : String(row.ano));
      addFacetValue(maps.concurso, row.concurso);
      addFacetValue(maps.banca, normalizeBancaFacetValue(row.banca));
      addFacetValue(maps.status, row.availability_status);
    }

    if (batchCount % progressEveryBatches === 0) {
      await saveFacetRefreshState(stateFile, {
        cursor,
        scannedQuestions,
        batchCount,
        maps
      });

      log(
        "import.question_filter_facets",
        {
          batchCount,
          scannedQuestions,
          elapsedSeconds: elapsedSeconds(startedAt),
          stateFile,
          facetValueCounts: facetValueCounts(maps)
        },
        { event: "question_filter_facets_scan_progress" }
      );
    }
  }

  await saveFacetRefreshState(stateFile, {
    cursor,
    scannedQuestions,
    batchCount,
    maps
  });

  const records = toFacetRecords(maps);

  log(
    "import.question_filter_facets",
    {
      scannedQuestions,
      batchCount,
      records: records.length,
      elapsedSeconds: elapsedSeconds(startedAt),
      stateFile
    },
    { event: "question_filter_facets_replace_started" }
  );

  await replaceFacetRecords(client, records);

  const summaries = await client.$queryRaw<Array<{ kind: QuestionFacetKind; values: bigint; question_count: bigint }>>`
    SELECT kind, COUNT(*) AS values, SUM(question_count)::bigint AS question_count
    FROM question_filter_facets
    GROUP BY kind
    ORDER BY kind
  `;

  await removeFacetRefreshState(stateFile);

  log(
    "import.question_filter_facets",
    {
      scannedQuestions,
      batchCount,
      records: records.length,
      elapsedSeconds: elapsedSeconds(startedAt)
    },
    { event: "question_filter_facets_refresh_completed" }
  );

  return {
    durationMs: Date.now() - startedAt,
    scannedQuestions,
    batches: batchCount,
    facets: summaries.map((summary): FacetRefreshSummary => ({
      kind: summary.kind,
      values: Number(summary.values),
      questionCount: Number(summary.question_count)
    }))
  };
}

async function fetchFacetScanRowsWithRetry(
  client: PrismaClient,
  cursor: FacetScanCursor | null,
  batchSize: number,
  context: {
    attempt: number;
    batchCount: number;
    scannedQuestions: number;
    stateFile: string;
  }
): Promise<QuestionFacetScanRow[]> {
  try {
    return await fetchFacetScanRows(client, cursor, batchSize);
  } catch (error) {
    if (!isRecoverableDatabaseError(error) || context.attempt >= FACET_SCAN_MAX_RETRIES) {
      throw error;
    }

    log(
      "import.question_filter_facets",
      {
        attempt: context.attempt + 1,
        maxRetries: FACET_SCAN_MAX_RETRIES,
        retryDelayMs: FACET_SCAN_RETRY_DELAY_MS,
        batchCount: context.batchCount,
        scannedQuestions: context.scannedQuestions,
        cursor,
        stateFile: context.stateFile,
        error: error instanceof Error ? { name: error.name, message: error.message } : error
      },
      { event: "question_filter_facets_scan_retry" }
    );

    await client.$disconnect().catch(() => undefined);
    await sleep(FACET_SCAN_RETRY_DELAY_MS);

    return fetchFacetScanRowsWithRetry(client, cursor, batchSize, {
      ...context,
      attempt: context.attempt + 1
    });
  }
}
async function fetchFacetScanRows(client: PrismaClient, cursor: FacetScanCursor | null, batchSize: number) {
  if (cursor) {
    return client.$queryRaw<QuestionFacetScanRow[]>`
      SELECT source_name, source_question_id, materia_assunto, cargo, ano, concurso, banca, availability_status::text
      FROM questions
      WHERE source_name IS NOT NULL
        AND source_question_id IS NOT NULL
        AND (
          source_name > ${cursor.sourceName}
          OR (source_name = ${cursor.sourceName} AND source_question_id > ${cursor.sourceQuestionId})
        )
      ORDER BY source_name, source_question_id
      LIMIT ${batchSize}
    `;
  }

  return client.$queryRaw<QuestionFacetScanRow[]>`
    SELECT source_name, source_question_id, materia_assunto, cargo, ano, concurso, banca, availability_status::text
    FROM questions
    WHERE source_name IS NOT NULL
      AND source_question_id IS NOT NULL
    ORDER BY source_name, source_question_id
    LIMIT ${batchSize}
  `;
}
function createFacetMaps(): FacetMaps {
  return {
    materia: new Map(),
    cargo: new Map(),
    ano: new Map(),
    concurso: new Map(),
    banca: new Map(),
    status: new Map()
  };
}

export function normalizeBancaFacetValue(rawValue: string | null | undefined) {
  const value = rawValue?.trim();

  if (!value) {
    return undefined;
  }

  const normalized = value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
  const canonicalBancas: Array<[RegExp, string]> = [
    [/\bCEBRASPE\b|\bCESPE\b/, "CEBRASPE (CESPE)"],
    [/\bCESGRANRIO\b/, "CESGRANRIO"],
    [/\bFGV\b|FUNDACAO GETULIO VARGAS/, "FGV"],
    [/\bFCC\b|FUNDACAO CARLOS CHAGAS/, "FCC"],
    [/\bVUNESP\b/, "VUNESP"],
    [/INSTITUTO\s+AOCP|\bAOCP\b/, "Instituto AOCP"],
    [/\bIBFC\b/, "IBFC"],
    [/\bIDECAN\b/, "IDECAN"],
    [/\bIADES\b/, "IADES"],
    [/\bQUADRIX\b/, "QUADRIX"],
    [/\bFUNDATEC\b/, "FUNDATEC"],
    [/\bSELECON\b/, "SELECON"],
    [/\bCONSULPLAN\b/, "CONSULPLAN"],
    [/\bFADESP\b/, "FADESP"],
    [/\bFEPESE\b/, "FEPESE"]
  ];

  for (const [pattern, canonical] of canonicalBancas) {
    if (pattern.test(normalized)) {
      return canonical;
    }
  }

  return value;
}

function addFacetValue(map: Map<string, number>, rawValue: string | null | undefined) {
  const value = rawValue?.trim();

  if (!value) {
    return;
  }

  map.set(value, (map.get(value) ?? 0) + 1);
}

function facetValueCounts(maps: FacetMaps) {
  return Object.fromEntries(facetKinds.map((kind) => [kind, maps[kind].size]));
}

function toFacetRecords(maps: FacetMaps): FacetRecord[] {
  return facetKinds.flatMap((kind) =>
    [...maps[kind].entries()].map(([value, count]) => ({
      kind,
      value,
      count
    }))
  );
}

async function replaceFacetRecords(client: PrismaClient, records: FacetRecord[]) {
  await client.questionFilterFacet.deleteMany();

  for (let index = 0; index < records.length; index += FACET_INSERT_BATCH_SIZE) {
    const batch = records.slice(index, index + FACET_INSERT_BATCH_SIZE);

    await client.questionFilterFacet.createMany({
      data: batch
    });

    if ((index + FACET_INSERT_BATCH_SIZE) % (FACET_INSERT_BATCH_SIZE * 20) === 0) {
      log(
        "import.question_filter_facets",
        {
          insertedRecords: Math.min(index + FACET_INSERT_BATCH_SIZE, records.length),
          totalRecords: records.length
        },
        { event: "question_filter_facets_replace_progress" }
      );
    }
  }
}

async function loadFacetRefreshState(stateFile: string) {
  try {
    const raw = await readFile(stateFile, "utf8");
    const state = JSON.parse(raw) as SerializedFacetRefreshState;

    if (state.version !== 1) {
      throw new Error(`unsupported_question_filter_facet_state_version:${state.version}`);
    }

    return {
      cursor: state.cursor,
      scannedQuestions: state.scannedQuestions,
      batchCount: state.batchCount,
      maps: deserializeFacetMaps(state.maps)
    };
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
      log(
        "import.question_filter_facets",
        { stateFile },
        { event: "question_filter_facets_resume_state_missing" }
      );

      return null;
    }

    throw error;
  }
}

async function saveFacetRefreshState(
  stateFile: string,
  state: {
    cursor: FacetScanCursor | null;
    scannedQuestions: number;
    batchCount: number;
    maps: FacetMaps;
  }
) {
  await mkdir(path.dirname(stateFile), { recursive: true });

  const serialized: SerializedFacetRefreshState = {
    version: 1,
    cursor: state.cursor,
    scannedQuestions: state.scannedQuestions,
    batchCount: state.batchCount,
    maps: serializeFacetMaps(state.maps)
  };
  const tempFile = `${stateFile}.tmp`;

  await unlink(tempFile).catch((error: unknown) => {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
      return;
    }

    throw error;
  });
  await writeFile(tempFile, JSON.stringify(serialized), "utf8");
  await rename(tempFile, stateFile);
}

async function removeFacetRefreshState(stateFile: string) {
  await unlink(stateFile).catch((error: unknown) => {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
      return;
    }

    throw error;
  });
}

function serializeFacetMaps(maps: FacetMaps): SerializedFacetRefreshState["maps"] {
  return {
    materia: [...maps.materia.entries()],
    cargo: [...maps.cargo.entries()],
    ano: [...maps.ano.entries()],
    concurso: [...maps.concurso.entries()],
    banca: [...maps.banca.entries()],
    status: [...maps.status.entries()]
  };
}

function deserializeFacetMaps(serialized: SerializedFacetRefreshState["maps"]): FacetMaps {
  return {
    materia: new Map(serialized.materia),
    cargo: new Map(serialized.cargo),
    ano: new Map(serialized.ano),
    concurso: new Map(serialized.concurso),
    banca: new Map(serialized.banca ?? []),
    status: new Map(serialized.status)
  };
}

function isRecoverableDatabaseError(error: unknown) {
  if (!error || typeof error !== "object") {
    return false;
  }

  const maybeError = error as { code?: unknown; message?: unknown };
  const message = typeof maybeError.message === "string" ? maybeError.message : "";

  return maybeError.code === "P1017"
    || maybeError.code === "P1001"
    || message.includes("Server has closed the connection")
    || message.includes("Can't reach database server")
    || message.includes("database system is in recovery mode")
    || message.includes("database system is not yet accepting connections")
    || message.includes("connection to server was lost");
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
function elapsedSeconds(startedAt: number) {
  return Number(((Date.now() - startedAt) / 1000).toFixed(3));
}





