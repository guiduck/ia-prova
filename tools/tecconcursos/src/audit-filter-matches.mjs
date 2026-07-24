import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { parseArgs } from "node:util";
import pg from "pg";

const DEFAULT_DATABASE_URL = "postgres://ia_prova:ia_prova@localhost:5432/ia_prova";
const DEFAULT_OUTPUT_ROOT = "D:\\ia-prova-data\\tecconcursos\\filter-harvest";
const DEFAULT_ORGAO_STATE = path.join(DEFAULT_OUTPUT_ROOT, "state", "orgao-e-cargo.json");
const DEFAULT_AUDIT_DIR = path.join(DEFAULT_OUTPUT_ROOT, "audits");
const DEFAULT_FACET_LIMIT = 500;
const DEFAULT_RAW_LIMIT = 500;
const DEFAULT_RAW_SAMPLE_ROWS = 50000;
const DEFAULT_PROBE_LIMIT = 10;
const TOP_CANDIDATE_LIMIT = 5;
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

const { Pool } = pg;

function parseCli() {
  return parseArgs({
    options: {
      "database-url": { type: "string" },
      "orgao-state": { type: "string", default: DEFAULT_ORGAO_STATE },
      "banca-snapshot": { type: "string" },
      "output-dir": { type: "string", default: DEFAULT_AUDIT_DIR },
      "facet-limit": { type: "string", default: String(DEFAULT_FACET_LIMIT) },
      "raw-limit": { type: "string", default: String(DEFAULT_RAW_LIMIT) },
      "raw-sample-rows": { type: "string", default: String(DEFAULT_RAW_SAMPLE_ROWS) },
      "probe-limit": { type: "string", default: String(DEFAULT_PROBE_LIMIT) },
      help: { type: "boolean", short: "h" }
    },
    allowPositionals: false
  });
}

async function main() {
  const cli = parseCli();

  if (cli.values.help) {
    printHelp();
    return;
  }

  const databaseUrl = cli.values["database-url"] ?? process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;
  const orgaoStatePath = cli.values["orgao-state"];
  const outputDir = cli.values["output-dir"];
  const facetLimit = toPositiveInt(cli.values["facet-limit"], DEFAULT_FACET_LIMIT);
  const rawLimit = toPositiveInt(cli.values["raw-limit"], DEFAULT_RAW_LIMIT);
  const rawSampleRows = toNonNegativeInt(cli.values["raw-sample-rows"], DEFAULT_RAW_SAMPLE_ROWS);
  const probeLimit = toPositiveInt(cli.values["probe-limit"], DEFAULT_PROBE_LIMIT);
  const runId = `filter-match-audit-${new Date().toISOString().replace(/[:.]/g, "-")}`;
  const runDir = path.join(outputDir, runId);

  await mkdir(runDir, { recursive: true });

  console.log(`[audit:load_official_filters] ${orgaoStatePath}`);
  const officialOrgaoNodes = await loadOfficialOrgaoNodes(orgaoStatePath);
  const bancaSnapshotPath = cli.values["banca-snapshot"] ?? await findBestBancaSnapshot(DEFAULT_OUTPUT_ROOT);
  const officialBancaNodes = bancaSnapshotPath ? await loadOfficialBancaNodes(bancaSnapshotPath) : [];

  console.log(`[audit:official_counts] ${JSON.stringify({
    orgaoCargo: officialOrgaoNodes.length,
    banca: officialBancaNodes.length,
    bancaSnapshotPath
  })}`);

  const orgaoIndex = makeOfficialIndex(officialOrgaoNodes);
  const bancaIndex = makeOfficialIndex(officialBancaNodes);

  const pool = new Pool({ connectionString: databaseUrl });
  try {
    const questionColumns = await fetchQuestionColumns(pool);
    const rawExpression = questionColumns.has("orgao_cargo")
      ? "orgao_cargo"
      : "raw_payload->>'orgao_cargo'";

    console.log(`[audit:question_columns] ${JSON.stringify({
      hasOrgaoCargoColumn: questionColumns.has("orgao_cargo"),
      hasRawPayloadColumn: questionColumns.has("raw_payload"),
      rawExpression
    })}`);

    const [facetRows, rawRows] = await Promise.all([
      fetchFacetRows(pool, facetLimit),
      fetchRawOrgaoCargoRows(pool, rawLimit, rawExpression, rawSampleRows)
    ]);

    console.log(`[audit:db_counts] ${JSON.stringify({
      facetRows: facetRows.length,
      rawOrgaoCargoRows: rawRows.length
    })}`);

    const facetMatches = facetRows.map((row) => matchFacetRow(row, { orgaoIndex, bancaIndex }));
    const rawMatches = rawRows.map((row) => matchRawOrgaoCargoRow(row, orgaoIndex));
    const summary = buildSummary({
      runId,
      generatedAt: new Date().toISOString(),
      orgaoStatePath,
      bancaSnapshotPath,
      officialOrgaoCount: officialOrgaoNodes.length,
      officialBancaCount: officialBancaNodes.length,
      facetLimit,
      rawLimit,
      rawSampleRows,
      probeLimit,
      facetMatches,
      rawMatches
    });

    const jsonReport = {
      schemaVersion: 1,
      runId,
      generatedAt: summary.generatedAt,
      inputs: {
        orgaoStatePath,
        bancaSnapshotPath,
        facetLimit,
        rawLimit,
        rawSampleRows,
        probeLimit
      },
      officialCounts: {
        orgaoCargo: officialOrgaoNodes.length,
        banca: officialBancaNodes.length
      },
      summaries: {
        facets: summarizeByKindAndStatus(facetMatches),
        rawOrgaoCargo: summarizeByStatus(rawMatches)
      },
      probes: summary.probes,
      misses: summary.misses,
      ambiguous: summary.ambiguous,
      facetMatches,
      rawMatches
    };

    await writeFile(path.join(runDir, "matches.json"), JSON.stringify(jsonReport, null, 2), "utf8");
    await writeFile(path.join(runDir, "summary.md"), renderMarkdownSummary(summary), "utf8");

    console.log(`[audit:written] ${runDir}`);
    console.log(`Filter match audit written: ${path.join(runDir, "summary.md")}`);
  } finally {
    await pool.end();
  }
}

function printHelp() {
  console.log(`
Usage:
  npm.cmd run audit:filter-matches -- [options]

Options:
  --database-url <url>       PostgreSQL URL. Defaults to DATABASE_URL or local ia_prova.
  --orgao-state <path>       Harvest state JSON for Orgao e cargo.
  --banca-snapshot <path>    Optional Banca harvest snapshot. Auto-detected when omitted.
  --output-dir <path>        Audit output directory. Defaults to D: audit folder.
  --facet-limit <number>     Number of facet values per kind to inspect. Default ${DEFAULT_FACET_LIMIT}.
  --raw-limit <number>       Number of raw orgao_cargo strings to inspect. Default ${DEFAULT_RAW_LIMIT}.
  --raw-sample-rows <number> Rows sampled before raw orgao_cargo aggregation. Use 0 for full table. Default ${DEFAULT_RAW_SAMPLE_ROWS}.
  --probe-limit <number>     Rows per summary probe table. Default ${DEFAULT_PROBE_LIMIT}.
`);
}

async function loadOfficialOrgaoNodes(statePath) {
  const state = JSON.parse(await readFile(statePath, "utf8"));
  const rawNodes = Array.isArray(state.nodes) ? state.nodes : [];

  return rawNodes
    .filter((node) => Array.isArray(node.path) && node.path[0] === "Orgao e cargo")
    .map(toOfficialNode)
    .filter(Boolean);
}

async function loadOfficialBancaNodes(snapshotPath) {
  const snapshot = JSON.parse(await readFile(snapshotPath, "utf8"));
  const rawNodes = Array.isArray(snapshot.nodes) ? snapshot.nodes : [];

  return rawNodes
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
        // Ignore incomplete runs.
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

  const normalizedLabel = normalizeText(rawLabel);
  const normalizedPathSegments = pathSegments.map(normalizeText).filter(Boolean);
  const normalizedPath = normalizedPathSegments.join(" > ");

  return {
    filterKind: node.filterKind ?? pathSegments[0] ?? null,
    rawLabel,
    path: pathSegments,
    normalizedLabel,
    normalizedPath,
    normalizedPathSegments,
    uiKey: node.uiKey ?? null
  };
}

function makeOfficialIndex(nodes) {
  const labelExact = new Map();
  const segmentExact = new Map();
  const tokenIndex = new Map();

  for (const node of nodes) {
    appendMap(labelExact, node.normalizedLabel, node);

    for (const token of tokenParts(node.normalizedLabel)) {
      appendMap(tokenIndex, token, node);
    }

    for (const segment of node.normalizedPathSegments) {
      appendMap(segmentExact, segment, node);

      for (const token of tokenParts(segment)) {
        appendMap(tokenIndex, token, node);
      }
    }
  }

  return { nodes, labelExact, segmentExact, tokenIndex };
}

async function fetchQuestionColumns(pool) {
  const { rows } = await pool.query(
    "SELECT column_name FROM information_schema.columns WHERE table_name = 'questions'"
  );

  return new Set(rows.map((row) => row.column_name));
}

async function fetchFacetRows(pool, limit) {
  const { rows } = await pool.query(
    `
      WITH ranked_facets AS (
        SELECT
          kind::text AS kind,
          value,
          question_count::int AS count,
          ROW_NUMBER() OVER (PARTITION BY kind ORDER BY question_count DESC, value) AS rank
        FROM question_filter_facets
        WHERE kind IN ('cargo', 'concurso', 'banca')
      )
      SELECT kind, value, count
      FROM ranked_facets
      WHERE rank <= $1
      ORDER BY kind, count DESC, value
    `,
    [limit]
  );

  return rows;
}

async function fetchRawOrgaoCargoRows(pool, limit, rawExpression, rawSampleRows) {
  const sampleLimitSql = rawSampleRows > 0 ? "LIMIT $2" : "";
  const queryParams = rawSampleRows > 0 ? [limit, rawSampleRows] : [limit];
  const { rows } = await pool.query(
    `
      WITH raw_question_values AS (
        SELECT
          ${rawExpression} AS value,
          cargo,
          concurso,
          banca,
          source_question_id
        FROM questions
        WHERE ${rawExpression} IS NOT NULL
          AND btrim(${rawExpression}) <> ''
        ORDER BY source_name, source_question_id
        ${sampleLimitSql}
      )
      SELECT
        value,
        cargo,
        concurso,
        banca,
        COUNT(*)::int AS count,
        MIN(source_question_id) AS sample_source_question_id
      FROM raw_question_values
      GROUP BY value, cargo, concurso, banca
      ORDER BY count DESC, value
      LIMIT $1
    `,
    queryParams
  );

  return rows;
}

function matchFacetRow(row, indexes) {
  const index = row.kind === "banca" ? indexes.bancaIndex : indexes.orgaoIndex;
  const candidates = row.kind === "banca"
    ? matchBancaValue(row.value, index)
    : matchSearchValue(row.value, index, { sourceKind: row.kind });

  return {
    source: "question_filter_facets",
    kind: row.kind,
    value: row.value,
    count: Number(row.count),
    status: classifyCandidates(candidates),
    candidates
  };
}

function matchRawOrgaoCargoRow(row, index) {
  const candidates = matchSearchValue(row.value, index, {
    sourceKind: "orgao_cargo",
    extraValues: [row.cargo, row.concurso].filter(Boolean)
  });

  return {
    source: "questions.orgao_cargo",
    kind: "orgao_cargo",
    value: row.value,
    cargo: row.cargo,
    concurso: row.concurso,
    banca: row.banca,
    count: Number(row.count),
    sampleSourceQuestionId: row.sample_source_question_id,
    status: classifyCandidates(candidates),
    candidates
  };
}

function matchBancaValue(value, index) {
  const normalized = normalizeText(value);
  const exact = index.labelExact.get(normalized) ?? [];

  if (exact.length > 0) {
    return formatCandidates(exact, "banca_label_exact", 0.98);
  }

  const contains = index.nodes.filter((node) => containsMeaningful(node.normalizedLabel, normalized) || containsMeaningful(normalized, node.normalizedLabel));
  return formatCandidates(contains, "banca_label_contains", 0.82);
}

function matchSearchValue(value, index, options = {}) {
  const normalized = normalizeText(value);
  const slashSegments = splitCompositeValue(value).map(normalizeText).filter(Boolean);
  const parentheticalTerms = extractParentheticalTerms(value).map(normalizeText).filter(Boolean);
  const extraTerms = (options.extraValues ?? []).map(normalizeText).filter(Boolean);
  const allTerms = unique([normalized, ...slashSegments, ...parentheticalTerms, ...extraTerms]);
  const scored = new Map();

  addCandidateScore(scored, index.labelExact.get(normalized), "label_exact", 0.96);

  for (const [segmentIndex, segment] of slashSegments.entries()) {
    const scores = segmentScores(segmentIndex, options.sourceKind);
    addCandidateScore(scored, index.labelExact.get(segment), "slash_segment_label_exact", scores.labelExact);
    addCandidateScore(scored, index.segmentExact.get(segment), "slash_segment_path_exact", scores.pathExact);
  }

  for (const [segmentIndex, segment] of slashSegments.entries()) {
    const segmentCandidates = candidateNodesForTerms(index, [segment])
      .filter((node) => containsCompositeTerm(node.normalizedPath, segment));
    addCandidateScore(scored, segmentCandidates, "slash_segment_path_contains", segmentScores(segmentIndex, options.sourceKind).pathContains);
  }

  const organizationSignals = inferOrganizationSignals(slashSegments, parentheticalTerms, options.sourceKind);
  const tailSegments = inferTailSegments(slashSegments, options.sourceKind);

  for (const organizationSignal of organizationSignals) {
    const organizationCandidates = candidateNodesForTerms(index, [organizationSignal])
      .filter((node) => containsCompositeTerm(node.normalizedPath, organizationSignal));

    addCandidateScore(scored, organizationCandidates, "organization_path_contains", 0.74);

    if (tailSegments.length > 0) {
      const organizationTailCandidates = organizationCandidates.filter((node) =>
        tailSegments.some((tailSegment) => containsCompositeTerm(node.normalizedPath, tailSegment))
      );
      addCandidateScore(scored, organizationTailCandidates, "organization_and_tail_path_contains", 0.91);
    }
  }
  for (const term of parentheticalTerms) {
    addCandidateScore(scored, index.segmentExact.get(term), "parentheses_path_exact", 0.84);
    addCandidateScore(scored, index.labelExact.get(term), "parentheses_label_exact", 0.8);
  }

  const meaningfulTerms = allTerms.filter((term) => term.length >= 2 && !STOP_TOKENS.has(term));
  const candidatePool = candidateNodesForTerms(index, meaningfulTerms);
  const containsCandidates = [];

  for (const node of candidatePool) {
    if (containsMeaningful(node.normalizedPath, normalized)) {
      containsCandidates.push(node);
      continue;
    }

    const matchedTerms = meaningfulTerms.filter((term) => containsMeaningful(node.normalizedPath, term));
    if (matchedTerms.length >= Math.min(2, meaningfulTerms.length) && matchedTerms.length > 0) {
      containsCandidates.push({
        ...node,
        __matchedTermRatio: matchedTerms.length / meaningfulTerms.length
      });
    }
  }

  for (const node of containsCandidates) {
    const ratio = node.__matchedTermRatio ?? 1;
    const score = ratio >= 1 ? 0.78 : Math.max(0.55, Math.min(0.76, 0.5 + ratio * 0.28));
    addCandidateScore(scored, [node], ratio >= 1 ? "path_contains_full_value" : "path_contains_terms", score);
  }

  return [...scored.values()]
    .sort((a, b) => b.score - a.score || comparePathLength(a, b))
    .slice(0, TOP_CANDIDATE_LIMIT)
    .map(({ node, rules, score }) => ({
      score: Number(score.toFixed(3)),
      rules: [...rules].sort(),
      rawLabel: node.rawLabel,
      path: node.path,
      uiKey: node.uiKey
    }));
}

function segmentScores(segmentIndex, sourceKind) {
  const organizationSegmentIndex = sourceKind === "orgao_cargo" ? 1 : 0;

  if (segmentIndex === organizationSegmentIndex) {
    return { labelExact: 0.9, pathExact: 0.86, pathContains: 0.72 };
  }

  if (segmentIndex > organizationSegmentIndex) {
    return { labelExact: 0.58, pathExact: 0.56, pathContains: 0.52 };
  }

  return { labelExact: 0.72, pathExact: 0.7, pathContains: 0.62 };
}

function inferOrganizationSignals(slashSegments, parentheticalTerms, sourceKind) {
  const organizationSegment = sourceKind === "orgao_cargo" ? slashSegments[1] : slashSegments[0];
  return unique([organizationSegment, ...parentheticalTerms]).filter((term) => tokenParts(term).length > 0);
}

function inferTailSegments(slashSegments, sourceKind) {
  const tailStart = sourceKind === "orgao_cargo" ? 2 : 1;
  return slashSegments.slice(tailStart).filter((term) => tokenParts(term).length > 0);
}
function addCandidateScore(scored, nodes, rule, score) {
  for (const node of nodes ?? []) {
    const key = node.uiKey ?? node.path.join(" > ");
    const current = scored.get(key);

    if (!current || score > current.score) {
      scored.set(key, { node, score, rules: new Set([rule]) });
      continue;
    }

    current.rules.add(rule);
  }
}

function formatCandidates(nodes, rule, score) {
  return nodes.slice(0, TOP_CANDIDATE_LIMIT).map((node) => ({
    score,
    rules: [rule],
    rawLabel: node.rawLabel,
    path: node.path,
    uiKey: node.uiKey
  }));
}

function classifyCandidates(candidates) {
  if (candidates.length === 0) {
    return "miss";
  }

  const [top, second] = candidates;

  if (top.score >= 0.82 && (!second || top.score - second.score >= 0.05)) {
    return "matched";
  }

  if (top.score >= 0.82) {
    return "ambiguous";
  }

  if (top.score >= 0.55) {
    return "weak";
  }

  return "miss";
}

function buildSummary(context) {
  const probes = {
    rawOrgaoCargo: pickProbeRows(context.rawMatches, context.probeLimit),
    cargoFacets: pickProbeRows(context.facetMatches.filter((row) => row.kind === "cargo"), context.probeLimit),
    concursoFacets: pickProbeRows(context.facetMatches.filter((row) => row.kind === "concurso"), context.probeLimit),
    bancaFacets: pickProbeRows(context.facetMatches.filter((row) => row.kind === "banca"), context.probeLimit)
  };

  return {
    ...context,
    facetSummary: summarizeByKindAndStatus(context.facetMatches),
    rawSummary: summarizeByStatus(context.rawMatches),
    probes,
    misses: {
      rawOrgaoCargo: context.rawMatches.filter((row) => row.status === "miss").slice(0, context.probeLimit),
      facets: context.facetMatches.filter((row) => row.status === "miss").slice(0, context.probeLimit)
    },
    ambiguous: {
      rawOrgaoCargo: context.rawMatches.filter((row) => row.status === "ambiguous").slice(0, context.probeLimit),
      facets: context.facetMatches.filter((row) => row.status === "ambiguous").slice(0, context.probeLimit)
    }
  };
}

function renderMarkdownSummary(summary) {
  return [
    `# TecConcursos Filter Match Audit`,
    ``,
    `Generated at: ${summary.generatedAt}`,
    ``,
    `## Inputs`,
    ``,
    `| Item | Value |`,
    `| --- | --- |`,
    `| Orgao/cargo state | \`${summary.orgaoStatePath}\` |`,
    `| Banca snapshot | \`${summary.bancaSnapshotPath ?? "not found"}\` |`,
    `| Official orgao/cargo nodes | ${summary.officialOrgaoCount} |`,
    `| Official banca nodes | ${summary.officialBancaCount} |`,
    `| Facet limit per kind | ${summary.facetLimit} |`,
    `| Raw orgao_cargo limit | ${summary.rawLimit} |`,
    `| Raw sample rows | ${summary.rawSampleRows === 0 ? "full table" : summary.rawSampleRows} |`,
    ``,
    `## Match Counts`,
    ``,
    renderSummaryTable("Facets", summary.facetSummary),
    ``,
    renderStatusTable("Raw orgao_cargo", summary.rawSummary),
    ``,
    `## Probe: raw orgao_cargo`,
    ``,
    renderProbeTable(summary.probes.rawOrgaoCargo),
    ``,
    `## Probe: cargo facets`,
    ``,
    renderProbeTable(summary.probes.cargoFacets),
    ``,
    `## Probe: concurso facets`,
    ``,
    renderProbeTable(summary.probes.concursoFacets),
    ``,
    `## Probe: banca facets`,
    ``,
    renderProbeTable(summary.probes.bancaFacets),
    ``,
    `## Miss Samples`,
    ``,
    renderProbeTable([...summary.misses.rawOrgaoCargo, ...summary.misses.facets].slice(0, summary.probeLimit)),
    ``,
    `## Ambiguous Samples`,
    ``,
    renderProbeTable([...summary.ambiguous.rawOrgaoCargo, ...summary.ambiguous.facets].slice(0, summary.probeLimit)),
    ``
  ].join("\n");
}

function renderSummaryTable(title, summary) {
  const rows = Object.entries(summary).flatMap(([kind, statusCounts]) =>
    Object.entries(statusCounts).map(([status, count]) => `| ${kind} | ${status} | ${count} |`)
  );

  return [`### ${title}`, ``, `| Kind | Status | Count |`, `| --- | --- | ---: |`, ...rows].join("\n");
}

function renderStatusTable(title, summary) {
  const rows = Object.entries(summary).map(([status, count]) => `| ${status} | ${count} |`);
  return [`### ${title}`, ``, `| Status | Count |`, `| --- | ---: |`, ...rows].join("\n");
}

function renderProbeTable(rows) {
  if (rows.length === 0) {
    return "_No rows._";
  }

  return [
    `| Kind | Value | Count | Status | Best rule | Best path |`,
    `| --- | --- | ---: | --- | --- | --- |`,
    ...rows.map((row) => {
      const best = row.candidates[0];
      return `| ${escapeMd(row.kind)} | ${escapeMd(row.value)} | ${row.count} | ${row.status} | ${escapeMd(best?.rules?.join(", ") ?? "")} | ${escapeMd(best?.path?.join(" > ") ?? "")} |`;
    })
  ].join("\n");
}

function summarizeByKindAndStatus(rows) {
  const summary = {};

  for (const row of rows) {
    summary[row.kind] ??= { matched: 0, ambiguous: 0, weak: 0, miss: 0 };
    summary[row.kind][row.status] += 1;
  }

  return summary;
}

function summarizeByStatus(rows) {
  const summary = { matched: 0, ambiguous: 0, weak: 0, miss: 0 };

  for (const row of rows) {
    summary[row.status] += 1;
  }

  return summary;
}

function pickProbeRows(rows, limit) {
  const statuses = ["matched", "weak", "ambiguous", "miss"];
  const selected = [];

  for (const status of statuses) {
    for (const row of rows.filter((item) => item.status === status).slice(0, Math.ceil(limit / statuses.length))) {
      selected.push(row);
      if (selected.length >= limit) {
        return selected;
      }
    }
  }

  return selected;
}

function splitCompositeValue(value) {
  return String(value ?? "")
    .split("/")
    .map((segment) => segment.trim())
    .filter(Boolean);
}

function extractParentheticalTerms(value) {
  return [...String(value ?? "").matchAll(/\(([^)]+)\)/g)]
    .map((match) => match[1]?.trim())
    .filter(Boolean);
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

function containsMeaningful(haystack, needle) {
  if (needle.length < 2 || STOP_TOKENS.has(needle)) {
    return false;
  }

  if (needle.length === 2) {
    return containsNormalizedToken(haystack, needle);
  }

  return haystack.includes(needle);
}

function containsCompositeTerm(haystack, term) {
  const tokens = tokenParts(term);
  return tokens.length > 0 && tokens.every((token) => containsMeaningful(haystack, token));
}
function containsNormalizedToken(haystack, token) {
  return ` ${haystack} `.includes(` ${token} `);
}

function appendMap(map, key, value) {
  if (!key) {
    return;
  }

  const values = map.get(key);
  if (values) {
    values.push(value);
  } else {
    map.set(key, [value]);
  }
}

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

function tokenParts(value) {
  return normalizeText(value)
    .split(" ")
    .filter((token) => token.length >= 2 && !STOP_TOKENS.has(token));
}

function candidateNodesForTerms(index, terms) {
  const candidates = new Map();

  for (const term of terms) {
    for (const token of tokenParts(term)) {
      for (const node of index.tokenIndex.get(token) ?? []) {
        candidates.set(node.uiKey ?? node.path.join(" > "), node);
      }
    }
  }

  return [...candidates.values()];
}

function comparePathLength(a, b) {
  return a.node.path.length - b.node.path.length;
}

function toNonNegativeInt(value, fallback) {
  const parsed = Number.parseInt(String(value), 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function toPositiveInt(value, fallback) {
  const parsed = Number.parseInt(String(value), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function escapeMd(value) {
  return String(value ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});















