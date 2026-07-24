CREATE TABLE IF NOT EXISTS question_import_files (
  id BIGSERIAL PRIMARY KEY,
  source_name TEXT NOT NULL,
  source_type TEXT,
  json_file_path TEXT NOT NULL,
  json_file_name TEXT NOT NULL,
  json_file_hash TEXT NOT NULL,
  source_pdf_path TEXT,
  source_pdf_file_name TEXT,
  question_range_start INTEGER,
  question_range_end INTEGER,
  extracted_at TIMESTAMPTZ,
  imported_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  question_count INTEGER NOT NULL DEFAULT 0,
  warning_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'imported',
  raw_stats JSONB NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (json_file_hash)
);

CREATE TABLE IF NOT EXISTS questions (
  id BIGSERIAL PRIMARY KEY,
  source_name TEXT NOT NULL,
  source_type TEXT,
  source_question_id TEXT,
  source_url TEXT,
  source_number INTEGER,
  local_number INTEGER,
  banca TEXT,
  orgao_cargo TEXT,
  orgao TEXT,
  cargo TEXT,
  concurso TEXT,
  area_especialidade TEXT,
  ano INTEGER,
  materia_assunto TEXT,
  pergunta TEXT NOT NULL,
  tipo TEXT,
  opcoes JSONB NOT NULL DEFAULT '[]'::jsonb,
  gabarito TEXT,
  parse_warnings JSONB NOT NULL DEFAULT '[]'::jsonb,
  question_hash TEXT NOT NULL,
  first_import_file_id BIGINT REFERENCES question_import_files(id) ON DELETE SET NULL,
  last_import_file_id BIGINT REFERENCES question_import_files(id) ON DELETE SET NULL,
  raw_question JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (source_name, source_question_id),
  UNIQUE (question_hash)
);

CREATE TABLE IF NOT EXISTS question_import_file_questions (
  import_file_id BIGINT NOT NULL REFERENCES question_import_files(id) ON DELETE CASCADE,
  question_id BIGINT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  local_number INTEGER,
  source_number INTEGER,
  PRIMARY KEY (import_file_id, question_id)
);

CREATE INDEX IF NOT EXISTS questions_banca_idx ON questions (banca);
CREATE INDEX IF NOT EXISTS questions_orgao_idx ON questions (orgao);
CREATE INDEX IF NOT EXISTS questions_concurso_idx ON questions (concurso);
CREATE INDEX IF NOT EXISTS questions_ano_idx ON questions (ano);
CREATE INDEX IF NOT EXISTS questions_materia_assunto_idx ON questions (materia_assunto);
CREATE INDEX IF NOT EXISTS question_import_files_json_file_path_idx ON question_import_files (json_file_path);
