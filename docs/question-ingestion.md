# Question Ingestion

## Objetivo

Construir um pipeline para alimentar o IA Prova com um banco grande de questoes, mantendo origem, licenca, metadados, deduplicacao, qualidade e rastreabilidade.

## Contexto

O produto precisa de questoes por concurso, banca, materia, topico, ano, fonte, alternativas, gabarito e explicacao. O prototipo ja possui uma tela admin com importacao JSON, jobs de coleta e seed curado que simula o resultado de um scraper.

O dono do produto tambem documentou um fluxo manual de estudo em plataforma externa premium, com criacao de cadernos, remocao de questoes anuladas e impressao em lotes de 200 questoes. Esse fluxo foi autorizado pela plataforma para uso proprio de estudo, conforme email informado pelo dono do produto. A automacao deve manter essa autorizacao documentada e nao pode ser usada para redistribuicao ou comercializacao dos dados.

## Constraint De Uso

Nao implementar automacao para baixar em massa bases premium/proprietarias de terceiros sem permissao explicita, burlar limites, contornar termos de uso ou reutilizar conteudo sem licenca. Para producao, priorizar:

- provas oficiais publicas e editais publicados por bancas/orgaos
- bases licenciadas ou parcerias comerciais
- importacao de materiais em que o projeto tenha direito de uso
- questoes autorais/geradas por IA com revisao e identificacao clara
- dados pessoais de estudo exportados pelo proprio usuario apenas quando permitido pelos termos da plataforma de origem

## Fluxo Manual Registrado Como Referencia

Origem observada: area de estudo/cadernos de uma plataforma externa.

1. Acessar a pagina de pastas/cadernos.
2. Criar ou selecionar a pasta de destino `todos-download`.
3. Criar um novo caderno por materia, topico ou subtopico.
4. Respeitar limite operacional de ate 30000 questoes por caderno.
5. Quando uma materia exceder o limite, dividir por subtopicos, preferencialmente de forma automatica pela arvore de materias.
6. Remover questoes anuladas antes de gerar o caderno.
7. Nomear cadernos com materia/topico de origem.
8. Abrir o caderno gerado.
9. Usar a funcao de imprimir para gerar lotes, idealmente 200 questoes por arquivo.
10. Nomear arquivos com caderno e range de questoes, por exemplo `materia-topico_0001-0200.pdf`.
11. Manter manifesto com total de questoes, ranges baixados, quantidade baixada, progresso de grupos divididos, data, fonte, status e observacoes.

Esse fluxo serve para desenhar o importador, o manifesto e o programa Playwright autorizado para uso proprio.

## Automacao Playwright Autorizada

Ferramenta inicial: `tools/tecconcursos`.

Responsabilidades atuais:

- reutilizar sessao autenticada do usuario
- `npm run plan`: percorrer materias raiz, contar `Todo o conteudo de "..."` e preencher `config.local.json` apenas com cadernos baixaveis de ate 30000 questoes
- `npm run download`: criar cadernos da fila planejada, remover anuladas, exportar PDFs em lotes de ate 200 questoes e retomar pelo `manifest.json`
- nomear PDFs com range
- manter `manifest.json` com URL, total de questoes, arquivos gerados e `downloadedQuestionCount`
- validar cada range impresso pela contagem de links reais de questoes na pagina imprimivel e no PDF salvo, evitando registrar PDFs parciais como completos apenas porque o arquivo existe

Limites:

- a lista inicial de materias raiz deve estar em `rootNotebooks` ou, na primeira execucao, em `notebooks` com `subjectPath` de primeiro nivel
- se uma materia exceder 30000 questoes, o planejador desce para filhos, netos e bisnetos ate achar cadernos abaixo do limite
- a ferramenta nao deve redistribuir, vender ou publicar os PDFs/conteudo baixado
- o email de autorizacao deve ser preservado fora do repositorio, junto com os registros operacionais

Planejamento:

```bash
cd tools/tecconcursos
npm run plan -- --config config.local.json
```

O planejamento grava `data/tecconcursos/plan-progress.json` a cada item analisado. Se houver verificacao humana, basta resolver no navegador e rodar o comando novamente. Apagar esse arquivo faz o planejamento recomecar sem historico.

Download:

```bash
cd tools/tecconcursos
npm run download -- --config config.local.json
```

Opcionalmente, `--target-path "D:\QuestoesTec"` sobrescreve a pasta local dos PDFs e do `manifest.json` nessa execucao.

## Manifesto De Importacao

Todo lote importado deve ter um manifesto com:

- `source_name`
- `source_url`
- `source_type`: official_public, licensed_partner, user_export, authored, ai_generated
- `license_status`: permitted, pending_review, blocked
- `concurso`
- `banca`
- `materia`
- `topico`
- `subtopico`
- `file_name`
- `question_range_start`
- `question_range_end`
- `question_count`
- `downloaded_at`
- `import_status`
- `dedupe_status`
- `notes`

## Pipeline Desejado

1. Receber PDFs, HTMLs autorizados ou JSONs.
2. Extrair questoes, alternativas, gabaritos, comentarios e metadados.
3. Validar estrutura com schema.
4. Deduplicar por hash de enunciado, alternativas, banca, ano e fonte.
5. Classificar em concurso, materia, topico e dificuldade.
6. Marcar origem e status de licenca.
7. Enfileirar revisao humana quando confianca for baixa.
8. Persistir questoes aprovadas no banco.
9. Expor relatorio admin de importacao.

## Banco Local Inicial

Foi adicionado um Postgres local via Docker Compose para validar a persistencia dos JSONs extraidos antes da aplicacao final:

```bash
docker compose up -d postgres
```

O schema inicial fica em `tools/tecconcursos/db/init/001_question_import_schema.sql` e cria:

- `question_import_files`: arquivos `.questions.json` processados, hash do arquivo, origem, range, contagens e stats.
- `questions`: questoes importadas com metadados extraidos, alternativas em JSONB, gabarito, hash de deduplicacao e payload bruto.
- `question_import_file_questions`: relacao entre arquivo importado e questoes.

O importador local fica em `tools/tecconcursos/src/import-questions-to-db.mjs`:

```bash
cd tools/tecconcursos
npm run import:json -- --input <arquivo-ou-pasta>
```

Ele percorre pastas recursivamente em qualquer profundidade, buscando `*.questions.json`. A importacao e idempotente:

- arquivos com o mesmo `json_file_hash` sao pulados por padrao
- questoes existentes pelo par `source_name` + `source_question_id` sao atualizadas sem duplicar
- `--dry-run` valida e conta arquivos sem gravar
- `--limit <n>` processa apenas uma amostra
- `--force` reprocessa um arquivo mesmo se o hash ja existir

## Importador De Producao Em Andamento

A fundacao de producao em Next.js/Prisma ja possui um worker `question_import`, separado do importador
local legado de `tools/tecconcursos`. Ele le `.questions.json`, valida o shape com Zod, cria um
`question_import_job`, registra `question_import_files`, faz upsert idempotente de questoes, preserva
payload bruto, cria links arquivo-questao e decodifica sidecars `.image.json` para salvar imagens como
`BYTEA` em `question_assets`.

Comando de smoke usado na raiz do projeto:

```bash
npm run worker -- question_import --input data/extracted-image-sidecar-validation/administracao-de-recursos-materiais_00201-00400.questions.json --source-name TecConcursos --source-type user_export --license-status permitted --limit 1 --force
```

Regra operacional atual para escala:

- JSON importado com estrutura valida, licenca permitida e gabarito presente entra como `approved`.
- Duplicidade detectada por hash/source e imagem candidata sao registradas como contadores/metadados, mas nao exigem revisao manual por padrao.
- Questao vai para revisao ou bloqueio apenas quando houver problema real: licenca bloqueada/pendente, gabarito ausente, warning do parser, asset faltante/corrompido/hash divergente ou falha estrutural relevante.
- Assets sao servidos por `/api/question-assets/{assetId}` sem expor caminhos locais.

## Fundacao RAG Implementada

Em 2026-07-01, a spec `001-question-bank-rag-foundation` foi concluida para a fundacao operacional do
banco de questoes + RAG:

- `question_import_bulk` segue como caminho de carga massiva para milhoes de questoes, com checkpoint,
  SQL em lote, logs estruturados e facetas materializadas para o explorer admin.
- `question_embedding` gera embeddings apenas para questoes aprovadas, com receita de texto versionada,
  hash do texto base, modelo e dimensoes persistidos em `question_embeddings`.
- `corpus_snapshot_recompute` calcula assinatura de corpus por escopo/filtros/modelo/receita, permitindo
  invalidar cache quando contagem, hashes, timestamps ou versao de embedding mudam.
- A recuperacao RAG salva contexto em `rag_retrievals` e so reutiliza resultados quando query, escopo,
  filtros, caso de uso e assinatura de corpus continuam equivalentes.
- O RAG Lab admin permite buscar contexto, gerar explicacoes, gerar questoes draft `ai_generated` e
  auditar chamadas em `ai_generation_logs`.
- Feedback positivo/negativo para questoes geradas alimenta `generated_question_feedback` e a avaliacao
  de qualidade pode promover, bloquear ou aposentar a entrega futura da questao gerada.

Smokes de fechamento usados:

```bash
node --import tsx tools/smoke-rag-cache.ts
node --import tsx tools/smoke-ai-lab.ts
```

O smoke com provider real OpenAI depende de credenciais locais. Sem credenciais, a validacao usa provider
mockado e wrappers testaveis.

## Extrator Local Inicial

Foi criado o primeiro extrator local em `tools/tecconcursos/src/extract-pdf-questions.mjs`, executado por:

```bash
cd tools/tecconcursos
npm run extract:pdf -- --input <arquivo-ou-diretorio-pdf> [--output <arquivo-ou-diretorio-json>]
```

O incremento ainda nao grava em banco. Ele converte um PDF alvo em `.questions.json` ou percorre uma pasta recursivamente, preservando a estrutura relativa quando uma pasta de saida e informada. O objetivo e permitir conferencia humana do parser antes da persistencia.

O extrator tambem suporta a pasta revisada de PDFs com um comando operacional:

```bash
cd tools/tecconcursos
npm run extract:questions
```

Esse script le `data/questions`, grava JSONs em `data/questions-json`, gera `_summary.json` e salva imagens embutidas em pastas `.assets` ao lado dos JSONs. Para execucoes customizadas, `--input` pode ser repetido para processar varias pastas alvo em uma so rodada:

```bash
npm run extract:pdf -- --input ..\..\data\questions --input D:\QuestoesTec --output ..\..\data\questions-json
```

O comando `extract:questions` usa `--resume` e `--continue-on-error`: JSONs completos ja existentes sao pulados, `_progress.json` e atualizado a cada PDF e a execucao pode ser retomada rodando o mesmo comando. O parse de cada PDF roda em worker isolado; se a extracao de imagens derrubar o worker, o extrator tenta novamente sem imagens, salva as questoes e registra warning no JSON. `_history.json` guarda o historico auditavel por run e por PDF, incluindo status `ok`, `skipped`, `image_fallback` ou `error`, caminho do PDF/JSON, materia, contagens, mensagem e stack quando houver. `npm run extract:failed` le `_redownload-plan.json` e reprocessa PDFs com conversao zerada, contagem divergente ou fallback de imagem, ja incluindo `--force`; em comandos manuais no Git Bash/MINGW, prefira caminhos com `/` para evitar escape de `..\..`. Para usar apenas o historico antigo de `error`/`image_fallback`, use `--retry-errors`.

Quando PDFs zerados forem paginas bloqueadas (`403 - Nao autorizado`, `Let's confirm you are human` ou `Verificamos que seu acesso ao site esta fora dos padroes de um aluno habitual`), use `npm run repair:blocked` para gerar uma previa e `npm run repair:blocked -- --apply` para mover o PDF, o `.questions.json` e a pasta `.assets` correspondente para `data/questions-quarantine/blocked-pdfs/<timestamp>`. Isso preserva evidencia para auditoria e remove o arquivo da pasta `data/questions`, fazendo o `download` tratar o range como faltante. Em seguida rode `npm run check:downloads -- --config config.local.json`, `npm run download -- --config config.local.json` e, apos baixar, `npm run extract:questions`.

Quando o PDF existe, mas o JSON tem muito menos questoes do que o range do arquivo promete, use `npm run repair:problem` para gerar uma previa e `npm run repair:problem -- --apply` para mover PDFs zerados ou parciais severos para `data/questions-quarantine/problem-pdfs/<timestamp>`. O limiar padrao seleciona `count_mismatch` com pelo menos 50 questoes faltantes e `parsed/expected <= 0.9`, evitando rebaixar casos pequenos como 198/200. O downloader atual tambem valida novos PDFs por contagem de links de questao na pagina imprimivel e no PDF salvo; se o TecConcursos voltar a renderizar um range parcial, o range deve falhar/retry em vez de atualizar o manifesto como sucesso.

`image_fallback` deve ser tratado separadamente: ele indica que as questoes foram extraidas, mas `pdf-parse.getImage()` nao gerou um JSON completo para o worker de imagens. A partir da versao atual, o extrator grava `stats.image_fallback = true` e `stats.image_fallback_error` com `exit_code`, `signal` e trechos de stdout/stderr quando disponiveis.

Campos extraidos por questao:

- `banca`
- `orgao_cargo`
- `orgao`
- `cargo`
- `concurso`
- `area_especialidade`
- `ano`
- `materia_assunto`
- `pergunta`
- `tipo`: `multiple_choice`, `true_false` ou `unknown`
- `opcoes`
- `imagens`: lista de assets PNG associados a questao
- `gabarito`
- `source_url` e `source_question_id`
- `page_number`
- `local_number` e `source_number`
- `parse_warnings`

Arquivos de imagem gerados:

- `.png`: copia binaria para inspecao visual humana.
- `.image.json`: sidecar importavel com metadados, `sha256`, `byte_size`, `data_encoding: base64` e `data`.
- `.questions.json`: nao embute a string base64 para continuar leve; aponta para o sidecar em `data_file_path`.

Campos de asset no JSON:

- `assets.images`: indice completo das imagens extraidas do PDF
- `stats.image_count`: total de imagens extraidas apos filtro
- cada imagem traz `id`, `page_number`, `file_path`, `data_file_path`, `data_encoding`, `mime_type`, `byte_size`, `sha256`, `width`, `height`, `name` e `kind`

Associacao de imagens:

- Imagens sao associadas primeiro por pagina do PDF.
- Quando uma questao na pagina menciona pistas como `figura`, `imagem`, `esquema`, `grafico`, `quadro`, `tabela`, `mapa` ou `abaixo`, a imagem da pagina e anexada apenas a essa questao.
- Quando nao ha pista textual, a imagem e anexada como candidata a todas as questoes da pagina e cada uma recebe `parse_warnings` para revisao humana.
- Imagens pequenas, como QR codes da exportacao, sao ignoradas por padrao com `--image-threshold 150`; o limiar pode ser alterado, ou a extracao pode ser desligada com `--no-images`.

Limitacoes atuais:

- O parser e deterministico e calibrado para PDFs exportados do TecConcursos, usando URLs de questoes e a secao `Gabarito`.
- Cabecalhos longos quebrados em linhas sao reconstruidos ate o sufixo `/AAAA`.
- A numeracao real da questao vem da ordem do gabarito, cobrindo lotes com numeros pulados por remocao/anulacao.
- A linha de cabecalho preserva `orgao_cargo`, mas tambem separa os segmentos por `/`: primeiro como `cargo`, segundo como `orgao`, restante como `area_especialidade`, e `concurso` como o recorte do orgao em diante.
- Alternativas com letras `a)` a `e)` e questoes `Certo`/`Errado` sao suportadas.
- Comentarios, explicacoes e anulacoes ainda nao sao extraidos.
- Imagens ainda nao possuem coordenadas de layout no PDF; a associacao fina depende de pistas textuais e revisao quando a pagina tem mais de uma questao possivel.
- `parse_warnings` deve ser revisado antes de usar o JSON como fonte de importacao definitiva.

## Non-Goals

- Baixar automaticamente todo acervo de sites premium sem acordo de uso.
- Simular comportamento humano para evitar limites de uma plataforma.
- Remover marcas, fontes ou avisos de direitos autorais.
- Misturar questoes reais e geradas por IA sem indicar origem.

## Proximo Incremento Seguro

Criar uma spec para o primeiro importador autorizado:

- upload de PDF/JSON pelo admin
- manifesto obrigatorio
- parser inicial de questoes
- tela de revisao
- deduplicacao
- persistencia com metadados de origem e licenca

## TecConcursos Filter Harvest For Target Scopes

Added in spec 006 as an audit-first workflow. The command below writes bounded taxonomy snapshots for review before any target-scope migration or backfill:

```bash
cd tools/tecconcursos
npm run harvest:filters -- --dry-run --max-terms 1 --total-node-limit 3
```

Default local outputs are ignored by git: `data/tecconcursos/filter-harvest/` for snapshots and `logs/tecconcursos-filter-harvest/` for progress. The live browser mode reuses the persistent TecConcursos profile, asks the operator to confirm the session, pauses on human verification, and does not create cadernos or download PDFs. Snapshots include raw label, normalized label, path, parent path, count when visible, filter family, search term, source URL, UI key when available, timestamp, warnings, and diagnostics.