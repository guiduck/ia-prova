#!/usr/bin/env node
import { access, mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { PDFParse } from 'pdf-parse';

const DEFAULT_INPUT = '../../data/questions';
const DEFAULT_OUTPUT = '../../data/questions-json';
const DEFAULT_PROBLEM_REPORT = '../../data/questions-json/_current-problem-files-full.json';
const DEFAULT_QUARANTINE_ROOT = '../../data/questions-quarantine/problem-pdfs';

function parseArgs(argv) {
  const args = {
    input: DEFAULT_INPUT,
    output: DEFAULT_OUTPUT,
    problemReport: DEFAULT_PROBLEM_REPORT,
    quarantineRoot: DEFAULT_QUARANTINE_ROOT,
    apply: false,
    limit: null,
    minDelta: 50,
    maxRatio: 0.9,
    includeImageFallback: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--input' || arg === '-i') {
      args.input = argv[++index];
    } else if (arg === '--output' || arg === '-o') {
      args.output = argv[++index];
    } else if (arg === '--problem-report') {
      args.problemReport = argv[++index];
    } else if (arg === '--quarantine' || arg === '--quarantine-root') {
      args.quarantineRoot = argv[++index];
    } else if (arg === '--apply') {
      args.apply = true;
    } else if (arg === '--limit') {
      args.limit = Number(argv[++index]);
    } else if (arg === '--min-delta') {
      args.minDelta = Number(argv[++index]);
    } else if (arg === '--max-ratio') {
      args.maxRatio = Number(argv[++index]);
    } else if (arg === '--include-image-fallback') {
      args.includeImageFallback = true;
    } else if (arg === '--help' || arg === '-h') {
      args.help = true;
    } else {
      throw new Error(`Argumento inesperado: ${arg}`);
    }
  }

  return args;
}

function printHelp() {
  console.log(`Uso:
  npm run repair:problem
  npm run repair:problem -- --apply

Opcoes:
  --problem-report <json>       Relatorio com problems[]. Padrao: ${DEFAULT_PROBLEM_REPORT}
  --input <dir>                 Pasta dos PDFs. Padrao: ${DEFAULT_INPUT}
  --output <dir>                Pasta dos JSONs. Padrao: ${DEFAULT_OUTPUT}
  --quarantine <dir>            Pasta raiz da quarentena. Padrao: ${DEFAULT_QUARANTINE_ROOT}
  --apply                       Move PDFs/JSONs/assets para quarentena. Sem isso, apenas relata.
  --min-delta <n>               Marca count_mismatch quando faltam pelo menos N questoes. Padrao: 50.
  --max-ratio <n>               Marca count_mismatch quando parsed/expected <= N. Padrao: 0.9.
  --include-image-fallback      Tambem move PDFs cujo unico problema e fallback de imagem.
  --limit <n>                   Limita a quantidade de candidatos processados.`);
}

async function exists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function writeJson(filePath, value) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function assetsPathForJson(jsonPath) {
  return path.join(path.dirname(jsonPath), `${path.basename(jsonPath, path.extname(jsonPath))}.assets`);
}

async function movePath(sourcePath, destinationPath) {
  if (!(await exists(sourcePath))) return null;
  await mkdir(path.dirname(destinationPath), { recursive: true });
  await rename(sourcePath, destinationPath);
  return destinationPath;
}

function normalizeText(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

function detectBlockReasons(text) {
  const normalizedText = normalizeText(text);
  const reasons = [];
  if (/403\s*-\s*N[aã]o autorizado/i.test(normalizedText)) reasons.push('403_nao_autorizado');
  if (/A requisi[cç][aã]o n[aã]o foi processada/i.test(normalizedText)) reasons.push('requisicao_nao_processada');
  if (/Let's confirm you are human/i.test(normalizedText)
    || /Complete the security check before continuing/i.test(normalizedText)) {
    reasons.push('security_check_confirm_human');
  }
  if (/Verificamos que seu acesso ao site est[aá] fora dos padr[oõ]es de um aluno habitual/i.test(normalizedText)) {
    reasons.push('acesso_fora_dos_padroes');
  }
  return reasons;
}

async function inspectPdf(pdfPath) {
  const fileStat = await stat(pdfPath);
  const data = await readFile(pdfPath);
  const parser = new PDFParse({ data });
  let text = '';
  let pageCount = null;

  try {
    const result = await parser.getText();
    text = result.text ?? '';
    pageCount = result.pages?.length ?? null;
  } finally {
    await parser.destroy();
  }

  const questionUrlCount = (text.match(/www\.tecconcursos\.com\.br\/questoes\/\d+/g) ?? []).length;
  const answerCount = (text.match(/(\d+)\)\s*(Certo|Errado|[A-E])/gi) ?? []).length;
  return {
    byte_size: fileStat.size,
    modified_at: fileStat.mtime.toISOString(),
    page_count: pageCount,
    text_length: text.length,
    question_url_count: questionUrlCount,
    answer_count: answerCount,
    block_reasons: detectBlockReasons(text),
    first_text: normalizeText(text).slice(0, 500),
  };
}

function shouldSelectProblem(problem, inspection, args) {
  const expected = Number(problem.expected_questions ?? 0);
  const parsed = Number(problem.parsed_questions ?? 0);
  const delta = Number(problem.delta ?? Math.max(0, expected - parsed));
  const ratio = expected > 0 ? parsed / expected : 1;

  if (inspection.block_reasons.length > 0) return { selected: true, repair_reason: 'blocked_download_page' };
  if (problem.type === 'zero_questions') return { selected: true, repair_reason: 'zero_questions_pdf' };
  if (problem.type === 'count_mismatch' && delta >= args.minDelta && ratio <= args.maxRatio) {
    return { selected: true, repair_reason: 'partial_pdf_question_count_mismatch' };
  }
  if (args.includeImageFallback && problem.reason === 'image_fallback') {
    return { selected: true, repair_reason: 'image_fallback_requested' };
  }

  return { selected: false, repair_reason: null };
}

async function quarantineProblem(record, inputRoot, outputRoot, quarantineDir) {
  const relativePdf = path.relative(inputRoot, record.pdf_path);
  const relativeJson = path.relative(outputRoot, record.json_path);
  const sourceAssetsPath = assetsPathForJson(record.json_path);
  const destinationPdf = path.join(quarantineDir, 'pdfs', relativePdf);
  const destinationJson = path.join(quarantineDir, 'json', relativeJson);
  const destinationAssets = path.join(quarantineDir, 'assets', relativeJson.replace(/\.json$/i, '.assets'));

  return {
    pdf_quarantine_path: await movePath(record.pdf_path, destinationPdf),
    json_quarantine_path: await movePath(record.json_path, destinationJson),
    assets_quarantine_path: await movePath(sourceAssetsPath, destinationAssets),
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    return;
  }
  if (args.limit !== null && (!Number.isInteger(args.limit) || args.limit < 1)) {
    throw new Error('--limit deve ser um inteiro positivo.');
  }

  const inputRoot = path.resolve(args.input);
  const outputRoot = path.resolve(args.output);
  const problemReportPath = path.resolve(args.problemReport);
  const problemReport = JSON.parse(await readFile(problemReportPath, 'utf8'));
  let problems = Array.isArray(problemReport.problems) ? problemReport.problems : [];
  problems = problems.filter((problem) => problem.pdf_path && problem.json_path);
  problems = problems.filter((problem) => problem.type === 'zero_questions'
    || problem.type === 'count_mismatch'
    || (args.includeImageFallback && problem.reason === 'image_fallback'));
  problems.sort((a, b) => a.rel.localeCompare(b.rel));
  if (args.limit !== null) problems = problems.slice(0, args.limit);

  const selected = [];
  const inspected = [];
  for (const problem of problems) {
    if (!(await exists(problem.pdf_path))) continue;
    const expected = Number(problem.expected_questions ?? 0);
    const parsed = Number(problem.parsed_questions ?? 0);
    const delta = Number(problem.delta ?? Math.max(0, expected - parsed));
    const ratio = expected > 0 ? parsed / expected : 1;
    if (problem.type === 'count_mismatch' && (delta < args.minDelta || ratio > args.maxRatio)) {
      inspected.push({
        ...problem,
        selected: false,
        repair_reason: null,
        ratio,
        inspection_skipped_reason: 'below_metadata_threshold',
      });
      continue;
    }
    const canDecideWithoutPdf = problem.type === 'count_mismatch'
      && delta >= args.minDelta
      && ratio <= args.maxRatio;
    const inspection = canDecideWithoutPdf
      ? {
          byte_size: null,
          modified_at: null,
          page_count: null,
          text_length: null,
          question_url_count: null,
          answer_count: null,
          block_reasons: [],
          first_text: null,
          inspection_skipped_reason: 'metadata_threshold_selected',
        }
      : await inspectPdf(problem.pdf_path);
    const decision = shouldSelectProblem(problem, inspection, args);
    const record = {
      ...problem,
      ...inspection,
      selected: decision.selected,
      repair_reason: decision.repair_reason,
      ratio: Number(problem.expected_questions) > 0
        ? Number(problem.parsed_questions ?? 0) / Number(problem.expected_questions)
        : null,
    };
    inspected.push(record);
    if (decision.selected) selected.push(record);
  }

  const runId = new Date().toISOString().replace(/[:.]/g, '-');
  const quarantineDir = path.join(path.resolve(args.quarantineRoot), runId);
  const moved = [];
  if (args.apply) {
    for (const record of selected) {
      moved.push({
        ...record,
        ...(await quarantineProblem(record, inputRoot, outputRoot, quarantineDir)),
      });
    }
  }

  const repairReasonCounts = selected.reduce((counts, record) => {
    counts[record.repair_reason] = (counts[record.repair_reason] ?? 0) + 1;
    return counts;
  }, {});
  const blockReasonCounts = selected.reduce((counts, record) => {
    for (const reason of record.block_reasons ?? []) counts[reason] = (counts[reason] ?? 0) + 1;
    return counts;
  }, {});

  const report = {
    generated_at: new Date().toISOString(),
    mode: args.apply ? 'apply' : 'dry-run',
    input_root: inputRoot,
    output_root: outputRoot,
    problem_report_path: problemReportPath,
    quarantine_dir: args.apply ? quarantineDir : null,
    thresholds: {
      min_delta: args.minDelta,
      max_ratio: args.maxRatio,
      include_image_fallback: args.includeImageFallback,
    },
    inspected_count: inspected.length,
    selected_count: selected.length,
    moved_count: moved.length,
    repair_reason_counts: repairReasonCounts,
    block_reason_counts: blockReasonCounts,
    selected: args.apply ? moved : selected,
    inspected_sample: inspected.slice(0, 30),
    next_steps: args.apply
      ? [
          'Rodar npm run check:downloads -- --config config.local.json para confirmar ranges faltantes.',
          'Rodar npm run download -- --config config.local.json para baixar os PDFs movidos.',
          'Depois rodar npm run extract:questions para converter novamente os JSONs removidos.',
        ]
      : [
          'Revisar selected_count e repair_reason_counts.',
          'Rodar npm run repair:problem -- --apply para mover os PDFs selecionados para quarentena.',
        ],
  };

  const reportPath = path.join(outputRoot, args.apply ? '_problem-repair-report.json' : '_problem-repair-preview.json');
  await writeJson(reportPath, report);
  if (args.apply) await writeJson(path.join(quarantineDir, 'report.json'), report);

  console.log(`Problemas inspecionados: ${inspected.length}`);
  console.log(`PDFs selecionados para rebaixar: ${selected.length}`);
  console.log(`Movidos para quarentena: ${moved.length}`);
  console.log(`Relatorio: ${reportPath}`);
  if (args.apply) console.log(`Quarentena: ${quarantineDir}`);
}

main().catch((error) => {
  console.error(error.stack ?? error.message);
  process.exitCode = 1;
});
