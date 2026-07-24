# Architecture

## Stack Planejada

- Frontend/UI: Next.js App Router, React, TypeScript, componentes reutilizaveis e design tokens derivados do prototipo.
- Backend/API: Next.js full-stack em TypeScript para rotas, server actions e endpoints de dominio, mantendo regras de negocio em fronteiras DDD (`src/domain` e servicos de aplicacao).
- Persistence: PostgreSQL como banco autoritativo, com Prisma como ORM preferencial.
- Vetores/RAG: `pgvector` no PostgreSQL como primeira camada de embeddings e busca semantica.
- Background work: filas, cron jobs ou workers TypeScript para importacao/scraping autorizado, embeddings, classificacao, geracao mensal de simulados, notificacoes e rotinas de revisao.
- IA: provedores externos como OpenAI, Anthropic ou Gemini chamados server-side, com respostas estruturadas, validacao Zod, logs de prompt/resposta/custo/versao e fallback.
- Deployment: Vercel para a aplicacao web; banco, storage, email, pagamentos e workers conforme decisao de infraestrutura.
- Prototype reference: `references/ia-provado`, criado com TanStack Start, Supabase, Tailwind, GSAP e Lovable AI Gateway.

## Referencia Do Prototipo

O prototipo atual usa:

- TanStack Router/Start e React
- Supabase client e migrations
- Edge Functions em Deno para fluxos de IA
- Tailwind 4 com tokens em OKLCH
- GSAP na landing page
- dados mistos entre Supabase real e mocks

Essa arquitetura e util para validar fluxo, mas a producao deve migrar para Next.js com camadas mais explicitas de dominio, validacao e seguranca.

Na producao, Deno e Edge Functions nao sao requisitos. Eles aparecem porque o prototipo Lovable usa
Supabase Edge Functions. A stack oficial passa a ser Next.js full-stack em TypeScript, PostgreSQL,
Prisma, `pgvector`, workers TypeScript e chamadas server-side para provedores de IA.

## Boundaries

### Frontend

Responsavel por telas, estados de carregamento, formularios, navegacao, players de questoes, feedback visual, graficos e interacoes. Nao deve carregar service role keys, regras de negocio sensiveis, logica de cobranca ou validacao final de saida de IA.

### Backend/App Services

Responsavel por autenticar usuario, validar permissao, chamar IA, validar schema de respostas, persistir dados, debitar creditos, registrar transacoes e publicar eventos de dominio.

### IA

IA deve retornar JSON estruturado ou stream controlado. Toda resposta precisa ser validada por schema antes de virar plano, questao, cronograma, explicacao persistida ou recomendacao. A IA nao deve fazer queries diretas no banco em nome do usuario; a aplicacao recebe a resposta, valida, transforma e persiste.

O padrao inicial e RAG, nao fine-tuning. O sistema deve manter questoes, explicacoes, teoria,
metadados de concurso/banca/topico e historico de desempenho no banco, gerar embeddings com um modelo
dedicado e recuperar apenas o contexto relevante antes de cada chamada. Mesmo quando um assunto tiver
entre 500 e 30000 questoes relevantes indexadas, o prompt recebe um subconjunto curado por similaridade,
diversidade, banca, dificuldade, qualidade e historico do aluno.

Estrategia inicial de modelos:

- modelo forte para gerar planos, recalcular rotas e criar questoes de alta qualidade;
- modelo mais barato para classificacao, tags, normalizacao, triagem e explicacoes simples;
- modelo dedicado de embeddings para vetorizacao;
- validacao Zod e logs de prompt, resposta, custo, latencia, modelo e versao de prompt.

### RAG, Cache E Logs De IA

A fundacao implementada usa OpenAI por papeis configuraveis de modelo: embeddings, modelo forte e modelo
barato. Os wrappers ficam server-side e sao mockaveis em testes; nenhum endpoint client-side recebe chave
de provider.

O texto de embedding e uma receita de dominio versionada. Mudancas na receita, modelo, texto base,
contagem aprovada, hashes agregados ou timestamps relevantes mudam a assinatura do corpus. `rag_retrievals`
reutiliza contexto apenas quando a requisicao e equivalente e a assinatura ainda bate; caso contrario, a
recuperacao vetorial e refeita e salva uma nova trilha auditavel.

As chamadas do RAG Lab registram `ai_generation_logs` com finalidade, modelo, prompt versionado,
contexto/retrieval, status, erro quando houver e saida validada. A geracao de questoes cria registros
`ai_generated`, mantendo origem separada de questoes importadas/reais.

### Banco

PostgreSQL deve manter o estado autoritativo: perfis, concursos, materias, topicos, questoes, respostas, revisoes, simulados, creditos, pagamentos, conquistas e jobs. Agregados podem ser recalculados ou materializados conforme performance exigir.

### Listagens Grandes E Agregados

Qualquer listagem potencialmente grande deve usar paginacao explicita, com total, pagina atual,
tamanho da pagina e ordenacao estavel. Limites silenciosos so podem existir como protecao interna,
nunca como UX principal. Telas admin nao devem executar varreduras amplas, `GROUP BY` ou contagens
caras sobre tabelas milionarias durante o render inicial; use indices, tabelas auxiliares/materializadas,
jobs de refresh em background e APIs paginadas.

### Frontend Governance

- Rotas publicas e privadas ficam registradas em `src/routes`, e redirects de auth permanecem em `src/middleware.ts`.
- O App Router usa route groups: `src/app/(public)` para `/landing`, `/login`, `/pwa` e `/leads`; `src/app/(private)` para `/admin`.
- `/` redireciona para `/landing`; `/admin/login` permanece como compatibilidade para `/login`.
- Componentes compartilhados nao triviais usam pastas PascalCase em `src/app/_components`, com `constants.ts`, `types.ts`, subcomponentes, `skeleton.tsx` e `error.tsx` quando fizer sentido.
- Componentes especificos de pagina ficam em `_components` dentro da propria rota.
- Formatadores e validadores reutilizaveis ficam em `src/utils/formatters` e `src/utils/validators`; regras de negocio continuam em `src/domain` ou em fronteiras de aplicacao.
- Logs de aplicacao passam por `log(scope, input, options?)` e `logError(scope, error, options?)` em `src/lib/logger`. Em desenvolvimento, o logger usa console estruturado; em producao, o adapter padrao e silencioso ate Datadog/Sentry serem conectados.
- O PWA baseline fica em `src/app/manifest.ts`; service worker, offline avancado e push sao escopo futuro.

### Jobs E Operacoes

Scraping/importacao de questoes deve ser separado da experiencia do aluno. Jobs devem registrar origem, status, total esperado, inseridos, duplicados, erros e timestamp. O produto deve tratar scraping de sites terceiros com cuidado juridico e tecnico; priorizar fontes publicas/oficiais, parcerias ou importacao curada.

Workers TypeScript tambem devem assumir tarefas de embeddings, classificacao em lote, deduplicacao
assistida, geracao de explicacoes, geracao/reuso de questoes, simulados mensais, notificacoes e
recalculo de trilhas de estudo. Requests do Next.js podem iniciar jobs e consultar status, mas nao
devem executar trabalho longo diretamente.

Jobs implementados nesta fundacao: `question_import`, `question_import_bulk`,
`question_filter_facets`, `question_embedding`, `corpus_snapshot_recompute` e
`generated_question_quality_evaluation`. O padrao de logs e `log(scope, input, options?)` /
`logError(scope, error, options?)`, com console apenas em desenvolvimento e producao silenciosa ate
Datadog/Sentry serem conectados.

Para detalhes do pipeline de ingestao, manifestos e restricoes de uso de fontes externas, ver `docs/question-ingestion.md`.

## Fluxos Criticos

### Geracao De Plano

1. Usuario seleciona concursos e informa disponibilidade/prazo/dificuldades.
2. Backend busca concursos, materias e topicos disponiveis.
3. IA retorna plano estruturado com materias, prioridade, meta e justificativa.
4. Backend valida o JSON, cria plano, vincula concursos e cria materias priorizadas.
5. Creditos e limites do plano sao conferidos e registrados.

### Geracao De Questoes

1. Backend recebe topico e quantidade.
2. Backend verifica primeiro questoes existentes ainda nao vistas pelo aluno.
3. Se faltar material, busca contexto por RAG: materia, concurso, banca, exemplos reais, explicacoes boas, dificuldade e historico do aluno.
4. IA gera questoes no estilo da banca, com resposta estruturada.
5. Backend valida alternativas, gabarito, dificuldade, explicacao, similaridade e duplicidade.
6. Questao e persistida com fonte clara, distinguindo real/importada/curada de gerada por IA.
7. Sistema registra quais questoes foram exibidas/respondidas por aluno para preservar novidade individual e permitir reuso global.

### Resposta De Questao

1. Usuario responde uma questao em caderno, revisao ou simulado.
2. Backend registra resposta, tempo, acerto/erro e origem da sessao.
3. Atualiza agregados de desempenho e XP.
4. Se erro, agenda revisoes de 7, 30 e 90 dias e oferece flashcard.

### Creditos E Pagamentos

Creditos devem ser ledger-based: toda compra, bonus, gasto, reembolso ou recompensa precisa virar transacao imutavel ou auditavel. O saldo exibido deve ser derivado ou reconciliado com esse historico.

## Riscos Arquiteturais

- RLS aberta no prototipo: producao precisa de politicas reais por usuario.
- Auth mockada no prototipo: substituir por auth real antes de qualquer dado sensivel.
- Dados mockados misturados com reais: producao deve separar claramente seeds, fixtures e dados do usuario.
- Saidas de IA podem falhar, alucinar ou retornar JSON invalido: schema validation e fallback sao obrigatorios.
- Questao real tem risco autoral/licenciamento: definir estrategia juridica e fonte antes de escalar scraping.
- Gamificacao e creditos afetam dinheiro: evitar logica client-side para saldo, recompensas e limites.

## Operational Notes

- O prototipo esta em `references/ia-provado` como submodule Git.
- A primeira implementacao escalavel deve iniciar a partir de specs, nao copiando diretamente todo o prototipo.
- Design tokens, navegacao, estados e copy do prototipo devem orientar a UI inicial.
- Rotas autenticadas nao devem expor link de design tokens; tokens podem ficar documentados/visiveis apenas na pagina deslogada ou documentacao.

## Study Orchestration Layer

A revisao de 2026-07-12 da spec 003 define uma camada explicita de orquestracao de estudo por IA. Essa camada fica acima da fundacao de questoes/RAG e acima dos servicos de resposta/revisao ja implementados.

Responsabilidades:

- gerar planos de estudo com materias em ordem didatica;
- gerar cadernos com teoria curta, secoes ordenadas, questoes e explicacoes;
- gerar simulados com conjunto estavel de questoes, timer e tentativa persistida;
- usar dependencias de materias/topicos para evitar fluxo aleatorio;
- selecionar contexto RAG limitado antes de chamar IA;
- validar saidas estruturadas antes de persistir;
- registrar `AiGenerationLog` para todo artefato aceito ou falho.

A interacao guiada com questoes pertence aos artefatos de estudo: cadernos usam `StudyNotebookAttempt`/`StudyNotebookAnswer`; simulados usam `SimulationAttempt`/`SimulationAttemptAnswer`.

### Admin Labs De Geracao

Os labs admin sao superficie interna para o dono do produto testar qualidade antes de liberar fluxos completos para alunos. Devem cobrir:

- geracao de plano;
- geracao de caderno;
- geracao de simulado;
- geracao de questoes suplementares.

Labs podem usar provider mockado ou real, devem mostrar prompt, saida estruturada, erros de validacao, log de IA e ids dos artefatos persistidos. Eles nao sao a UX final do aluno.

### Ordem Didatica

O sistema deve evitar a experiencia de sites que apenas puxam questoes aleatorias por concurso. Sempre que possivel, planos e cadernos devem usar `SubjectDependency` ou hints equivalentes para colocar pre-requisitos antes de materias acumulativas. Quando a ordem vier de inferencia da IA, a suposicao e o motivo devem ser persistidos.
## Study Orchestration Implementation - 2026-07-12

The implemented slice adds server-side study services under `src/study`:

- `generation.ts` wraps a mockable provider, validates structured output, and writes success/failure `AiGenerationLog` records.
- `plans.ts`, `notebooks.ts`, and `simulations.ts` convert validated AI output into persisted Prisma records.
- `src/domain/study-orchestration.ts` centralizes prompt versions, safe request summaries, bounded context, didactic ordering, and question-source preference.

The admin test surface is `/admin/study-lab`. It is admin-private, uses mocked generation, and writes real study plans, cadernos, simulados, and logs. Minimal private student pages now exist at `/plans`, `/cadernos`, and `/simulados` so the persisted artifacts can be inspected without waiting for the final Lovable-quality UX.

Local database migration application was not completed in this run because Docker Desktop/Postgres was unavailable. `npx.cmd prisma validate`, `npx.cmd prisma generate`, full tests, typecheck, and production build all passed.
## Contest Context And Deep Search - 2026-07-13

The student UX should not ask the student to know every exam-board detail upfront, but deep search must be explicit rather than automatic by default. Plan setup should include assisted contest context:

- limit the first UX to at most three target contests;
- support priority dropdowns `1`, `2`, and `3`, with defaults `1`, `2`, `3`, allowing ties and normalizing all-equal non-1 values to equal priority `1`;
- auto-fill the banca input from the most recent known exam for that contest and show a clear note/warning that it should be manually verified;
- allow manual banca editing unless deep search is enabled;
- provide a checkbox/control for deep search near the banca input; when checked, disable the input and run a server-side search for the most relevant next-exam banca;
- if no next banca is published, fall back to the most recent previous banca with a warning and source note;
- if neither can be found confidently, keep the field unresolved, show an error/warning icon, and allow manual correction by unchecking deep search;
- carry contest, cargo, banca, request date, known exam recency, subject, subtopic, and priority into RAG retrieval, duplicate checks, generated-question metadata, and notebook/simulation selection.

The retrieval layer must avoid broad corpus scans. Deep search and metadata refresh should be explicit server-side actions/jobs with cached/source-attributed results, not work done during normal page render.
## Study Experience Architecture Note - 2026-07-13

Student study screens follow a no-answer-leak rule: answer keys stay hidden in caderno and simulation previews until the student submits an answer, completes an attempt, or opens an allowed review state. Admin components may keep answer visibility enabled for curation. Notebook detail now has separate theory/question surfaces; future services should generate full section-level theory and link it to caderno questions rather than attaching a short theory snippet above every question.

The next planning service should produce an agenda/grade from availability inputs: available days, hours per day, target exam date, contest priority, subject/subtopic incidence, and cumulative prerequisites. These ranking and scheduling rules belong in `src/domain` or application services, with UI pages only orchestrating the workflow.

## Spec 004 Student Study Experience Implementation - 2026-07-13

The student study experience now has explicit application services on top of the study-orchestration foundation:

- `src/study/contest-context.ts` owns plan setup normalization, mocked plan creation and bounded banca discovery from curated/cached exam scope metadata.
- `src/study/notebook-player.ts` creates or resumes a `StudyNotebookAttempt` and stores `StudyNotebookAnswer` records directly against caderno questions.
- `src/study/simulation-attempts.ts` owns start/resume, answer upsert, finish, scoring and reload-safe snapshots for simulado attempts.
- `src/study/provider-mode.ts` resolves provider diagnostics server-side for admin visibility without exposing secrets.

Routes remain private through the existing `/plans`, `/cadernos`, and `/simulados` private prefixes, so `/simulados/[simulationId]/attempts/[attemptId]` inherits the centralized middleware boundary. Server Actions derive ownership from `requireCurrentUserId()` and pass `userId` into application services.
### Caderno Vs Practice Boundary

The caderno player is part of the guided study domain. It keeps caderno state under `StudyNotebookAttempt` and `StudyNotebookAnswer`; simulado state stays under `SimulationAttempt` and `SimulationAttemptAnswer`.

## Spec 005 Provider, RAG And Student Shell - 2026-07-14

- Student generation resolves the provider only on the server. Mock remains an explicit development mode; real requires configuration and cannot silently persist mock output when fallback is disabled.
- The OpenAI adapter reuses src/lib/ai/openai-text.ts, validates structured JSON with Zod, and records safe AiGenerationLog summaries. Provider keys, raw system prompts, and raw RAG payloads never cross into client components.
- src/study/study-rag.ts creates bounded, stable retrievals from approved questions. Reuse requires equivalent use case, query, scope, filters, and corpus signature; weak context produces an explicit warning.
- Plan, caderno, and simulado generation carry the RagRetrieval id into generation logs. Imported/approved questions are preferred before supplemental generation.
- Private student pages now share StudentAppShell, providing persistent desktop navigation and a mobile drawer. The existing admin shell remains responsible for /admin.
- Rich plan scheduling is generated as dated, one-hour blocks from weekdays, hours per day, target date, contest priorities, incidence, and prerequisites. Rich per-block metadata is serialized into the existing schedule notes JSON while scheduledFor remains queryable; no Prisma migration was necessary for this slice.


## Strict Structured Output Correction - 2026-07-14

The OpenAI text boundary now converts each Zod contract to strict OpenAI JSON Schema with zod-to-json-schema. A compatibility normalizer converts legacy boolean exclusiveMinimum/exclusiveMaximum markers into numeric JSON Schema limits before the request. This prevents provider output from inventing enum values, stringifying numbers, or renaming required fields while retaining the final Zod parse as the application trust boundary. Safe provider errors include only the bounded provider message and status; prompts, keys, and RAG context remain excluded.


## Generation Lab Reliability - 2026-07-15

- `generateStructuredOutput` supports a use-case normalizer before final Zod parsing. Study generation removes optional object properties returned as `null` while preserving arrays and required validation; this handles provider JSON that is semantically absent but violates optional-field contracts.
- Study generation failures are classified into permission, authentication, quota, validation, configuration, approved-context, input, and generic generation categories. Routes expose a safe recoverable message and generation log id, never provider credentials, prompts, or raw RAG context.
- `QuestionFilterFacet` now materializes `banca` in addition to existing bounded facets. Student-shaped lab forms use these prepared values with free-typing fallback and do not scan the question corpus during render.
- Current student-shaped routes are lab adapters over study services. Production student presentation remains a separate future boundary driven by the Lovable reference.

## Target Scope Resolver Boundary

Spec 006 starts as an audit-first boundary: TecConcursos filter snapshots and resolver helpers produce review artifacts before durable schema/backfill work. Raw imported question fields remain immutable evidence. RAG retrieval must continue to anchor on materia/topic plus canonical banca; approved high-confidence target scopes may become secondary refinement only after DB-backed audit and review.
## Indexed Filter Search Helper - 2026-07-23

Spec 007 adds a deterministic search-helper boundary before any analyzer-backed generation. `QuestionSearchValue` is a compact, rebuildable read model over immutable `Question` metadata. It stores source field, raw value, normalized value/hash, tokens, aliases, priority, compact evidence, and helper version. It intentionally does not copy statements, alternatives, assets, PDFs, or large raw payloads.

Search flow is helper-first: query indexed helper rows by normalized phrase/tokens and strategy (`free_all`, `orgao_cargo_banca`, `materia_banca`), group candidates deterministically, compute distinct `question_id` counts, then join `Question` only for bounded examples. `QuestionFilterFacet.count` remains diagnostic and must not be treated as a product count.

Prompt/analyzer code remains lab-gated. The implemented prompt builders and Zod schemas validate deterministic candidate analysis and deep-search evidence contracts, but real provider execution is still deferred until helper-backed benchmarks and admin review are available.