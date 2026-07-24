#!/usr/bin/env node
import { access, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const DEFAULT_INPUT = '../../data/questions';
const DEFAULT_OUTPUT = '../../data/questions-json';
const DEFAULT_QUARANTINE_ROOT = '../../data/questions-quarantine/empty-print-pdfs';

function parseArgs(argv) {
  const args = {
    input: DEFAULT_INPUT,
    output: DEFAULT_OUTPUT,
    quarantineRoot: DEFAULT_QUARANTINE_ROOT,
    apply: false,
    limit: null,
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
  npm run repair:empty-print
  npm run repair:empty-print -- --apply

Seleciona somente ranges cuja pagina imprimivel veio sem nenhuma questao
(0/N links de questao), deixando parciais como 180/200 fora deste reparo.

Opcoes:
  --input <dir>                 Pasta dos PDFs. Padrao: ${DEFAULT_INPUT}
  --output <dir>                Pasta dos JSONs. Padrao: ${DEFAULT_OUTPUT}
  --quarantine <dir>            Pasta raiz da quarentena. Padrao: ${DEFAULT_QUARANTINE_ROOT}
  --apply                       Move arquivos existentes para quarentena e atualiza o manifesto.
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

async function readJson(filePath, fallback = null) {
  if (!(await exists(filePath))) return fallback;
  return JSON.parse(await readFile(filePath, 'utf8'));
}

async function writeJson(filePath, value) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

async function movePath(sourcePath, destinationPath) {
  if (!(await exists(sourcePath))) return null;
  await mkdir(path.dirname(destinationPath), { recursive: true });
  await rename(sourcePath, destinationPath);
  return destinationPath;
}

function slugify(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 140) || 'sem-nome';
}

function notebookDirForEntry(outputDir, entry) {
  const pathParts = (entry.subjectPath ?? []).map((part) => slugify(part)).filter(Boolean);
  return pathParts.length > 1 ? path.join(outputDir, ...pathParts) : path.join(outputDir, slugify(entry.name));
}

function expectedFileName(name, start, end) {
  return `${slugify(name)}_${String(start).padStart(5, '0')}-${String(end).padStart(5, '0')}.pdf`;
}

function jsonPathForPdf(pdfPath, inputRoot, outputRoot) {
  const relative = path.relative(inputRoot, pdfPath);
  const parsed = path.parse(relative);
  return path.join(outputRoot, parsed.dir, `${parsed.name}.questions.json`);
}

function assetsPathForJson(jsonPath) {
  return path.join(path.dirname(jsonPath), `${path.basename(jsonPath, path.extname(jsonPath))}.assets`);
}

function isZeroQuestionError(message) {
  return /:\s*0\/\d+\s+links de questao carregados/i.test(String(message ?? ''));
}

function collectZeroQuestionTargets(manifest, inputRoot, outputRoot) {
  const targets = [];

  for (const entry of manifest.notebooks ?? []) {
    const seen = new Set();
    const addTarget = (source, range, error, details = {}) => {
      const start = Number(range?.start);
      const end = Number(range?.end);
      if (!Number.isFinite(start) || !Number.isFinite(end) || start > end) return;
      const key = `${entry.key ?? entry.name}:${start}-${end}`;
      if (seen.has(key)) return;
      seen.add(key);

      const fileName = range.fileName ?? expectedFileName(entry.name, start, end);
      const filePath = range.filePath ?? path.join(notebookDirForEntry(inputRoot, entry), fileName);
      const jsonPath = jsonPathForPdf(filePath, inputRoot, outputRoot);
      targets.push({
        notebook: entry.name,
        key: entry.key ?? null,
        subjectPath: entry.subjectPath ?? [],
        url: entry.url ?? null,
        start,
        end,
        questionCount: end - start + 1,
        fileName,
        filePath,
        jsonPath,
        assetsPath: assetsPathForJson(jsonPath),
        source,
        error,
        ...details,
      });
    };

    for (const issue of entry.printIssues ?? []) {
      if (issue.questionUrlCount === 0 || isZeroQuestionError(issue.error)) {
        addTarget('printIssues', issue, issue.error, {
          firstText: issue.firstText ?? '',
          sourceRange: issue.sourceRange ?? null,
        });
      }
    }

    if (isZeroQuestionError(entry.lastError)) {
      addTarget('lastError', entry.nextMissingRange, entry.lastError);
    }
  }

  return targets.sort((a, b) => a.filePath.localeCompare(b.filePath));
}

function timestampForPath(date = new Date()) {
  return date.toISOString().replace(/[:.]/g, '-');
}

async function quarantineTarget(target, inputRoot, outputRoot, quarantineDir) {
  const relativePdf = path.relative(inputRoot, target.filePath);
  const relativeJson = path.relative(outputRoot, target.jsonPath);
  return {
    pdf_quarantine_path: await movePath(target.filePath, path.join(quarantineDir, 'pdfs', relativePdf)),
    json_quarantine_path: await movePath(target.jsonPath, path.join(quarantineDir, 'json', relativeJson)),
    assets_quarantine_path: await movePath(target.assetsPath, path.join(quarantineDir, 'assets', relativeJson.replace(/\.json$/i, '.assets'))),
  };
}

function markManifestForRetry(manifest, selected) {
  const byNotebook = new Map();
  for (const target of selected) {
    const id = target.key ?? target.notebook;
    if (!byNotebook.has(id)) byNotebook.set(id, []);
    byNotebook.get(id).push(target);
  }

  for (const entry of manifest.notebooks ?? []) {
    const id = entry.key ?? entry.name;
    const targets = byNotebook.get(id);
    if (!targets?.length) continue;
    const targetKeys = new Set(targets.map((target) => `${target.start}-${target.end}`));
    entry.files = (entry.files ?? []).filter((file) => !targetKeys.has(`${file.start}-${file.end}`));
    entry.printIssues = (entry.printIssues ?? []).map((issue) => {
      if (!targetKeys.has(`${issue.start}-${issue.end}`)) return issue;
      return {
        ...issue,
        retryRequestedAt: new Date().toISOString(),
        retryReason: 'empty_print_page',
      };
    });
    const existingIssueKeys = new Set((entry.printIssues ?? []).map((issue) => `${issue.start}-${issue.end}`));
    for (const target of targets) {
      const targetKey = `${target.start}-${target.end}`;
      if (existingIssueKeys.has(targetKey)) continue;
      entry.printIssues = [
        ...(entry.printIssues ?? []),
        {
          type: 'print_range_unavailable',
          start: target.start,
          end: target.end,
          questionCount: target.questionCount,
          error: target.error,
          questionUrlCount: 0,
          expectedQuestionCount: target.questionCount,
          firstText: target.firstText ?? '',
          sourceRange: `${target.start}-${target.end}`,
          retryRequestedAt: new Date().toISOString(),
          retryReason: 'empty_print_page',
          recordedAt: new Date().toISOString(),
        },
      ].sort((a, b) => a.start - b.start);
    }
    entry.completed = false;
    entry.downloadStatus = 'partial';
    entry.lastError = 'Ranges com pagina imprimivel vazia marcados para novo download.';
    entry.lastErrorAt = new Date().toISOString();
    entry.updatedAt = new Date().toISOString();
  }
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
  const manifestPath = path.join(inputRoot, 'manifest.json');
  const manifest = await readJson(manifestPath, { source: 'tecconcursos', notebooks: [] });
  let targets = collectZeroQuestionTargets(manifest, inputRoot, outputRoot);
  if (args.limit !== null) targets = targets.slice(0, args.limit);

  const selected = [];
  for (const target of targets) {
    selected.push({
      ...target,
      pdf_exists: await exists(target.filePath),
      json_exists: await exists(target.jsonPath),
      assets_exists: await exists(target.assetsPath),
    });
  }

  const report = {
    createdAt: new Date().toISOString(),
    inputRoot,
    outputRoot,
    apply: args.apply,
    selectedCount: selected.length,
    selected,
  };

  if (args.apply && selected.length > 0) {
    const quarantineDir = path.resolve(args.quarantineRoot, timestampForPath());
    for (const record of selected) {
      record.quarantine = await quarantineTarget(record, inputRoot, outputRoot, quarantineDir);
    }
    markManifestForRetry(manifest, selected);
    await writeJson(manifestPath, manifest);
    report.quarantineDir = quarantineDir;
  }

  const reportPath = path.join(inputRoot, '_empty-print-redownload-plan.json');
  await writeJson(reportPath, report);
  await writeJson(path.join(outputRoot, '_empty-print-redownload-plan.json'), report);

  console.log(`Ranges vazios selecionados: ${selected.length}`);
  console.log(`Relatorio: ${reportPath}`);
  if (args.apply) {
    console.log(`Aplicado: ${selected.length} ranges marcados para novo download.`);
    if (report.quarantineDir) console.log(`Quarentena: ${report.quarantineDir}`);
  } else {
    console.log('Preview apenas. Rode com --apply para rebaixar/marcar esses ranges.');
  }
  for (const target of selected.slice(0, 20)) {
    console.log(`- ${target.notebook} questoes ${target.start}-${target.end} (${target.pdf_exists ? 'pdf existe' : 'sem pdf no disco'})`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
