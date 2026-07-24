import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { parseArgs } from "node:util";
import { PrismaClient } from "@prisma/client";

const DEFAULT_DATABASE_URL = "postgres://ia_prova:ia_prova@localhost:5432/ia_prova";
const DEFAULT_OUTPUT_ROOT = "D:\\ia-prova-data\\tecconcursos\\filter-harvest";
const DEFAULT_ORGAO_STATE = path.join(DEFAULT_OUTPUT_ROOT, "state", "orgao-e-cargo.json");
const DEFAULT_AUDIT_DIR = path.join(DEFAULT_OUTPUT_ROOT, "search-simulations");
const DEFAULT_LIMIT = 10;
const DEFAULT_SAMPLE_ROWS = 100000;
const DEFAULT_QUERIES = [
  "Banco do Brasil",
  "BB",
  "Agente Comercial",
  "TJ AM",
  "Biblioteconomia",
  "Petrobras",
  "PPNS",
  "AdministraÃ§Ã£o",
  "Receita Federal",
  "Analista JudiciÃ¡rio"
];

const QUESTION_FIELDS = [
  {
    key: "raw_orgao_cargo",
    label: "raw_payload.orgao_cargo",
    expression: "raw_payload->>'orgao_cargo'",
    groupable: true
  },
  { key: "orgao", label: "questions.orgao", expression: "orgao", groupable: true },
  { key: "cargo", label: "questions.cargo", expression: "cargo", groupable: true },
  { key: "concurso", label: "questions.concurso", expression: "concurso", groupable: true },
  {
    key: "area_especialidade",
    label: "questions.area_especialidade",
    expression: "area_especialidade",
    groupable: true
  },
  {
    key: "materia_assunto",
    label: "questions.materia_assunto",
    expression: "materia_assunto",
    groupable: true
  },
  { key: "banca", label: "questions.banca", expression: "banca", groupable: true }
];

const FACET_KINDS = ["materia", "cargo", "concurso", "banca"];

function parseCli() {
  return parseArgs({
    options: {
      query: { type: "string", short: "q", multiple: true },
      queries: { type: "string" },
      "orgao-state": { type: "string", default: DEFAULT_ORGAO_STATE },
      "banca-snapshot": { type: "string" },
      "output-dir": { type: "string", default: DEFAULT_AUDIT_DIR },
      limit: { type: "string", default: String(DEFAULT_LIMIT) },
      "sample-rows": { type: "string", default: String(DEFAULT_SAMPLE_ROWS) },
      help: { type: "boolean", short: "h" }
    },
    allowPositionals: true
  });
}

async function main() {
  const cli = parseCli();
  process.env.DATABASE_URL ??= DEFAULT_DATABASE_URL;

  if (cli.values.help) {
    printHelp();
    return;
  }

  const queries = normalizeQueries([
    ...(cli.values.query ?? []),
    ...(cli.values.queries ? cli.values.queries.split(",") : []),
    ...cli.positionals
  ]);
  const effectiveQueries = queries.length > 0 ? queries : DEFAULT_QUERIES;
  const limit = toPositiveInt(cli.values.limit, DEFAULT_LIMIT);
  const sampleRows = toNonNegativeInt(cli.values["sample-rows"], DEFAULT_SAMPLE_ROWS);
  const runId = `filter-search-simulation-${new Date().toISOString().replace(/[:.]/g, "-")}`;
  const runDir = path.join(cli.values["output-dir"], runId);

  await mkdir(runDir, { recursive: true });

  console.log(`[search-sim:load_official_filters] ${cli.values["orgao-state"]}`);
  const officialOrgaoNodes = await loadOfficialOrgaoNodes(cli.values["orgao-state"]);
  const bancaSnapshotPath = cli.values["banca-snapshot"] ?? await findBestBancaSnapshot(DEFAULT_OUTPUT_ROOT);
  const officialBancaNodes = bancaSnapshotPath ? await loadOfficialBancaNodes(bancaSnapshotPath) : [];
  const officialNodes = [...officialOrgaoNodes, ...officialBancaNodes];

  console.log(`[search-sim:official_counts] ${JSON.stringify({
    orgaoCargo: officialOrgaoNodes.length,
    banca: officialBancaNodes.length,
    queries: effectiveQueries.length,
    sampleRows
  })}`);

  const prisma = new PrismaClient();

  try {
    const queryReports = [];

    for (const query of effectiveQueries) {
      console.log(`[search-sim:query_started] ${JSON.stringify({ query })}`);
      const queryParts = extractQueryParts(query);
      const [officialMatches, questionFieldMatches, facetMatches, partCoverage] = await Promise.all([
        searchOfficialFilters(officialNodes, query, limit),
        searchQuestionFields(prisma, query, { limit, sampleRows }),
        searchFacets(prisma, query, limit),
        buildPartCoverage(prisma, officialNodes, queryParts, { limit: Math.min(limit, 5), sampleRows })
      ]);

      queryReports.push({
        query,
        normalizedQuery: normalizeText(query),
        queryParts,
        officialMatches,
        questionFieldMatches,
        facetMatches,
        partCoverage,
        recommendation: recommendQueryStrategy({ officialMatches, questionFieldMatches, facetMatches })
      });
    }

    const report = {
      schemaVersion: 1,
      runId,
      generatedAt: new Date().toISOString(),
      inputs: {
        orgaoState: cli.values["orgao-state"],
        bancaSnapshotPath,
        limit,
        sampleRows,
        queries: effectiveQueries
      },
      officialCounts: {
        orgaoCargo: officialOrgaoNodes.length,
        banca: officialBancaNodes.length
      },
      queryReports
    };

    await writeFile(path.join(runDir, "search-simulation.json"), JSON.stringify(report, null, 2), "utf8");
    await writeFile(path.join(runDir, "summary.md"), renderMarkdown(report), "utf8");

    console.log(`[search-sim:written] ${runDir}`);
    console.log(`Filter search simulation written: ${path.join(runDir, "summary.md")}`);
  } finally {
    await prisma.$disconnect();
  }
}

function printHelp() {
  console.log(`
Usage:
  npm.cmd run simulate:filter-search -- --query "Banco do Brasil" --query "TJ AM"
  npm.cmd run simulate:filter-search -- --queries "BB,Petrobras,AdministraÃ§Ã£o"

Options:
  --query, -q <term>       Search term. Can be repeated.
  --queries <csv>          Comma-separated search terms.
  --limit <number>         Rows per section. Default ${DEFAULT_LIMIT}.
  --sample-rows <number>   Question rows sampled before grouping. Use 0 for full table. Default ${DEFAULT_SAMPLE_ROWS}.
  --orgao-state <path>     Official Orgao e cargo harvest state.
  --banca-snapshot <path>  Optional official Banca snapshot. Auto-detected when omitted.
  --output-dir <path>      Output directory. Defaults to D: search-simulations folder.
`);
}

async function loadOfficialOrgaoNodes(statePath) {
  const state = JSON.parse(await readFile(statePath, "utf8"));
  return (state.nodes ?? [])
    .filter((node) => Array.isArray(node.path) && node.path[0] === "Orgao e cargo")
    .map(toOfficialNode)
    .filter(Boolean);
}

async function loadOfficialBancaNodes(snapshotPath) {
  const snapshot = JSON.parse(await readFile(snapshotPath, "utf8"));
  return (snapshot.nodes ?? [])
    .filter((node) => node.filterKind === "Banca" || node.path?.[0] === "Banca")
    .map(toOfficialNode)
    .filter(Boolean);
}

async function findBestBancaSnapshot(outputRoot) {
  const runsDir = path.join(outputRoot, "runs");
  let best = null;

  try {
    const entries = await readdir(runsDir, { withFileTypes: true });

    for (const entry of entries) {
      if (!entry.isDirectory()) {
        continue;
      }

      const snapshotPath = path.join(runsDir, entry.name, "snapshot.json");

      try {
        const snapshot = JSON.parse(await readFile(snapshotPath, "utf8"));
        const bancaCount = (snapshot.nodes ?? []).filter((node) => node.filterKind === "Banca" || node.path?.[0] === "Banca").length;

        if (bancaCount > (best?.count ?? 0)) {
          best = { path: snapshotPath, count: bancaCount };
        }
      } catch {
        // Ignore incomplete harvest runs.
      }
    }
  } catch {
    return null;
  }

  return best?.path ?? null;
}

function toOfficialNode(node) {
  const pathSegments = (node.path ?? []).map((segment) => String(segment).trim()).filter(Boolean);
  const rawLabel = String(node.rawLabel ?? pathSegments.at(-1) ?? "").trim();

  if (!rawLabel) {
    return null;
  }

  return {
    filterKind: node.filterKind ?? pathSegments[0] ?? null,
    rawLabel,
    path: pathSegments,
    aliases: buildOfficialAliases(rawLabel, pathSegments),
    normalizedLabel: normalizeText(rawLabel),
    normalizedPath: normalizeText(pathSegments.join(" > ")),
    depth: pathSegments.length,
    uiKey: node.uiKey ?? null
  };
}

function buildOfficialAliases(rawLabel, pathSegments) {
  const aliases = new Set();
  const labelWithoutParentheses = String(rawLabel ?? "").replace(/\([^)]*\)/g, " ");
  const labelAcronym = acronymFor(labelWithoutParentheses);

  if (labelAcronym) {
    aliases.add(labelAcronym);
  }

  for (const segment of pathSegments ?? []) {
    const acronym = acronymFor(String(segment).replace(/\([^)]*\)/g, " "));
    if (acronym) {
      aliases.add(acronym);
    }
  }

  return [...aliases].map(normalizeText).filter(Boolean);
}

function acronymFor(value) {
  const ignored = new Set(["de", "da", "do", "das", "dos", "e", "a", "o", "as", "os", "em", "para", "por", "com"]);
  const words = normalizeText(value).split(" ").filter((word) => word.length > 0 && !ignored.has(word));

  if (words.length < 2) {
    return null;
  }

  const acronym = words.map((word) => word[0]).join("").toUpperCase();
  return acronym.length >= 2 ? acronym : null;
}
async function searchOfficialFilters(nodes, query, limit) {
  const normalizedQuery = normalizeText(query);
  const queryTokens = tokenParts(normalizedQuery);
  const matches = [];

  for (const node of nodes) {
    const score = scoreOfficialNode(node, normalizedQuery, queryTokens);

    if (score <= 0) {
      continue;
    }

    matches.push({
      score,
      filterKind: node.filterKind,
      rawLabel: node.rawLabel,
      depth: node.depth,
      path: node.path,
      uiKey: node.uiKey
    });
  }

  return matches
    .sort((a, b) => b.score - a.score || a.depth - b.depth || a.path.join(" > ").localeCompare(b.path.join(" > ")))
    .slice(0, limit);
}

function scoreOfficialNode(node, normalizedQuery, queryTokens) {
  if (!normalizedQuery) {
    return 0;
  }

  if (node.normalizedLabel === normalizedQuery) {
    return 1;
  }

  if (node.aliases?.some((alias) => alias === normalizedQuery)) {
    return 0.98;
  }

  if (startsWithCompositeTerm(node.normalizedLabel, normalizedQuery)) {
    return 0.96;
  }

  if (containsCompositeTerm(node.normalizedLabel, normalizedQuery)) {
    return 0.86;
  }

  if (containsCompositeTerm(node.normalizedPath, normalizedQuery)) {
    return 0.78;
  }

  if (queryTokens.length === 0) {
    return 0;
  }

  const matchedTokens = queryTokens.filter((token) => containsNormalizedToken(node.normalizedPath, token));

  if (matchedTokens.length === queryTokens.length) {
    return 0.72;
  }

  if (matchedTokens.length >= Math.min(2, queryTokens.length)) {
    return 0.58;
  }

  return 0;
}

async function searchQuestionFields(prisma, query, options) {
  const normalizedQuery = normalizeText(query);
  const like = `%${escapeLike(query)}%`;
  const results = [];

  for (const field of QUESTION_FIELDS) {
    const rows = await queryQuestionField(prisma, field, like, options);
    const totalQuestions = rows.reduce((sum, row) => sum + Number(row.question_count), 0);

    results.push({
      field: field.key,
      label: field.label,
      distinctValues: rows.length,
      totalQuestions,
      rows: rows.map((row) => ({
        value: row.value,
        count: Number(row.question_count),
        sampleSourceQuestionId: row.sample_source_question_id
      })),
      normalizedQuery
    });
  }

  return results.sort((a, b) => b.totalQuestions - a.totalQuestions || b.distinctValues - a.distinctValues);
}

async function queryQuestionField(prisma, field, like, options) {
  if (options.sampleRows > 0) {
    return prisma.$queryRawUnsafe(
      `
        WITH sampled_questions AS (
          SELECT
            ${field.expression} AS value,
            source_question_id
          FROM questions
          WHERE ${field.expression} IS NOT NULL
            AND btrim(${field.expression}) <> ''
          LIMIT $2
        )
        SELECT
          value,
          COUNT(*)::int AS question_count,
          MIN(source_question_id) AS sample_source_question_id
        FROM sampled_questions
        WHERE value ILIKE $1
        GROUP BY value
        ORDER BY question_count DESC, value
        LIMIT $3
      `,
      like,
      options.sampleRows,
      options.limit
    );
  }

  return prisma.$queryRawUnsafe(
    `
      SELECT
        ${field.expression} AS value,
        COUNT(*)::int AS question_count,
        MIN(source_question_id) AS sample_source_question_id
      FROM questions
      WHERE ${field.expression} IS NOT NULL
        AND btrim(${field.expression}) <> ''
        AND ${field.expression} ILIKE $1
      GROUP BY ${field.expression}
      ORDER BY question_count DESC, value
      LIMIT $2
    `,
    like,
    options.limit
  );
}

async function searchFacets(prisma, query, limit) {
  const like = `%${escapeLike(query)}%`;

  const rows = await prisma.$queryRawUnsafe(
    `
      SELECT kind::text AS kind, value, question_count::int AS count
      FROM question_filter_facets
      WHERE kind::text = ANY($2)
        AND value ILIKE $1
      ORDER BY question_count DESC, kind, value
      LIMIT $3
    `,
    like,
    FACET_KINDS,
    limit
  );

  return rows.map((row) => ({
    kind: row.kind,
    value: row.value,
    count: Number(row.count)
  }));
}

async function buildPartCoverage(prisma, officialNodes, queryParts, options) {
  const coverage = [];

  for (const part of queryParts) {
    const [officialMatches, questionFieldMatches, facetMatches] = await Promise.all([
      searchOfficialFilters(officialNodes, part.value, options.limit),
      searchQuestionFields(prisma, part.value, options),
      searchFacets(prisma, part.value, options.limit)
    ]);

    coverage.push({
      part: part.value,
      kind: part.kind,
      officialHits: officialMatches.length,
      officialTopPath: officialMatches[0]?.path?.join(" > ") ?? null,
      fieldHits: questionFieldMatches
        .filter((field) => field.totalQuestions > 0)
        .map((field) => ({ field: field.field, totalQuestions: field.totalQuestions, topValue: field.rows[0]?.value ?? null })),
      facetHits: facetMatches.map((facet) => ({ kind: facet.kind, value: facet.value, count: facet.count }))
    });
  }

  return coverage;
}

function extractQueryParts(query) {
  const raw = String(query ?? "").trim();
  const slashParts = raw.split("/").map((part) => part.trim()).filter(Boolean);
  const parentheticalParts = [...raw.matchAll(/\(([^)]+)\)/g)].map((match) => match[1]?.trim()).filter(Boolean);
  const wordParts = tokenParts(raw);
  const parts = [
    { value: raw, kind: "full" },
    ...slashParts.map((value) => ({ value, kind: "slash_segment" })),
    ...parentheticalParts.map((value) => ({ value, kind: "parentheses" })),
    ...wordParts.map((value) => ({ value, kind: "token" }))
  ];
  const seen = new Set();

  return parts.filter((part) => {
    const key = `${part.kind}:${normalizeText(part.value)}`;
    if (!normalizeText(part.value) || seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}
function recommendQueryStrategy(report) {
  const fieldTotals = report.questionFieldMatches
    .filter((field) => field.totalQuestions > 0)
    .map((field) => `${field.field}:${field.totalQuestions}`)
    .slice(0, 4);
  const facetTotals = report.facetMatches
    .filter((facet) => facet.count > 0)
    .map((facet) => `${facet.kind}:${facet.count}`)
    .slice(0, 4);
  const officialKinds = [...new Set(report.officialMatches.slice(0, 5).map((match) => match.filterKind))];
  const hasStrongOfficial = report.officialMatches.some((match) => match.score >= 0.82);
  const hasDbCoverage = fieldTotals.length > 0 || facetTotals.length > 0;
  const dbSummary = [...fieldTotals, ...facetTotals].join(",");

  if (hasStrongOfficial && hasDbCoverage) {
    return `good_candidate: official=${officialKinds.join(",")}; db=${dbSummary}`;
  }

  if (hasDbCoverage) {
    return `db_only_candidate: db=${dbSummary}`;
  }

  if (hasStrongOfficial) {
    return `official_only_candidate: official=${officialKinds.join(",")}`;
  }

  return "weak_or_missing_candidate";
}

function renderMarkdown(report) {
  return [
    "# Filter Search Simulation",
    "",
    `Generated at: ${report.generatedAt}`,
    "",
    "## Inputs",
    "",
    "| Item | Value |",
    "| --- | --- |",
    `| Official orgao/cargo nodes | ${report.officialCounts.orgaoCargo} |`,
    `| Official banca nodes | ${report.officialCounts.banca} |`,
    `| Limit per section | ${report.inputs.limit} |`,
    `| Question sample rows | ${report.inputs.sampleRows === 0 ? "full table" : report.inputs.sampleRows} |`,
    "",
    ...report.queryReports.flatMap(renderQueryReport)
  ].join("\n");
}

function renderQueryReport(queryReport) {
  return [
    `## Query: ${escapeMd(queryReport.query)}`,
    "",
    `Recommendation: \`${queryReport.recommendation}\``,
    "",
    "### Query Parts",
    "",
    renderQueryPartsTable(queryReport.queryParts),
    "",
    "### Part Coverage Matrix",
    "",
    renderPartCoverageTable(queryReport.partCoverage),
    "",
    "### Question Field Coverage",
    "",
    renderFieldCoverageTable(queryReport.questionFieldMatches),
    "",
    "### Facet Matches",
    "",
    renderFacetTable(queryReport.facetMatches),
    "",
    "### Official TecConcursos Matches",
    "",
    renderOfficialTable(queryReport.officialMatches),
    ""
  ];
}

function renderQueryPartsTable(parts) {
  if (!parts || parts.length === 0) {
    return "_No query parts._";
  }

  return [
    "| Kind | Value |",
    "| --- | --- |",
    ...parts.map((part) => `| ${part.kind} | ${escapeMd(part.value)} |`)
  ].join("\n");
}

function renderPartCoverageTable(rows) {
  if (!rows || rows.length === 0) {
    return "_No part coverage._";
  }

  return [
    "| Part | Kind | Official hits | Official top path | Question fields | Facets |",
    "| --- | --- | ---: | --- | --- | --- |",
    ...rows.map((row) => {
      const fields = row.fieldHits.map((hit) => `${hit.field}:${hit.totalQuestions}${hit.topValue ? ` (${hit.topValue})` : ""}`).join("; ");
      const facets = row.facetHits.slice(0, 5).map((hit) => `${hit.kind}:${hit.value} (${hit.count})`).join("; ");
      return `| ${escapeMd(row.part)} | ${row.kind} | ${row.officialHits} | ${escapeMd(row.officialTopPath ?? "")} | ${escapeMd(fields)} | ${escapeMd(facets)} |`;
    })
  ].join("\n");
}
function renderFieldCoverageTable(fields) {
  const rows = fields
    .filter((field) => field.totalQuestions > 0)
    .map((field) => {
      const topValues = field.rows.slice(0, 3).map((row) => `${row.value} (${row.count})`).join("; ");
      return `| ${field.label} | ${field.distinctValues} | ${field.totalQuestions} | ${escapeMd(topValues)} |`;
    });

  if (rows.length === 0) {
    return "_No question fields matched._";
  }

  return [
    "| Field | Distinct values | Question count | Top values |",
    "| --- | ---: | ---: | --- |",
    ...rows
  ].join("\n");
}

function renderFacetTable(rows) {
  if (rows.length === 0) {
    return "_No facets matched._";
  }

  return [
    "| Kind | Value | Count |",
    "| --- | --- | ---: |",
    ...rows.map((row) => `| ${row.kind} | ${escapeMd(row.value)} | ${row.count} |`)
  ].join("\n");
}

function renderOfficialTable(rows) {
  if (rows.length === 0) {
    return "_No official filters matched._";
  }

  return [
    "| Score | Kind | Depth | Path |",
    "| ---: | --- | ---: | --- |",
    ...rows.map((row) => `| ${row.score.toFixed(2)} | ${row.filterKind} | ${row.depth} | ${escapeMd(row.path.join(" > "))} |`)
  ].join("\n");
}

function normalizeQueries(values) {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function splitWords(value) {
  return normalizeText(value).split(" ").filter(Boolean);
}

function tokenParts(value) {
  return splitWords(value).filter((token) => token.length >= 2 && !STOP_TOKENS.has(token));
}

function startsWithCompositeTerm(haystack, term) {
  const tokens = tokenParts(term);
  const haystackTokens = splitWords(haystack);

  return tokens.length > 0 && tokens.every((token, index) => haystackTokens[index] === token);
}
function containsCompositeTerm(haystack, term) {
  const tokens = tokenParts(term);
  return tokens.length > 0 && tokens.every((token) => containsNormalizedToken(haystack, token));
}

function containsNormalizedToken(haystack, token) {
  return ` ${haystack} `.includes(` ${token} `);
}

function normalizeText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/["'`Â´]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeLike(value) {
  return String(value).replace(/[\\%_]/g, (match) => `\\${match}`);
}

function escapeMd(value) {
  return String(value ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");
}

function toPositiveInt(value, fallback) {
  const parsed = Number.parseInt(String(value), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function toNonNegativeInt(value, fallback) {
  const parsed = Number.parseInt(String(value), 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

const STOP_TOKENS = new Set([
  "cargo",
  "cargos",
  "orgao",
  "orgaos",
  "pref",
  "prefeitura",
  "municipal",
  "todo",
  "conteudo",
  "nivel",
  "sem",
  "especialidade",
  "de",
  "da",
  "do",
  "das",
  "dos",
  "em",
  "para",
  "por",
  "com",
  "ao",
  "a",
  "o",
  "as",
  "os"
]);

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});







