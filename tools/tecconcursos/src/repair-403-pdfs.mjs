#!/usr/bin/env node
import { access, mkdir, readFile, readdir, rename, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { PDFParse } from 'pdf-parse';

const DEFAULT_INPUT = '../../data/questions';
const DEFAULT_OUTPUT = '../../data/questions-json';
const DEFAULT_QUARANTINE_ROOT = '../../data/questions-quarantine/blocked-pdfs';

function parseArgs(argv) {
  const args = {
    input: DEFAULT_INPUT,
    output: DEFAULT_OUTPUT,
    quarantineRoot: DEFAULT_QUARANTINE_ROOT,
    apply: false,
    limit: null,
    scanAll: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--input' || arg === '-i') {
      args.input = argv[++index];
    } else if (arg === '--output' || arg === '-o') {
      args.output = argv[++index];
    } else if (arg === '--quarantine' || arg === '--quarantine-root') {
      args.quarantineRoot = argv[++index];
    } else if (arg === '--apply') {
      args.apply = true;
    } else if (arg === '--limit') {
      args.limit = Number(argv[++index]);
    } else if (arg === '--scan-all') {
      args.scanAll = true;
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
  npm run repair:403
  npm run repair:403 -- --apply
  npm run repair:blocked
  npm run repair:blocked -- --apply

Opcoes:
  --input <dir>       Pasta dos PDFs. Padrao: ${DEFAULT_INPUT}
  --output <dir>      Pasta dos JSONs. Padrao: ${DEFAULT_OUTPUT}
  --quarantine <dir>  Pasta raiz da quarentena. Padrao: ${DEFAULT_QUARANTINE_ROOT}
  --apply             Move PDFs/JSONs/assets para quarentena. Sem isso, apenas relata.
  --limit <n>         Limita a quantidade de candidatos inspecionados.
  --scan-all          Inspeciona todos os PDFs, nao apenas JSONs com 0 questoes.`);
}

async function exists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function readJsonIfExists(filePath, fallback = null) {
  try {
    return JSON.parse(await readFile(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

async function writeJson(filePath, value) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

async function listFiles(root, predicate, results = []) {
  const entries = await readdir(root, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    const entryPath = path.join(root, entry.name);
    if (entry.isDirectory()) {
      if (!entry.name.endsWith('.assets')) await listFiles(entryPath, predicate, results);
    } else if (entry.isFile() && predicate(entryPath)) {
      results.push(entryPath);
    }
  }
  return results;
}

function pdfPathForJson(inputRoot, outputRoot, jsonPath) {
  const relativeJson = path.relative(outputRoot, jsonPath);
  const relativePdf = relativeJson.replace(/\.questions\.json$/i, '.pdf');
  return path.join(inputRoot, relativePdf);
}

function jsonPathForPdf(inputRoot, outputRoot, pdfPath) {
  const relativePdf = path.relative(inputRoot, pdfPath);
  const parsed = path.parse(relativePdf);
  return path.join(outputRoot, parsed.dir, `${parsed.name}.questions.json`);
}

function assetsPathForJson(jsonPath) {
  return path.join(path.dirname(jsonPath), `${path.basename(jsonPath, path.extname(jsonPath))}.assets`);
}

async function candidatePdfsFromZeroJsons(inputRoot, outputRoot) {
  const jsonPaths = await listFiles(outputRoot, (filePath) => filePath.endsWith('.questions.json'));
  const candidates = [];

  for (const jsonPath of jsonPaths) {
    const data = await readJsonIfExists(jsonPath);
    const questionCount = data?.stats?.question_count ?? data?.questions?.length ?? null;
    if (questionCount !== 0) continue;

    const pdfPath = pdfPathForJson(inputRoot, outputRoot, jsonPath);
    if (await exists(pdfPath)) candidates.push({ pdfPath, jsonPath });
  }

  return candidates;
}

async function candidatePdfsFromAllPdfs(inputRoot, outputRoot) {
  const pdfPaths = await listFiles(inputRoot, (filePath) => filePath.toLowerCase().endsWith('.pdf'));
  return pdfPaths.map((pdfPath) => ({ pdfPath, jsonPath: jsonPathForPdf(inputRoot, outputRoot, pdfPath) }));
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

  const normalizedText = text.replace(/\s+/g, ' ').trim();
  const matchedBlockReasons = [];
  if (/403\s*-\s*N[aã]o autorizado/i.test(normalizedText)) {
    matchedBlockReasons.push('403_nao_autorizado');
  }
  if (/A requisi[cç][aã]o n[aã]o foi processada/i.test(normalizedText)) {
    matchedBlockReasons.push('requisicao_nao_processada');
  }
  if (/Let's confirm you are human/i.test(normalizedText)
    || /Complete the security check before continuing/i.test(normalizedText)) {
    matchedBlockReasons.push('security_check_confirm_human');
  }
  if (/Verificamos que seu acesso ao site est[aá] fora dos padr[oõ]es de um aluno habitual/i.test(normalizedText)) {
    matchedBlockReasons.push('acesso_fora_dos_padroes');
  }

  return {
    isBlockedDownload: matchedBlockReasons.length > 0,
    block_reasons: matchedBlockReasons,
    byte_size: fileStat.size,
    modified_at: fileStat.mtime.toISOString(),
    page_count: pageCount,
    text_length: text.length,
    question_url_count: (text.match(/www\.tecconcursos\.com\.br\/questoes\/\d+/g) ?? []).length,
    has_gabarito: /Gabarito/i.test(text),
    first_text: normalizedText.slice(0, 500),
  };
}

async function movePath(sourcePath, destinationPath) {
  if (!(await exists(sourcePath))) return null;
  await mkdir(path.dirname(destinationPath), { recursive: true });
  await rename(sourcePath, destinationPath);
  return destinationPath;
}

async function quarantineMatch(match, inputRoot, outputRoot, quarantineDir) {
  const relativePdf = path.relative(inputRoot, match.pdfPath);
  const relativeJson = path.relative(outputRoot, match.jsonPath);
  const sourceAssetsPath = assetsPathForJson(match.jsonPath);
  const destinationPdf = path.join(quarantineDir, 'pdfs', relativePdf);
  const destinationJson = path.join(quarantineDir, 'json', relativeJson);
  const destinationAssets = path.join(quarantineDir, 'assets', relativeJson.replace(/\.json$/i, '.assets'));

  return {
    pdf_quarantine_path: await movePath(match.pdfPath, destinationPdf),
    json_quarantine_path: await movePath(match.jsonPath, destinationJson),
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
  const runId = new Date().toISOString().replace(/[:.]/g, '-');
  const quarantineDir = path.join(path.resolve(args.quarantineRoot), runId);
  let candidates = args.scanAll
    ? await candidatePdfsFromAllPdfs(inputRoot, outputRoot)
    : await candidatePdfsFromZeroJsons(inputRoot, outputRoot);

  candidates = candidates.sort((a, b) => a.pdfPath.localeCompare(b.pdfPath));
  if (args.limit !== null) candidates = candidates.slice(0, args.limit);

  const matches = [];
  const inspected = [];
  for (const candidate of candidates) {
    const inspection = await inspectPdf(candidate.pdfPath);
    const record = {
      pdf_path: candidate.pdfPath,
      json_path: candidate.jsonPath,
      relative_pdf_path: path.relative(inputRoot, candidate.pdfPath).replace(/\\/g, '/'),
      ...inspection,
    };

    inspected.push(record);
    if (inspection.isBlockedDownload) matches.push(record);
  }

  const moved = [];
  if (args.apply) {
    for (const match of matches) {
      moved.push({
        ...match,
        ...(await quarantineMatch(
          { pdfPath: match.pdf_path, jsonPath: match.json_path },
          inputRoot,
          outputRoot,
          quarantineDir,
        )),
      });
    }
  }

  const report = {
    generated_at: new Date().toISOString(),
    mode: args.apply ? 'apply' : 'dry-run',
    input_root: inputRoot,
    output_root: outputRoot,
    quarantine_dir: args.apply ? quarantineDir : null,
    candidate_source: args.scanAll ? 'all_pdfs' : 'zero_question_jsons',
    candidate_count: candidates.length,
    blocked_pdf_count: matches.length,
    block_reason_counts: matches.reduce((counts, match) => {
      for (const reason of match.block_reasons ?? ['unknown']) {
        counts[reason] = (counts[reason] ?? 0) + 1;
      }
      return counts;
    }, {}),
    moved_count: moved.length,
    matches: args.apply ? moved : matches,
    inspected_sample: inspected.slice(0, 20),
    next_steps: args.apply
      ? [
          'Rodar npm run check:downloads -- --config config.local.json para confirmar ranges faltantes.',
          'Rodar npm run download -- --config config.local.json para baixar novamente os PDFs movidos para quarentena.',
          'Depois rodar npm run extract:questions ou npm run extract:failed para converter os PDFs baixados novamente.',
        ]
      : [
          'Revisar unauthorized_pdf_count e matches.',
          'Rodar npm run repair:403 -- --apply para mover os PDFs/JSONs/assets para quarentena.',
        ],
  };

  const reportPath = path.join(outputRoot, args.apply ? '_403-repair-report.json' : '_403-repair-preview.json');
  await writeJson(reportPath, report);
  if (args.apply) await writeJson(path.join(quarantineDir, 'report.json'), report);

  console.log(`Candidatos inspecionados: ${candidates.length}`);
  console.log(`PDFs bloqueados encontrados: ${matches.length}`);
  console.log(`Movidos para quarentena: ${moved.length}`);
  console.log(`Relatorio: ${reportPath}`);
  if (args.apply) console.log(`Quarentena: ${quarantineDir}`);
}

main().catch((error) => {
  console.error(error.stack ?? error.message);
  process.exitCode = 1;
});
