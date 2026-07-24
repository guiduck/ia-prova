import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

function parseArgs(argv) {
  const args = {
    input: 'data/questions-json-rich',
    limit: null,
    failOnWarnings: false,
    progressEvery: 100,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === '--input' || arg === '-i') {
      args.input = argv[++index];
    } else if (arg === '--limit') {
      args.limit = Number(argv[++index]);
    } else if (arg === '--fail-on-warnings') {
      args.failOnWarnings = true;
    } else if (arg === '--progress-every') {
      args.progressEvery = Number(argv[++index]);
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
  npm run questions:audit-images -- --input data/questions-json-rich
  npm run questions:audit-images -- --input data/questions-json-rich-smoke --limit 20
  node tools/tecconcursos/src/audit-question-image-associations.mjs --input /d/questions-backup/questions-json-rich-fixed --progress-every 100

Valida se imagens associadas a questions[].imagens respeitam o escopo de paginas da questao.
Snapshots de pagina inteira podem existir em assets.images como evidencia interna, mas nao devem ficar associados a questoes.`);
}

async function listQuestionJsonFiles(inputPath) {
  const entries = await readdir(inputPath, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const entryPath = path.join(inputPath, entry.name);

    if (entry.isDirectory()) {
      files.push(...await listQuestionJsonFiles(entryPath));
    } else if (entry.isFile() && entry.name.endsWith('.questions.json')) {
      files.push(entryPath);
    }
  }

  return files.sort((left, right) => left.localeCompare(right));
}

function pageScopeForQuestion(questions, index) {
  const question = questions[index];

  if (!question?.page_number) {
    return null;
  }

  const startPage = question.page_number;
  const nextQuestion = questions.slice(index + 1).find((candidate) => candidate.page_number);

  return {
    startPage,
    endPageExclusive: nextQuestion?.page_number ?? null,
  };
}

function pageInScope(pageNumber, scope) {
  if (!scope || !pageNumber) {
    return false;
  }

  return pageNumber >= scope.startPage && (!scope.endPageExclusive || pageNumber < scope.endPageExclusive);
}

function countQuestionStartsByPage(questions) {
  const counts = new Map();

  for (const question of questions) {
    if (!question.page_number) continue;
    counts.set(question.page_number, (counts.get(question.page_number) ?? 0) + 1);
  }

  return counts;
}

function auditFile(filePath, parsed) {
  const assetsById = new Map((parsed.assets?.images ?? []).map((asset) => [asset.id, asset]));
  const questionStartsByPage = countQuestionStartsByPage(parsed.questions ?? []);
  const errors = [];
  const warnings = [];
  const stats = {
    files: 1,
    questions: parsed.questions?.length ?? 0,
    assets: parsed.assets?.images?.length ?? 0,
    associatedImages: 0,
    associatedSnapshots: 0,
    confirmed: 0,
    candidate: 0,
    rejected: 0,
  };

  for (const [index, question] of (parsed.questions ?? []).entries()) {
    const scope = pageScopeForQuestion(parsed.questions, index);

    for (const imageRef of question.imagens ?? []) {
      stats.associatedImages += 1;
      const asset = assetsById.get(imageRef.id);
      const status = imageRef.association_status ?? 'confirmed';

      if (status === 'candidate') stats.candidate += 1;
      if (status === 'confirmed') stats.confirmed += 1;
      if (status === 'rejected') stats.rejected += 1;

      if (!asset) {
        errors.push({ reason: 'missing_asset', question: question.source_number ?? question.local_number, imageId: imageRef.id });
        continue;
      }

      if (asset.kind === 'page_snapshot') {
        stats.associatedSnapshots += 1;
        errors.push({ reason: 'page_snapshot_associated_to_question', question: question.source_number ?? question.local_number, imageId: imageRef.id, page: asset.page_number });
      }

      const pageNumber = imageRef.page_number ?? asset.page_number;

      if (!pageInScope(pageNumber, scope)) {
        errors.push({
          reason: 'image_outside_question_page_scope',
          question: question.source_number ?? question.local_number,
          imageId: imageRef.id,
          imagePage: pageNumber,
          questionStartPage: scope?.startPage ?? null,
          nextQuestionPage: scope?.endPageExclusive ?? null,
        });
      }

      if (status === 'confirmed' && (questionStartsByPage.get(pageNumber) ?? 0) > 1) {
        warnings.push({ reason: 'confirmed_image_on_ambiguous_page', question: question.source_number ?? question.local_number, imageId: imageRef.id, page: pageNumber });
      }
    }
  }

  return { filePath, stats, errors, warnings };
}

function mergeStats(total, next) {
  for (const [key, value] of Object.entries(next)) {
    total[key] = (total[key] ?? 0) + value;
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.help) {
    printHelp();
    return;
  }

  const discoveredFiles = await listQuestionJsonFiles(args.input);
  const files = discoveredFiles.slice(0, args.limit ?? undefined);
  console.error("Auditando " + files.length + " JSONs de " + path.resolve(args.input) + "...");
  const totals = {};
  const failedFiles = [];
  const warnedFiles = [];

  for (const [index, filePath] of files.entries()) {
    if (args.progressEvery > 0 && (index === 0 || (index + 1) % args.progressEvery === 0 || index + 1 === files.length)) {
      console.error("Progresso: " + (index + 1) + "/" + files.length + " - " + filePath);
    }

    const parsed = JSON.parse(await readFile(filePath, 'utf8'));
    const result = auditFile(filePath, parsed);
    mergeStats(totals, result.stats);

    if (result.errors.length > 0) {
      failedFiles.push({ filePath, errors: result.errors.slice(0, 10), errorCount: result.errors.length });
    }

    if (result.warnings.length > 0) {
      warnedFiles.push({ filePath, warnings: result.warnings.slice(0, 10), warningCount: result.warnings.length });
    }
  }

  const summary = {
    input: path.resolve(args.input),
    filesChecked: files.length,
    totals,
    failedFileCount: failedFiles.length,
    warnedFileCount: warnedFiles.length,
    failedFiles: failedFiles.slice(0, 20),
    warnedFiles: warnedFiles.slice(0, 20),
  };

  console.log(JSON.stringify(summary, null, 2));

  if (failedFiles.length > 0 || (args.failOnWarnings && warnedFiles.length > 0)) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});


