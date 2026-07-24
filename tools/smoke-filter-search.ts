import { searchQuestionCandidates } from "@/search/filter-search-service";

type CliOptions = {
  queries: string[];
  strategy: "free_all" | "orgao_cargo_banca" | "materia_banca";
  banca?: string;
  pageSize: number;
  maxHelperRows: number;
  maxExamplesPerGroup: number;
};

const defaultQueries = ["BB", "Petrobras", "Bacen"];

async function main() {
  const options = parseArgs(process.argv.slice(2));

  for (const query of options.queries) {
    const startedAt = Date.now();
    const result = await searchQuestionCandidates({
      query,
      strategy: options.strategy,
      banca: options.banca,
      pageSize: options.pageSize,
      maxHelperRows: options.maxHelperRows,
      maxExamplesPerGroup: options.maxExamplesPerGroup
    });

    console.log(JSON.stringify({
      event: "filter_search_smoke_result",
      query,
      strategy: result.strategy,
      helperVersion: result.helperVersion,
      elapsedMs: Date.now() - startedAt,
      totalGroups: result.totalGroups,
      warnings: result.warnings,
      groups: result.groups.map((group) => ({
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
      }))
    }, null, 2));
  }
}

function parseArgs(args: string[]): CliOptions {
  const parsed: CliOptions = {
    queries: [],
    strategy: "free_all",
    pageSize: 5,
    maxHelperRows: 1000,
    maxExamplesPerGroup: 3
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
    } else if (arg === "--max-helper-rows") {
      parsed.maxHelperRows = Number(requireValue(args, ++index, arg));
    } else if (arg === "--max-examples") {
      parsed.maxExamplesPerGroup = Number(requireValue(args, ++index, arg));
    } else if (arg === "--help") {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (parsed.queries.length === 0) parsed.queries = defaultQueries;
  return parsed;
}

function requireValue(args: string[], index: number, flag: string) {
  const value = args[index];
  if (!value) throw new Error(`Missing value for ${flag}`);
  return value;
}

function printHelp() {
  console.log(`Usage: npx.cmd tsx tools/smoke-filter-search.ts --query Petrobras --query BB\n\nOptions:\n  --query <text>           Query to run. Repeatable. Defaults to BB, Petrobras, Bacen.\n  --strategy <name>        free_all | orgao_cargo_banca | materia_banca.\n  --banca <text>           Optional banca AND constraint for guided strategies.\n  --page-size <n>          Number of candidate groups to print. Default 5.\n  --max-helper-rows <n>    Helper rows read before grouping. Default 1000.\n  --max-examples <n>       Examples per group. Default 3.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
