import type { PrismaClient } from "@prisma/client";
import { QUESTION_SEARCH_HELPER_VERSION, normalizeFilterSearchText, resolveStrategyFields, type FilterCandidateGroup, type FilterSearchStrategy } from "@/domain/filter-search";
import { prisma as defaultPrisma } from "@/lib/prisma";
import { groupFilterCandidateRows, type HelperSearchRow } from "@/search/filter-candidates";

export type FilterSearchServiceInput = {
  prisma?: PrismaClient;
  query: string;
  strategy?: FilterSearchStrategy;
  banca?: string | null;
  helperVersion?: string;
  page?: number;
  pageSize?: number;
  maxHelperRows?: number;
  maxExamplesPerGroup?: number;
};

export type FilterSearchServiceResult = {
  query: string;
  normalizedQuery: string;
  strategy: FilterSearchStrategy;
  helperVersion: string;
  page: number;
  pageSize: number;
  totalGroups: number;
  groups: Array<FilterCandidateGroup & { examples: QuestionSearchExample[] }>;
  warnings: string[];
};

export type QuestionSearchExample = {
  questionId: string;
  banca: string | null;
  concurso: string | null;
  cargo: string | null;
  orgao: string | null;
  areaEspecialidade: string | null;
  materiaAssunto: string | null;
  ano: number | null;
  statementPreview: string;
  visualAssetWarning: "none" | "candidate_visual_context" | "missing_required_visual_context";
};

export async function searchQuestionCandidates(input: FilterSearchServiceInput): Promise<FilterSearchServiceResult> {
  const client = input.prisma ?? defaultPrisma;
  const strategy = input.strategy ?? "free_all";
  const helperVersion = input.helperVersion ?? QUESTION_SEARCH_HELPER_VERSION;
  const normalizedQuery = normalizeFilterSearchText(input.query);
  const page = Math.max(1, input.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, input.pageSize ?? 10));
  const fields = resolveStrategyFields(strategy, Boolean(input.banca));
  const maxHelperRows = Math.min(5000, Math.max(50, input.maxHelperRows ?? 1000));

  const helperRows = await (client as any).questionSearchValue.findMany({
    where: {
      helperVersion,
      sourceField: { in: fields.anyOf },
      OR: buildHelperQueryClauses(normalizedQuery)
    },
    orderBy: [{ sourcePriority: "desc" }, { normalizedValue: "asc" }, { questionId: "asc" }],
    take: maxHelperRows,
    select: {
      questionId: true,
      sourceField: true,
      rawValue: true,
      normalizedValue: true,
      tokens: true,
      aliases: true,
      sourcePriority: true,
      officialEvidence: true
    }
  }) as HelperSearchRow[];
  const rows = helperRows.filter((row) => isHelperRowRelevantForQuery(row, normalizedQuery));

  const bancaFilteredRows = input.banca ? await applyBancaConstraint(client, rows, input.banca, helperVersion) : rows;
  const allGroups = groupFilterCandidateRows({ query: input.query, rows: bancaFilteredRows, maxQuestionIdsPerGroup: input.maxExamplesPerGroup ?? 5 });
  const pagedGroups = allGroups.slice((page - 1) * pageSize, page * pageSize);
  const examplesByQuestionId = await loadExamples(client, unique(pagedGroups.flatMap((group) => group.sampleQuestionIds)));

  return {
    query: input.query,
    normalizedQuery,
    strategy,
    helperVersion,
    page,
    pageSize,
    totalGroups: allGroups.length,
    groups: pagedGroups.map((group) => ({
      ...group,
      examples: group.sampleQuestionIds.flatMap((id) => examplesByQuestionId.get(id) ?? [])
    })),
    warnings: helperRows.length >= maxHelperRows ? ["helper_row_limit_reached"] : []
  };
}

async function applyBancaConstraint(client: PrismaClient, rows: HelperSearchRow[], banca: string, helperVersion: string) {
  const questionIds = unique(rows.map((row) => row.questionId));
  if (questionIds.length === 0) return rows;
  const normalizedBanca = normalizeFilterSearchText(banca);
  const matching = await (client as any).questionSearchValue.findMany({
    where: {
      helperVersion,
      questionId: { in: questionIds },
      sourceField: "banca",
      OR: buildHelperQueryClauses(normalizedBanca)
    },
    select: { questionId: true }
  }) as Array<{ questionId: string }>;
  const allowed = new Set(matching.map((row) => row.questionId));
  return rows.filter((row) => allowed.has(row.questionId));
}

async function loadExamples(client: PrismaClient, questionIds: string[]) {
  if (questionIds.length === 0) return new Map<string, QuestionSearchExample>();
  const questions = await client.question.findMany({
    where: { id: { in: questionIds } },
    select: {
      id: true,
      banca: true,
      concurso: true,
      cargo: true,
      orgao: true,
      areaEspecialidade: true,
      materiaAssunto: true,
      ano: true,
      statement: true,
      parseWarnings: true,
      assetAssociations: { select: { status: true }, take: 10 }
    }
  });

  return new Map(questions.map((question) => [question.id, {
    questionId: question.id,
    banca: question.banca,
    concurso: question.concurso,
    cargo: question.cargo,
    orgao: question.orgao,
    areaEspecialidade: question.areaEspecialidade,
    materiaAssunto: question.materiaAssunto,
    ano: question.ano,
    statementPreview: question.statement.replace(/\s+/g, " ").slice(0, 240),
    visualAssetWarning: classifyQuestionVisualWarning(question.parseWarnings, question.assetAssociations.map((asset) => asset.status))
  }]));
}

function classifyQuestionVisualWarning(parseWarnings: unknown, statuses: string[]): QuestionSearchExample["visualAssetWarning"] {
  const warnings = Array.isArray(parseWarnings) ? parseWarnings.filter((warning): warning is string => typeof warning === "string") : [];
  if (warnings.some((warning) => /missing|required|image|diagram|figura|tabela/i.test(warning))) return "missing_required_visual_context";
  if (statuses.length > 0 && !statuses.includes("confirmed")) return "candidate_visual_context";
  return "none";
}


export function isHelperRowRelevantForQuery(row: Pick<HelperSearchRow, "normalizedValue" | "tokens">, normalizedQuery: string) {
  const queryTokens = normalizedQuery.split(" ").filter(Boolean);
  const valueTokens = row.tokens?.length ? row.tokens : row.normalizedValue.split(" ").filter(Boolean);

  if (queryTokens.length === 0) return false;
  if (normalizedQuery.replace(/\s+/g, "").length <= 2) {
    return row.normalizedValue === normalizedQuery || valueTokens.includes(normalizedQuery);
  }
  if (row.normalizedValue.includes(normalizedQuery)) return true;

  const matchedTokenCount = queryTokens.filter((token) => valueTokens.includes(token)).length;
  if (matchedTokenCount === queryTokens.length) return true;

  const minimumCoverage = Math.max(2, Math.ceil(queryTokens.length * 0.67));
  const maximumCompactLength = Math.ceil(queryTokens.length * 2.5);
  return matchedTokenCount >= minimumCoverage && valueTokens.length <= maximumCompactLength;
}
function buildHelperQueryClauses(normalizedQuery: string) {
  const tokens = normalizedQuery.split(" ").filter(Boolean);

  if (normalizedQuery.replace(/\s+/g, "").length <= 2) {
    return [
      { normalizedValue: normalizedQuery },
      { tokens: { hasSome: tokens } }
    ];
  }

  return [
    { normalizedValue: { contains: normalizedQuery, mode: "insensitive" as const } },
    { tokens: { hasSome: tokens } }
  ];
}
function unique(values: string[]) {
  return [...new Set(values)];
}
