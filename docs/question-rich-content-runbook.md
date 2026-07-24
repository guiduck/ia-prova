# Question Rich Content Runbook

Este runbook corrige dois problemas da base atual:

- perguntas e alternativas precisam aceitar HTML/rich text, mantendo texto puro para hash, busca e RAG;
- imagens referenciadas nos `.questions.json` precisam virar bytes reais em `question_assets`.

## 1. Validar Com Amostra Pequena

Reprocesse poucos PDFs para confirmar que os novos JSONs trazem `pergunta_html`, `opcoes[].html`,
`assets.images`, sidecars `.image.json` e snapshots visuais `kind: "page_snapshot"` quando o extrator
detectar tabela/quadro/associacao visual. O extrator limita snapshots visuais a 4 por PDF por padrao,
com largura padrao de 900px, para evitar crescimento explosivo de disco.

```bash
cd tools/tecconcursos
npm run extract:pdf -- --input ../../data/questions --output ../../data/questions-json-rich-smoke --limit 2 --force --continue-on-error
```

Depois abra um dos arquivos `*.questions.json` gerados e confira:

- `questions[0].pergunta`
- `questions[0].pergunta_html`
- `questions[0].opcoes[0].text`
- `questions[0].opcoes[0].html`
- `questions[0].imagens`
- `assets.images`
- `assets.images[].kind`, procurando `page_snapshot` em questoes com tabela/quadro

## 2. Aplicar Migration

Na raiz do repo:

```bash
npx.cmd prisma migrate deploy
npx.cmd prisma generate
```

A migration adiciona `questions.statement_html`. O texto puro continua em `questions.statement`.

## 3. Reprocessar Todos Os PDFs

Este comando substitui os JSONs existentes em `data/questions-json` com a versao enriquecida. Por
padrao, ele tambem renderiza snapshot da pagina quando detectar tabela/quadro/colunas/associacoes
visuais.

```bash
cd tools/tecconcursos
npm run extract:questions:force
```

Para desligar snapshots visuais em uma rodada especifica:

```bash
cd tools/tecconcursos
npm run extract:pdf -- --input ../../data/questions --output ../../data/questions-json --force --continue-on-error --no-visual-snapshots
```

Para controlar a largura do PNG:

```bash
cd tools/tecconcursos
npm run extract:pdf -- --input ../../data/questions --output ../../data/questions-json --force --continue-on-error --visual-snapshot-width 1800
```

Para limitar ainda mais a quantidade de snapshots por PDF:

```bash
cd tools/tecconcursos
npm run extract:pdf -- --input ../../data/questions --output ../../data/questions-json --force --continue-on-error --visual-snapshot-width 700 --visual-snapshot-max-per-pdf 2
```

Se o processo falhar com `ENOSPC: no space left on device`, pare e libere espaco antes de retomar. O
comando abaixo retoma pulando JSONs completos:

```bash
cd tools/tecconcursos
npm run extract:questions
```

Se cair no meio, rode o mesmo comando novamente. Para uma retomada que pule JSONs completos, use:

```bash
cd tools/tecconcursos
npm run extract:questions
```

Observacao importante: o extrator atual gera HTML seguro a partir do texto extraido. Para preservar
negrito/sublinhado exatamente como no PDF, ainda precisamos evoluir a fonte de extracao para spans
visuais do PDF ou para HTML da pagina imprimivel original. O banco, schema e UI ja ficam preparados
para receber esse HTML real.

## 4. Atualizar Questoes Ja Importadas

Na raiz do repo, atualize as questoes existentes com `statement_html` e alternativas ricas. Este comando
usa o bulk import com `--force`, preservando a identidade por `source_name + source_question_id`.

```bash
npm.cmd run questions:rich-import
```

## 5. Hidratar Imagens No Banco

Depois dos JSONs estarem com `questions[].imagens` e sidecars `.image.json`, rode:

```bash
npm.cmd run questions:hydrate-assets
```

Esse worker le `data/questions-json`, abre os sidecars `.image.json`, grava os bytes em
`question_assets.data` e cria `question_asset_associations`. Depois disso, o admin deve conseguir
renderizar as imagens via `/api/question-assets/{assetId}`.

Para testar em amostra antes do lote completo:

```bash
npm.cmd run worker -- question_assets_hydrate --input data/questions-json --source-name TecConcursos --limit 20 --progress-every 1
```

## 6. Validar

```bash
npm.cmd run typecheck
npm.cmd run test
npm.cmd run build
```

Checks operacionais uteis no banco:

```bash
npx.cmd prisma studio
```

Conferir na UI:

- `/admin/questions` com filtro de uma materia conhecida;
- cards com `statement_html` renderizado;
- imagens aparecendo quando houver `assetAssociations`.

## Quando Reprocessar Do Zero

- Para imagens: se os `.image.json` ja existem, normalmente basta rodar `questions:hydrate-assets`.
- Para tabelas/quadros: o extrator atual usa detector conservador e salva snapshot da pagina como asset
  visual quando a estrutura parecer essencial. Isso e intencionalmente mais seguro do que tentar
  reconstruir toda tabela como HTML perfeito.
- Para rich text real de PDF: ainda sera necessario evoluir a fonte de extracao para spans visuais do
  PDF ou para HTML da pagina imprimivel original. A versao atual prepara o pipeline e evita perder o
  HTML quando ele for produzido.
