import crypto from 'node:crypto';
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const DEFAULT_DATABASE_URL = 'postgres://ia_prova:ia_prova@localhost:5432/ia_prova';
const SCHEMA_SQL_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'db',
  'init',
  '001_question_import_schema.sql',
);

function parseArgs(argv) {
  const args = {
    input: path.resolve('..', '..', 'data'),
    databaseUrl: process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL,
    dryRun: false,
    limit: null,
    force: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === '--input' || arg === '-i') {
      args.input = argv[++index];
    } else if (arg === '--database-url') {
      args.databaseUrl = argv[++index];
    } else if (arg === '--dry-run') {
      args.dryRun = true;
    } else if (arg === '--limit') {
      args.limit = Number(argv[++index]);
    } else if (arg === '--force') {
      args.force = true;
    } else if (arg === '--help' || arg === '-h') {
      args.help = true;
    } else if (!args.inputWasSet) {
      args.input = arg;
      args.inputWasSet = true;
    } else {
      throw new Error(`Argumento inesperado: ${arg}`);
    }
  }

  args.input = path.resolve(args.input);
  return args;
}

function printHelp() {
  console.log(`Uso:
  npm run import:json -- --input <arquivo-ou-pasta>

Opcoes:
  --input, -i        Arquivo .questions.json ou pasta raiz para varrer recursivamente.
  --database-url    URL de conexao. Padrao: ${DEFAULT_DATABASE_URL}
  --dry-run         Le e valida os JSONs sem gravar no banco.
  --limit <n>       Processa apenas os primeiros n arquivos encontrados.
  --force           Reprocessa arquivo mesmo quando o hash dele ja foi importado.

Exemplos:
  npm run import:json -- --input ..\\..\\data\\extracted
  npm run import:json -- --input ..\\..\\data\\tecconcursos\\materia\\arquivo.questions.json
`);
}

async function listQuestionJsonFiles(inputPath) {
  const info = await stat(inputPath);

  if (info.isFile()) {
    if (!inputPath.endsWith('.questions.json')) {
      throw new Error(`Arquivo de entrada deve terminar com .questions.json: ${inputPath}`);
    }

    return [inputPath];
  }

  if (!info.isDirectory()) {
    throw new Error(`Entrada nao e arquivo nem pasta: ${inputPath}`);
  }

  const results = [];
  const entries = await readdir(inputPath, { withFileTypes: true });

  for (const entry of entries) {
    const entryPath = path.join(inputPath, entry.name);

    if (entry.isDirectory()) {
      results.push(...await listQuestionJsonFiles(entryPath));
    } else if (entry.isFile() && entry.name.endsWith('.questions.json')) {
      results.push(entryPath);
    }
  }

  return results.sort((a, b) => a.localeCompare(b));
}

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function normalizeForHash(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value.replace(/\s+/g, ' ').trim().toLowerCase();
  return JSON.stringify(value);
}

function questionHash(sourceName, question) {
  return sha256(JSON.stringify({
    sourceName: normalizeForHash(sourceName),
    sourceQuestionId: normalizeForHash(question.source_question_id),
    banca: normalizeForHash(question.banca),
    ano: question.ano ?? null,
    pergunta: normalizeForHash(question.pergunta),
    opcoes: question.opcoes ?? [],
  }));
}

async function ensureSchema(client) {
  const schemaSql = await readFile(SCHEMA_SQL_PATH, 'utf8');
  await client.query(schemaSql);
}

function validateImportJson(data, jsonPath) {
  const errors = [];

  if (!data || typeof data !== 'object') {
    errors.push('JSON raiz deve ser um objeto.');
  }

  if (!data?.source || typeof data.source !== 'object') {
    errors.push('Campo source ausente.');
  }

  if (!Array.isArray(data?.questions)) {
    errors.push('Campo questions deve ser uma lista.');
  }

  for (const [index, question] of (data?.questions ?? []).entries()) {
    if (!question?.pergunta) errors.push(`questions[${index}].pergunta ausente.`);
    if (!Array.isArray(question?.opcoes)) errors.push(`questions[${index}].opcoes deve ser uma lista.`);
  }

  if (errors.length > 0) {
    throw new Error(`JSON invalido em ${jsonPath}:\n- ${errors.join('\n- ')}`);
  }
}

async function readImportFile(jsonPath) {
  const content = await readFile(jsonPath, 'utf8');
  const data = JSON.parse(content);
  validateImportJson(data, jsonPath);

  return {
    content,
    data,
    hash: sha256(content),
  };
}

async function importFile(client, jsonPath, parsed, options) {
  const { data, hash } = parsed;
  const source = data.source ?? {};
  const sourceName = source.name ?? 'unknown';
  const sourceType = source.type ?? null;
  const stats = data.stats ?? {};

  const existing = await client.query(
    'SELECT id FROM question_import_files WHERE json_file_hash = $1',
    [hash],
  );

  if (existing.rowCount > 0 && !options.force) {
    return {
      status: 'skipped',
      questionsSeen: data.questions.length,
      insertedOrUpdated: 0,
      reason: 'Arquivo ja importado pelo mesmo hash.',
    };
  }

  await client.query('BEGIN');

  try {
    const fileResult = await client.query(
      `INSERT INTO question_import_files (
        source_name,
        source_type,
        json_file_path,
        json_file_name,
        json_file_hash,
        source_pdf_path,
        source_pdf_file_name,
        question_range_start,
        question_range_end,
        extracted_at,
        question_count,
        warning_count,
        raw_stats
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      ON CONFLICT (json_file_hash)
      DO UPDATE SET
        imported_at = now(),
        question_count = EXCLUDED.question_count,
        warning_count = EXCLUDED.warning_count,
        raw_stats = EXCLUDED.raw_stats
      RETURNING id`,
      [
        sourceName,
        sourceType,
        path.resolve(jsonPath),
        path.basename(jsonPath),
        hash,
        source.file_path ?? null,
        source.file_name ?? null,
        source.question_range?.start ?? null,
        source.question_range?.end ?? null,
        data.extracted_at ? new Date(data.extracted_at) : null,
        data.questions.length,
        stats.warning_count ?? 0,
        stats,
      ],
    );

    const importFileId = fileResult.rows[0].id;
    let insertedOrUpdated = 0;

    for (const question of data.questions) {
      const dedupeHash = questionHash(sourceName, question);
      const questionResult = await client.query(
        `INSERT INTO questions (
          source_name,
          source_type,
          source_question_id,
          source_url,
          source_number,
          local_number,
          banca,
          orgao_cargo,
          orgao,
          cargo,
          concurso,
          area_especialidade,
          ano,
          materia_assunto,
          pergunta,
          tipo,
          opcoes,
          gabarito,
          parse_warnings,
          question_hash,
          first_import_file_id,
          last_import_file_id,
          raw_question
        )
        VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
          $11, $12, $13, $14, $15, $16, $17, $18, $19,
          $20, $21, $22, $23
        )
        ON CONFLICT (source_name, source_question_id)
        DO UPDATE SET
          source_type = EXCLUDED.source_type,
          source_url = EXCLUDED.source_url,
          source_number = EXCLUDED.source_number,
          local_number = EXCLUDED.local_number,
          banca = EXCLUDED.banca,
          orgao_cargo = EXCLUDED.orgao_cargo,
          orgao = EXCLUDED.orgao,
          cargo = EXCLUDED.cargo,
          concurso = EXCLUDED.concurso,
          area_especialidade = EXCLUDED.area_especialidade,
          ano = EXCLUDED.ano,
          materia_assunto = EXCLUDED.materia_assunto,
          pergunta = EXCLUDED.pergunta,
          tipo = EXCLUDED.tipo,
          opcoes = EXCLUDED.opcoes,
          gabarito = EXCLUDED.gabarito,
          parse_warnings = EXCLUDED.parse_warnings,
          question_hash = EXCLUDED.question_hash,
          last_import_file_id = EXCLUDED.last_import_file_id,
          raw_question = EXCLUDED.raw_question,
          updated_at = now()
        RETURNING id`,
        [
          sourceName,
          sourceType,
          question.source_question_id ?? null,
          question.source_url ?? null,
          question.source_number ?? null,
          question.local_number ?? null,
          question.banca ?? null,
          question.orgao_cargo ?? null,
          question.orgao ?? null,
          question.cargo ?? null,
          question.concurso ?? null,
          question.area_especialidade ?? null,
          question.ano ?? null,
          question.materia_assunto ?? null,
          question.pergunta,
          question.tipo ?? null,
          JSON.stringify(question.opcoes ?? []),
          question.gabarito ?? null,
          JSON.stringify(question.parse_warnings ?? []),
          dedupeHash,
          importFileId,
          importFileId,
          JSON.stringify(question),
        ],
      );

      await client.query(
        `INSERT INTO question_import_file_questions (
          import_file_id,
          question_id,
          local_number,
          source_number
        )
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (import_file_id, question_id)
        DO UPDATE SET
          local_number = EXCLUDED.local_number,
          source_number = EXCLUDED.source_number`,
        [
          importFileId,
          questionResult.rows[0].id,
          question.local_number ?? null,
          question.source_number ?? null,
        ],
      );

      insertedOrUpdated += 1;
    }

    await client.query('COMMIT');

    return {
      status: 'imported',
      questionsSeen: data.questions.length,
      insertedOrUpdated,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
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

  let jsonFiles = await listQuestionJsonFiles(args.input);

  if (args.limit !== null) {
    jsonFiles = jsonFiles.slice(0, args.limit);
  }

  if (jsonFiles.length === 0) {
    console.log(`Nenhum .questions.json encontrado em ${args.input}`);
    return;
  }

  const client = new pg.Client({ connectionString: args.databaseUrl });

  if (!args.dryRun) {
    await client.connect();
    await ensureSchema(client);
  }

  const summary = {
    filesFound: jsonFiles.length,
    filesImported: 0,
    filesSkipped: 0,
    questionsSeen: 0,
    questionsInsertedOrUpdated: 0,
    warnings: 0,
  };

  try {
    for (const jsonPath of jsonFiles) {
      const parsed = await readImportFile(jsonPath);
      summary.questionsSeen += parsed.data.questions.length;
      summary.warnings += parsed.data.stats?.warning_count ?? 0;

      if (args.dryRun) {
        console.log(`DRY ${path.relative(process.cwd(), jsonPath)} (${parsed.data.questions.length} questoes)`);
        continue;
      }

      const result = await importFile(client, jsonPath, parsed, args);

      if (result.status === 'skipped') {
        summary.filesSkipped += 1;
        console.log(`SKIP ${path.relative(process.cwd(), jsonPath)} (${result.reason})`);
      } else {
        summary.filesImported += 1;
        summary.questionsInsertedOrUpdated += result.insertedOrUpdated;
        console.log(`OK ${path.relative(process.cwd(), jsonPath)} (${result.insertedOrUpdated} questoes)`);
      }
    }
  } finally {
    if (!args.dryRun) {
      await client.end();
    }
  }

  console.log(JSON.stringify(summary, null, 2));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.stack ?? error.message);
    process.exit(1);
  });
}
