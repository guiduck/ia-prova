import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { parseArgs } from "node:util";
import { PrismaClient } from "@prisma/client";

const DEFAULT_DATABASE_URL = "postgres://ia_prova:ia_prova@localhost:5432/ia_prova";
const DEFAULT_OUTPUT_ROOT = "D:\\ia-prova-data\\tecconcursos\\filter-harvest";
const DEFAULT_ORGAO_STATE = path.join(DEFAULT_OUTPUT_ROOT, "state", "orgao-e-cargo.json");
const DEFAULT_OUTPUT_DIR = path.join(DEFAULT_OUTPUT_ROOT, "filter-resolution-evaluations");
const DEFAULT_LIMIT = 12;
const DEFAULT_EXAMPLES = 8;
const DEFAULT_OFFICIAL_LIMIT = 80;
const DEFAULT_FACET_LIMIT_PER_KIND = 80;
const DEFAULT_QUERIES = ["BB", "Receita Federal", "Petrobras", "Administracao"];

const FACET_TO_FIELD = {
  banca: "banca",
  cargo: "cargo",
  concurso: "concurso",
  materia: "materia_assunto"
};

const SEARCH_FIELDS = [
  "banca",
  "orgao",
  "cargo",
  "concurso",
  "area_especialidade",
  "materia_assunto"
];

const STRATEGIES = [
  {
    key: "free_all",
    label: "Busca livre inclusiva",
    description: "OR across banca, orgao, cargo, concurso, area_especialidade and materia_assunto."
  },
  {
    key: "orgao_cargo_banca",
    label: "Orgao/cargo/concurso + banca",
    description: "OR across orgao/cargo/concurso/area, with banca as AND when provided."
  },
  {
    key: "materia_banca",
    label: "Materia + banca",
    description: "Materia as the primary dimension, with banca as AND when provided."
  }
];
function parseCli() {
  return parseArgs({
    options: {
      query: { type: "string", short: "q", multiple: true },
      queries: { type: "string" },
      banca: { type: "string", multiple: true },
      "orgao-state": { type: "string", default: DEFAULT_ORGAO_STATE },
      "banca-snapshot": { type: "string" },
      "output-dir": { type: "string", default: DEFAULT_OUTPUT_DIR },
      limit: { type: "string", default: String(DEFAULT_LIMIT) },
      examples: { type: "string", default: String(DEFAULT_EXAMPLES) },
      "official-limit": { type: "string", default: String(DEFAULT_OFFICIAL_LIMIT) },
      "facet-limit-per-kind": { type: "string", default: String(DEFAULT_FACET_LIMIT_PER_KIND) },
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

  const queries = normalizeList([
    ...(cli.values.query ?? []),
    ...(cli.values.queries ? cli.values.queries.split(",") : []),
    ...cli.positionals
  ]);
  const effectiveQueries = queries.length > 0 ? queries : DEFAULT_QUERIES;
  const bancaFilters = normalizeList(cli.values.banca ?? []);
  const options = {
    limit: toPositiveInt(cli.values.limit, DEFAULT_LIMIT),
    examples: toNonNegativeInt(cli.values.examples, DEFAULT_EXAMPLES),
    officialLimit: toPositiveInt(cli.values["official-limit"], DEFAULT_OFFICIAL_LIMIT),
    facetLimitPerKind: toPositiveInt(cli.values["facet-limit-per-kind"], DEFAULT_FACET_LIMIT_PER_KIND)
  };
  const runId = `filter-resolution-evaluation-${new Date().toISOString().replace(/[:.]/g, "-")}`;
  const runDir = path.join(cli.values["output-dir"], runId);

  await mkdir(runDir, { recursive: true });

  console.log(`[filter-eval:load_official_orgao] ${cli.values["orgao-state"]}`);
  const officialOrgaoNodes = await loadOfficialOrgaoNodes(cli.values["orgao-state"]);
  const bancaSnapshotPath = cli.values["banca-snapshot"] ?? await findBestBancaSnapshot(DEFAULT_OUTPUT_ROOT);
  const officialBancaNodes = bancaSnapshotPath ? await loadOfficialBancaNodes(bancaSnapshotPath) : [];
  const officialNodes = [...officialOrgaoNodes, ...officialBancaNodes];

  console.log(`[filter-eval:load_facets] question_filter_facets`);
  const prisma = new PrismaClient();

  try {
    const facets = await loadFacets(prisma);
    const report = {
      schemaVersion: 1,
      runId,
      generatedAt: new Date().toISOString(),
      inputs: {
        queries: effectiveQueries,
        bancaFilters,
        orgaoState: cli.values["orgao-state"],
        bancaSnapshotPath,
        options
      },
      counts: {
        officialOrgaoNodes: officialOrgaoNodes.length,
        officialBancaNodes: officialBancaNodes.length,
        facets: facets.length
      },
      queryReports: []
    };

    for (const query of effectiveQueries) {
      console.log(`[filter-eval:query_started] ${JSON.stringify({ query, bancaFilters })}`);
      report.queryReports.push(await evaluateQuery(prisma, {
        query,
        bancaFilters,
        officialNodes,
        facets,
        options
      }));
    }

    await writeFile(path.join(runDir, "filter-resolution-evaluation.json"), JSON.stringify(report, null, 2), "utf8");
    await writeFile(path.join(runDir, "summary.md"), renderMarkdown(report), "utf8");

    console.log(`[filter-eval:written] ${runDir}`);
    console.log(`Filter resolution evaluation written: ${path.join(runDir, "summary.md")}`);
  } finally {
    await prisma.$disconnect();
  }
}

function printHelp() {
  console.log(`
Usage:
  evaluate-filter-resolution.cmd --query "BB" --query "Receita Federal" --query "Petrobras"
  evaluate-filter-resolution.cmd --query "Direito Administrativo" --banca "QUADRIX"

Options:
  --query, -q <term>             Search term. Can be repeated.
  --queries <csv>                Comma-separated search terms.
  --banca <name>                 Optional banca filter. Can be repeated.
  --limit <number>               Rows per markdown section. Default ${DEFAULT_LIMIT}.
  --examples <number>            Question examples per strategy. Default ${DEFAULT_EXAMPLES}.
  --official-limit <number>      Official candidates scanned per query. Default ${DEFAULT_OFFICIAL_LIMIT}.
  --facet-limit-per-kind <num>   Max matched facet values per kind. Default ${DEFAULT_FACET_LIMIT_PER_KIND}.
  --orgao-state <path>           Official Orgao e cargo harvest state.
  --banca-snapshot <path>        Optional official Banca snapshot. Auto-detected when omitted.
  --output-dir <path>            Output directory. Defaults to D: filter-resolution-evaluations folder.
`);
}

async function evaluateQuery(prisma, params) {
  const officialCandidates = searchOfficialFilters(params.officialNodes, params.query, params.options.officialLimit);
  const aliasSet = buildAliasSet(params.query, officialCandidates);
  const matchedFacets = matchFacets(params.facets, aliasSet, params.options.facetLimitPerKind);
  const fieldCandidates = buildFieldCandidates(params.query, officialCandidates, matchedFacets);
  const strategyReports = [];

  for (const strategy of STRATEGIES) {
    const filters = buildStrategyFilters(strategy.key, fieldCandidates, params.bancaFilters);
    const estimate = estimateStrategyFromFacets(filters, matchedFacets);
    const examples = await sampleQuestionsByField(prisma, filters, params.options.examples);

    strategyReports.push({
      strategy,
      filters,
      estimate,
      examples
    });
  }

  return {
    query: params.query,
    aliases: [...aliasSet].sort(),
    officialCandidates: officialCandidates.slice(0, params.options.limit),
    matchedFacets: flattenMatchedFacets(matchedFacets).slice(0, params.options.limit * 4),
    fieldCandidates: summarizeFieldCandidates(fieldCandidates, params.options.limit),
    strategyReports
  };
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

async function loadFacets(prisma) {
  const rows = await prisma.$queryRaw`
    SELECT kind::text AS kind, value, question_count::int AS question_count
    FROM question_filter_facets
    WHERE value IS NOT NULL
      AND btrim(value) <> ''
  `;

  return rows.map((row) => ({
    kind: row.kind,
    value: row.value,
    normalizedValue: normalizeText(row.value),
    questionCount: Number(row.question_count)
  }));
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

  for (const value of [rawLabel, ...(pathSegments ?? [])]) {
    addAliasForms(aliases, value);
  }

  return [...aliases].map(normalizeText).filter(Boolean);
}

function addAliasForms(aliases, value, options = {}) {
  const text = String(value ?? "").trim();
  if (!text) {
    return;
  }

  const beforeDash = text.split(/\s+-\s+/)[0]?.trim();
  const parentheticalValues = [...text.matchAll(/\(([^)]+)\)/g)].map((match) => match[1]);
  const acronym = options.includeAcronym === false ? null : acronymFor(text.replace(/\([^)]*\)/g, " "));

  aliases.add(text);

  if (beforeDash && /^[A-Za-z0-9 .-]{2,12}$/.test(beforeDash)) {
    aliases.add(beforeDash);
  }

  for (const parentheticalValue of parentheticalValues) {
    aliases.add(parentheticalValue);
  }

  if (acronym && normalizeText(acronym).length >= 3) {
    if (options.namespaceAcronym && parentheticalValues.length > 0) {
      for (const parentheticalValue of parentheticalValues) {
        aliases.add(`${acronym} ${parentheticalValue}`);
      }
    } else {
      aliases.add(acronym);
    }
  }
}

function searchOfficialFilters(nodes, query, limit) {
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
      aliases: node.aliases,
      depth: node.depth,
      path: node.path,
      uiKey: node.uiKey
    });
  }

  const sorted = matches
    .sort((a, b) => b.score - a.score || a.depth - b.depth || a.path.join(" > ").localeCompare(b.path.join(" > ")));
  const selected = new Map(sorted.slice(0, limit).map((match) => [match.uiKey ?? match.path.join(" > "), match]));

  for (const match of sorted) {
    if (shouldPreserveOfficialCandidate(match, normalizedQuery)) {
      selected.set(match.uiKey ?? match.path.join(" > "), match);
    }
  }

  return [...selected.values()]
    .sort((a, b) => b.score - a.score || a.depth - b.depth || a.path.join(" > ").localeCompare(b.path.join(" > ")));
}

function shouldPreserveOfficialCandidate(match, normalizedQuery) {
  if (normalizedQuery.length < 3 || match.depth > 3) {
    return false;
  }

  return [match.rawLabel, ...(match.path ?? [])]
    .some((value) => containsNormalizedPhrase(normalizeText(value), normalizedQuery));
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

function buildAliasSet(query, officialCandidates) {
  const aliases = new Set();
  const normalizedQuery = normalizeText(query);

  addAliasForms(aliases, query);

  for (const part of extractQueryParts(query)) {
    addAliasForms(aliases, part.value);
  }

  for (const candidate of officialCandidates) {
    for (const value of [candidate.rawLabel, ...(candidate.path ?? [])]) {
      const normalizedValue = normalizeText(value);
      if (shouldExpandOfficialAlias(candidate, value, normalizedQuery)) {
        addAliasForms(aliases, value, { includeAcronym: shouldIncludeOfficialAcronym(value, normalizedQuery), namespaceAcronym: true });
      }
    }

    for (const alias of candidate.aliases ?? []) {
      if (alias === normalizedQuery || (normalizedQuery.length >= 3 && alias.includes(normalizedQuery))) {
        aliases.add(alias);
      }
    }
  }

  return new Set([...aliases].map(normalizeText).filter((alias) => alias.length >= 2 && !STOP_TOKENS.has(alias)));
}

function shouldExpandOfficialAlias(candidate, value, normalizedQuery) {
  const normalizedValue = normalizeText(value);

  if (normalizedValue === normalizedQuery || startsWithCompositeTerm(normalizedValue, normalizedQuery)) {
    return true;
  }

  if (normalizedQuery.length <= 2) {
    return candidate.depth <= 2 && containsNormalizedPhrase(normalizedValue, normalizedQuery);
  }

  return containsNormalizedPhrase(normalizedValue, normalizedQuery);
}

function shouldIncludeOfficialAcronym(value, normalizedQuery) {
  const withoutParentheses = normalizeText(String(value ?? "").replace(/\([^)]*\)/g, " "));
  return normalizedQuery.length >= 4 && containsNormalizedPhrase(withoutParentheses, normalizedQuery);
}

function matchFacets(facets, aliasSet, limitPerKind) {
  const byKind = new Map();
  const aliases = [...aliasSet];

  for (const facet of facets) {
    const match = scoreFacet(facet, aliases);

    if (match.score <= 0) {
      continue;
    }

    const rows = byKind.get(facet.kind) ?? [];
    rows.push({ ...facet, score: match.score, matchTier: match.tier, matchedAlias: match.alias });
    byKind.set(facet.kind, rows);
  }

  for (const [kind, rows] of byKind.entries()) {
    byKind.set(kind, rows
      .sort((a, b) => b.score - a.score || b.questionCount - a.questionCount || a.value.localeCompare(b.value))
      .slice(0, limitPerKind));
  }

  return byKind;
}

function scoreFacet(facet, aliases) {
  let best = { score: 0, tier: "none", alias: null };

  for (const alias of aliases) {
    if (!alias || alias.length < 2) {
      continue;
    }

    const candidate = scoreFacetAlias(facet, alias);
    if (candidate.score > best.score) {
      best = { ...candidate, alias };
    }
  }

  return best;
}

function scoreFacetAlias(facet, alias) {
  const normalizedValue = facet.normalizedValue;
  const aliasTokens = tokenParts(alias);
  const shortAlias = alias.length <= 2;

  if (normalizedValue === alias) {
    return { score: 1, tier: "exact_value" };
  }

  if (containsParentheticalAlias(facet.value, alias)) {
    return { score: 0.97, tier: "parenthetical_alias" };
  }

  if (startsWithCompositeTerm(normalizedValue, alias)) {
    return {
      score: shortAlias ? 0.91 : 0.96,
      tier: shortAlias ? "short_alias_starts_segment" : "starts_with_full_phrase"
    };
  }

  if (containsNormalizedPhrase(normalizedValue, alias)) {
    if (shortAlias) {
      return {
        score: facet.kind === "cargo" ? 0.82 : 0.58,
        tier: facet.kind === "cargo" ? "short_alias_cargo_segment" : "short_alias_context_segment"
      };
    }

    return { score: 0.93, tier: "contains_full_phrase" };
  }

  if (aliasTokens.length > 1 && containsCompositeTerm(normalizedValue, alias)) {
    return { score: 0.74, tier: "all_query_tokens" };
  }

  if (alias.length >= 4 && normalizedValue.includes(alias)) {
    return { score: 0.25, tier: "weak_inside_word_substring" };
  }

  return { score: 0, tier: "none" };
}

function buildFieldCandidates(query, officialCandidates, matchedFacets) {
  const valuesByField = new Map(SEARCH_FIELDS.map((field) => [field, new Set()]));

  for (const [kind, facets] of matchedFacets.entries()) {
    const field = FACET_TO_FIELD[kind];
    if (!field) {
      continue;
    }

    for (const facet of facets) {
      valuesByField.get(field)?.add(facet.value);
    }
  }

  for (const candidate of officialCandidates) {
    const kind = candidate.filterKind;
    const label = candidate.rawLabel;
    const segment = candidate.path.at(-1);
    const orgaoSegment = candidate.path[1];

    if (kind === "Banca") {
      valuesByField.get("banca")?.add(label);
      valuesByField.get("banca")?.add(segment);
      continue;
    }

    if (kind === "Orgao e cargo") {
      const queryNorm = normalizeText(query);
      const orgaoMatches = orgaoSegment && containsCompositeTerm(normalizeText(orgaoSegment), queryNorm);
      const segmentMatches = segment && containsCompositeTerm(normalizeText(segment), queryNorm);

      if (orgaoSegment && orgaoMatches) {
        for (const alias of aliasesForDbValue(orgaoSegment)) {
          valuesByField.get("orgao")?.add(alias);
          valuesByField.get("concurso")?.add(alias);
        }
      }

      if (candidate.depth >= 3 && segment && segmentMatches) {
        for (const alias of aliasesForDbValue(segment)) {
          valuesByField.get("cargo")?.add(alias);
          valuesByField.get("concurso")?.add(alias);
          valuesByField.get("area_especialidade")?.add(alias);
        }
      }

      if (candidate.depth >= 4 && segment && segmentMatches) {
        valuesByField.get("materia_assunto")?.add(segment);
        valuesByField.get("area_especialidade")?.add(segment);
      }
    }
  }

  // Always keep the original free text as a weak exact-value candidate.
  for (const field of SEARCH_FIELDS) {
    valuesByField.get(field)?.add(query);
  }

  return Object.fromEntries([...valuesByField.entries()].map(([field, values]) => [
    field,
    [...values].map((value) => String(value ?? "").trim()).filter(Boolean)
  ]));
}

function aliasesForDbValue(value) {
  const aliases = new Set();
  addAliasForms(aliases, value);
  return [...aliases].map((alias) => String(alias ?? "").trim()).filter(Boolean);
}

function buildStrategyFilters(strategyKey, fieldCandidates, bancaFilters) {
  const filters = {
    _bancaOperator: strategyKey === "free_all" ? "or" : "and",
    banca: [],
    orgao: [],
    cargo: [],
    concurso: [],
    area_especialidade: [],
    materia_assunto: []
  };

  if (strategyKey === "free_all") {
    for (const field of SEARCH_FIELDS) {
      filters[field] = fieldCandidates[field] ?? [];
    }
    return filters;
  }

  if (strategyKey === "orgao_cargo_banca") {
    filters.banca = bancaFilters.length > 0 ? bancaFilters : [];
    filters.orgao = fieldCandidates.orgao ?? [];
    filters.cargo = fieldCandidates.cargo ?? [];
    filters.concurso = fieldCandidates.concurso ?? [];
    filters.area_especialidade = fieldCandidates.area_especialidade ?? [];
    return filters;
  }

  if (strategyKey === "materia_banca") {
    filters.banca = bancaFilters.length > 0 ? bancaFilters : [];
    filters.materia_assunto = fieldCandidates.materia_assunto ?? [];
    return filters;
  }

  return filters;
}

function estimateStrategyFromFacets(filters, matchedFacets) {
  const rows = flattenMatchedFacets(matchedFacets).filter((facet) => {
    const field = FACET_TO_FIELD[facet.kind];
    return field && facet.score >= 0.5 && (filters[field] ?? []).includes(facet.value);
  });
  const upperBoundFacetSum = rows.reduce((sum, row) => sum + Number(row.questionCount), 0);
  const topFacetCount = rows.reduce((max, row) => Math.max(max, Number(row.questionCount)), 0);

  return {
    kind: "facet_upper_bound_not_distinct",
    upperBoundFacetSum,
    topFacetCount,
    matchedFacetRows: rows.length,
    note: "Facet counts are fast diagnostics and may overlap; weak inside-word substring matches are excluded from this estimate; final production counts need a search index or helper table for distinct question ids."
  };
}

async function sampleQuestionsByField(prisma, filters, limit) {
  if (limit <= 0) {
    return [];
  }

  const examples = [];
  const seen = new Set();
  const strictBanca = filters._bancaOperator === "and" ? compactUnique(filters.banca ?? []) : [];

  for (const field of SEARCH_FIELDS) {
    if (examples.length >= limit) {
      break;
    }

    const values = compactUnique(filters[field] ?? []).slice(0, 30);
    if (values.length === 0) {
      continue;
    }

    const remaining = limit - examples.length;
    const params = [values];
    let whereSql = `${field} = ANY($1::text[])`;

    if (strictBanca.length > 0 && field !== "banca") {
      params.push(strictBanca);
      whereSql = `(${whereSql}) AND banca = ANY($2::text[])`;
    }

    try {
      const rows = await prisma.$queryRawUnsafe(
        `
          SELECT
            source_question_id,
            banca,
            orgao,
            cargo,
            concurso,
            area_especialidade,
            materia_assunto,
            left(regexp_replace(coalesce(statement, ''), '\\s+', ' ', 'g'), 180) AS statement_preview
          FROM questions
          WHERE ${whereSql}
          LIMIT $${params.length + 1}
        `,
        ...params,
        remaining
      );

      for (const row of rows) {
        const key = row.source_question_id ?? `${row.banca}:${row.orgao}:${row.cargo}:${row.concurso}:${examples.length}`;
        if (seen.has(key)) {
          continue;
        }

        seen.add(key);
        examples.push({
          sourceQuestionId: row.source_question_id,
          banca: row.banca,
          orgao: row.orgao,
          cargo: row.cargo,
          concurso: row.concurso,
          areaEspecialidade: row.area_especialidade,
          materiaAssunto: row.materia_assunto,
          statementPreview: row.statement_preview,
          matchedField: field
        });

        if (examples.length >= limit) {
          break;
        }
      }
    } catch (error) {
      examples.push({
        sourceQuestionId: "sample_error",
        banca: "",
        orgao: "",
        cargo: "",
        concurso: "",
        areaEspecialidade: "",
        materiaAssunto: field,
        statementPreview: error.message,
        matchedField: field
      });
      break;
    }
  }

  return examples;
}
async function countQuestions(prisma, filters) {
  const { whereSql, params } = buildWhere(filters);

  if (!whereSql) {
    return 0;
  }

  const rows = await prisma.$queryRawUnsafe(
    `SELECT COUNT(*)::int AS count FROM questions WHERE ${whereSql}`,
    ...params
  );

  return Number(rows[0]?.count ?? 0);
}

async function sampleQuestions(prisma, filters, limit) {
  const { whereSql, params } = buildWhere(filters);

  if (!whereSql) {
    return [];
  }

  const rows = await prisma.$queryRawUnsafe(
    `
      SELECT
        source_question_id,
        banca,
        orgao,
        cargo,
        concurso,
        area_especialidade,
        materia_assunto,
        left(regexp_replace(coalesce(statement, ''), '\\s+', ' ', 'g'), 180) AS statement_preview
      FROM questions
      WHERE ${whereSql}
      ORDER BY source_question_id
      LIMIT $${params.length + 1}
    `,
    ...params,
    limit
  );

  return rows.map((row) => ({
    sourceQuestionId: row.source_question_id,
    banca: row.banca,
    orgao: row.orgao,
    cargo: row.cargo,
    concurso: row.concurso,
    areaEspecialidade: row.area_especialidade,
    materiaAssunto: row.materia_assunto,
    statementPreview: row.statement_preview
  }));
}

function buildWhere(filters) {
  const params = [];
  const dimensions = [];
  const bancaValues = filters.banca ?? [];
  const bancaOperator = filters._bancaOperator ?? "and";
  const nonBancaClauses = [];

  for (const field of SEARCH_FIELDS.filter((field) => field !== "banca")) {
    const values = compactUnique(filters[field] ?? []);
    if (values.length === 0) {
      continue;
    }

    params.push(values);
    nonBancaClauses.push(`${field} = ANY($${params.length}::text[])`);
  }

  if (nonBancaClauses.length > 0) {
    dimensions.push(`(${nonBancaClauses.join(" OR ")})`);
  }

  if (bancaValues.length > 0) {
    params.push(compactUnique(bancaValues));
    const bancaClause = `banca = ANY($${params.length}::text[])`;

    if (bancaOperator === "and" && dimensions.length > 0) {
      dimensions.push(bancaClause);
    } else if (bancaOperator === "or" && dimensions.length > 0) {
      dimensions[0] = `(${dimensions[0]} OR ${bancaClause})`;
    } else {
      dimensions.push(`(${bancaClause})`);
    }
  } else if ((filters.banca ?? []).length > 0) {
    params.push(compactUnique(filters.banca));
    nonBancaClauses.push(`banca = ANY($${params.length}::text[])`);
  }

  if (dimensions.length === 0 && nonBancaClauses.length > 0) {
    return { whereSql: `(${nonBancaClauses.join(" OR ")})`, params };
  }

  return { whereSql: dimensions.join(" AND "), params };
}

function flattenMatchedFacets(matchedFacets) {
  return [...matchedFacets.values()]
    .flat()
    .sort((a, b) => b.score - a.score || b.questionCount - a.questionCount || a.kind.localeCompare(b.kind));
}

function summarizeFieldCandidates(fieldCandidates, limit) {
  return Object.fromEntries(Object.entries(fieldCandidates).map(([field, values]) => [field, values.slice(0, limit)]));
}

function renderMarkdown(report) {
  return [
    "# Filter Resolution Evaluation",
    "",
    `Generated at: ${report.generatedAt}`,
    "",
    "## Inputs",
    "",
    "| Item | Value |",
    "| --- | --- |",
    `| Queries | ${escapeMd(report.inputs.queries.join(", "))} |`,
    `| Banca filters | ${escapeMd(report.inputs.bancaFilters.join(", ") || "(none)")} |`,
    `| Official orgao/cargo nodes | ${report.counts.officialOrgaoNodes} |`,
    `| Official banca nodes | ${report.counts.officialBancaNodes} |`,
    `| DB facets loaded | ${report.counts.facets} |`,
    "",
    "## Strategy Meaning",
    "",
    "| Strategy | Meaning |",
    "| --- | --- |",
    ...STRATEGIES.map((strategy) => `| ${strategy.key} | ${escapeMd(strategy.description)} |`),
    "",
    ...report.queryReports.flatMap(renderQueryReport)
  ].join("\n");
}

function renderQueryReport(queryReport) {
  return [
    `## Query: ${escapeMd(queryReport.query)}`,
    "",
    "### Strategy Counts",
    "",
    renderStrategyCounts(queryReport.strategyReports),
    "",
    "### Official Candidates",
    "",
    renderOfficialCandidates(queryReport.officialCandidates),
    "",
    "### Top Matched Facets",
    "",
    renderFacetTable(queryReport.matchedFacets),
    "",
    "### Field Candidate Examples",
    "",
    renderFieldCandidateTable(queryReport.fieldCandidates),
    "",
    ...queryReport.strategyReports.flatMap(renderStrategyExamples),
    ""
  ];
}

function renderStrategyCounts(strategyReports) {
  return [
    "| Strategy | Facet upper-bound sum | Top single facet | Matched facet rows | Active fields |",
    "| --- | ---: | ---: | ---: | --- |",
    ...strategyReports.map((report) => {
      const activeFields = Object.entries(report.filters)
        .filter(([field, values]) => !field.startsWith("_") && values.length > 0)
        .map(([field, values]) => `${field}:${values.length}`)
        .join("; ");
      return `| ${report.strategy.key} | ${report.estimate.upperBoundFacetSum} | ${report.estimate.topFacetCount} | ${report.estimate.matchedFacetRows} | ${escapeMd(activeFields)} |`;
    })
  ].join("\n");
}

function renderOfficialCandidates(rows) {
  if (rows.length === 0) {
    return "_No official candidates._";
  }

  return [
    "| Score | Kind | Depth | Path |",
    "| ---: | --- | ---: | --- |",
    ...rows.map((row) => `| ${row.score.toFixed(2)} | ${row.filterKind} | ${row.depth} | ${escapeMd(row.path.join(" > "))} |`)
  ].join("\n");
}

function renderFacetTable(rows) {
  if (rows.length === 0) {
    return "_No matched facets._";
  }

  return [
    "| Score | Match tier | Matched alias | Kind | Value | Question count |",
    "| ---: | --- | --- | --- | --- | ---: |",
    ...rows.map((row) => `| ${row.score.toFixed(2)} | ${escapeMd(row.matchTier)} | ${escapeMd(row.matchedAlias)} | ${row.kind} | ${escapeMd(row.value)} | ${row.questionCount} |`)
  ].join("\n");
}

function renderFieldCandidateTable(fieldCandidates) {
  const rows = Object.entries(fieldCandidates).filter(([field, values]) => !field.startsWith("_") && values.length > 0);

  if (rows.length === 0) {
    return "_No field candidates._";
  }

  return [
    "| Field | Candidate values |",
    "| --- | --- |",
    ...rows.map(([field, values]) => `| ${field} | ${escapeMd(values.join("; "))} |`)
  ].join("\n");
}

function renderStrategyExamples(strategyReport) {
  return [
    `### Examples: ${strategyReport.strategy.key}`,
    "",
    strategyReport.examples.length === 0
      ? "_No question examples matched._"
      : [
          "| Source question | Matched field | Banca | Orgao | Cargo | Concurso | Area | Materia | Statement preview |",
          "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
          ...strategyReport.examples.map((row) => `| ${escapeMd(row.sourceQuestionId)} | ${escapeMd(row.matchedField)} | ${escapeMd(row.banca)} | ${escapeMd(row.orgao)} | ${escapeMd(row.cargo)} | ${escapeMd(row.concurso)} | ${escapeMd(row.areaEspecialidade)} | ${escapeMd(row.materiaAssunto)} | ${escapeMd(row.statementPreview)} |`)
        ].join("\n"),
    ""
  ];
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

function acronymFor(value) {
  const ignored = new Set(["de", "da", "do", "das", "dos", "e", "a", "o", "as", "os", "em", "para", "por", "com"]);
  const words = normalizeText(value).split(" ").filter((word) => word.length > 0 && !ignored.has(word));

  if (words.length < 2) {
    return null;
  }

  const acronym = words.map((word) => word[0]).join("").toUpperCase();
  return acronym.length >= 2 ? acronym : null;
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

function containsNormalizedPhrase(haystack, phrase) {
  const tokens = tokenParts(phrase);
  return tokens.length > 0 && ` ${haystack} `.includes(` ${tokens.join(" ")} `);
}

function containsParentheticalAlias(value, alias) {
  const normalizedAlias = normalizeText(alias);
  return [...String(value ?? "").matchAll(/\(([^)]+)\)/g)]
    .some((match) => normalizeText(match[1]) === normalizedAlias);
}

function containsNormalizedToken(haystack, token) {
  return ` ${haystack} `.includes(` ${token} `);
}

function normalizeText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/["'`ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¾Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¾ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¾ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¾Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¦ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¾Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¾ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¾Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¦ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â´]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function compactUnique(values) {
  return [...new Set(values.map((value) => String(value ?? "").trim()).filter(Boolean))];
}

function normalizeList(values) {
  return compactUnique(values);
}

function escapeMd(value) {
  return String(value ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");
}

function toPositiveInt(value, fallback) {
  const parsed = Number.parseInt(String(value), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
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


function toNonNegativeInt(value, fallback) {
  const parsed = Number.parseInt(String(value), 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}