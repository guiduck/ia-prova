import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

const RICH_TAG_RE = /<(strong|b|em|i|u|sup|sub)\b/i;
const TAGS = ['strong', 'b', 'em', 'i', 'u', 'sup', 'sub'];

function parseArgs(argv) {
  const args = { input: null, samples: 10 };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === '--input' || arg === '-i') {
      args.input = argv[++index];
    } else if (arg === '--samples') {
      args.samples = Number(argv[++index]);
    } else if (!args.input) {
      args.input = arg;
    } else {
      throw new Error(`Argumento inesperado: ${arg}`);
    }
  }

  if (!args.input) {
    throw new Error('Uso: node tools/tecconcursos/src/audit-question-rich-text.mjs --input <arquivo-ou-diretorio>');
  }

  return args;
}

async function listQuestionJsonFiles(inputPath) {
  const info = await readdirSafe(inputPath);

  if (!info) {
    if (inputPath.endsWith('.questions.json')) return [inputPath];
    throw new Error(`Entrada nao encontrada ou invalida: ${inputPath}`);
  }

  const files = [];

  for (const entry of info) {
    const entryPath = path.join(inputPath, entry.name);

    if (entry.isDirectory()) {
      files.push(...await listQuestionJsonFiles(entryPath));
    } else if (entry.isFile() && entry.name.endsWith('.questions.json')) {
      files.push(entryPath);
    }
  }

  return files.sort((a, b) => a.localeCompare(b));
}

async function readdirSafe(inputPath) {
  try {
    return await readdir(inputPath, { withFileTypes: true });
  } catch {
    return null;
  }
}

function countTags(html, tagCounts) {
  for (const tag of TAGS) {
    const matches = html.match(new RegExp(`<${tag}\\b`, 'gi'));
    tagCounts[tag] += matches?.length ?? 0;
  }
}

async function auditFile(filePath, summary, sampleLimit) {
  const parsed = JSON.parse(await readFile(filePath, 'utf8'));
  const questions = Array.isArray(parsed.questions) ? parsed.questions : [];
  summary.files += 1;
  summary.questions += questions.length;

  for (const question of questions) {
    const statementHtml = question.pergunta_html ?? '';
    const optionHtml = Array.isArray(question.opcoes)
      ? question.opcoes.map((option) => option?.html ?? '').join('\n')
      : '';
    const combinedHtml = `${statementHtml}\n${optionHtml}`;
    const hasStatementRichText = RICH_TAG_RE.test(statementHtml);
    const hasOptionRichText = RICH_TAG_RE.test(optionHtml);

    countTags(combinedHtml, summary.tags);
    if (hasStatementRichText) summary.questionsWithStatementRichText += 1;
    if (hasOptionRichText) summary.questionsWithOptionRichText += 1;
    if (hasStatementRichText || hasOptionRichText) summary.questionsWithAnyRichText += 1;

    if ((hasStatementRichText || hasOptionRichText) && summary.samples.length < sampleLimit) {
      summary.samples.push({
        file: path.relative(process.cwd(), filePath).replace(/\\/g, '/'),
        source_question_id: question.source_question_id ?? null,
        source_number: question.source_number ?? null,
        statement_html_excerpt: statementHtml.slice(0, 500),
      });
    }
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const input = path.resolve(args.input);
  const files = await listQuestionJsonFiles(input);
  const summary = {
    input,
    files: 0,
    questions: 0,
    questionsWithStatementRichText: 0,
    questionsWithOptionRichText: 0,
    questionsWithAnyRichText: 0,
    tags: Object.fromEntries(TAGS.map((tag) => [tag, 0])),
    samples: [],
  };

  for (const file of files) {
    await auditFile(file, summary, args.samples);
  }

  console.log(JSON.stringify(summary, null, 2));
}

main().catch((error) => {
  console.error(error.stack ?? error.message);
  process.exit(1);
});
