# Handoff

## Current Status

- `current_phase`: Spec 003 AI study orchestration MVP implemented through frontend-testable slice
- `current_focus`: Testar localmente o Study Lab e as rotas privadas de planos/cadernos/simulados depois de subir Docker/Postgres e aplicar a migration.
- `summary`: A spec 003 agora tem a fundacao de pratica e a primeira fatia de orquestracao de estudos: Prisma models/migration, schemas Zod, helpers de ordem didatica, services de geracao mockavel, `/admin/study-lab` e paginas privadas `/plans`, `/cadernos`, `/simulados`.

## Recent Decisions
- Em 2026-07-12, apos validacao bem-sucedida dos testes focados da fundacao de pratica, o dono do produto corrigiu o entendimento da spec 003: a experiencia principal nao deve ser uma sessao de questoes aleatorias por filtro, mas geracao de planos de estudo, cadernos e simulados com IA, considerando ordem didatica, materias acumulativas, concursos alvo e prompt livre do aluno. A spec, o plano e as tasks foram reescritos para `AI Study Orchestration MVP`; a implementacao ja feita permanece como fundacao de entrega/resposta/revisao/explicacao.





- Em 2026-07-11, foram criadas as tarefas `specs/003-student-question-practice-mvp/tasks.md` com 84 itens faseados para schema, contratos, dominio, servicos, UI, validacao, smokes e closeout do MVP de pratica.
- A modelagem vigente usa tentativas/respostas prÃƒÂ³prias para cadernos e simulados, sem uma camada generica de sessao de pratica.
- A modelagem vigente usa `StudyNotebookAttempt`/`StudyNotebookAnswer` para cadernos e `SimulationAttempt`/`SimulationAttemptAnswer` para simulados.
- Em 2026-07-11, foi criada a spec `003-student-question-practice-mvp`, cobrindo a primeira experiencia de pratica do aluno: rota privada, filtros por concurso/banca/materia/topico, entrega de questoes aprovadas, `UserQuestionState` para novidade, persistencia de respostas, feedback imediato, explicacoes existentes/RAG sob demanda, revisoes 7/30/90 a partir de erros e feedback positivo/negativo para questoes `ai_generated`.
- Em 2026-07-01, a spec `001-question-bank-rag-foundation` foi concluida ate T074. A arquitetura
  implementada separa receita de embedding em `src/domain`, providers OpenAI mockaveis em `src/lib/ai`,
  servicos RAG em `src/rag`, workers TypeScript para embeddings/snapshots/qualidade e rotas admin
  protegidas para busca RAG, explicacao, geracao de questao, AI logs e feedback de questoes geradas.
- O logger final preferido pelo projeto e funcional: importar `log(scope, input, options?)` ou
  `logError(scope, error, options?)` de `src/lib/logger`. Nao usar `createLogger` por chamada nem
  `console.*` direto fora do adapter/testes do logger.
- Em 2026-07-01, a spec 002 foi implementada: `src/lib/logger` substitui logs diretos; `src/routes`
  governa rotas publicas/privadas; o App Router usa `(public)` e `(private)`; `/` redireciona para
  `/landing`; `/login` e canonical; `/admin/login` redireciona por compatibilidade; `/pwa` e `/leads`
  sao publicas; `LeadInterest` persiste interesse de testes sem IP/user-agent bruto; componentes
  compartilhados foram movidos para pastas PascalCase; import jobs e questions ganharam `_components`
  locais.
- Em 2026-07-01, a revisao do codigo frontend foi convertida na spec
  `specs/002-frontend-architecture-governance/spec.md` antes de implementar a refatoracao. A decisao
  cobre logger por ambiente, rotas public/private, paginas publicas de landing/login/PWA/leads,
  manifest PWA, convencoes de componentes, utils, DDD/domain rules e preferencia por condicionais mais
  legiveis sem ternarios JSX/nested ifs desnecessarios.
- A spec 002 foi uma pausa arquitetural curta; depois dela, a spec 001 foi retomada e concluida.
- A constitution e as regras Cursor/Codex foram atualizadas para tornar essas preferencias regras de
  projeto: `AGENTS.md`, `.cursor/rules/project-sdd-rules.mdc` e `.specify/memory/constitution.md`.
- O prototipo Lovable deve ser usado como referencia navegavel, nao como codigo a ser copiado integralmente.
- A futura aplicacao escalavel deve ser em Next.js full-stack com TypeScript.
- A stack oficial passa a ser Next.js, PostgreSQL, Prisma, `pgvector`, workers TypeScript, provedores externos de IA e validacao Zod.
- Supabase/Deno Edge Functions permanecem apenas como referencia do prototipo; nao sao requisito de producao.
- A arquitetura de IA inicial sera RAG com embeddings, nao fine-tuning: assuntos podem ter de 500 a 30000 questoes indexadas, mas cada chamada de IA deve receber um subconjunto relevante e validado.
- A estrategia inicial de modelos sera: modelo forte para planos/rotas/questoes, modelo mais barato para classificacao/tags/explicacoes simples e modelo dedicado para embeddings.
- IA deve retornar dados estruturados validados pela aplicacao antes de persistencia.
- Questoes e explicacoes ja salvas devem ser reaproveitadas antes de gerar novas, com controle de quais questoes cada aluno ja viu ou respondeu.
- Imagens extraidas dos PDFs devem usar base64 apenas como formato temporario dos sidecars `.image.json`; na aplicacao, o importador deve decodificar e persistir binario no PostgreSQL, inicialmente como `BYTEA`, servindo por rota/API backend.
- O limite inicial para asset de imagem no PostgreSQL deve ser amplo, `50 MB` por imagem; exceder isso provavelmente indica erro de extracao/importacao e deve bloquear ou exigir revisao.
- Recuperacoes RAG podem ser cacheadas/reutilizadas por query/scope/filtros similares, mas somente quando a assinatura do corpus relevante continuar igual. A assinatura deve considerar mais que contagem bruta, incluindo hashes/timestamps relevantes e versoes de embedding/texto.
- Questoes geradas por IA devem ser salvas separadamente de questoes importadas/reais, com origem `ai_generated`, contexto/prompt/modelo rastreaveis e regras de reutilizacao para que possam aparecer como ineditas para outros usuarios.
- A curadoria inicial de questoes geradas por IA deve vir de feedback dos alunos na tela de resposta, com voto simples positivo/negativo. Questoes bem avaliadas podem ganhar distribuicao maior, mas continuam `ai_generated`; questoes com avaliacao insuficiente apos votos/exposicoes configurados devem sair da entrega futura ou ser aposentadas/excluidas.
- O provider inicial de IA assumido e OpenAI, com modelo forte para planejamento/recalculo/explicacoes/geracao de questoes, modelo mais barato para classificacao/tags/normalizacao/triagem e modelo dedicado para embeddings.
- O laboratorio/admin deve ficar atras de auth e permissao admin; login admin fixo e aceitavel apenas como bootstrap temporario ate auth completa.
- O menu logado deve conter apenas areas operacionais; links de design tokens/documentacao visual podem ficar na landing/docs, nao na area autenticada do aluno.
- Revisoes de erros em 7, 30 e 90 dias sao parte central do produto.
- Creditos e pagamentos precisam ser modelados como historico auditavel.
- Ingestao de questoes deve preservar origem/licenca e nao depender de extracao em massa de plataformas premium sem permissao explicita.

## Latest Validation

- Em 2026-07-01, `/speckit-implement` da spec 001 passou por:
  - `npm.cmd run test` passou com 50 testes.
  - `npm.cmd run typecheck` passou.
  - `npm.cmd run build` passou, incluindo rotas `/admin/rag`, `/admin/generated-quality`,
    `/api/admin/rag/search`, `/api/admin/rag/explain`, `/api/admin/rag/generate-question`,
    `/api/admin/ai-logs` e `/api/questions/[questionId]/feedback`.
  - `npx.cmd prisma validate` passou.
  - `node --import tsx tools/smoke-rag-cache.ts` passou com cache reutilizado na segunda chamada e
    invalidado apos mudanca de assinatura.
  - `node --import tsx tools/smoke-ai-lab.ts` passou com provider mockado, salvando explicacao,
    questao gerada, feedback positivo/negativo e avaliacao de qualidade.
  - Smoke de acesso admin em dev server temporario confirmou `/admin/rag` sem cookie redirecionando
    para `/login` e `/api/admin/rag/search` sem credencial retornando `401`.
  - Audit `rg "console\\." src` mostra apenas o adapter/teste do logger.
  - Audit `rg "createLogger|ScopedLogger" src tests specs docs` nao retornou usos.
  - Smoke com provider OpenAI real nao foi executado porque depende de credenciais locais; wrappers e
    rotas foram validados com mocks.
- Em 2026-07-01, `/speckit-implement` da spec 002 passou por:
  - `npx.cmd prisma validate` passou.
  - `npx.cmd prisma generate` passou depois de parar um `next dev` que travava o engine Prisma no Windows.
  - `npx.cmd prisma migrate deploy` aplicou `20260701160000_lead_interests` com sucesso no Postgres local.
  - `npm.cmd run test` passou com 37 testes.
  - `npm.cmd run typecheck` passou apos limpar `.next` stale de rotas antigas.
  - `npm.cmd run build` passou, gerando rotas `/landing`, `/login`, `/pwa`, `/leads`, `/admin/*` e manifest.
  - Audit `rg "console\\." src` mostra apenas `src/lib/logger` e teste do logger.
  - Smokes HTTP em dev server: `/` retornou `307 -> /landing`; `/landing`, `/login`, `/pwa`, `/leads`
    retornaram `200`; `/admin` sem cookie retornou `307 -> /login`; `/admin/login` retornou
    `307 -> /login`; `/api/admin/health` sem token retornou `401`; `/admin` autenticado retornou `200`
    no log do dev server, mas levou ~85s por depender de render/DB local.
  - Smoke da server action de leads criou um registro com email de teste, confirmou `count=1` e removeu
    o registro em seguida.
- Em 2026-07-01, `/speckit-tasks` foi aplicado para a spec 002. As tarefas foram criadas em
  `specs/002-frontend-architecture-governance/tasks.md`, cobrindo logger, rotas public/private,
  paginas publicas, PWA manifest, lead capture, componentes, utils, validacao e closeout.
- Em 2026-07-01, `/speckit-plan` foi aplicado para a spec 002. O plano tecnico foi criado em
  `specs/002-frontend-architecture-governance/plan.md`, definindo logger, route registry, route groups,
  paginas publicas, PWA manifest, lead capture persistido, refatoracao de componentes/pages,
  validacao e closeout para voltar a spec 001.
- Em 2026-07-01, foi criada apenas a spec de governanca/refatoracao frontend e atualizados artefatos de
  processo. Nenhuma alteracao funcional de front foi aplicada nesta etapa.
- Implementacao continuada em 2026-06-24: T035-T038 concluidas. Foi criado shell admin protegido com sidebar, overview de metricas, pagina de import jobs com acao de retomar, fila de revisao com alternativas/resposta/imagens e explorer de questoes com filtros por concurso, banca, materia/topico, status e origem.
- Ajuste de auth bootstrap em 2026-06-24: foi criada `/admin/login` usando `ADMIN_BOOTSTRAP_EMAIL` + `ADMIN_BOOTSTRAP_TOKEN`, com cookie `ia_prova_admin` `httpOnly` e logout no shell admin. Redirecionamentos de pagina passaram a ser centralizados em `middleware.ts`: admin autenticado em `/admin/login` vai para `/admin`; rotas admin sem cookie admin vao para login; paginas nao-admin exigem cookie de usuario ou admin enquanto a auth real nao existe.
- Ajuste de operacao admin em 2026-06-24: `/admin/import-jobs` ganhou formulario para iniciar import a partir de pasta/arquivo `.questions.json`, com default `data/questions-json`, fonte fixa TecConcursos e opcao de limite/force. A tabela deixou de exibir fonte e passou a mostrar entrada, data, progresso e erros truncados. `/admin/questions` passou a priorizar filtros/facets por materia, cargo, ano e concurso, exibindo metadados estruturados por questao em vez de foco na origem.
- Correcao de import em 2026-06-24: o importador agora remove caracteres NUL (`\u0000`) de strings e JSON antes de persistir no Postgres, evitando `invalid byte sequence for encoding "UTF8": 0x00`. Server actions de import/resume mantem a UI aberta e deixam o job registrar `failed`/`lastError` em vez de derrubar a pagina com 500. Validacao real: `npm.cmd run worker -- question_import --input data/questions-json --source-name TecConcursos --source-type user_export --license-status permitted --limit 1 --force` concluiu `completed`, atualizando 200 questoes.
- Correcao adicional de import em 2026-06-25: o schema de `.questions.json` passou a aceitar `pergunta` e texto de alternativa vazios, deixando `decideImportAvailability` marcar a questao para revisao em vez de falhar o arquivo inteiro. Validacao real atravessou o ponto que quebrava na UI: `npm.cmd run worker -- question_import --input data/questions-json --source-name TecConcursos --source-type user_export --license-status permitted --limit 40` concluiu `completed`, `processedFiles=40`, `insertedCount=200`, `imageCount=6`.
- Ajuste de arquitetura do import em 2026-06-25: imports disparados pela UI nao rodam mais dentro da propria requisicao HTTP. `/admin/import-jobs` cria um unico job para o caminho raiz informado e dispara o worker em background, processando recursivamente todos os `.questions.json` encontrados e atualizando progresso no banco; `Retomar` tambem dispara o worker. A UI fica responsiva e o acompanhamento e feito pelo historico/progresso do job.
- Correcao Windows do disparo de import em 2026-06-25: o worker de UI deixou de spawnar `npm.cmd` e passou a chamar o Node atual diretamente com `node_modules/tsx/dist/cli.mjs src/workers/runner.ts question_import --job-id <id>`, evitando `spawn EINVAL`. Logs de import agora ficam em `logs/question-import-<jobId>.log`, fora do cache `.next`.
- Validacao apos a correcao Windows/background import em 2026-06-25: `npm.cmd run typecheck` passou, `npm.cmd run test` passou com 26 testes, e `npm.cmd run build` passou apos limpeza do cache `.next` local.
- Correcao de feedback/validacao do import em 2026-06-25: job real disparado pela UI processou `111/17391` arquivos e falhou porque um arquivo tinha `ano: null`; o schema agora aceita metadados numericos opcionais nulos e transforma para ausente. A pagina `/admin/import-jobs` passou a auto-atualizar enquanto houver job `pending/running`, removeu a mensagem antiga de lote manual e o starter marca o job como `failed` se o processo filho morrer antes de assumir o job. Validacao: `npm.cmd run typecheck`, `npm.cmd run test` (27 testes) e `npm.cmd run build` passaram.
- Mudanca de estrategia de escala em 2026-06-26: o importador Prisma por questao foi mantido como sandbox/validacao pequena, mas deixou de ser a estrategia padrao da UI. Foi adicionado worker `question_import_bulk`, disparado por padrao em `/admin/import-jobs`, que salva questoes/metadados em SQL bruto por lotes (`INSERT ... VALUES ... ON CONFLICT`) e usa o Prisma apenas como conexao. Imagens e embeddings ficam explicitamente para jobs separados, para nao bloquear a carga dos ~3M de questoes.
- Ajuste Next.js em 2026-06-26: paginas admin que consultam banco (`/admin`, `/admin/import-jobs`, `/admin/questions`, `/admin/review`) foram marcadas como `force-dynamic`, evitando tentativa de prerender no build quando o Postgres local estiver desligado.
- Validacao da mudanca bulk em 2026-06-26: `npm.cmd run typecheck`, `npm.cmd run test` (27 testes) e `npm.cmd run build` passaram. Smoke real no Postgres tambem passou com `npm.cmd run worker -- question_import_bulk -- --input data/extracted-image-sidecar-validation/administracao-de-recursos-materiais_00201-00400.questions.json --force`, concluindo `completed`, `totalFiles=1`, `processedFiles=1`, `updatedCount=198`, `imageCount=1`.
- Ajuste posterior do bulk import em 2026-06-26: `.questions.json` com `gabarito: null` agora e aceito e direciona a questao para revisao em vez de falhar o arquivo inteiro; `--limit` passou a limitar arquivos no worker `question_import_bulk`. Smoke real: `npm.cmd run worker -- question_import_bulk -- --input data/questions-json --limit 20 --force` concluiu `completed`, `totalFiles=20`, `processedFiles=20`, `updatedCount=2196`, `reviewCount=9`, `imageCount=40`. Validacao final: `npm.cmd run typecheck`, `npm.cmd run test` (28 testes) e `npm.cmd run build` passaram.
- Observabilidade do bulk import em 2026-06-27: o worker `question_import_bulk` agora emite logs JSON Lines para `started`, `files_discovered`, `progress`, `completed` e `failed`, incluindo percentual, ETA, arquivos/segundo, questoes/segundo, contadores e arquivo atual. A flag `--progress-every <n>` controla a frequencia. Smoke real: `npm.cmd run worker -- question_import_bulk -- --input data/questions-json --limit 20 --progress-every 5 --force` mostrou progresso em 25/50/75/100% e concluiu `completed`, `updatedCount=2196`, `reviewCount=9`, `imageCount=40`.
- Smoke de escala em 2026-06-27: `npm run worker -- question_import_bulk -- --input data/questions-json --limit 1000 --progress-every 25 --force` concluiu `completed`, `totalFiles=1000`, `processedFiles=1000`, `updatedCount=167387`, `reviewCount=949`, `imageCount=2525`, sem `lastError`, em cerca de 191s. Foi adicionada a flag `--offset <n>` para testar blocos consecutivos sem reprocessar os primeiros arquivos; smoke `--offset 1000 --limit 5 --progress-every 1 --force` concluiu `completed` no bloco seguinte. Contagem apos testes parciais: 295497 questoes, 293043 approved, 2454 needs_review, 1703 import files.
- Correcao do import completo em 2026-06-27: a primeira tentativa full apos reset falhou em `5300/17391` com Postgres `21000` (`ON CONFLICT DO UPDATE command cannot affect row a second time`), causado por `source_question_id` duplicado dentro do mesmo batch SQL. O bulk importer agora deduplica linhas por `sourceQuestionId` antes do `INSERT ... ON CONFLICT` e tambem deduplica links `importFileId/questionId` antes do insert de associacao. Smoke no ponto da falha: `npm.cmd run worker -- question_import_bulk -- --input data/questions-json --offset 5300 --limit 100 --progress-every 25 --force` concluiu `completed`, `insertedCount=800`, `updatedCount=18604`, `reviewCount=114`, `imageCount=220`. `npm.cmd run typecheck`, `npm.cmd run test` e `npm.cmd run build` passaram.
- Retomada do bulk import em 2026-06-27: apos queda/conexao interrompida do worker, o Postgres ficou healthy e o job `363779fd-60b7-4fc9-836e-edd912b46035` permaneceu `running`, parado em `6800/17391` por mais de 20 minutos. O `question_import_bulk` agora usa `progress_cursor.nextFileIndex` como checkpoint real quando rodado com o mesmo `--job-id` sem `--offset`/`--limit`, reaproveitando contadores ja persistidos e continuando do proximo arquivo em vez de reiniciar ou depender da memoria do processo. Para retomar um full import parado, confirme que `updated_at` nao esta avancando e rode `npm run worker -- question_import_bulk -- --job-id <job-id> --progress-every 100 2>&1 | tee -a logs/full-bulk-import.log`.
- Resiliencia do bulk import em 2026-06-27: durante o import completo, Docker/Postgres ficou indisponivel mais de uma vez (`P1017 Server has closed the connection`, `P1001 Can't reach database server`). O job limpo preservou checkpoint ate `11500/17391`. O worker agora aplica retry com backoff em operacoes de banco por arquivo, atualizacao de progresso, conclusao e marcacao de falha; erros transitorios de conexao devem gerar logs `bulk_import_db_retry` e continuar automaticamente quando o Postgres voltar, sem exigir relancar o comando na primeira queda curta.
- Ajuste adicional de retry em 2026-06-27: nova queda ocorreu com Postgres em `recovery mode` logo apos um retry (`FATAL: the database system is in recovery mode`). Esse estado tambem passou a ser tratado como transitorio, junto com mensagens de startup/terminating connection. Checkpoint preservado no job `987f620c-965b-492d-9a70-037bf65133f3`: `13800/17391`.
- Bulk import completo validado em 2026-06-30: o job `987f620c-965b-492d-9a70-037bf65133f3` terminou `completed`, com `17391/17391` arquivos, `3302122` inseridas, `6380` atualizadas, `30072` em revisao, `93238` referencias de imagem e `3345185` questoes totais no banco. Status agregado: `3314772 approved`, `30413 needs_review`, `0 blocked`. A contagem de assets persistidos continua `0` porque imagens ficaram para job separado.
- Otimizacao do explorer `/admin/questions` em 2026-06-30: a pagina deixou de fazer `count` e quatro `groupBy` diretamente em `questions` a cada carregamento. Foi criada a tabela `question_filter_facets`, a rota admin `GET /api/admin/question-filters?kind=<materia|cargo|ano|concurso|status>&q=<texto>&page=<n>&pageSize=<n>` e o worker `npm.cmd run worker -- question_filter_facets`. As facetas atuais foram materializadas em 16,7s: 12810 materias, 46753 cargos, 38 anos, 57367 concursos e 2 status. A pagina agora so consulta a lista de questoes quando ha filtro aplicado e usa paginacao explicita para facetas e resultados, com total, pagina atual, tamanho de pagina e ordenacao por maior contagem.
- Indices de filtro aplicados em 2026-06-30: `pg_trgm` e indices GIN em `questions.cargo`, `questions.concurso` e `questions.materia_assunto`, alem de indices em `ano` e `updated_at`. Smoke direto no Postgres confirmou `cargo ILIKE '%sedes%'` usando `questions_cargo_trgm_idx` com `Execution Time: 4.140 ms` e retornando 375 questoes. Smokes HTTP em Next dev com cookie admin: `/admin/questions` retornou `200` em ~1,37s quente, `/admin/questions?cargo=sedes` retornou `200` em ~2,62s quente e `/api/admin/question-filters?kind=cargo&q=sedes&limit=5` retornou `200`.
- Padrao de performance registrado em 2026-06-30: listagens grandes devem usar paginacao explicita e APIs paginadas; limites silenciosos ficam apenas como protecao interna. Telas admin nao devem fazer varreduras amplas ou agregacoes sobre tabelas milionarias no render inicial; usar indices, tabelas auxiliares/materializadas e jobs de refresh.
- Validacao de paginacao do explorer em 2026-06-30: `GET /api/admin/question-filters?kind=materia&page=1&pageSize=20` retornou `total=12810`, `totalPages=641`; `page=2` retornou a pagina seguinte; `q=portugues&page=1&pageSize=20` retornou `total=78`, `totalPages=4`. `/admin/questions` retornou `200` em ~1,84s e `/admin/questions?cargo=sedes&questionsPage=2&questionsPageSize=30&materiaPage=2` retornou `200` em ~3,48s no dev server.
- UI admin validada em dev server temporario `127.0.0.1:3001` com cookie `ia_prova_admin=dev-admin`: `/admin`, `/admin/import-jobs`, `/admin/review` e `/admin/questions?status=approved&origin=imported` retornaram `200`. Depois do middleware de auth, rotas protegidas sem cookie redirecionam para `/admin/login`.
- Smoke de revisao validado em 2026-06-24: uma questao aprovada foi bloqueada via `POST /api/admin/question-review/{questionId}` e aprovada de volta; checagem direta no Postgres confirmou `availability_status = approved` ao final.
- Validacao da fatia T035-T038/T060-T062: `npm.cmd run typecheck`, `npm.cmd run test` (23 testes), `npm.cmd run build`, import com sidecar de imagem, serving de asset e smoke de review passaram. O dev server temporario da porta 3001 foi encerrado apos os testes.
- `Get-Content`/`rg --files` usados para estudar docs atuais e o prototipo.
- Foram revisadas rotas do prototipo: landing, login, signup, dashboard, planos, cadernos, simulados, revisao, anki, creditos, perfil, estatisticas e admin.
- Foram revisadas libs e edge functions: auth mockada, queries Supabase, study plans, generate-study-plan, generate-trail, generate-questions, generate-study-schedule, explain-question, estimate-cut-scores e seed-real-questions.
- Foram revisadas migrations do prototipo para mapear entidades principais.
- Foi criada e evoluida a ferramenta `tools/tecconcursos` para automacao Playwright autorizada de cadernos/PDFs, com retomada por manifesto, skip de PDFs ja baixados, descoberta automatica de materias e divisao automatica por subtopicos quando um filtro excede 30000 questoes.
- O manifesto da ferramenta agora registra `downloadedQuestionCount` por caderno e progresso agregado de grupos divididos (`groupTotalQuestionCount`, `groupDownloadedQuestionCount`, `groupRemainingQuestionEstimate`, `splitCompleted`).
- A ferramenta tambem passou a fazer escrita resiliente de JSON no Windows, manter `.bak` do ultimo estado valido e reconstruir manifesto basico a partir dos PDFs existentes quando `manifest.json` estiver vazio/corrompido.
- A descoberta de subtopicos foi reforcada: quando a primeira leitura visual retorna vazia, o bot reabre a tela de filtro, expande apenas o caminho da materia e usa fallback textual pela linha `Todo o conteudo de ...`. O clique de filtro agora mira explicitamente `Todo o conteudo de "..."` e seu ancestral clicavel. Subtopicos passam a ser salvos em subpastas hierarquicas por `subjectPath`, e a fila e reordenada no inicio para processar pai, filhos e netos em sequencia. A validacao de filtro aceita `Materia:` e `Assunto:` para cobrir subtopicos. A descoberta tambem descarta materias principais que aparecam indevidamente como filhas de outra materia e ignora grupos de busca como `Assuntos contendo "..."`. Itens com filtro valido e 0 questoes passam a ser marcados como completos sem tentar gerar caderno. Se o navegador/contexto fechar, a execucao para imediatamente em vez de registrar falhas em cascata.
- O fluxo de impressao agora usa o tamanho real do range atual, evitando erro em cadernos pequenos quando o total de questoes e menor que `batchSize`.
- O `download` ganhou retry por range de PDF e fallback visual para clicar na aba `Imprimir`, porque snapshots reais mostraram a tela principal carregada mas timeouts intermitentes no seletor textual do Playwright.
- A reconciliacao do manifesto agora valida PDFs existentes no disco, registra `fileSize`, `lastDownloadedRange`, `nextMissingRange`, `remainingRangeCount` e `remainingQuestionCount`, permitindo confirmar exatamente de qual questao cada topico sera retomado.
- O `download` tambem hidrata `questionCount` a partir do `plan-report.json` quando o config nao traz a contagem, mas preserva `total`/`count` lido em runtime do caderno como fonte prioritaria apos a criacao.
- Snapshots de timeout mostraram que o Chromium headless usado para PDF estava caindo em verificacao de seguranca. A impressao agora usa uma aba nova do contexto visivel/autenticado e salva via `page.pdf` com fallback CDP `Page.printToPDF`.
- A pagina `/imprimir` dispara `window.print()` automaticamente no navegador visivel. O script agora instala um suppressor de `window.print` antes de abrir a pagina de impressao para evitar travamento no dialogo nativo do Chrome.
- A deteccao de verificacao humana foi estreitada para frases especificas da tela de seguranca; antes, o termo `verificabilidade` em questoes de Contabilidade podia ativar falso positivo e travar ranges normais.
- O fluxo de criacao de cadernos agora checa reCAPTCHA/seguranca tambem durante a busca na arvore de materias e pausa imediatamente, evitando cascatas de falhas `Nao encontrei o item visivel da arvore` quando o site bloqueia `/questoes/filtrar`.
- A espera por verificacao humana agora tem timeout de 3 minutos: se o operador nao apertar Enter, a pagina e recarregada automaticamente e o mesmo ponto do download e reavaliado.
- A deteccao de seguranca agora ignora explicitamente paginas normais de caderno/impressao e evita tratar scripts/widgets ocultos de reCAPTCHA como bloqueio real; abas antigas de `/imprimir` sao fechadas antes de imprimir o proximo range.
- A deteccao de paginas imprimiveis foi separada da deteccao de seguranca: se `/imprimir` ja exibe cabecalho TecConcursos, ordenacao/questoes e URLs de questoes, o fluxo salva o PDF em vez de pausar como verificacao humana.
- Foi adicionado `npm run check:downloads`, que nao abre navegador: ele compara config, manifesto, ranges esperados e PDFs no disco, gerando `download-check-report.json` e apontando PDFs faltantes/pequenos.
- Debug de `plan-no-children` mostrou dois casos: assunto folha grande sem subfilhos (`LÃƒÆ’Ã‚Â­ngua Portuguesa - InterpretaÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o de Textos`) e clique no ÃƒÆ’Ã‚Â­cone em vez do label (`NutriÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o - Gastronomia`). A seleÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o da ÃƒÆ’Ã‚Âºltima parte do caminho agora clica no label, valida que o filtro ativo contÃƒÆ’Ã‚Â©m o tÃƒÆ’Ã‚Â³pico esperado e registra folhas grandes sem filhos como `allowOversized`/`splitWarning: no_children` em vez de escondÃƒÆ’Ã‚Âª-las fora do plano.
- Ajuste posterior nos mesmos snapshots: em itens folha da arvore, o clique final agora mira primeiro o icone/seta verde no inicio da linha e so usa o texto como fallback; tambem foi removido o clique cego em `Todo o conteudo de ...` apos uma selecao final. Isso evita desfazer ou trocar o filtro em casos como `Nutricao - Gastronomia`, onde a linha estava visivel mas `Filtros ativos` ficava em 0.
- Decisao operacional para assuntos folha acima do limite, como `Lingua Portuguesa - Interpretacao de Textos`: aceitar uma amostra aleatoria de 30000 questoes. O `plan` grava `planQuestionCount` com o total real, mas usa `questionCount`/`limitToQuestionCount` em 30000; o `download` abre `Editar quantidades` antes de gerar o caderno.
- Correcao posterior: `forceSampleSubjectPaths` permite registrar a amostra de 30000 mesmo quando a validacao textual do filtro marca o item como nao confiavel, desde que a contagem lida nao seja a contagem global suspeita. Isso corrige `Lingua Portuguesa - Interpretacao de Textos`, que antes continuava em `Filtro nao confiavel`.
- Snapshots posteriores mostraram que `Nutricao, Gastronomia e Engenharia de Alimentos > Gastronomia` aparece como `Assunto: Gastronomia` sem filhos proprios; os itens visiveis ao redor sao filhos do pai `Nutricao, Gastronomia e Engenharia de Alimentos`. Por isso a regra `forceSplitSubjectPaths` foi removida e o item deve voltar como caderno direto de aproximadamente 704 questoes no proximo `plan`.
- Tambem foi adicionada normalizacao de corrupcao textual `ÃƒÂ¯Ã‚Â¿Ã‚Â½0tica -> Etica/ÃƒÆ’Ã¢â‚¬Â°tica` e removidos os registros ruins de `plan-progress.json`/`plan-report.json`, para que `Etica no Servico Publico` e `Legislacao e Etica Profissional` voltem pelos nomes corretos do config.
- Novo ajuste no clique da arvore: `clickTreeText` agora usa um seletor dedicado para `.arvore-item-*`/`jstree`, restrito ao painel da arvore, evitando clicar em filtros ativos ou cabecalhos de questoes com o mesmo texto. A validacao do filtro tambem aceita `Assunto:<nome>` sem espaco apos dois-pontos.
- A ferramenta `tools/tecconcursos` foi simplificada para dois comandos principais: `npm run plan -- --config config.local.json` monta a fila de cadernos baixaveis abaixo de 30000 questoes; `npm run download -- --config config.local.json` cria cadernos e baixa PDFs em lotes de ate 200 questoes.
- O modo `download` agora aceita `--target-path "<pasta>"` para escolher a pasta local dos PDFs e do `manifest.json` sem editar o config.
- O planejador preserva `rootNotebooks` como lista de materias raiz e reescreve `notebooks` com os alvos baixaveis. Se uma materia passa de 30000 questoes, ele desce para filhos, netos e bisnetos ate achar niveis abaixo do limite.
- Correcoes no planejador apos logs reais: a busca por nome agora ignora inputs `radio`/checkbox/range/hidden e mira o campo `Nome:` da pesquisa; a deteccao de filhos prefere o pai exato antes de aceitar correspondencias parciais, evitando confundir filhos como `Conceitos ... Arquivologia` com a materia pai; se o site pedir verificacao humana, a execucao para em vez de gerar falhas em cascata.
- Nova correcao no planejador: a coleta de filhos agora usa primeiro as linhas visiveis da arvore e a indentacao real na tela para encontrar filhos diretos abaixo do pai. Isso cobre materias como Biblioteconomia, Biologia e Atualidades, onde os filhos aparecem no snapshot mas a estrutura DOM nao vinha como `li > ul > li`. Registros antigos de progresso com `action: split` e `children: []` nao sao mais tratados como concluÃƒÆ’Ã‚Â­dos, para que esses casos sejam reprocessados.
- Quando uma materia passa de 30000 questoes e o planejador ainda nao encontra filhos, ele grava debug em `data/tecconcursos/_debug/`: screenshot, texto da pagina e um `.rows.json` com elementos visiveis, texto e coordenadas. Esse arquivo serve para revisar exatamente como a arvore apareceu no navegador.
- Correcao adicional apos snapshot real: a deteccao visual agora ignora linhas fora da coluna da arvore antes de decidir que acabaram os filhos; no debug de Administracao Geral e Publica isso fazia o loop parar antes de `Introducao a Administracao`. Contagens globais suspeitas acima de 1.000.000, como `3919534`, agora sao tratadas como filtro nao aplicado e nunca geram split/download.
- Correcao de retomada do `plan`: quando a verificacao humana acontece dentro de um filho, o erro nao sobrescreve mais o registro `split` do pai. O `pausedOn` fica no filho exato onde parou, e a proxima execucao reaproveita os itens ja planejados. Se o filtro nao for confiavel mas houver filhos visiveis, o planejador pode dividir pelos filhos sem registrar a contagem global suspeita como numero real.
- Ajuste de regra do planejador: filhos visiveis agora so sao coletados quando a contagem confiavel do item passa de 30000. Subtopicos pequenos, mesmo que tenham filhos na arvore, devem virar caderno direto pelo `Todo o conteudo de ...`. O clique em `Todo o conteudo de ...` tambem ganhou fallback visual por posicao abaixo do item selecionado, para cobrir textos truncados na arvore.
- Correcao de leitura da arvore: elementos so contam como visiveis se estiverem dentro da viewport, evitando que links/resultados de questoes abaixo da pagina ou botoes como `GERAR CADERNO` sejam confundidos com itens da arvore. O `plan` tambem volta para o topo da pagina apos abrir `/questoes/filtrar`, e a validacao de filtro agora normaliza o texto da pagina para reconhecer `Filtros ativos: 1`, `Materia:` e `Assunto:` de forma confiavel.
- Novo ajuste de descoberta de filhos: antes de ler filhos, o `plan` rola a pagina de volta ao topo e limita a coleta aos elementos dentro do painel `Materias e assuntos`. Isso evita selecionar chips/resultados da lista de questoes como se fossem o pai e deve corrigir casos como AFO, Arquivologia, Contabilidade Geral e Direito Administrativo com contagem acima de 30000 mas `children: []`.
- Correcao critica: `removeAnuladas` mudava o painel ativo para `Opcoes`, entao a descoberta de filhos lia a arvore de opcoes/dificuldade/gabarito em vez da arvore `Materia e assunto`. Agora, antes de descobrir filhos, o planejador volta explicitamente para `Materia e assunto`. Erros de navegador fechado tambem passam a abortar a execucao em vez de gerar falhas em cascata.
- Retomada do `plan`: resultados ja marcados como `manual_review` ou `error` passam a ser pulados em execucoes seguintes. Assim, ao retomar apos verificacao humana, o planejador nao fica reabrindo pendencias antigas antes de chegar no item `human_verification_required`.
- Verificacao humana no `plan`: o navegador nao fecha mais quando o TecConcursos pede confirmacao humana. O progresso e salvo, o terminal espera o operador resolver no navegador aberto e apertar Enter, e o mesmo item e tentado novamente na mesma execucao.
- O `download` agora reutiliza a selecao estabilizada do `plan` para criar cadernos, bloqueia contagens globais suspeitas acima de 1.000.000 e tambem pausa em verificacao humana sem fechar o navegador. O estado fica no `manifest.json` com `pausedForHumanVerification` e o mesmo caderno e repetido apos Enter.
- O `plan` agora espera a contagem de questoes estabilizar por alguns segundos antes de marcar `suspiciousGlobalCount`, reduzindo falsos `manual_review` quando o filtro ja apareceu mas a contagem ainda estava no total global. Itens `manual_review`/`error` ficam com `retryNextRun` e sao tentados primeiro na proxima execucao; esses casos tambem gravam debug `plan-manual-review-*` em `_debug`.
- Correcao apos snapshots de filtros `manual_review`: alguns itens longos apareciam no modo `Pesquisar por nome`, mas o clique era disparado no `li` ancestral e nao no texto visivel da arvore, deixando `Filtros ativos: 0` e a contagem global. O clique agora dispara no proprio elemento de texto visivel, a espera do contador subiu para 15s, textos soltos como `encontradas` sao ignorados na descoberta de filhos e `plan-retry.json` resume todos os filtros que serao tentados primeiro na proxima rodada.
- Nova correcao apos snapshots de `plan-no-children`: a descoberta de filhos podia escolher o nome da materia no cabecalho da primeira questao em vez da linha da arvore, gerando `children: []` para materias claramente expandidas. Agora a coleta de filhos usa apenas elementos `arvore-item-*`/`jstree`, aceita nomes ate 260 caracteres e o clique em itens da arvore mira o inicio da linha apos `scrollIntoView`, evitando o centro de textos longos/truncados.
- O modo `download` agora usa a mesma rotina de selecao estabilizada do `plan`: aplica o caminho da materia, remove anuladas, reabre `Materia e assunto` se precisar tentar `Todo o conteudo de ...` de novo, espera a contagem estabilizar e bloqueia contagem global suspeita antes de criar o caderno.
- O `plan` agora grava `data/tecconcursos/plan-progress.json` a cada item analisado, incluindo pausa por verificacao humana. Ao rodar de novo, ele pula o que ja concluiu e tenta novamente o item pausado; apagar esse arquivo reinicia o planejamento sem historico.
- O clique da aba/botao de impressao mira apenas elementos visiveis, porque o log mostrou timeouts em um `span.hidden-xs` invisivel com texto `Imprimir`.
- O `README.md` principal agora inclui um guia estilo receita de bolo das ferramentas locais: instalar dependencias, planejar config com `plan`, baixar com `download`, usar `--target-path`, rodar `only-create`/`only-print`/`dry-run`, extrair PDFs com `extract:pdf` e importar JSONs com `import:json`.
- Foi criado o extrator local `tools/tecconcursos/src/extract-pdf-questions.mjs`, com script `npm run extract:pdf`, para converter PDFs exportados em JSONs verificaveis antes de banco. Ele identifica questoes por URL do TecConcursos, extrai cabecalho, pergunta, alternativas, certo/errado e gabarito final.
- Foram adicionados atalhos operacionais: `npm run extract:questions` converte `data/questions` para `data/questions-json`, e `npm run import:questions` importa essa pasta no Postgres usando o importador existente.
- O extrator de PDFs agora recupera imagens embutidas com `pdf-parse.getImage()`, salva assets em pastas `.assets` ao lado dos `.questions.json`, registra `assets.images`/`stats.image_count` e preenche `questions[].imagens`. Cada imagem gera um `.png` para conferencia visual e um `.image.json` com `data` em base64, `sha256`, `byte_size` e metadados para importacao no banco sem bucket obrigatorio. Imagens pequenas, como QR codes da exportacao, sao filtradas por `--image-threshold 150`; o limiar pode ser ajustado ou desligado com `--no-images`.
- O extrator tambem aceita varias pastas alvo na mesma execucao via `--input` repetido ou `--targets`, preservando cada raiz dentro da pasta de saida. Sem argumentos, usa `data/questions` como entrada e `data/questions-json` como saida.
- Associacao de imagens: quando o enunciado na pagina menciona pistas visuais como `esquema`, `figura`, `imagem`, `grafico`, `quadro`, `tabela` ou `abaixo`, o asset e ligado apenas a essa questao; sem pista textual, o asset e ligado como candidato as questoes da pagina com `parse_warnings`.
- O extrator preserva `orgao_cargo` e tambem separa a linha de cabecalho em `cargo`, `orgao`, `concurso` e `area_especialidade` quando esses segmentos aparecem separados por `/`.
- Validacao tecnica da ferramenta: `node --check tools\tecconcursos\src\download-cadernos.mjs` passou.
- Validacao tecnica apos simplificacao: `node --check tools\tecconcursos\src\download-cadernos.mjs` passou; parse JSON de `tools/tecconcursos/package.json` passou.
- Validacao tecnica apos correcoes de planejador: `node --check tools\tecconcursos\src\download-cadernos.mjs` passou, incluindo o ajuste de clique por icone na arvore.
- Validacao documental: `rg -n "Comando 1|Comando 2|target-path|only-create|only-print|dry-run|extract:pdf|import:json|Receita Mais Comum|database-url|force" README.md` confirmou o guia operacional.
- Validacao tecnica do extrator: `node --check tools\tecconcursos\src\extract-pdf-questions.mjs` passou.
- Smoke test do extrator: `administracao-de-recursos-materiais_00001-00200.pdf` gerou `administracao-de-recursos-materiais_00001-00200.questions.json` com 200 questoes, 200 gabaritos e 0 avisos apos ajuste para cabecalhos longos quebrados em linha.
- Smoke test em modo pasta com `--limit 2` gerou `data/extracted-sample/administracao-de-recursos-materiais`, incluindo um lote com 198 questoes e 0 avisos. O parser foi ajustado para usar a ordem da secao `Gabarito` como fonte da numeracao real quando o PDF pula numeros.
- Smoke test do extrator com imagens: `npm.cmd run extract:pdf -- --input ..\..\data\questions\administracao-de-recursos-materiais --output ..\..\data\extracted-sample-images --limit 1` gerou 200 questoes, 0 imagens e 0 avisos apos filtrar QR code de 116x116 pelo limiar padrao.
- Smoke test com limiar baixo: `npm.cmd run extract:pdf -- --input ..\..\data\questions\administracao-de-recursos-materiais --output ..\..\data\extracted-sample-images-low --limit 1 --image-threshold 80` recuperou o QR code como imagem, confirmando a extracao e o controle do filtro.
- Smoke test de imagem real: `npm.cmd run extract:pdf -- --input ..\..\data\questions\administracao-de-recursos-materiais --output ..\..\data\extracted-multi-sample --limit 2` recuperou uma imagem de arvore de materiais 313x196 e a associou somente a questao cujo enunciado dizia `O esquema abaixo...`, com 198 questoes e 0 avisos no segundo arquivo.
- Smoke test do sidecar base64: `npm.cmd run extract:pdf -- --input ..\..\data\questions\administracao-de-recursos-materiais --output ..\..\data\extracted-image-sidecar-validation --limit 2` gerou `.png` e `.image.json`; validacao por Node confirmou que `Buffer.from(data, 'base64')` bate com o `sha256` registrado no asset.
- O extrator agora imprime a contagem de PDFs por entrada, o total efetivamente processado e progresso `[atual/total]` por arquivo, alem do nome da materia quando muda. Validacao: `npm.cmd run extract:pdf -- --input ..\..\data\questions --output ..\..\data\questions-json-log-validation --limit 2` mostrou `Entrada ... (18538 PDFs)`, `Processando 2 PDFs no total` e marcadores `[1/2]`/`[2/2]`.
- O atalho `npm run extract:questions` agora inclui `--resume`, pulando `.questions.json` completos ja existentes e gravando `_progress.json` a cada PDF. Validacao: `npm.cmd run extract:pdf -- --input ..\..\data\questions --output ..\..\data\questions-json --limit 2 --resume` deu `SKIP` nos dois JSONs existentes e atualizou o resumo. Use `--force` para reprocessar tudo e `--continue-on-error` para seguir mesmo se um PDF falhar.
- O parse de cada PDF agora roda em worker Node isolado. Isso corrige PDFs que faziam `pdf-parse.getImage()` encerrar o processo silenciosamente, como `administracao-de-recursos-materiais_03201-03400.pdf` e `03801-04000.pdf`. Quando o worker com imagens nao gera JSON, o extrator tenta fallback automatico sem imagens, salva as questoes e adiciona warning no JSON. Validacao: `npm.cmd run extract:pdf -- --input ..\..\data\questions --output ..\..\data\questions-json-worker-fallback-validation --limit 20 --resume --continue-on-error` processou os 20 primeiros PDFs; os itens 17 e 20 foram salvos com 200 questoes, 0 imagens e 1 aviso cada.
- O extrator agora mantem `_history.json` na pasta de saida, com runs e status por PDF (`ok`, `skipped`, `image_fallback`, `error`), caminhos, materia, contagens, mensagem e stack de erro. O comando `--retry-errors` seleciona apenas PDFs registrados como `error` ou `image_fallback`. Validacao: `npm.cmd run extract:pdf -- --input ..\..\data\questions --output ..\..\data\questions-json-history-validation --limit 20 --resume --continue-on-error` registrou 18 `ok` e 2 `image_fallback`; em seguida `--retry-errors --continue-on-error --force` selecionou apenas esses 2 PDFs.
- Foi adicionado o atalho `npm run extract:failed` em `tools/tecconcursos` para reprocessar PDFs listados em `data/questions-json/_redownload-plan.json` (`zero_questions`, `question_count_mismatch` e `image_fallback`), usando caminhos POSIX (`../../data/...`) para evitar que o Git Bash/MINGW consuma barras invertidas de `..\..`. A flag antiga `--retry-errors` continua disponivel para usar apenas o `_history.json`.
- Foi criado `npm run repair:403` (`tools/tecconcursos/src/repair-403-pdfs.mjs`) para mapear PDFs salvos como `403 - Nao autorizado`. Em modo preview, inspecionou 1142 candidatos zerados e encontrou 1113 PDFs 403; com `--apply`, moveu esses 1113 PDFs, JSONs e assets para `data/questions-quarantine/403-pdfs/2026-06-06T18-40-03-629Z`. A checagem posterior `npm.cmd run check:downloads -- --config config.local.json` confirmou 1157 ranges faltantes, prontos para novo `npm run download -- --config config.local.json`.
- O reparo foi ampliado como `npm run repair:blocked` para detectar tambem `Let's confirm you are human` e `Verificamos que seu acesso ao site esta fora dos padroes de um aluno habitual`. Em 2026-06-07, a previa inspecionou 84 candidatos zerados, encontrou 61 bloqueados (52 `403`, 8 security check e 1 acesso fora dos padroes) e `--apply` moveu esses PDF/JSON/assets para `data/questions-quarantine/blocked-pdfs/2026-06-07T14-43-53-825Z`. A checagem depois disso apontou 106 ranges faltantes, 21021 questoes estimadas e 850/878 cadernos completos.
- Foi criado `npm run repair:problem` para selecionar PDFs zerados e parciais severos a partir de `_current-problem-files-full.json`. A previa de 2026-06-08 inspecionou 2137 problemas e selecionou 942 PDFs para rebaixar (23 zerados e 919 parciais com pelo menos 50 questoes faltantes e `parsed/expected <= 0.9`); `--apply` moveu esses PDFs/JSONs/assets para `data/questions-quarantine/problem-pdfs/2026-06-08T17-24-23-633Z`. A checagem posterior apontou 987 ranges faltantes, 196951 questoes estimadas e 801/878 cadernos completos.
- Auditoria posterior mostrou que parte dos PDFs parciais nao era 403: o PDF imprimivel podia salvar apenas uma fracao dos links de questoes, como `173/200` ou `1/200`, e o manifesto aceitava o range por existencia/tamanho do arquivo. Em 2026-06-09, `npm.cmd run repair:problem -- --min-delta 1 --max-ratio 0.9 --apply` moveu 1336 PDFs/JSONs/assets para `data/questions-quarantine/problem-pdfs/2026-06-09T20-42-33-028Z` (1322 parciais, 11 zerados, 3 bloqueados). A checagem posterior apontou 1381 ranges faltantes e 273722 questoes estimadas, incluindo os 45 ranges que ja faltavam de `Legislacao Especifica dos Tribunais Estaduais`.
- O downloader agora valida cada range antes de marcar sucesso: espera a pagina imprimivel carregar links de questoes e valida o PDF salvo com `pdf-parse`, exigindo por padrao `pdfQuestionUrlMinRatio = 0.95` do range. PDFs parciais agora devem falhar/retry e remover o arquivo ruim, em vez de atualizar o `manifest.json` como completo.
- Auditoria de 2026-06-11 apos nova rodada do usuario: `data/questions-json/_summary.json` mostra 3462012 questoes convertidas, mas a pendencia correta nao e apenas os 60244 itens de PDFs ausentes. Existem mais 104903 questoes de delta dentro de PDFs presentes/parciais, totalizando 165147 questoes estimadas pendentes. `npm run repair:problem -- --min-delta 1 --max-ratio 0.9` selecionou 1075 PDFs ainda graves (1067 parciais e 8 zerados), registrados em `data/questions-json/_current-severe-problems-for-redownload.json`. O `check:downloads` normal continua rapido e nao valida conteudo; use `--validate-pdf-content` para auditoria profunda, sabendo que abrir todos os PDFs pode demorar varios minutos.
- Ajuste operacional posterior: o reconciliador do `download` tambem valida PDFs existentes por contagem de links de questoes; PDF parcial existente deve ser removido e tratado como range faltante antes de nova tentativa. O `check:downloads` passou a mostrar `PDFs parciais: nao verificado` quando a flag profunda nao for usada.
- Diagnostico de 2026-06-11: a rodada de `npm run download` rebaixou PDFs parciais existentes (`181/200`, `185/200`, `189/200`) e depois parou porque a aba/contexto do navegador foi fechado durante `Despesa Publica (AFO e CPU) 11401-11600`. O downloader agora registra esse erro no manifesto, evita consumir retries do range com pagina fechada e tenta seguir para o proximo caderno quando ainda consegue abrir uma nova pagina no mesmo contexto.
- Diagnostico posterior de 2026-06-11: logs anexados mostraram 43 ranges unicos com `Pagina imprimivel incompleta`; 29 ficaram entre 80% e 94% do esperado, mas casos graves chegaram a `35/200`, `57/200`, `85/200` e `19/44`. Os snapshots antigos capturavam a aba principal de configuracao de impressao, nao a aba/popup imprimivel onde o problema ocorria. O downloader agora espera o popup sair de `about:blank` e virar uma pagina `/imprimir` valida; se nao virar, falha com mensagem explicita. O debug tambem grava `.meta.json` com URL/titulo e tira snapshot `print-page-failure-*` da aba imprimivel.
- Novo diagnostico do mesmo dia: alguns `/imprimir` abrem com cabecalho/QR/gabarito, mas sem nenhuma questao, como `Direito Educacional - Resolucao Normativa CONSUP/OSUPCOL/REI/IFPI n 253/2025` com `0/40`. Isso parece resposta interna vazia do TecConcursos, nao PDF corrompido local. O downloader agora exige 100% dos links de questao por padrao (`pdfQuestionUrlMinRatio = 1`) e, quando um range grande vem parcial/vazio, divide automaticamente o range em subranges menores para salvar o que carregar e registrar `entry.printIssues` para os trechos/questoes que continuarem indisponiveis. `reconcileNotebookFiles` e `check:downloads` passaram a calcular cobertura por subranges, entao arquivos como `00201-00250.pdf` podem cobrir parte de um range maior.
- Foi criado `npm run repair:empty-print` para selecionar somente ranges cuja pagina imprimivel veio com `0/N links de questao`, deixando parciais como `180/200` fora desse reparo. Em 2026-06-11, `npm.cmd run repair:empty-print -- --apply` marcou 1 range vazio para retry (`Direito Educacional - Resolucao Normativa CONSUP/OSUPCOL/REI/IFPI n 253/2025`, questoes 1-40) e gerou `data/questions/_empty-print-redownload-plan.json`; nao havia PDF/JSON no disco para mover.
- Auditoria de ranges em 2026-06-11/12 confirmou que os campos de impressao usam `quantidade = end - start + 1` e `inicio = start`, mas o seletor do campo inicial estava amplo demais (`impress`). Ele foi trocado para o rotulo especifico `A partir da quest`. A captura real do operador mostrou `Quantidade maxima de questoes = 1`, entao o fallback de divisao foi desligado por padrao: agora o download usa somente ranges canonicos de `batchSize` (200, exceto o ultimo range menor) e so volta a aceitar subranges se `allowSplitPrintRanges: true` estiver explicitamente no config. O `check:downloads` tambem ignora subranges por padrao, marcando ranges inteiros como faltantes para rebaixar corretamente.
- Diagnostico de imagem: `pdf-parse.getImage()` pode finalizar sem gerar JSON completo para alguns PDFs; o fallback salva as questoes sem imagens. O extrator agora registra `stats.image_fallback = true` e `stats.image_fallback_error` com exit code/sinal/stdout/stderr quando disponiveis. Validacao em `administracao-de-recursos-materiais_03201-03400.pdf` confirmou 200 questoes salvas, 0 imagens e fallback de imagem com `exit_code: 0`.
- Smoke test de defaults: `node src/extract-pdf-questions.mjs --limit 1` processou `data/questions` e escreveu em `data/questions-json`, preservando a subpasta de materia.
- Novo smoke test do extrator confirmou os campos separados `cargo`, `orgao`, `concurso` e `area_especialidade` em exemplos simples e em cabecalhos com area/especialidade.
- Foi criado o Postgres local em Docker (`docker-compose.yml` + `tools/tecconcursos/db/Dockerfile`) com schema inicial de importacao em `tools/tecconcursos/db/init/001_question_import_schema.sql`.
- Foi criado o importador `tools/tecconcursos/src/import-questions-to-db.mjs`, com script `npm run import:json`, para varrer recursivamente `*.questions.json` em qualquer profundidade e gravar em `question_import_files`, `questions` e `question_import_file_questions` sem duplicar arquivos ja importados pelo mesmo hash.
- Validacao tecnica do importador: `node --check tools\tecconcursos\src\import-questions-to-db.mjs` passou.
- Dry-run do importador: `npm.cmd run import:json -- --input ..\..\data\extracted-sample --dry-run` encontrou 2 arquivos, 398 questoes e 0 warnings.
- Spec criada em `specs/001-question-bank-rag-foundation/spec.md` para o primeiro ciclo real de banco de questoes + RAG, cobrindo importacao de JSONs autorizados, imagens em PostgreSQL `BYTEA`, revisao, deduplicacao, catalogo de escopos, embeddings, snapshots de corpus, cache de recuperacao, logs de IA e reutilizacao de questoes geradas.
- Clarificacao `/speckit-clarify` aplicada a `specs/001-question-bank-rag-foundation/spec.md`: limite amplo de imagem em 50 MB, curadoria por feedback dos alunos para questoes geradas, cache RAG por filtros/scope/corpus equivalente, OpenAI como provider inicial e lab protegido por admin/auth.
- Plano `/speckit-plan` criado em `specs/001-question-bank-rag-foundation/plan.md`, com fases de bootstrap, schema/contratos, importacao/imagens, admin review/explorer, embeddings/snapshots, RAG lab/logs, feedback de questoes geradas, validacao e closeout documental.
- Tarefas `/speckit-tasks` criadas em `specs/001-question-bank-rag-foundation/tasks.md`, com fases de bootstrap, schema, testes, importacao, APIs, UI admin, embeddings/RAG, AI logs, feedback de geradas, smoke tests e closeout.
- Implementacao iniciada via `/speckit-implement`: T001-T022 foram concluidas em `specs/001-question-bank-rag-foundation/tasks.md`. Foi criado o app Next.js raiz, Prisma baseline com migration de banco de questoes/RAG, worker no-op, auth admin bootstrap, schemas Zod, config, constantes e helpers puros para sidecars de imagem, hashes, disponibilidade, corpus signatures e feedback de questoes geradas.
- Validacao do Docker Compose: `docker compose config` passou. A imagem local do Postgres foi ajustada para `pgvector/pgvector:pg16`, sem aplicar automaticamente o schema legado de `tools/tecconcursos/db/init/001_question_import_schema.sql` no banco de producao local.
- Validacao da implementacao inicial: `npm.cmd install --no-audit --no-fund`, `npx.cmd prisma validate` com `DATABASE_URL` local, `npm.cmd run test`, `npm.cmd run typecheck`, `npm.cmd run worker:noop` e `npm.cmd run build` passaram. A suite atual tem 22 testes. O start foreground do Next imprimiu `http://127.0.0.1:3000` e ficou vivo ate timeout do comando; o smoke HTTP em background ficou pendente por instabilidade do `Start-Process` neste PowerShell.
- Validacao de Postgres/pgvector em 2026-06-23: `docker compose up -d postgres` subiu healthy, `CREATE EXTENSION IF NOT EXISTS vector;` passou, `npx.cmd prisma migrate deploy` aplicou `20260602170000_question_bank_rag_foundation`, `\dt` mostrou 19 tabelas Prisma e `SELECT extname FROM pg_extension WHERE extname = 'vector';` retornou `vector`. A migration tambem teve o BOM inicial removido para evitar erro SQL no Postgres.
- Implementacao continuada em 2026-06-23/24: T023-T034 concluidas. Foram criados cliente Prisma compartilhado, worker `question_import`, criacao/resume de import jobs, descoberta recursiva de `.questions.json`, persistencia de `question_import_files`, upsert idempotente de questoes, links arquivo-questao, persistencia de imagens `BYTEA`, associacoes de assets, contadores finais e APIs admin para import jobs, resume, review queue, review action e serving de `/api/question-assets/{assetId}`.
- Decisao de importacao em escala: questoes importadas de JSON entram `approved` por padrao quando estrutura/licenca estao validas. Duplicidade exata/fallback e imagem candidata sao registradas como metadados/contadores, mas nao bloqueiam a questao; somente problemas reais como licenca bloqueada, gabarito ausente, warnings do parser ou asset faltante/corrompido devem cair em revisao/bloqueio.
- Smoke real do importador: `npm.cmd run worker -- question_import --input data/extracted-image-sidecar-validation/administracao-de-recursos-materiais_00201-00400.questions.json --source-name TecConcursos --source-type user_export --license-status permitted --limit 1 --force` concluiu com `updatedCount=198`, `duplicateCount=2`, `reviewCount=0`, `imageCount=1`. Rodada idempotente sem `--force` concluiu com contadores zerados, sem reinserir. Banco ficou com 197 questoes unicas `approved`, 1 `question_asset` de 10756 bytes e 1 associacao.
- Smoke das APIs: em dev server temporario `127.0.0.1:3001`, `GET /api/admin/import-jobs` com token retornou jobs, sem token retornou `401`, `POST /api/admin/import-jobs` criou job pendente, `POST /api/admin/import-jobs/{id}/resume` completou job pendente e rejeitou job concluido com `409`, `GET /api/admin/question-review` retornou fila vazia para `needs_review`, `GET /api/question-assets/{assetId}` serviu `image/png` com 10756 bytes, e `POST /api/admin/question-review/{questionId}` atualizou associacao de imagem para `confirmed`.
- Validacao da fatia T023-T034: `npx.cmd prisma generate`, `npm.cmd run test` (23 testes), `npm.cmd run typecheck`, `npm.cmd run worker:noop`, `npm.cmd run build` e smokes manuais acima passaram. O dev server temporario da porta 3001 foi encerrado apos os testes.
- Validacao de configuracao: parse JSON de `tools/tecconcursos/config.example.json` e `tools/tecconcursos/config.local.json` passou removendo BOM.
- Validacao tecnica da trava contra PDFs parciais: `node --check tools\tecconcursos\src\download-cadernos.mjs` passou.
- Dependencias instaladas em `tools/tecconcursos` com `npm.cmd install --no-audit --no-fund`; Chromium instalado com `npx.cmd playwright install chromium`.
- Teste operacional manual anterior confirmou download completo e skip de `Administracao de recursos materiais` e `Lingua Portuguesa - Ortografia`; a nova divisao automatica por subtopicos ainda precisa de smoke test autenticado com uma materia acima de 30000 questoes.
- O `download` agora valida a contagem real lida no TecConcursos contra `planQuestionCount`/`questionCount` antes de criar o caderno e valida o total do caderno criado. Para amostras como `Lingua Portuguesa - Interpretacao de Textos`, ele espera que o filtro mostre o total real do plano e que o caderno final tenha exatamente o limite de 30000 questoes.
- Em 2026-06-01, snapshots de falhas em Direito Administrativo mostraram filhos falsos abaixo de `Licitacoes e Contratos Administrativos`, como `Pregao` e `Prescricao e Coisa Julgada Administrativa`, que na arvore real sao irmaos do topico de licitacoes. O config e o progresso foram limpos para remover 9 alvos mal-aninhados; a validacao de filtro tambem deixou de aceitar simples ocorrencia textual do assunto na pagina e agora exige chip ativo `Materia:`/`Assunto:`.
- A validacao de filtro do `download` tambem aceita chips `Sem Classificacao: <materia raiz>` para cadernos `QuestÃƒÆ’Ã‚Âµes sem classificaÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o de assunto`. O TecConcursos aplica esses itens como um tipo proprio de filtro, nao como `Materia:`/`Assunto:`, entao esse caso nao exige rodar `plan` novamente.
- O `download` tambem tenta expandir explicitamente o topico final e clicar em `Todo o conteudo de ...` quando a selecao direta nao gera o chip esperado. Isso cobre pastas como `Nutricao, Gastronomia e Engenharia de Alimentos - Alimentos`, onde clicar no rotulo pode deixar apenas a materia raiz ativa. A leitura de contagem tambem aceita o singular `uma questao encontrada`.

- Checagem de 2026-06-01 em `data/questions` apontou 872/878 cadernos completos, 77 ranges faltando e 14845 questoes pendentes contra a config atual. O `download` foi corrigido para nao registrar `/questoes/filtrar` como URL de caderno quando `GERAR CADERNO` nao navega para `/questoes/cadernos/<id>`; URLs invalidas ja salvas no manifesto passam a ser descartadas na proxima execucao. O `plan` tambem passa a puxar cadernos incompletos/com erro do `manifest.json` para revalidar contagens, em vez de olhar apenas o cache de `plan-progress.json`.

## Product Direction To Preserve

- Estudo por questoes com ordem didatica e guia de IA.
- Banco grande de questoes reais/curadas e questoes geradas no estilo da banca.
- Planos de estudo salvos para consulta futura.
- Simulados personalizados e mensais com ranking.
- Revisao automatica de questoes erradas.
- Anki cards derivados das questoes.
- Dashboard de progresso por periodo, materia e meta.
- Gamificacao com XP, niveis, achievements e creditos.
- Monetizacao por creditos avulsos e assinaturas.
- Onboarding com concurso-alvo, creditos iniciais e aceite LGPD.
- Admin para operacao do catalogo de questoes.

## Pending Work

- Subir Docker/Postgres local, rodar `npx.cmd prisma migrate deploy`, iniciar o app e fazer smoke em `/admin/study-lab`, `/plans`, `/cadernos` e `/simulados`. Depois conectar provider real/RAG aos mesmos schemas, implementar player de resposta/tentativa e polir a UX do aluno conforme Lovable.
- Decidir branding publico: IA Prova, ConcursAI ou outro.
- Definir provedores finais de banco/auth/pagamento/email.
- Decidir provedor operacional do Postgres/Auth/Storage mantendo a stack de aplicacao em Next.js + TypeScript + Prisma.
- Definir provedor inicial de IA, modelo forte, modelo barato e modelo de embeddings.
- Definir provider de workers/queue TypeScript para ingestao, embeddings, classificacao, simulados, notificacoes e geracoes longas.
- Definir estrategia juridica e tecnica para questoes reais e scraping.
- Executar smoke com provider OpenAI real quando as credenciais estiverem configuradas localmente.
- Evoluir o importador local para schema validado mais estrito, deduplicacao revisavel e relatorio agregado antes da tela admin.
- Testar a divisao automatica por subtopicos em uma materia grande, confirmando que os subtopicos entram no `config.local.json`, que cadernos completos sao pulados e que o progresso do grupo pai fecha quando a soma dos filhos alcanca o total esperado.
- Rodar smoke autenticado do novo `plan` em uma materia grande, confirmando que `rootNotebooks` fica preservado e `notebooks` passa a conter apenas cadernos abaixo de 30000 questoes antes de `download`.
- Rodar `plan` novamente para atualizar contagens divergentes de alguns cadernos `QuestÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Âµes sem classificaÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â§ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â£o de assunto`, depois rodar `download` para recriar os cadernos que tinham URL invalida no manifesto; a partir de agora o `plan` deve listar essas pendencias vindas do manifesto no inicio da execucao.
- Iniciar app Next.js de producao.
- Migrar design tokens e principais fluxos do prototipo para a nova base.

## Recommended Next Spec Kit Step

Use `docs/next-spec-prompt.md` para rodar a proxima especificacao da UX final de estudo: provider real/opcional, geracao suplementar de questoes, player de caderno/simulado e smokes de browser.






## Study UX Correction - 2026-07-13

- `current_phase`: Spec 004 student study experience started with UI-safety corrections.
- `current_focus`: Build the Lovable-like study agenda and player flows from `specs/004-student-study-experience/tasks.md`.
- `summary`: Caderno/simulado student views no longer expose gabarito by default; alternatives render with labels beside text; caderno detail now separates `Teoria` and `Pratica` and includes folder-like section navigation. The content is still mock-short until real IA/RAG generation is wired.

Validation added in this slice:

- `npm.cmd run typecheck` passed after the UI corrections.

Pending validation:

- `npm.cmd run test` and `npm.cmd run build` after documentation/task closeout.
- Browser smoke after Docker/Postgres is running and migrations are applied.

## Spec 004 Implementation Update - 2026-07-13

- `current_phase`: Spec 004 student study experience implemented as a frontend-testable slice.
- `current_status`: `/plans` now supports student plan setup for up to three contests, banca discovery status, mocked plan creation and redirect to detail. `/plans/[planId]` generates one notebook per subject idempotently and reports created/skipped/failed counts. `/cadernos/[notebookId]` now has a caderno-backed player using `StudyNotebookAttempt` and `StudyNotebookAnswer`. `/simulados/[simulationId]` can start/resume attempts and `/simulados/[simulationId]/attempts/[attemptId]` persists answers, supports reload, finish and summary.
- `data_change`: Added `StudyNotebookAttempt`, `StudyNotebookAnswer`, and `SimulationAttemptAnswer`; obsolete practice-session tables/types are removed by cleanup migration.
- `provider_mode`: Mock provider remains the complete default path. Admin Study Lab now shows server-side provider diagnostics without exposing secrets; real provider remains optional via server env/config.

Validation in this slice:

- `docker compose ps` passed; local Postgres was healthy.
- `npx.cmd prisma validate` passed.
- `npx.cmd prisma migrate deploy` applied `20260713130000_student_study_experience_attempt_answers` successfully.
- `npm.cmd run test -- src/domain/study-orchestration.test.ts src/domain/schemas.test.ts` passed; because the project script always runs `src/**/*.test.ts`, this validated the full suite: 103/103 passing.
- `npx.cmd tsc --noEmit` passed.
- `npm.cmd run build` passed and included `/simulados/[simulationId]/attempts/[attemptId]` in the app route manifest.
- HTTP smoke with dev server passed: unauthenticated `/plans`, `/cadernos`, `/simulados`, and the attempt route returned `307` to `/login`; `/landing` returned `200`; authenticated bootstrap-cookie smokes for `/plans`, `/cadernos`, `/simulados`, and `/admin/study-lab` returned `200`.

Remaining work / blockers:

- `npx.cmd prisma generate` remains blocked by Windows `EPERM` while renaming `node_modules/.prisma/client/query_engine-windows.dll.node`; typecheck/build passed with the available client, but regenerate should be retried after closing any process locking the DLL.
- Full interactive browser smokes for creating a plan, generating notebooks, answering a caderno question, starting/finishing a simulado attempt, and admin mocked generation clicks still need a browser run with seeded/approved questions.
- `rg`-based audit commands for `userId` and `console` were attempted but blocked by workspace ACL/reviewer timeout in this session; code paths reviewed manually derive `userId` from `requireCurrentUserId()` and no new direct `console` calls were intentionally added.

Recommended next Spec Kit step: specify the next slice for real provider/RAG-backed study generation and richer agenda scheduling from availability, exam date, incidence and subtopic priorities.
## Spec 004 Domain Correction - 2026-07-13

Product correction accepted: caderno progress belongs to the caderno.

Changes made:

- Added `StudyNotebookAttempt` and `StudyNotebookAnswer` with migration `20260713150000_study_notebook_attempt_answers`.
- Reworked `src/study/notebook-player.ts` and `/cadernos/[notebookId]` actions/page to create caderno attempts and persist answers directly against `StudyNotebookQuestion`.
- Removed obsolete practice-session persistence and code paths.
- Kept simulado on `SimulationAttempt`/`SimulationAttemptAnswer`, which is the right separate concept for monthly/generated simulados.

Validation after correction:

- `npx.cmd prisma validate`: passed.
- `npx.cmd prisma generate`: passed.
- `npx.cmd prisma migrate deploy`: applied the notebook attempt/answer migration.
- `npm.cmd run test -- src/domain/schemas.test.ts`: full suite passed, 103/103.
- `npx.cmd tsc --noEmit`: passed.
- `npm.cmd run build`: passed after rerunning alone; the first build after a parallel typecheck hit a transient Next `PageNotFoundError` artifact for `/cadernos`.
## Admin Drawer And Notebook Content Notes - 2026-07-13

- Admin shell navigation now opens as a retractable drawer overlay instead of reserving permanent left-sidebar width. This gives admin pages full horizontal space and improves responsive behavior.
- The app currently has no shadcn/Radix dependency installed, so the drawer was implemented locally with the same interaction model rather than adding packages.
- Product direction preserved for the next real IA/RAG spec: generated cadernos should include links to prerequisite subjects/topics when content is cumulative, and theory should evolve toward multiple explanation pages with optional illustrations/media.
- Answer-key visibility rule remains: admin/review/history may show gabarito where operationally useful; student active caderno/simulado solving screens must not expose the answer key before completion.

Validation in this slice:

- `npm.cmd run typecheck` passed after the admin drawer change.
## Spec 005 Phase 1 Domain Contracts - 2026-07-13

- `current_phase`: Spec 005 implementation has completed the baseline/audit and domain-contract slice, not the full provider/RAG service wiring.
- `recent_change`: Added `src/domain/study-generation.ts` with provider policy, incidence precedence, agenda ranking/capacity, study RAG scope hashing/reuse, generated-question freshness, answer visibility, and study-generation job idempotency/transition helpers. Extended `src/domain/schemas.ts` with provider diagnostics, study RAG request/result, rich agenda request/output, rich theory block/page, generated-question context metadata, and study-generation job payload contracts.
- `data_decision`: No Prisma migration was added in this slice. Existing JSON/context fields are enough while these rules are domain contracts; queryable persistence is deferred until service implementation proves a need.
- `task_status`: T001, T002, T004-T018 are marked complete in `specs/005-real-provider-rag-agenda/tasks.md`. T003 remains open because the interactive spec 004 browser smoke was not run.

Validation in this slice:

- `docker compose ps`: Postgres healthy.
- `npx.cmd prisma validate`: passed.
- `npx.cmd prisma migrate deploy`: passed; no pending migrations.
- `npx.cmd prisma generate`: passed.
- `npm.cmd run test -- src/domain/study-generation.test.ts src/domain/schemas.test.ts`: passed; due to the project test script this ran the full `src/**/*.test.ts` suite, 80/80 passing.
- `npm.cmd run typecheck`: passed.

Remaining work:

- Run the pending browser smoke baseline: create plan, generate/open notebook, answer caderno question, start/finish simulation attempt, and admin mocked diagnostics.
- Continue with Phase 3 provider policy/service boundary, then study RAG service, agenda generation, notebook/simulation generation, and queue/status UX.
- Keep mock provider complete and default; real mode must not silently persist mock output.

Recommended next Spec Kit step: continue `/speckit-implement` from `specs/005-real-provider-rag-agenda/tasks.md`, starting with T003 browser baseline or Phase 3 provider-boundary tasks once the smoke environment is ready.

## Spec 005 Provider/RAG/Agenda Implementation Update - 2026-07-14

- current_status: Core student-facing corrections and the real provider/RAG boundary are implemented, but spec 005 is not fully closed.
- provider_mode: Local .env is configured with STUDY_GENERATION_PROVIDER_MODE=real and STUDY_GENERATION_ALLOW_MOCK_FALLBACK=false. A minimal live server-side OpenAI structured-output diagnostic succeeded with model gpt-5.6-terra. No secret was printed or committed.
- rag_status: Plan, caderno, and simulado generation now build/reuse bounded RagRetrieval records from approved questions and pass retrieval ids into generation logs. Weak/empty retrieval returns an explicit low-context warning.
- student_ux: Private pages share a persistent sidebar; plan detail has dated agenda and expandable material trail; caderno/simulado feedback shows selected and correct option letters plus text; completed caderno answers survive reload.

Validation completed:

- Full project test command passed: 87/87 tests.
- npm.cmd run typecheck passed.
- npx.cmd prisma validate passed.
- npx.cmd prisma migrate deploy reported no pending migrations before this slice; no schema change was introduced.
- Minimal live OpenAI adapter diagnostic passed and validated structured output.
- Ownership, direct-console, broad-render-scan, answer-leak, and client-secret audits were reviewed for the changed paths.

Blocked validation:

- C: had approximately 0.13 GB free. npx.cmd prisma generate failed with ENOSPC while copying the Prisma engine.
- Production build, dev server, and interactive browser smokes were deliberately not started because they create cache/build files and would make the disk condition worse.
- Therefore the complete real plan/caderno/simulado flow is integrated in code and the provider adapter is live-tested, but it is not yet browser-certified end to end on this machine.

After freeing at least 5 GB (10 GB recommended), run:

1. npx.cmd prisma generate
2. npm.cmd run test
3. npm.cmd run typecheck
4. npm.cmd run build
5. npm.cmd run dev and execute T084-T090 from specs/005-real-provider-rag-agenda/tasks.md

Still deferred: rich multi-page theory/media, supplemental generation freshness coverage, background jobs/retries, deeper Admin Study Lab diagnostics, and full Lovable visual polish.


## Spec 005 Final Validation Correction - 2026-07-14

This section supersedes the earlier disk-blocker status in the same update.

- Disk space later recovered to approximately 2.99 GB. The first Prisma retry then hit EPERM because the running Next dev server held the query-engine DLL; after stopping only that server, npx.cmd prisma generate passed.
- npm.cmd run test passed with 88/88 tests after adding strict JSON Schema compatibility coverage.
- npm.cmd run typecheck passed.
- npm.cmd run build passed with all plan, caderno, simulado, attempt, and admin routes in the production manifest.
- Browser smoke passed for persistent navigation and existing plan agenda/material trail.
- Caderno smoke passed: the submitted alternative and Gabarito both displayed as A) plus text, and both remained visible after reload.
- Simulado smoke passed: an active answered attempt hid the gabarito; after Finalizar tentativa, Sua resposta and Gabarito both displayed A) plus text.
- The first real full-plan browser call reached OpenAI but its non-strict JSON failed Zod validation and was safely logged as failed without mock persistence. The provider boundary was then upgraded to strict JSON Schema.
- A live synthetic OpenAI diagnostic using the upgraded strict schema passed with strictSchemaValidated=true.
- Repeating the full real-plan click after the fix was blocked by the automation environment because it would send local RAG/user context to an external API. This was not bypassed. The product owner should perform this final manual click at /plans.
- Admin Study Lab remains intentionally mock-oriented; student plan/caderno/simulado actions resolve the configured real provider.

The machine still has little free space for normal development. Freeing at least 5 GB, preferably 10 GB, remains recommended.


## Spec 005 Generation Lab Hardening - 2026-07-15

- `current_status`: Spec 005 now proves real OpenAI plus bounded RAG generation end to end for a simulado and a caderno. The current `/plans`, `/cadernos`, and `/simulados` presentation is an operational generation lab, not accepted production student UX.
- `product_decision`: Production student screens will be implemented later from the local Lovable reference in `references/ia-provado/`. Existing services, persistence, ownership, scoring, RAG, and generation contracts may be reused; the current lab presentation is not the visual baseline.
- `recent_changes`: Plan and simulado forms now use assisted concurso/banca/materia facets while preserving free typing. Plan setup collects weekdays, hours/day, and a required target date; banca discovery is attached to each priority. Cadernos expose aggregate accuracy badges, and plan-detail caderno generation now reports recoverable failures. Provider errors no longer trigger the Next runtime overlay, and optional `null` properties from otherwise valid structured model output are normalized before Zod validation.
- `target_score_status`: Mock plans label targets as mock. Real-provider targets are labelled `Meta IA` and remain unverified suggestions. Official cut-score/deep-search evidence with source, date, and freshness is still required before showing a target as factual.

Validation completed:

- `npx.cmd prisma validate`: passed.
- `npx.cmd prisma migrate deploy`: applied the banca facet migrations; 12 migrations are current.
- `npx.cmd prisma generate`: passed after stopping the local process that held the Prisma engine.
- `npm.cmd run test`: passed, 90/90.
- `npm.cmd run typecheck`: passed after the final Server Action hydration adjustment.
- `npm.cmd run build`: passed after the final Server Action hydration adjustment; all private study routes are present in the production manifest.
- Browser smoke generated real simulado `98950858-d2f3-4d7b-9c5a-ab6e538046d4` and real caderno `8daa0780-77d5-4091-b4e4-a3a38c690665`.
- Their successful `AiGenerationLog` records use provider `openai`, model `gpt-5.6-terra`, and link to persisted `RagRetrieval` records. This confirms the real model/RAG path is active, not a mock-only path.
- Browser smoke also covered banca discovery state preservation, facet inputs, recoverable provider alerts, caderno accuracy badges, and desktop/mobile lab navigation.

Remaining work and gates:

- Build repeatable quality benchmarks for plans, cadernos, and simulados across representative concursos instead of accepting one successful sample.
- Implement source-attributed deep search for banca, edital facts, and historical cut scores; never present an unverified model estimate as a factual cut score.
- Add prompt/model comparison, RAG evidence inspection, quality rubrics, latency/cost diagnostics, and approval/rejection workflows to the admin lab.
- Complete job/retry/status infrastructure for long deep-search and bulk/rich generation operations.
- Keep rich multi-page theory/media and production Lovable-faithful student UX out of the current acceptance claim.

Recommended next Spec Kit step: do not start the adaptive student loop yet. Continue Spec 005 hardening where practical, then use `docs/next-spec-prompt.md` to specify the AI Generation Quality Evaluation Lab and Deep Search Evidence slice. Production student UX remains deferred until that quality gate passes.

## Facet Search Lab Update - 2026-07-16

- `current_status`: The plan/simulation lab no longer depends only on the top-N facet preload for contest, cargo, banca, and materia choices. A private `/api/study/facets` endpoint now searches `QuestionFilterFacet` by string with bounded results, and the shared `FacetInput` behaves as a searchable combobox while still allowing free typing.
- `recent_change`: `/plans` collects an optional cargo/area/especialidade per priority, preserves it through redirects, includes it in study plan generation context as `targetCargos`, and passes it into study RAG filters when available. `/simulados` uses the same searchable combobox for contest, banca, and materia.
- `product_decision`: Corpus facets remain useful as fast hints, but they are not yet the final source of truth for a student's exact contest/cargo. This change is a diagnostic step to verify whether better string search is enough before implementing the heavier contest/cargo resolver with deep search and confirmation.

Validation completed:

- `npm.cmd run typecheck`: passed.
- `npm.cmd run test -- src/domain/schemas.test.ts src/domain/study-orchestration.test.ts`: passed; the project test script ran the full suite, 90/90 passing.

Remaining work:

- Manual browser smoke in `/plans` and `/simulados`: search for long-tail examples such as `Pref Boa Vista`, `Analista`, `Banco`, `BACEN`, `Petrobras`, and verify the combobox returns database matches beyond the old top preload.
- If string search still feels unusable because users do not know cargo siglas, proceed with the next spec's assisted contest/cargo resolver and confirmation flow.

Recommended next Spec Kit step: use `docs/next-spec-prompt.md` to specify the Contest/Cargo Resolution, Evidence-Mapped Generation, Generated Questions, and Replan Loop slice after this facet search smoke.

## Facet Search And Study Completion Update - 2026-07-16
- Admin Questions now has per-facet string search for Materias, Cargos, Anos, and Concursos, so corpus facets can be audited beyond first-page pagination.
- Plan agenda blocks can now be marked/unmarked as studied; schedule item status and parent subject progress are persisted.
- Cargo facets remain raw corpus labels and are not reliable student-facing labels yet. Use them for diagnostics; the next product step is a resolver that maps human contest/cargo intent to likely corpus filters with user confirmation.


## Question Audit Scope Update - 2026-07-16
- Admin Questions now exposes Banca as a first-class filter and facet so the lab can test generation context by Materia + Banca before relying on cargo/orgao.
- Concurso search is useful as optional context refinement (examples: Pref Boa Vista, PETROBRAS area/cargo labels), but should not be the only or primary retrieval key.
- Cargo remains raw/diagnostic because corpus labels are abbreviated and inconsistent for human search.


## Banca Facet Normalization - 2026-07-16
- Banca facets are now canonicalized during facet refresh. PDF extraction noise before known banca names collapses into labels such as CEBRASPE (CESPE), CESGRANRIO, FGV, FCC, VUNESP, Instituto AOCP, IBFC, IDECAN, IADES, QUADRIX, FUNDATEC, SELECON, CONSULPLAN, FADESP, and FEPESE.
- Existing local banca facets were cleaned in-place without changing question rows. Verified CEBRASPE (CESPE): 428.896 and CESGRANRIO: 84.930.


## RAG Context Audit View - 2026-07-16
- RAG Lab now shows each recent retrieval as an expandable audit card with filters, corpus signature, linked AI logs, and the selected questions in retrieval order.
- Question audit cards include materia, banca, concurso, cargo, orgao, area, year, source id, page, source URL, and a statement preview so notebook/simulation context can be reviewed before trusting generation quality.
- Use this view to approve/reject the materia + banca retrieval strategy before building the next generation spec.

Validation completed:

- `npm.cmd run typecheck`: passed after the RAG audit UI changes.
- Browser/build smoke was not rerun because the machine is still critically low on disk space; latest check showed about 1.14 GB free on `C:`.

Remaining work:

- Generate a caderno and a simulado from the lab, then open `/admin/rag` and inspect the newest retrieval cards.
- Confirm that selected questions match the requested materia/topico and banca; treat concurso as helpful context only and cargo/orgao as diagnostic metadata.
- Reject any generated artifact if the retrieval includes unrelated subjects, wrong banca, missing image context, or question text that depends on an unavailable diagram.

Recommended next Spec Kit step: use `docs/next-spec-prompt.md` to specify the evidence-mapped generation quality slice only after these RAG retrieval logs look coherent for representative caderno and simulado samples.
## RAG Audit UI And Target Facet Direction - 2026-07-16
- RAG audit question cards no longer show source/page as primary fields because those are not useful for validating generated study context. Cards now prioritize materia, banca, concurso, cargo, orgao, area, year, and statement preview.
- Product direction: keep materia + banca as strong retrieval filters, use concurso/orgao/area as secondary scope, and treat raw cargo facets as diagnostic because they are often abbreviations such as `Ana`, `Tec`, `PPNS`, or `TST`.
- The next resolver should derive a normalized target-scope layer from existing imported metadata instead of mutating raw question rows: split slash-separated concurso paths, preserve raw values, add display labels/descriptions for high-volume siglas, and expose confidence/provenance for operator review.
- Avoid broad `ILIKE` scans on the million-row `questions` table during page render or ad hoc diagnostics; use facets/helper tables or indexed search tables.
## Corpus Target Scope Resolver Decision - 2026-07-17

- Decision: do not add normalized cargo/concurso/orgao directly as replacement columns on `questions` in the next slice. Existing question fields stay as raw imported metadata.
- Reason: TecConcursos/PDF metadata mixes abbreviations, orgao, area, specialty, and slash-separated labels. A single `Question.cargo` value cannot represent all valid target scopes, and one question may match more than one role/scope.
- Next data shape: add a compact normalized target-scope table plus a many-to-many question-scope match table. Store ids, normalized labels, aliases, counts, confidence, evidence, source fields, resolver version, and review status. Do not duplicate question body, alternatives, assets, or PDF data.
- First implementation step should be JSON-first: create a TecConcursos filter-harvest script that uses the same authorized browser automation family under `tools/tecconcursos`, opens `/questoes/filtrar`, inspects/searches `Orgao e cargo`, `Materia e assunto`, `Banca`, and other visible filters, then writes JSON snapshots and audit reports for review.
- Code finding: `tools/tecconcursos/src/extract-pdf-questions.mjs` currently derives `cargo` and `concurso` by splitting PDF header text around `/`. This explains why some human-readable cargo/area data appears under `concurso` or `areaEspecialidade` instead of `cargo`.
- Code finding: `src/import/question-import.ts` persists those parsed fields as raw question metadata, and `src/import/question-filter-facets.ts` materializes current raw facets from `questions`. The new resolver should reuse these as evidence, not overwrite them.
- Operational note: because local disk space is low, avoid rebuilding/importing the full corpus for this spec. Prefer small JSON harvests, compact helper tables, batched backfills, and resumable jobs.

Recommended next Spec Kit step: specify the Corpus Target Scope Resolver and TecConcursos Filter Harvest slice from `docs/next-spec-prompt.md` before changing Prisma schema or downloader behavior.
- Product-owner TecConcursos screenshot confirmed the filter UI exposes Materia e assunto, Banca, Orgao e cargo, Ano, Area (Carreira), Escolaridade, Formacao, Regiao, Favoritas, Enunciados, and Opcoes. The next harvester should treat these as filter families and start with the high-value ones, not only PDF-derived metadata.

## Spec 006 Handoff - 2026-07-17

Current status: implemented the audit-first foundation for Corpus Target Scope Resolver and TecConcursos Filter Harvest. Added `src/domain/target-scope.ts`, fixtures/tests, `tools/tecconcursos/filter-harvest.example.json`, and `tools/tecconcursos/src/harvest-filter-taxonomy.mjs` with the `harvest:filters` script.

Recent decision/change: raw `Question` metadata remains immutable evidence; the new resolver helpers and harvest snapshots are additive review artifacts. No Prisma schema changes or durable target-scope writes were added in this slice.

Latest validation:

- `npx.cmd prisma validate` passed.
- `npm.cmd run test -- src/domain/target-scope.test.ts` passed; because the repo test script includes `src/**/*.test.ts`, this executed 102 tests successfully.
- `node --check tools/tecconcursos/src/harvest-filter-taxonomy.mjs` passed.
- `node tools/tecconcursos/src/harvest-filter-taxonomy.mjs --config filter-harvest.example.json --dry-run --max-terms 1 --max-nodes 2 --total-node-limit 3` passed and wrote ignored local dry-run artifacts.

Remaining work: DB-backed audit, resolver dry-run mutation plan, Prisma models/migration, backfill worker, RAG refinement service changes, admin/lab UI diagnostics, live TecConcursos bounded harvest smoke, app typecheck/build, and browser smokes.

Recommended next Spec Kit step: continue `/speckit-implement` from the open tasks in `specs/006-corpus-target-scope-resolver/tasks.md`, starting with DB-backed audit and dry-run planning before any schema migration.
## Filter Match Audit Script - 2026-07-20

Current status: added a read-only DB-backed filter match auditor at `tools/tecconcursos/src/audit-filter-matches.mjs` and exposed it as `npm.cmd run audit:filter-matches` from `tools/tecconcursos`.

Recent decision/change: before creating normalized target-scope tables or mutating question mappings, compare current raw `questions.orgao_cargo`, `cargo`, `concurso`, and `banca` values against harvested TecConcursos `Orgao e cargo` paths and `Banca` labels. The auditor reports matched, weak, ambiguous, and missing candidates with evidence paths.

Latest validation:

- `node --check tools/tecconcursos/src/audit-filter-matches.mjs`: passed.
- `npm.cmd run audit:filter-matches -- --help`: passed.
- Small real audit attempt loaded 136269 official orgao/cargo nodes and 555 banca nodes, then stopped because local PostgreSQL refused connection on `localhost:5432`; `docker compose ps` also failed because Docker Desktop was not running.

Remaining work: start Docker/Postgres, run a small audit (`--facet-limit 20 --raw-limit 20`), inspect `summary.md`, then run a larger audit only if the sample matches look sane. Do not backfill or add durable target-scope tables until this report is reviewed.

Recommended next Spec Kit step: continue implementation from `docs/next-spec-prompt.md`, using the generated audit report as the gate for schema/backfill work.

Filter match audit validation update - 2026-07-20:

- Docker/Postgres was started and the read-only audit ran successfully with `npm.cmd run audit:filter-matches -- --facet-limit 20 --raw-limit 20 --raw-sample-rows 5000 --probe-limit 10`.
- Latest small report: `D:\ia-prova-data\tecconcursos\filter-harvest\audits\filter-match-audit-2026-07-20T17-31-56-370Z\summary.md`.
- Result: Banca facets matched 20/20; raw `orgao_cargo` sample produced 18 weak and 2 ambiguous candidates, with 0 misses after adding slash-segment acronym matching.
- Remaining risk: weak/ambiguous orgao/cargo candidates still need ranking/review, because subject-like child labels such as `Administração` can beat the intended organization path in some cases. No DB mutation is approved yet.

Filter search simulation script - 2026-07-20:

- Added `tools/tecconcursos/src/simulate-filter-search.mjs` and package script `npm.cmd run simulate:filter-search`.
- Purpose: validate how a user-entered filter term behaves across official TecConcursos filter paths and raw database evidence before creating normalized target-scope tables.
- The simulator compares each query against official `Orgao e cargo`/`Banca` paths, raw `questions` fields (`raw_payload.orgao_cargo`, `orgao`, `cargo`, `concurso`, `area_especialidade`, `materia_assunto`, `banca`), and `question_filter_facets` (`materia`, `cargo`, `concurso`, `banca`).
- Outputs go to `D:\ia-prova-data\tecconcursos\filter-harvest\search-simulations\...` as `summary.md` and `search-simulation.json`.
- Validation: `node --check tools/tecconcursos/src/simulate-filter-search.mjs` passed; `npm.cmd run simulate:filter-search -- --help` passed; smoke for `BB` generated `D:\ia-prova-data\tecconcursos\filter-harvest\search-simulations\filter-search-simulation-2026-07-20T20-22-29-558Z\summary.md`.
- Operational note: large multi-query simulations can pressure local Postgres; start with `--sample-rows 1000` or `5000`, then increase once the query set is useful.

## Status Update - 2026-07-21 - Filter Resolution Evaluation

Current status:

- Added read-only filter resolution evaluator for TecConcursos/user free-text search experiments.
- New files: `tools/tecconcursos/src/evaluate-filter-resolution.mjs` and `tools/tecconcursos/evaluate-filter-resolution.cmd`.
- New npm script in `tools/tecconcursos/package.json`: `evaluate:filter-resolution`.
- The evaluator compares three strategies without mutating the database: `free_all`, `orgao_cargo_banca`, and `materia_banca`.
- Reports are written to `D:\ia-prova-data\tecconcursos\filter-harvest\filter-resolution-evaluations\...`.

Recent decision/change:

- The product search should be treated as free text across banca, orgao, cargo, concurso, area/especialidade and materia, not as an orgao/cargo-only resolver.
- Banca can act as an AND constraint for guided strategies, while free search remains inclusive.
- Exact distinct question counts and broad example sampling should not scan `questions` directly; the local DB needs a search helper/index table first.

Validation:

- `node --check tools\tecconcursos\src\evaluate-filter-resolution.mjs` passed.
- `node -e "JSON.parse(require('fs').readFileSync('tools/tecconcursos/package.json','utf8')); console.log('package-json-ok')"` passed.
- `tools\tecconcursos\evaluate-filter-resolution.cmd --help` passed.
- `tools\tecconcursos\evaluate-filter-resolution.cmd --query "BB" --limit 6 --examples 0 --official-limit 20 --facet-limit-per-kind 30` passed and wrote `D:\ia-prova-data\tecconcursos\filter-harvest\filter-resolution-evaluations\filter-resolution-evaluation-2026-07-21T20-42-29-740Z\summary.md`.
- Attempting `--examples 2` still timed out, confirming that question examples need indexed/helper-table support rather than direct scans.

Remaining work:

- Add a durable/search-materialized helper table for normalized question searchable values and candidate official filter links.
- Use that helper to compute distinct question IDs for strategy comparisons and to sample real question examples quickly.
- Refine short-acronym ranking; current BB diagnostics still show known weak candidates such as musical `Bb` labels and derived aliases like `BBB`.

Recommended next Spec Kit step:

- Specify the normalized filter search index/helper table and backfill/evaluation workflow before using these mappings in product search or study generation.

### Filter Ranking Update - 2026-07-22

- `tools/tecconcursos/src/evaluate-filter-resolution.mjs` now reports facet match tiers: `exact_value`, `starts_with_full_phrase`, `contains_full_phrase`, and `substring`.
- `contains_full_phrase` was raised to a strong score (`0.93`) so values containing the complete normalized expression rank above weaker substring/token matches while still keeping materia results available lower in the report.
- Validation passed: `node --check tools\tecconcursos\src\evaluate-filter-resolution.mjs`.
- Updated evaluation passed and wrote `D:\ia-prova-data\tecconcursos\filter-harvest\filter-resolution-evaluations\filter-resolution-evaluation-2026-07-22T17-05-42-119Z\summary.md`.

### Filter Ranking Namespace Update - 2026-07-22

Current status: `tools/tecconcursos/src/evaluate-filter-resolution.mjs` now distinguishes strong contiguous phrase/parenthetical alias matches from weaker token-only and short-acronym matches, and reports the matched alias in each facet row.

Recent decision/change: official TecConcursos acronyms generated from nodes with parenthetical organizations are now namespaced as `ACRONYM ORGAO` (for example `PPNS PETROBRAS`, `PTNS TRANSPETRO`) instead of blindly matching the acronym everywhere. This keeps useful abbreviations while reducing false positives such as unrelated `PTNS`/`ASJ` labels.

Latest validation:

- `node --check tools\tecconcursos\src\evaluate-filter-resolution.mjs`: passed.
- Main evaluation passed: `D:\ia-prova-data\tecconcursos\filter-harvest\filter-resolution-evaluations\filter-resolution-evaluation-2026-07-22T18-57-11-052Z\summary.md` for `BB`, `Receita Federal`, `Petrobras`, and `Bacen`.
- Complementary evaluation passed: `D:\ia-prova-data\tecconcursos\filter-harvest\filter-resolution-evaluations\filter-resolution-evaluation-2026-07-22T18-57-09-753Z\summary.md` for `SRFB`, `Transpetro`, `PBIO`, `Petrobras Distribuidora`, and `BBTS`.

Remaining work: the evaluator still reports facet-count upper bounds, not distinct question totals. The next implementation gate is an indexed/helper search table that can return distinct question IDs and fast examples per query/strategy.

Recommended next Spec Kit step: specify the normalized indexed filter-search helper layer before applying these filters in product search or generation.

### Filter Resolution Check Wrapper - 2026-07-22

Added `tools/tecconcursos/run-filter-resolution-check.cmd` to rerun the current standard diagnostics from the repo root. It executes the main check (`BB`, `Receita Federal`, `Petrobras`, `Bacen`) and the complementary check (`SRFB`, `Transpetro`, `PBIO`, `Petrobras Distribuidora`, `BBTS`) with examples disabled and bounded facet/report limits. Validation: `cmd /c tools\tecconcursos\run-filter-resolution-check.cmd --help` passed for both underlying evaluator calls.

### Filter Resolution Ranking Follow-up - 2026-07-22

Adjusted `evaluate-filter-resolution.mjs` after comparing against TecConcursos screenshots: parenthetical aliases now rank strongly for any alias length, so `Tec (BBTS)`/`Ana (BBTS)` outrank more specific `BBTS/Perfil ...` facets for a broad `BBTS` query. Weak inside-word substring matches (for example `Bacen` inside `Barbacena`) now score low and are excluded from the main facet-count estimate. Validation passed with `node --check` and `tools/tecconcursos/run-filter-resolution-check.cmd`, writing reports `filter-resolution-evaluation-2026-07-22T21-27-52-096Z` and `filter-resolution-evaluation-2026-07-22T21-29-50-862Z`.

### Filter Resolution Petrobras Related-Alias Update - 2026-07-23

Adjusted `evaluate-filter-resolution.mjs` so official shallow candidates containing the searched phrase are preserved beyond the top-N official candidate limit. This allows a `Petrobras` query to expand through official TecConcursos paths such as `TRANSPETRO - Petrobras Transporte S.A.`, `PBIO - Petrobras Biocombustivel S.A.`, and `BR - Petrobras Distribuidora S.A.`. A short-query guard was also added so deep `BB` aliases such as musical instrument labels do not become strong aliases. Validation passed with `node --check`; focused run `evaluate-filter-resolution.cmd --query "Petrobras" --query "BB" --limit 12 --examples 0 --official-limit 40 --facet-limit-per-kind 80` wrote `D:\ia-prova-data\tecconcursos\filter-harvest\filter-resolution-evaluations\filter-resolution-evaluation-2026-07-23T05-15-05-457Z\summary.md`.

### Prompt Playbook For Filter Analysis And Study Generation - 2026-07-23

Current status: added `docs/prompt-playbook-filter-study-generation.md` using the project prompt-engineer workflow. It documents the proposed pipeline: deterministic candidate retrieval, filter analyzer model, deep-search analyzer model, deterministic study context packager, study plan generator, and caderno generator.

Recent decision/change: the next implementation should not feed broad noisy facet results directly into the generator. It should first compute distinct question candidates, then use a validated analyzer JSON response to choose primary/secondary/fallback/noise groups. Deep search should also produce cut-score, incidence, target accuracy, comfort accuracy, and time-to-points evidence before planning.

Latest validation: documentation-only change; no code tests required. The playbook is stored in git-tracked docs and the next Spec Kit prompt was updated to reference it.

Remaining work: specify the helper table, analyzer schemas, prompt assets, evidence persistence, benchmark reports, and admin/lab diagnostics before wiring the behavior into student-facing generation.

Recommended next Spec Kit step: run `/speckit-specify` from `docs/next-spec-prompt.md`, using `docs/prompt-playbook-filter-study-generation.md` as a source artifact.

### Prompt Assets For Filter And Study Models - 2026-07-23

Current status: added model prompt assets under `docs/prompt-assets/`:

- `README.md` for the common envelope and non-negotiables.
- `01-filter-candidate-analyzer.md` for primary/secondary/fallback/noise filter selection.
- `02-exam-deep-search-analyzer.md` for banca/incidence/cut-score/time-to-points evidence.
- `03-study-context-packager.md` for deterministic context packaging.
- `04-study-plan-generator.md`, `05-study-notebook-generator.md`, `06-simulation-generator.md`, and `07-supplemental-question-generator.md` for the generation stages already represented by current study contracts.

Recent decision/change: the model pipeline is now documented as analyzer-first. Generators should receive a compact, deduplicated, evidence-backed context package, not raw facet search results. The context packager remains deterministic application logic, even though it is documented beside the prompts.

Latest validation: documentation-only update. No runtime tests were required. The docs were cross-checked against current Prisma models (`Question`, `QuestionFilterFacet`, `AiGenerationLog`, `StudyPlan`, `StudyNotebook`, `Simulation`) and current study generation purposes (`study_plan_generation`, `study_notebook_generation`, `simulation_generation`).

Remaining work: convert these docs into versioned prompt builders and Zod schemas, add the indexed search helper with distinct `question_id` counts, persist analyzer/deep-search outputs for review, and update the evaluator to compare distinct local counts against TecConcursos benchmark counts.

Recommended next Spec Kit step: run `/speckit-specify` from `docs/next-spec-prompt.md` to specify the helper table plus analyzer/generator contracts as the next implementation slice.

### Filter Ranking Clarification - Petrobras Broad vs Compound - 2026-07-23

Recent decision/change: clarified the ranking rule for Petrobras queries. A broad query `Petrobras` should rank the direct `PETROBRAS - Petroleo Brasileiro S.A.` entity and direct `PETROBRAS` parenthetical cargo aliases above subsidiaries/related entities. `BR - Petrobras Distribuidora`, `PBIO`, and `TRANSPETRO` remain useful secondary related entities for the broad query. They should become primary only when the user types a more specific compound phrase such as `Petrobras Distribuidora`, `PBIO`, or `Transpetro`.

Latest validation: documentation-only clarification in `docs/prompt-playbook-filter-study-generation.md` and `docs/prompt-assets/01-filter-candidate-analyzer.md`; no runtime tests required.

## Spec 007 Indexed Filter Search Implementation Slice - 2026-07-23

Current status: deterministic foundation implemented, with DB-backed live smokes blocked because local Postgres/Docker is unavailable. Added `QuestionSearchValue`, helper extraction/backfill services, worker registration, deterministic grouping/search services, prompt builders/Zod schema exports, and deterministic study context packaging.

Recent decision/change: source fields stay as string constants rather than a Prisma enum for this slice. This keeps the helper table additive and flexible while ranking semantics are still being benchmarked. Raw `Question` metadata remains immutable; `QuestionFilterFacet.count` remains diagnostic only.

Latest validation:

- `npm.cmd run test`: passed, 119 tests.
- `npx.cmd prisma validate`: passed after rewriting `schema.prisma` as UTF-8 without BOM.
- `npx.cmd prisma generate`: passed.
- `npm.cmd run typecheck`: passed.
- `npm.cmd run build`: passed.
- `node --check tools\tecconcursos\src\evaluate-filter-resolution.mjs`: passed.
- Tiny worker dry-run command attempted: `npm.cmd run worker -- question_search_values -- --dry-run --limit 1 --progress-every 1`; blocked because Prisma cannot reach `localhost:5432`.
- `docker compose ps`: blocked because Docker Desktop daemon is not running.

Remaining work:

- Start Docker/Postgres, run `npx.cmd prisma migrate deploy`, then rerun the tiny helper dry-run and a tiny `--apply` backfill.
- Add helper-backed evaluator mode/report generation and run representative `Petrobras`/`BB` examples plus the full standard query set once helper rows exist.
- Add admin API/UI diagnostics and browser smokes after helper search has real DB coverage.
- Keep analyzer provider execution disabled or admin/lab-only until deterministic benchmark reports pass review.

Recommended next Spec Kit step: run `/speckit-specify` from `docs/next-spec-prompt.md` for the follow-up helper-backed evaluator/admin review gate after local Postgres is available and the first helper rows are backfilled.
### Spec 007 Migration Recovery - 2026-07-23

The first attempt to apply `20260723120000_question_search_values` failed because `migration.sql` contained a UTF-8 BOM before `CREATE EXTENSION`. The file was rewritten as UTF-8 without BOM, then `npx.cmd prisma migrate resolve --rolled-back 20260723120000_question_search_values` was run successfully, followed by `npx.cmd prisma migrate deploy`, which applied the migration.

Postgres-backed helper smokes now pass:

- `npm.cmd run worker -- question_search_values -- --dry-run --limit 10 --progress-every 1`: scanned 10 questions, planned 65 rows, created 0, updated 0, skipped 65.
- `npm.cmd run worker -- question_search_values -- --apply --limit 10 --progress-every 1`: scanned 10 questions, planned 65 rows, created 65, updated 0.
- Repeated apply with the same limit: created 0, updated 65, confirming resume-safe upsert behavior for the tiny sample.

Remaining gates: helper-backed evaluator/reporting for the standard query set, larger backfill strategy, admin diagnostics/API, browser smokes, and analyzer/generation integration after benchmark review.
### Spec 007 Helper Search Smoke - 2026-07-23

After a 10,000-question helper backfill sample, helper-backed search is directly testable with `tools/smoke-filter-search.ts`.

Backfill sample:

- Dry-run `--limit 10000`: scanned 10,000 questions and planned 66,372 helper rows.
- Apply `--limit 10000`: created 59,741 rows and updated 6,631 rows from the earlier 1,000-question sample.

Smoke command:

- `npx.cmd tsx tools\smoke-filter-search.ts --query Petrobras --query BB --query Bacen --page-size 3 --max-examples 2 --max-helper-rows 1000`.

Observed results:

- `Petrobras`: returned direct `PETROBRAS` orgao candidates with real examples in about 4.9s.
- `Bacen`: returned direct `BACEN` candidates with real examples in about 1.0s.
- `BB`: initially returned good examples but took about 49.8s because two-letter acronym search still used broad substring matching. `src/search/filter-search-service.ts` now routes <=2-character normalized queries through exact/token clauses instead of substring clauses; repeated `BB` smoke returned in about 1.0s with relevant Banco do Brasil examples.

Latest validation after the short-acronym search fix:

- `npm.cmd run test`: passed, 119 tests.
- `npm.cmd run typecheck`: passed.
- `npm.cmd run build`: passed.

Remaining gates: helper-backed evaluator/report files for the full standard query set, larger/batched backfill strategy before millions of rows, admin-only API/UI diagnostics, browser smokes, and lab-gated analyzer/generation integration after benchmark review.
### Spec 007 Helper Evaluator Report - 2026-07-24

Added `tools/evaluate-filter-search-helper.ts`, a helper-backed evaluator that writes Markdown and JSON reports under D: storage. The first standard report was generated at:

- `D:\ia-prova-data\tecconcursos\filter-harvest\helper-filter-search-evaluations\helper-filter-search-2026-07-24T02-57-26-691Z\summary.md`
- `D:\ia-prova-data\tecconcursos\filter-harvest\helper-filter-search-evaluations\helper-filter-search-2026-07-24T02-57-26-691Z\report.json`

Smoke conclusions:

- `Petrobras`, `Bacen`, `SRFB`, `Transpetro`, `PBIO`, `BBTS`, and `Direito Constitucional + FGV` returned coherent helper-backed examples from the 10k-question helper sample.
- `Receita Federal` now correctly returns 0 groups for the current sample instead of weak false positives containing only `Federal`; multi-word helper matching now requires the phrase or all query tokens.
- Direct database/Node reads show accents are correct in stored question text and generated report files. Mojibake seen in Git Bash/PowerShell previews is terminal rendering, not evidence of corruption for checked samples.

Validation after evaluator and multi-token fix:

- `npm.cmd run test`: passed, 119 tests.
- `npm.cmd run typecheck`: passed.
- `npm.cmd run build`: passed.

Remaining evaluator gates: add official TecConcursos count loading, divergence explanations, dedicated report-shape assertions, and a larger/batched helper backfill strategy before treating counts as product-quality benchmark numbers.
### Spec 007 Final Helper Evaluator Update - 2026-07-24

Adjusted multi-word helper search from strict all-token-only to a compact partial rule:

- strong match remains phrase match or all query tokens;
- weak partial match is allowed only when it covers at least two / about two-thirds of query tokens and the candidate label is no more than 2.5x the query token length;
- this blocks bad broad matches such as `Receita Federal` -> `Judiciaria/Oficial de Justica Avaliador Federal`, while still allowing compact human partials such as `analista administracao` against a short role label.

Generated updated helper-backed standard report:

- `D:\ia-prova-data\tecconcursos\filter-harvest\helper-filter-search-evaluations\helper-filter-search-2026-07-24T03-10-09-883Z\summary.md`
- `D:\ia-prova-data\tecconcursos\filter-harvest\helper-filter-search-evaluations\helper-filter-search-2026-07-24T03-10-09-883Z\report.json`

Final validation for this slice:

- `npm.cmd run test`: passed, 120 tests.
- `npm.cmd run typecheck`: passed.
- `npm.cmd run build`: passed.

Spec 007 status: deterministic helper/search/evaluator foundation is testable and validated on a 10k-question helper sample. Remaining work should be a follow-up benchmark/admin review gate: official TecConcursos count loading, divergence reporting, larger/batched backfill, admin API/UI, browser smokes, and lab-gated analyzer usage.
### Spec 007 Official Evidence Benchmark Update - 2026-07-24

Current status: the helper-backed evaluator now produces benchmark-style reports with official TecConcursos path evidence, helper version, local distinct top-candidate counts, official-count placeholders, divergence explanations, candidates, examples, and warnings. The deterministic search/evaluator slice is more testable and no longer only says "not official comparison yet".

Recent decision/change: official TecConcursos snapshots are loaded from D: when available. The current `orgao-e-cargo.json` and banca snapshot contain official filter paths, but not per-filter official question counts, so the report records `Top official count: unavailable` and explains the divergence as `official_filter_match_found_but_count_unavailable_in_snapshot`. This is intentional; we should not invent official numeric counts.

Latest benchmark report:

- `D:\ia-prova-data\tecconcursos\filter-harvest\helper-filter-search-evaluations\helper-filter-search-2026-07-24T03-35-03-543Z\summary.md`
- `D:\ia-prova-data\tecconcursos\filter-harvest\helper-filter-search-evaluations\helper-filter-search-2026-07-24T03-35-03-543Z\report.json`

Quality notes:

- `BB` official evidence now resolves to `BB - Banco do Brasil` without weak inside-token official matches like musical `Bb` labels.
- The report loaded 136,824 official nodes in the latest successful smoke.
- Local counts remain counts over the currently backfilled 10k-question helper sample, not whole-corpus product counts.

Latest validation:

- `npm.cmd run test`: passed, 121 tests.
- `npm.cmd run typecheck`: passed.
- `npm.cmd run build`: passed after evaluator/report changes.
- `node node_modules/tsx/dist/cli.mjs tools/evaluate-filter-search-helper.ts --page-size 3 --max-examples 2 --max-helper-rows 1000`: passed and wrote the latest standard report above.

Remaining work: find or create a TecConcursos official count source if numeric official/local divergence is required, expand helper backfill beyond the 10k sample, add admin API/UI diagnostics, run browser smokes, and keep analyzer/generation usage lab-gated.

Recommended next Spec Kit step: specify the official-count source plus admin review gate, or continue this spec with admin-only filter-search API/UI if numeric official counts are deferred.
