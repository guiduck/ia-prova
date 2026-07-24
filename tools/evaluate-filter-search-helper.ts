import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeFilterSearchText, QUESTION_SEARCH_HELPER_VERSION } from "@/domain/filter-search";
import { searchQuestionCandidates } from "@/search/filter-search-service";

const defaultFilterHarvestRoot = "D:/ia-prova-data/tecconcursos/filter-harvest";
const defaultOrgaoStatePath = path.join(defaultFilterHarvestRoot, "state", "orgao-e-cargo.json");

const standardQueries = [
  "BB",
  "Receita Federal",
  "Petrobras",
  "Bacen",
  "SRFB",
  "Transpetro",
  "PBIO",
  "Petrobras Distribuidora",
  "BBTS"
];

type CliOptions = {
  queries: string[];
  strategy: "free_all" | "orgao_cargo_banca" | "materia_banca";
  banca?: string;
  pageSize: number;
  maxExamples: number;
  maxHelperRows: number;
  outputRoot: string;
  orgaoStatePath: string;
  bancaSnapshotPath?: string;
  officialLimit: number;
};

type OfficialFilterNode = {
  filterKind: string | null;
  rawLabel: string;
  normalizedLabel: string;
  normalizedPath: string;
  path: string[];
  aliases: string[];
  officialQuestionCount: number | null;
  countSource: string | null;
};

type OfficialFilterMatch = {
  score: number;
  filterKind: string | null;
  rawLabel: string;
  path: string[];
  aliases: string[];
  officialQuestionCount: number | null;
  countSource: string | null;
};

type QueryReport = {
  query: string;
  elapsedMs: number;
  strategy: string;
  helperVersion: string;
  totalGroups: number;
  warnings: string[];
  officialMatches: OfficialFilterMatch[];
  benchmark: ReturnType<typeof buildBenchmarkSummary>;
  topGroups: Array<{
    candidateId: string;
    label: string;
    normalizedLabel: string;
    matchTier: string;
    score: number;
    distinctQuestionCount: number;
    sourceFields: string[];
    matchedAlias?: string;
    warnings: string[];
    examples: Array<{
      questionId: string;
      banca: string | null;
      concurso: string | null;
      cargo: string | null;
      orgao: string | null;
      materiaAssunto: string | null;
      ano: number | null;
      visualAssetWarning: string;
      statementPreview: string;
    }>;
  }>;
};

type HelperSearchReport = {
  reportId: string;
  generatedAt: string;
  mode: string;
  options: CliOptions;
  officialSnapshot: {
    orgaoStatePath: string;
    bancaSnapshotPath?: string;
    officialNodeCount: number;
    warnings: string[];
  };
  notes: string[];
  results: QueryReport[];
};

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const startedAt = new Date();
  const reportId = `helper-filter-search-${safeTimestamp(startedAt)}`;
  const outputDir = path.join(options.outputRoot, reportId);
  await mkdir(outputDir, { recursive: true });

  const officialSnapshot = await loadOfficialSnapshot(options);
  const results: QueryReport[] = [];

  for (const query of options.queries) {
    const queryStartedAt = Date.now();
    const result = await searchQuestionCandidates({
      query,
      strategy: options.strategy,
      banca: options.banca,
      pageSize: options.pageSize,
      maxExamplesPerGroup: options.maxExamples,
      maxHelperRows: options.maxHelperRows
    });

    const topGroups = result.groups.map((group) => ({
      candidateId: group.candidateId,
      label: group.label,
      normalizedLabel: group.normalizedLabel,
      matchTier: group.matchTier,
      score: group.score,
      distinctQuestionCount: group.distinctQuestionCount,
      sourceFields: group.sourceFields,
      matchedAlias: group.matchedAlias,
      warnings: group.warnings,
      examples: group.examples.map((example) => ({
        questionId: example.questionId,
        banca: example.banca,
        concurso: example.concurso,
        cargo: example.cargo,
        orgao: example.orgao,
        materiaAssunto: example.materiaAssunto,
        ano: example.ano,
        visualAssetWarning: example.visualAssetWarning,
        statementPreview: example.statementPreview
      }))
    }));
    const officialMatches = searchOfficialFilters(officialSnapshot.nodes, query, options.officialLimit);

    results.push({
      query,
      elapsedMs: Date.now() - queryStartedAt,
      strategy: result.strategy,
      helperVersion: result.helperVersion,
      totalGroups: result.totalGroups,
      warnings: result.warnings,
      officialMatches,
      benchmark: buildBenchmarkSummary({ topGroups, officialMatches }),
      topGroups
    });
  }

  const report: HelperSearchReport = {
    reportId,
    generatedAt: startedAt.toISOString(),
    mode: "helper_filter_search",
    options,
    officialSnapshot: {
      orgaoStatePath: options.orgaoStatePath,
      bancaSnapshotPath: officialSnapshot.bancaSnapshotPath,
      officialNodeCount: officialSnapshot.nodes.length,
      warnings: officialSnapshot.warnings
    },
    notes: [
      "Counts are distinct question ids inside the currently backfilled QuestionSearchValue helper rows.",
      "Official TecConcursos filter nodes are loaded when local snapshots are available.",
      "Official question counts are shown only when the local official snapshot includes a count field; current harvest snapshots may contain path evidence without counts.",
      "missing_official_evidence means the helper rows are not linked to official TecConcursos path evidence yet."
    ],
    results
  };

  await writeFile(path.join(outputDir, "report.json"), JSON.stringify(report, null, 2), "utf8");
  await writeFile(path.join(outputDir, "summary.md"), renderMarkdown(report), "utf8");

  console.log(JSON.stringify({
    event: "helper_filter_search_report_written",
    reportId,
    outputDir,
    summaryPath: path.join(outputDir, "summary.md"),
    jsonPath: path.join(outputDir, "report.json"),
    queryCount: results.length
  }, null, 2));
}

function parseArgs(args: string[]): CliOptions {
  const parsed: CliOptions = {
    queries: [],
    strategy: "free_all",
    pageSize: 5,
    maxExamples: 2,
    maxHelperRows: 1000,
    outputRoot: process.env.FILTER_SEARCH_REPORT_ROOT || path.join(defaultFilterHarvestRoot, "helper-filter-search-evaluations"),
    orgaoStatePath: process.env.FILTER_SEARCH_ORGAO_STATE || defaultOrgaoStatePath,
    officialLimit: 5
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];

    if (arg === "--query") {
      parsed.queries.push(requireValue(args, ++index, arg));
    } else if (arg === "--strategy") {
      parsed.strategy = requireValue(args, ++index, arg) as CliOptions["strategy"];
    } else if (arg === "--banca") {
      parsed.banca = requireValue(args, ++index, arg);
    } else if (arg === "--page-size") {
      parsed.pageSize = Number(requireValue(args, ++index, arg));
    } else if (arg === "--max-examples") {
      parsed.maxExamples = Number(requireValue(args, ++index, arg));
    } else if (arg === "--max-helper-rows") {
      parsed.maxHelperRows = Number(requireValue(args, ++index, arg));
    } else if (arg === "--output-root") {
      parsed.outputRoot = requireValue(args, ++index, arg);
    } else if (arg === "--orgao-state") {
      parsed.orgaoStatePath = requireValue(args, ++index, arg);
    } else if (arg === "--banca-snapshot") {
      parsed.bancaSnapshotPath = requireValue(args, ++index, arg);
    } else if (arg === "--official-limit") {
      parsed.officialLimit = Number(requireValue(args, ++index, arg));
    } else if (arg === "--help") {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (parsed.queries.length === 0) parsed.queries = standardQueries;
  return parsed;
}

export function renderMarkdown(report: HelperSearchReport) {
  const lines = [
    `# Helper Filter Search Evaluation`,
    "",
    `- Report id: ${report.reportId}`,
    `- Generated at: ${report.generatedAt}`,
    `- Strategy: ${report.options.strategy}`,
    `- Banca constraint: ${report.options.banca ?? "none"}`,
    `- Helper version: ${QUESTION_SEARCH_HELPER_VERSION}`,
    `- Max helper rows/query: ${report.options.maxHelperRows}`,
    `- Page size: ${report.options.pageSize}`,
    `- Official nodes loaded: ${report.officialSnapshot.officialNodeCount}`,
    `- Official snapshot warnings: ${report.officialSnapshot.warnings.length ? report.officialSnapshot.warnings.join(", ") : "none"}`,
    "",
    "## Notes",
    "",
    ...report.notes.map((note) => `- ${note}`),
    ""
  ];

  for (const result of report.results) {
    lines.push(`## ${result.query}`, "");
    lines.push(`- Elapsed: ${result.elapsedMs}ms`);
    lines.push(`- Total groups: ${result.totalGroups}`);
    lines.push(`- Top local distinct count: ${result.benchmark.localDistinctQuestionCount}`);
    lines.push(`- Top official count: ${result.benchmark.officialQuestionCount ?? "unavailable"}`);
    lines.push(`- Divergence: ${result.benchmark.divergenceExplanation}`);
    lines.push(`- Warnings: ${result.warnings.length ? result.warnings.join(", ") : "none"}`);
    lines.push("");

    lines.push("### Official TecConcursos Matches", "");
    if (result.officialMatches.length === 0) {
      lines.push("- none", "");
    } else {
      for (const match of result.officialMatches) {
        lines.push(`- ${match.rawLabel}; kind=${match.filterKind ?? "unknown"}; score=${match.score}; officialCount=${match.officialQuestionCount ?? "unavailable"}`);
        lines.push(`  - ${match.path.join(" > ")}`);
      }
      lines.push("");
    }

    if (result.topGroups.length === 0) {
      lines.push("No helper-backed candidate groups returned for the current helper coverage.", "");
      continue;
    }

    result.topGroups.forEach((group, index) => {
      lines.push(`### ${index + 1}. ${group.label}`, "");
      lines.push(`- Match tier: ${group.matchTier}`);
      lines.push(`- Score: ${group.score}`);
      lines.push(`- Distinct question count: ${group.distinctQuestionCount}`);
      lines.push(`- Source fields: ${group.sourceFields.join(", ")}`);
      lines.push(`- Warnings: ${group.warnings.length ? group.warnings.join(", ") : "none"}`);
      lines.push("");
      for (const example of group.examples) {
        lines.push(`- Example ${example.questionId}: ${example.banca ?? "sem banca"}; ${example.concurso ?? "sem concurso"}; ${example.cargo ?? "sem cargo"}; ${example.materiaAssunto ?? "sem materia"}; ${example.ano ?? "sem ano"}; visual=${example.visualAssetWarning}`);
        lines.push(`  - ${example.statementPreview}`);
      }
      lines.push("");
    });
  }

  return `${lines.join("\n")}\n`;
}

function safeTimestamp(date: Date) {
  return date.toISOString().replace(/[:.]/g, "-");
}

function requireValue(args: string[], index: number, flag: string) {
  const value = args[index];
  if (!value) throw new Error(`Missing value for ${flag}`);
  return value;
}

function printHelp() {
  console.log(`Usage: node node_modules/tsx/dist/cli.mjs tools/evaluate-filter-search-helper.ts [options]\n\nOptions:\n  --query <text>           Query to evaluate. Repeatable. Defaults to standard query set.\n  --strategy <name>        free_all | orgao_cargo_banca | materia_banca. Default free_all.\n  --banca <text>           Optional banca AND constraint.\n  --page-size <n>          Candidate groups per query. Default 5.\n  --max-examples <n>       Examples per group. Default 2.\n  --max-helper-rows <n>    Helper rows read before grouping. Default 1000.\n  --official-limit <n>     Official filter matches per query. Default 5.\n  --orgao-state <path>     Official Orgao e cargo state JSON.\n  --banca-snapshot <path>  Optional official Banca snapshot JSON.\n  --output-root <path>     Report root. Defaults to D:/ia-prova-data/...`);
}

async function loadOfficialSnapshot(options: CliOptions) {
  const warnings: string[] = [];
  const nodes: OfficialFilterNode[] = [];

  try {
    appendNodes(nodes, await loadOfficialNodes(options.orgaoStatePath, (node) => Array.isArray(node.path) && node.path[0] === "Orgao e cargo"));
  } catch (error) {
    warnings.push(`official_orgao_state_unavailable:${String((error as Error).message ?? error)}`);
  }

  const bancaSnapshotPath = options.bancaSnapshotPath ?? await findBestBancaSnapshot(defaultFilterHarvestRoot);
  if (bancaSnapshotPath) {
    try {
      appendNodes(nodes, await loadOfficialNodes(bancaSnapshotPath, (node) => node.filterKind === "Banca" || (node.path as string[] | undefined)?.[0] === "Banca"));
    } catch (error) {
      warnings.push(`official_banca_snapshot_unavailable:${String((error as Error).message ?? error)}`);
    }
  } else {
    warnings.push("official_banca_snapshot_not_found");
  }

  return {
    nodes,
    bancaSnapshotPath,
    warnings
  };
}


function appendNodes(target: OfficialFilterNode[], source: OfficialFilterNode[]) {
  for (const node of source) target.push(node);
}
async function loadOfficialNodes(filePath: string, predicate: (node: Record<string, unknown>) => boolean) {
  const snapshot = JSON.parse(await readFile(filePath, "utf8"));
  return ((snapshot.nodes ?? []) as Record<string, unknown>[])
    .filter(predicate)
    .map(toOfficialFilterNode)
    .filter((node): node is OfficialFilterNode => Boolean(node));
}

async function findBestBancaSnapshot(outputRoot: string) {
  const runsDir = path.join(outputRoot, "runs");
  let best: { path: string; count: number } | undefined;

  try {
    const entries = await readdir(runsDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const snapshotPath = path.join(runsDir, entry.name, "snapshot.json");

      try {
        const snapshot = JSON.parse(await readFile(snapshotPath, "utf8"));
        const bancaCount = ((snapshot.nodes ?? []) as Record<string, unknown>[]).filter((node) => node.filterKind === "Banca" || (node.path as string[] | undefined)?.[0] === "Banca").length;
        if (bancaCount > (best?.count ?? 0)) best = { path: snapshotPath, count: bancaCount };
      } catch {
        // Ignore partial or incompatible harvest runs.
      }
    }
  } catch {
    return undefined;
  }

  return best?.path;
}

function toOfficialFilterNode(node: Record<string, unknown>): OfficialFilterNode | null {
  const pathSegments = Array.isArray(node.path) ? node.path.map((segment) => String(segment).trim()).filter(Boolean) : [];
  const rawLabel = String(node.rawLabel ?? pathSegments.at(-1) ?? "").trim();
  if (!rawLabel) return null;

  const countInfo = extractOfficialQuestionCount(node);

  return {
    filterKind: typeof node.filterKind === "string" ? node.filterKind : pathSegments[0] ?? null,
    rawLabel,
    normalizedLabel: normalizeFilterSearchText(rawLabel),
    normalizedPath: normalizeFilterSearchText(pathSegments.join(" > ")),
    path: pathSegments,
    aliases: buildOfficialAliases(rawLabel, pathSegments),
    officialQuestionCount: countInfo.count,
    countSource: countInfo.source
  };
}

function extractOfficialQuestionCount(node: Record<string, unknown>) {
  const candidates = [
    ["questionCount", node.questionCount],
    ["questoesCount", node.questoesCount],
    ["totalQuestions", node.totalQuestions],
    ["count", node.count]
  ] as const;

  for (const [source, value] of candidates) {
    const count = Number(value);
    if (Number.isFinite(count) && count >= 0) return { count, source };
  }

  return { count: null, source: null };
}

function buildOfficialAliases(rawLabel: string, pathSegments: string[]) {
  const aliases = new Set<string>();
  for (const value of [rawLabel, ...pathSegments]) {
    const normalized = normalizeFilterSearchText(value);
    if (normalized) aliases.add(normalized);

    const beforeDash = String(value).split(/\s+-\s+/)[0]?.trim();
    const normalizedBeforeDash = normalizeFilterSearchText(beforeDash);
    if (normalizedBeforeDash && normalizedBeforeDash.length >= 2) aliases.add(normalizedBeforeDash);

    for (const match of String(value).matchAll(/\(([^)]+)\)/g)) {
      const alias = normalizeFilterSearchText(match[1]);
      if (alias) aliases.add(alias);
    }
  }
  return [...aliases];
}

function searchOfficialFilters(nodes: OfficialFilterNode[], query: string, limit: number): OfficialFilterMatch[] {
  const normalizedQuery = normalizeFilterSearchText(query);
  const queryTokens = normalizedQuery.split(" ").filter(Boolean);
  if (!normalizedQuery) return [];

  return nodes
    .map((node) => {
      const score = scoreOfficialNode(node, normalizedQuery, queryTokens);
      return score > 0 ? {
        score,
        filterKind: node.filterKind,
        rawLabel: node.rawLabel,
        path: node.path,
        aliases: node.aliases,
        officialQuestionCount: node.officialQuestionCount,
        countSource: node.countSource
      } : null;
    })
    .filter((match): match is OfficialFilterMatch => Boolean(match))
    .sort((a, b) => b.score - a.score || a.path.length - b.path.length || a.rawLabel.localeCompare(b.rawLabel))
    .slice(0, limit);
}

function scoreOfficialNode(node: OfficialFilterNode, normalizedQuery: string, queryTokens: string[]) {
  if (node.normalizedLabel === normalizedQuery || node.aliases.includes(normalizedQuery)) return 1;
  if (node.normalizedLabel.startsWith(`${normalizedQuery} `)) return 0.96;

  const compactQuery = normalizedQuery.replace(/\s+/g, "");
  if (compactQuery.length <= 2) return 0;

  if (node.normalizedLabel.includes(normalizedQuery)) return 0.9;
  if (node.normalizedPath.includes(normalizedQuery)) return 0.82;
  if (queryTokens.length > 0 && queryTokens.every((token) => node.normalizedPath.split(" ").includes(token))) return 0.68;
  return 0;
}

function buildBenchmarkSummary(result: {
  topGroups: Array<{ distinctQuestionCount: number; label: string }>;
  officialMatches: OfficialFilterMatch[];
}) {
  const localDistinctQuestionCount = result.topGroups[0]?.distinctQuestionCount ?? 0;
  const officialQuestionCount = result.officialMatches.find((match) => match.officialQuestionCount !== null)?.officialQuestionCount ?? null;
  const officialLabel = result.officialMatches[0]?.rawLabel ?? null;

  if (officialQuestionCount === null) {
    return {
      localDistinctQuestionCount,
      officialQuestionCount,
      officialLabel,
      divergence: null,
      divergenceExplanation: result.officialMatches.length
        ? "official_filter_match_found_but_count_unavailable_in_snapshot"
        : "official_filter_match_not_found_for_query"
    };
  }

  const divergence = localDistinctQuestionCount - officialQuestionCount;
  return {
    localDistinctQuestionCount,
    officialQuestionCount,
    officialLabel,
    divergence,
    divergenceExplanation: divergence === 0
      ? "local_distinct_count_matches_official_count"
      : "local_distinct_count_differs_from_official_count"
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}


