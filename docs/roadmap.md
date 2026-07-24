# Roadmap

Este arquivo descreve a direcao estavel do produto. Para status de execucao, veja `docs/handoff.md`.

## Phase 1. Foundation Documentation

Goal:

- Consolidar a visao do produto, dominio, arquitetura, UI de referencia e proximas specs.
- Registrar o prototipo Lovable como fonte de referencia em `references/ia-provado`.

Status:

- Em andamento.
- Documentacao inicial preenchida a partir do prompt original e do estudo do prototipo.
- Submodule do prototipo adicionado em `references/ia-provado`.

Gate:

- Docs revisados pelo dono do produto.
- Nome/branding inicial decidido: IA Prova vs ConcursAI.
- Primeira spec de fundacao aprovada.
- Constituicao atualizada com a stack oficial: Next.js full-stack em TypeScript, PostgreSQL, Prisma, `pgvector`, workers TypeScript e RAG.

## Phase 2. Production App Bootstrap

Goal:

- Criar a aplicacao Next.js escalavel com shell autenticado, tokens visuais, rotas base e infraestrutura inicial.
- Implementar onboarding, auth real, aceite LGPD, perfil e selecao de concurso-alvo.
- Configurar PostgreSQL, Prisma, schema base, validacao Zod, logging de IA e base para workers TypeScript.

Status:

- Iniciado parcialmente pela fundacao de banco de questoes/admin.
- A spec `002-frontend-architecture-governance` foi implementada em 2026-07-01: logger compartilhado,
  route registry, route groups `(public)`/`(private)`, `/landing`, `/login`, `/pwa`, `/leads`, manifest
  PWA, persistencia de leads, componentes compartilhados reorganizados e extracao das paginas admin
  mais longas.
- A spec `001-question-bank-rag-foundation` tambem foi concluida em 2026-07-01 para embeddings,
  snapshots de corpus, recuperacao RAG, RAG Lab, logs de IA e feedback de questoes geradas.
- Proximo passo funcional recomendado: orquestracao de estudo por IA usando o banco/RAG implementado, com geracao de planos, cadernos e simulados em ordem didatica. Auth/onboarding real continua como risco de bootstrap.

Gate:

- Next.js rodando localmente.
- Auth real substitui mock auth.
- Usuario consegue criar conta, aceitar termos, escolher concurso e receber creditos iniciais.
- Menu logado contem apenas areas operacionais do aluno/admin.
- Rotas publicas/privadas ficam registradas explicitamente e redirects de auth permanecem no
  middleware.
- Logs de aplicacao passam por logger compartilhado, com desenvolvimento usando console e producao sem
  console output por padrao.
- Componentes frontend nao triviais seguem pastas PascalCase, composition pattern e separacao de
  constants/types/utils/domain rules.
- Prisma migrations rodam contra Postgres local.
- Contratos Zod protegem entradas/saidas criticas.
- Pendente para completar o bootstrap de produto: auth real de usuario, signup/onboarding LGPD e
  provider operacional de auth/banco.

## Phase 3. AI Study Orchestration MVP

Goal:

- Implementar catalogo inicial de concursos/materias/topicos.
- Gerar plano de estudo com IA usando resposta estruturada e validada.
- Persistir plano, materias priorizadas, metas e agenda.

Status:

- Validado no prototipo, parcialmente iniciado na producao pela fundacao de banco/RAG e pela fundacao de interacao com questoes da spec 003. Em 2026-07-12, a spec 003 foi realinhada para planos/cadernos/simulados em vez de pratica aleatoria.

Gate:

- Plano salvo no banco.
- Limites por plano/creditos aplicados no backend.
- Usuario consegue abrir plano e ver materias, metas, agenda e progresso.

## Phase 4. Question Practice MVP

Goal:

- Criar player de questoes para topicos/cadernos.
- Registrar respostas, acertos, erros, tempo, XP e estatisticas.
- Criar explicacoes com IA e salvar historico.
- Reaproveitar questoes e explicacoes existentes antes de gerar novas.

Status:

- Validado no prototipo.
- Spec `003-student-question-practice-mvp` criada em 2026-07-11 para orientar o primeiro MVP de pratica do aluno sobre o banco/RAG existente.
- Plano tecnico `specs/003-student-question-practice-mvp/plan.md` criado em 2026-07-11 para orientar schema, contratos, UI, validacao e closeout do MVP.
- Tarefas `specs/003-student-question-practice-mvp/tasks.md` criadas em 2026-07-11, prontas para implementacao faseada com validacao e closeout.

Gate:

- Respostas persistidas.
- Erros alimentam revisoes.
- Dashboard reflete dados reais.
- `UserQuestionState` impede repeticao acidental para o mesmo aluno.
- Explicacoes salvas podem ser reutilizadas quando a mesma questao aparecer para outro aluno.

## Phase 5. Reviews, Anki And Simulados

Goal:

- Implementar revisoes de 7, 30 e 90 dias.
- Implementar flashcards tipo Anki.
- Implementar simulados personalizados e ranking inicial.

Status:

- Fluxos prototipados; algumas telas usam mocks.

Gate:

- Revisoes automaticas criadas por erro.
- Cards idempotentes por questao.
- Simulados debitam creditos e salvam resultado.

## Phase 6. Monetization And Gamification

Goal:

- Implementar ledger de creditos, compras, assinatura, recompensas, XP, niveis e achievements.

Status:

- UI prototipada; dominio parcialmente modelado.

Gate:

- Provedor de pagamento integrado.
- Saldo auditavel.
- Recompensas nao manipulaveis pelo client.

## Phase 7. Question Bank Operations

Goal:

- Criar operacao escalavel para banco gigante de questoes.
- Importar, deduplicar, classificar por concurso/materia/topico/banca e revisar qualidade.
- Gerar embeddings com `pgvector` para RAG por assunto, banca, dificuldade e similaridade.

Status:

- Prototipo tem admin, import JSON e seed curado que simula resultado de scraper.
- Ferramenta Playwright criada em `tools/tecconcursos` para fluxo autorizado de planejamento de cadernos e exportacao de PDFs com manifesto.
- Ferramenta simplificada para dois comandos principais: `plan`, que monta a fila de cadernos abaixo de 30000 questoes a partir das materias raiz, e `download`, que cria cadernos e baixa PDFs em lotes de ate 200 questoes.
- Ferramenta mantem retomada por ranges, contagens vindas do plano ou do runtime do caderno, registro explicito do proximo range pendente, skip de cadernos completos, retry por PDF e impressao no contexto visivel/autenticado.
- Download diferencia paginas `/imprimir` validas de telas reais de verificacao humana, evitando falso bloqueio quando a pagina imprimivel ja carregou normalmente.
- Planejador ajustado para casos-limite da arvore TecConcursos: itens folha grandes sem filhos entram como amostra aleatoria limitada a 30000 questoes via `Editar quantidades`; itens folha pequenos, como `Nutricao - Gastronomia`, devem voltar ao plano como cadernos diretos quando o Tec nao mostra filhos proprios.
- Auditoria de 2026-06-01 removeu alvos duplicados/mal-aninhados criados por leitura visual ampla demais da arvore, por exemplo `Direito Administrativo > Licitacoes e Contratos > Pregao`, quando `Pregao` e irmao do topico de licitacoes.
- Download reconhece filtros `Sem Classificacao` do TecConcursos para cadernos `QuestÃƒÆ’Ã‚Âµes sem classificaÃƒÆ’Ã‚Â§ÃƒÆ’Ã‚Â£o de assunto`, evitando falso erro `Filtro nao aplicado` quando o filtro correto ja aparece nos chips ativos.
- Download tenta `Todo o conteudo de ...` em topicos finais que sao pastas e reconhece contagens singulares como `uma questao encontrada`.
- Download agora valida se `GERAR CADERNO` realmente navegou para `/questoes/cadernos/<id>` antes de registrar a URL no manifesto; entradas antigas com `/questoes/filtrar` como URL de caderno sao descartadas e recriadas na proxima execucao.
- Checagem local de downloads adicionada para auditar manifesto, ranges e PDFs sem acionar o navegador.
- Extrator local criado para converter PDFs em JSONs verificaveis antes de banco, com campos de banca, orgao/cargo, ano, materia/assunto, pergunta, opcoes, gabarito, pagina e imagens.
- Extrator recupera imagens embutidas do PDF, salva assets em pastas `.assets`, registra `assets.images` e liga candidatos em `questions[].imagens`; cada imagem gera `.png` para conferencia e `.image.json` com base64/hash para importacao no banco, enquanto QR codes/imagens pequenas sao filtrados por limiar configuravel.
- Extrator agora processa a pasta revisada `data/questions` para `data/questions-json` com `npm run extract:questions`, e tambem aceita varias pastas alvo em uma unica execucao.
- Extrator tem atalho operacional `npm run extract:failed` para reprocessar PDFs listados no `_redownload-plan.json` (`zero_questions`, `question_count_mismatch` e `image_fallback`), evitando problemas de escape de caminhos Windows no Git Bash/MINGW.
- Ferramenta de reparo `npm run repair:blocked` mapeia PDFs salvos como pagina `403 - Nao autorizado`, security check ou acesso fora dos padroes e, com `--apply`, move PDF/JSON/assets para quarentena para que o download trate os ranges como ausentes e baixe novamente.
- Ferramenta de reparo `npm run repair:problem` mapeia PDFs zerados e parciais severos, movendo PDF/JSON/assets para quarentena para rebaixar ranges cujo conteudo veio incompleto. Fallback de imagem fica separado: as questoes sao salvas, mas a extracao de imagens precisa de alternativa ao `pdf-parse.getImage()` para PDFs onde o worker nao gera JSON completo.
- Downloader passou a validar ranges impressos pela contagem de links reais de questoes na pagina imprimivel e no PDF salvo, rejeitando PDFs parciais antes de atualizar o manifesto. O limiar padrao e `pdfQuestionUrlMinRatio = 0.95`.
- Banco Postgres local criado via Docker Compose, com schema inicial e importador recursivo de `.questions.json` idempotente para validar persistencia antes do app.
- Spec inicial criada em `specs/001-question-bank-rag-foundation/spec.md`, ampliando o proximo incremento de importador seguro para uma fundacao real de banco de questoes + RAG: imagens como `BYTEA` no PostgreSQL, embeddings com `pgvector`, snapshots de corpus para invalidar cache de recuperacao e reutilizacao segura de questoes geradas por IA.
- Plano tecnico criado em `specs/001-question-bank-rag-foundation/plan.md`, com arquitetura, dados, jobs, APIs, UI admin/lab, RAG, IA, migracao, validacao e closeout para orientar a geracao de tarefas.
- Tarefas criadas em `specs/001-question-bank-rag-foundation/tasks.md`, prontas para implementacao em fases com validacao e closeout.
- Implementacao concluida em 2026-07-01: T001-T074 concluidas. A fundacao criou o app Next.js de
  producao minimo, schema/migration Prisma inicial, contratos Zod, config, helpers de dominio,
  Postgres local com `pgvector`, import jobs persistidos, worker de importacao idempotente, APIs admin
  de import/review, rota de assets, UI admin inicial, bulk import com checkpoint, facetas paginadas,
  embeddings, snapshots de corpus, recuperacao vetorial/cache RAG, RAG Lab, AI logs, feedback e
  avaliacao de qualidade para questoes geradas. O bulk import completo foi concluido em 2026-06-30 com
  3.345.185 questoes no banco; o explorer admin usa `question_filter_facets`, indices `pg_trgm`, API
  paginada de filtros e paginacao explicita de resultados para evitar varreduras do corpus inteiro na
  navegacao.

Gate:

- Estrategia legal definida para fontes de questoes.
- Jobs observaveis com logs e retry.
- Admin consegue revisar importacoes e qualidade.
- Listagens admin grandes usam paginacao explicita, total visivel, ordenacao estavel e consultas indexadas/materializadas, sem limites silenciosos como UX principal.
- Pipeline alinhado a `docs/question-ingestion.md`, com manifesto, licenca/origem e deduplicacao.
- Pipeline persiste e serve assets de imagem associados as questoes, com revisao humana quando a associacao for apenas candidata por pagina.
- Assuntos com centenas ou milhares de questoes podem ser indexados integralmente, mas prompts de geracao recebem apenas subconjuntos recuperados por RAG.
- Recuperacoes RAG salvas so podem ser reutilizadas quando query/scope/filtros forem equivalentes e a assinatura do corpus relevante continuar igual.
- Questoes geradas por IA podem ser reaproveitadas entre usuarios quando validadas, marcadas como reutilizaveis e ainda novas para o usuario destino.
- Amostra ampla de PDFs convertida com baixa taxa de `parse_warnings`, antes de criar importacao persistente.
- Smoke test real do importador antigo gravando no Postgres local com schema Prisma/RAG passou com amostra contendo sidecar de imagem; UI admin inicial e review visual tambem foram validados. Bulk import completo com Postgres local tambem passou, incluindo retomada por checkpoint e observabilidade de progresso. Smokes de RAG/cache, AI Lab mockado, feedback de geradas e acesso admin tambem passaram em 2026-07-01.
- Smoke test autenticado confirma que `plan` preserva materias raiz em `rootNotebooks`, grava apenas alvos baixaveis em `notebooks` e que `download` retoma sem duplicar cadernos ja baixados.
- Smoke autenticado confirma que assuntos folha acima do limite, como `Lingua Portuguesa - Interpretacao de Textos`, geram caderno de 30000 questoes aleatorias e ficam marcados como amostra limitada no manifesto.
- Rechecagem de 2026-06-01 ainda deixa 6 cadernos incompletos e 14845 questoes pendentes; algumas pendencias exigem atualizar contagens pelo `plan`, outras devem ser recriadas apos descarte de URL invalida. O `plan` agora tambem usa erros/incompletos do `manifest.json` como fila de reparo, nao apenas o cache de `plan-progress.json`.

## Deferred / Non-Goals For First MVP

- Scraping massivo de plataformas privadas sem revisao juridica.
- IA fazendo queries diretas no banco.
- Ranking nacional totalmente confiavel antes de haver volume de usuarios.
- Sistema completo de assinatura antes de validar estudo guiado e retencao.





## Status Update - 2026-07-12

Spec 003 advanced from corrected plan to a frontend-testable AI Study Orchestration slice:

- Prisma schema/migration now model plans, cadernos, simulations, dependencies, attempts, and generation sources.
- Study services validate structured AI output, persist artifacts, and link `AiGenerationLog` records.
- `/admin/study-lab` can generate mocked plans, cadernos, and simulations for admin validation.
- `/plans`, `/cadernos`, and `/simulados` are private minimal student pages for inspecting generated artifacts.
- Remaining gates: apply migration after Docker/Postgres is available, browser-smoke the admin lab and student routes, implement supplemental generated-question persistence, and polish the student UX to match Lovable.
## Usability Correction - 2026-07-12

The study orchestration MVP now has navigable detail pages, not only admin summary tables:

- `/plans/[planId]` shows ordered subjects, schedule blocks, and dependency reasons.
- `/cadernos/[notebookId]` shows theory-first sections and linked approved questions.
- `/simulados/[simulationId]` shows timer metadata, fixed question order, and linked approved questions.

This is still a mock-provider validation slice. Real provider generation, supplemental question creation, and polished Lovable-grade players remain next gates.
## Study Orchestration Update - 2026-07-12

The MVP now demonstrates the core pedagogical rule more clearly: a plan can generate one notebook per subject, in plan order, and each notebook can include theory plus existing approved questions and supplemental `ai_generated` questions. The generated-question path is persisted and auditable, but the content is still produced by the mocked Study Lab provider unless real IA/RAG is wired in the next step.

Remaining gates: provider real/RAG for plan/notebook/simulation generation, browser smoke against migrated local DB, answer/player interactions, and Lovable-level UX polish.
## Study Notebook UX Update - 2026-07-13

The plan detail page now treats notebook generation as a per-subject action. Each subject in the didactic order can generate/open its own notebook, while a secondary action can generate all missing notebooks. This better matches the product goal: the learner advances through cumulative subjects intentionally instead of receiving every notebook at once.

Remaining gates: real IA/RAG provider wiring, browser smoke against migrated DB, and final Lovable-grade notebook/player UX.
## Study Context Matching Update - 2026-07-13

Notebook generation now treats plan context as part of question suitability. Reusing a question requires the subject plus available contest and banca filters to match the plan; otherwise the caderno should generate or request supplemental questions instead of borrowing from an incompatible context. Supplemental generated questions also persist subject/contest/banca metadata and include that context in duplicate detection.

Remaining gates: migrate this stricter context matching into the real IA/RAG retrieval path, add year/edition/exam-board history when modeled, and browser-smoke the flow against the local migrated DB.
## Product Context Decision - 2026-07-13

Plan setup should move from plain manual contest/banca fields toward assisted context discovery. The target UX supports up to three simultaneous contests, priority dropdowns 1/2/3 with ties allowed, banca autofilled from the latest known exam, optional deep search via checkbox/control, manual override when deep search is off, and subtopic-level planning. Common subtopics across selected contests are prioritized first, then primary-contest-only subtopics, then lower-priority contest-only subtopics. This is now a product requirement for future real IA/RAG integration.
## Architecture Decision - 2026-07-13

The scalable app should keep DDD-style boundaries. Product rules for study ordering, contest context, question reuse, generation contracts, and validation should live in `src/domain` or explicit application services. UI pages and server actions orchestrate the workflow, but domain/application services own the decisions so future changes stay testable.
## Study UX Correction - 2026-07-13

The student-facing correction now separates immediate UI safety from the next product block:

- Answer keys are hidden from caderno practice and simulation preview screens.
- Multiple-choice options render with stable labels beside the text.
- Caderno detail has `Teoria` and `Pratica` views plus folder-like section navigation.
- The remaining Lovable-grade gap is the study agenda: plan setup still needs days/hours/date/incidence inputs and the plan detail still needs a real schedule grid instead of only a subject list.

Next gates: implement the full student plan agenda flow from spec 004 tasks, then add notebook answer persistence and simulation attempts.

## Spec 004 Student Study Experience - 2026-07-13

Status:

- Student plan setup moved into `/plans` with up to three contest priorities, banca fields, bounded banca discovery status, mocked provider creation, and redirect to the persisted plan.
- Plan detail now treats caderno generation as idempotent per subject and reports generated/skipped/failed results for generate-all-missing.
- Caderno practice now uses `StudyNotebookAttempt` and `StudyNotebookAnswer` for delivery and answer persistence, keeping caderno progress owned by the caderno instead of any generic practice session concept.
- Simulados now have a persisted attempt player at `/simulados/[simulationId]/attempts/[attemptId]` with stable question order, answer persistence, finish action, score and reload-safe summary.
- Admin Study Lab shows provider diagnostics while keeping mocked generation as the complete default path and avoiding client-side secrets.

Gates that remain:

- Retry `npx.cmd prisma generate` after the Windows Prisma query-engine DLL lock is gone.
- Run interactive browser smokes for the complete create/generate/answer/finish flows with approved question data.
- Replace mocked study generation with real provider/RAG orchestration in a later slice, preserving the same Zod contracts and persisted logs.
- Expand plan scheduling into a richer agenda grid using available days, hours, exam date, incidence and subtopic-level priorities.

Non-goals preserved:

- No client-side provider secrets.
- No generic practice-session layer for cadernos; caderno progress belongs to caderno attempts, while simulados use simulation attempts.
- No broad initial-render scans over the question corpus.
## Admin Navigation Update - 2026-07-13

The admin sidebar moved to a retractable drawer overlay so admin pages keep the full content width across desktop and mobile. The local implementation mirrors shadcn Sheet/Drawer behavior without adding a dependency because this app currently has no shadcn/Radix package installed.

## Study Notebook Content Direction - 2026-07-13

Future caderno generation should explicitly support cumulative learning paths: a caderno section may link to prerequisite subjects/topics that should be studied first. Theory content should be modeled as richer multi-page explanation blocks with optional illustrations/media, not only a single short paragraph, while preserving the current `Teoria`/`Pratica` split and folder-like navigation.
## Spec 005 Phase 1 Domain Contracts - 2026-07-13

Spec 005 has completed its baseline/audit and domain-contract foundation. The app now has tested domain rules for provider policy, no-silent-mock fallback, incidence precedence, agenda ranking/capacity, study RAG hashing/reuse, generated-question freshness, answer visibility, and study-generation job idempotency/transitions.

Done now:

- Domain helpers live in `src/domain/study-generation.ts`.
- Rich provider/RAG/agenda/theory/generated-context/job contracts live in `src/domain/schemas.ts`.
- Implementation notes record provider, RAG, worker/job, UI extension points and the no-migration decision.

Gates that remain:

- Interactive browser smoke baseline from spec 004.
- Real provider adapter and safe diagnostics without client secrets.
- Study RAG context service with low-context warnings and corpus-signature invalidation.
- Rich agenda scheduler and persistence of capacity/deferred/incidence metadata where needed.
- Rich caderno theory pages, generated-question reuse before generation, simulation freshness rules, and job/status UX.

Non-goals for this slice:

- No provider API calls were added.
- No Prisma migration was added.
- No UI behavior was changed yet.

## Spec 005 Provider/RAG/Agenda Implementation - 2026-07-14

Completed in this implementation slice:

- real OpenAI provider adapter behind server-only configuration, with explicit no-silent-mock policy;
- bounded study RAG retrieval persisted and linked to plan, caderno, and simulado generation logs;
- richer plan input, dated agenda, capacity warnings, and expandable material/subtopic trail;
- per-subtopic caderno actions from the plan;
- student simulado generation backed by approved-question retrieval;
- persistent private student navigation;
- caderno and simulado answer feedback with stable alternative letter/text and completed caderno reload persistence;
- unit/service suite and TypeScript validation.

Remaining spec 005 gates:

- rich multi-page caderno theory and supplemental-question freshness/materialization coverage;
- long-running generation/deep-search/recalculation jobs and recovery UX;
- expanded Admin Study Lab provider/RAG/job diagnostics;
- route-level loading/error polish and the complete Lovable visual pass;
- production build and interactive browser smokes after local disk space is restored.

The implementation intentionally reused existing JSON fields and added no Prisma migration.


## Spec 005 Final Gate Update - 2026-07-14

Prisma client generation and the production build are no longer blocked. Browser validation confirmed persistent navigation, plan agenda/trail rendering, caderno answer/reload feedback, and simulado pre/post-finalization answer visibility.

The OpenAI boundary now uses strict JSON Schema and passed a live synthetic provider diagnostic. One manual product-owner gate remains for the real plan flow: submit /plans with the local RAG context, confirm redirect to the new plan, inspect an OpenAI succeeded AiGenerationLog, and then generate/open one caderno from the new material trail. Automated repetition of that external-data call was blocked by the environment policy.


## Phase 3 Lab Quality Gate Correction - 2026-07-15

This decision supersedes earlier wording that described `/plans`, `/cadernos`, and `/simulados` as accepted production student pages. They are student-shaped operational harnesses used to test real generation, RAG retrieval, persistence, answer visibility, scoring, and recovery behavior. Their current visual quality is not a production acceptance criterion.

Done now:

- Real OpenAI structured generation is active for student-shaped plan/caderno/simulado actions, with explicit mock provenance and no silent mock fallback in real mode.
- Bounded RAG retrieval is persisted and linked to successful generation logs.
- A real simulado and a real caderno were generated end to end in the browser and verified in the database.
- Plan inputs now include up to three priorities, assisted concurso/banca facets, available weekdays, hours/day, and required target date.
- Caderno generation actions work, answer feedback persists, and caderno lists/details expose aggregate accuracy.
- Provider permission/auth/quota/validation/configuration failures become recoverable product errors instead of development overlays.

Phase 3 gates before production student work:

1. A replayable benchmark set must evaluate plan, caderno, and simulado quality across representative concursos, bancas, subjects, and weak/strong RAG contexts.
2. Deep search must persist source URL/reference, publication/collection date, freshness, confidence, and conflict handling for banca, edital, incidence, and historical cut-score evidence.
3. Admin diagnostics must support prompt/model comparison, retrieved-evidence inspection, validated-output review, latency/cost tracking, and explicit approval/rejection notes.
4. Long deep-search, bulk generation, rich theory, embedding refresh, and full recalculation need queued jobs with idempotency, retry, progress, and failure recovery.
5. A product-owner quality gate must approve generation usefulness before the adaptive loop or production student UI begins.

Explicit non-goals for the current lab phase:

- Declaring the current lab UI production-ready.
- Treating `Meta IA` as a verified historical cut score.
- Reproducing Lovable mock statistics as real data.
- Building Anki, Revisao, Estatisticas, ranking, payments, or final student polish before generation quality is measurable.

After the quality gate, production student UX should be implemented from `references/ia-provado/` with dedicated browser/visual acceptance. Existing domain services may be reused, but the current lab components should not constrain that design.

## Facet Search Lab Update - 2026-07-16

Phase 3 lab diagnostics now include searchable corpus facets instead of relying only on preloaded top values. Plan setup accepts optional cargo/area per priority and passes selected cargos into generation/RAG context. This is intentionally a diagnostic improvement, not the final contest/cargo resolver.

Done now:

- Private bounded facet search endpoint for contest, cargo, banca, and materia.
- Shared searchable combobox that preserves free typing.
- Plan setup captures optional cargo per selected contest priority.
- Typecheck and full test suite passed after the change.

Gates that remain:

- Browser smoke against realistic searches and long-tail corpus values.
- Decide whether string search is enough or whether the next spec must implement deep-search-assisted contest/cargo resolution and user/operator confirmation.
- Production student UX remains deferred until generation quality and context resolution are measurable.

## Facet Search And Study Completion Update - 2026-07-16
- Added admin facet search to validate whether the imported corpus contains usable organization/cargo labels before committing to a student-facing chooser.
- Added persisted studied/not-studied agenda controls in the plan lab as prerequisite for replan validation.
- Finding: cargo/orgao facets are often abbreviations and should not be the final primary UX without an AI-assisted resolution and confirmation flow.


## Retrieval Strategy Update - 2026-07-16
- Short-term lab validation will prioritize Materia + Banca retrieval, with Concurso as optional narrowing evidence and Cargo as diagnostic only.
- The student-facing target setup should still store human-readable contest intent, but generation quality should first be evaluated without depending on brittle cargo facets.


## Banca Facet Normalization - 2026-07-16
- Retrieval by materia + banca is now more viable because banca facets are canonicalized instead of exposing PDF formula/symbol prefixes as separate bancas.
- Continue treating cargo as diagnostic; prioritize canonical banca plus materia for the next generation-quality lab.


## RAG Context Audit View - 2026-07-16
- Before expanding student UX, validate generated notebooks and simulations through the RAG Lab audit view: retrieved questions must match materia + banca, with concurso as optional context and cargo as diagnostic only.
- Next generation work should expose retrieval evidence alongside generated artifacts so poor context can be caught before evaluating the model output itself.
## Target Facet Resolver Direction - 2026-07-16
- The lab should not use raw cargo facets as the main student-facing target selector. Imported cargo labels are frequently abbreviations, while slash-separated `concurso` values and `area_especialidade` often carry the human-readable role/specialty.
- Next milestone should introduce a derived target-scope/search layer built from existing corpus metadata: raw orgao/concurso/cargo/area values remain immutable, while normalized display labels, split path segments, abbreviation descriptions, counts, and provenance are stored separately.
- Retrieval remains anchored on materia + banca, with resolved orgao/concurso/area as secondary filters and raw cargo only when confidence is high.
## Corpus Target Scope Resolver Next Spec - 2026-07-17

Decision for the next lab milestone:

- Keep existing imported `Question` metadata immutable. Current `cargo`, `orgao`, `concurso`, and `areaEspecialidade` are raw source fields, even when their names are imperfect.
- Do not duplicate or rebuild the large `questions` table just to normalize target labels. Disk space is constrained and auditability matters.
- Add a compact derived target-scope layer instead: normalized searchable scopes plus a many-to-many question-to-scope match table with evidence, confidence, resolver version, and review status.
- Build a TecConcursos filter-harvest script before any database migration. It should reuse the authorized browser automation patterns in `tools/tecconcursos`, visit the filter UI, inspect/search trees such as `Orgao e cargo`, `Materia e assunto`, and `Banca`, and save JSON snapshots/reports without downloading PDFs.
- Compare harvested filter paths with existing imported fields from `questions` and `QuestionFilterFacet`; only reviewed matches should become durable normalized scopes.
- Retrieval strategy remains: materia/topico + canonical banca first; resolved orgao/concurso/area/cargo scopes refine the context when confidence is high.
- Lab dropdowns should search by string and support incremental/infinite result loading, because the corpus has tens of thousands of long-tail target values.

This milestone should happen before production student onboarding/UX. It protects generation quality by making the selected target exam explainable and inspectable without pretending raw TecConcursos labels are already canonical.
### Spec 006 Target Scope Resolver Progress - 2026-07-17

The first audit-first slice is implemented: target-scope fixtures/tests, pure resolver helpers, harvest snapshot parsing/audit report shape, and a bounded TecConcursos filter-harvest CLI. Durable Prisma target-scope tables, backfill, RAG refinement, and admin/lab UI remain gated on reviewing harvest/audit evidence.
### Filter Match Audit Gate - 2026-07-20

The target-scope resolver milestone now has a read-only audit script for comparing harvested TecConcursos `Orgao e cargo`/`Banca` filters with current imported question metadata and facets. This is a pre-migration gate: the next durable schema/backfill work remains blocked until a representative audit report shows acceptable match quality and clear ambiguous/miss cases for operator review.

## Status Update - 2026-07-21 - Filter Search Evaluation

Phase 7 gained a read-only evaluator for TecConcursos filter resolution against the imported question corpus. It compares free inclusive search, orgao/cargo/concurso constrained by banca, and materia constrained by banca, writing local reports to D: storage.

Done now:

- Official TecConcursos filter harvest remains the source of candidate aliases.
- Current DB facets can be evaluated without mutating `questions`.
- The evaluator exposed two gates: short acronym ranking needs refinement, and direct broad scans over `questions` are too slow for examples/distinct counts.

Remaining gates:

- Create an indexed/materialized question search helper before shipping product search or using these mappings in generation.
- Compute distinct question counts through the helper table, not by summing facet counts and not by direct full-table ILIKE/OR scans.
- Add fast example sampling per query/strategy to validate relevance with real question rows.

Deferred:

- Elastic/OpenSearch remains a later option. First try PostgreSQL helper tables plus proper indexes/trigram/tsvector, because the current need is controlled local evaluation and product search MVP.

### Filter Ranking Namespace Update - 2026-07-22

The filter-search evaluation milestone now has stronger ranking diagnostics for contiguous phrases, parenthetical aliases, and namespaced official acronyms. `Petrobras` now ranks `PPNS (PETROBRAS)`/`PPNT (PETROBRAS)` as exact namespaced matches, and `Transpetro` ranks `PTNS (TRANSPETRO)`/`PTNM (TRANSPETRO)` without promoting unrelated same-acronym facets.

Remaining gates stay unchanged: create an indexed/materialized helper for distinct question counts and fast examples, then validate against TecConcursos counts before wiring the behavior into student-facing search or generation.

### Filter And Study Prompt Pipeline Direction - 2026-07-23

The next target-scope/search milestone now includes an LLM-assisted analysis layer, not only deterministic facet matching. Deterministic search should produce official filter/facet candidates, distinct counts, and examples; a filter analyzer model should select/suppress groups before retrieval; a deep-search analyzer should produce banca/incidence/cut-score/time-to-points evidence; study plan and caderno generators should consume compact validated context packages.

Done now: prompt/contract playbook added at `docs/prompt-playbook-filter-study-generation.md`.

Remaining gates: helper table with distinct `question_id` counts, validated analyzer JSON schemas, deep-search evidence persistence, and benchmark comparisons against TecConcursos counts before using this in student-facing generation.

### Prompt Assets For Filter And Study Models - 2026-07-23

The prompt pipeline now has versionable model assets under `docs/prompt-assets/`. The assets define the expected input/output shape for the filter candidate analyzer, exam deep-search analyzer, deterministic context packager, study plan generator, caderno generator, simulado generator, and supplemental question generator.

Done now:

- Captured the shared prompt envelope and non-negotiables for strict JSON, provenance, no invented counts, and `question_id` deduplication.
- Documented how filter/facet evidence should be classified into primary, secondary, fallback, and noise groups.
- Documented how deep-search evidence should produce banca confidence, subject incidence, cut-score, target accuracy, comfort accuracy, and time-to-points priorities.
- Documented generator inputs so study plans, cadernos, simulados, and supplemental questions consume compact selected context instead of raw noisy facet dumps.

Remaining gates:

- Convert prompt assets into production prompt builders plus Zod/JSON schemas.
- Implement the indexed helper table/backfill that can produce distinct question counts and examples.
- Persist deep-search evidence and analyzer decisions for admin review.
- Benchmark analyzer output against TecConcursos counts before wiring it into student-facing generation.

Deferred:

- Treating an LLM analyzer as the only relevance gate. Deterministic ranking, helper-table counts, and human-auditable evidence stay mandatory.

### Spec 007 Indexed Helper Foundation - 2026-07-23

Phase 7 now has the first deterministic indexed-helper implementation slice. `QuestionSearchValue` models compact searchable values per question/source field/helper version, with PostgreSQL trigram/token indexes in migration SQL. Domain services normalize, alias, rank, group, count distinct question ids, and sample examples only after helper candidate ids are bounded. Prompt builder/schema and context-package contracts are present, but real analyzer execution remains deferred.

Done now:

- Additive Prisma model and migration for `QuestionSearchValue`.
- Helper extraction/backfill service and `question_search_values` worker with dry-run default.
- Deterministic ranking/grouping/search service contracts and tests.
- Versioned filter/deep-search prompt builders, analyzer schemas, and deterministic context packager.
- Full tests, Prisma validate/generate, typecheck, and build pass.

Remaining gates:

- Local Docker/Postgres must be running to apply migration and run real dry-run/apply backfill smokes.
- Helper-backed evaluator reports must prove distinct counts, relevant examples, and expected ranking for the standard queries.
- Admin/lab review UI and browser smokes remain required before analyzer-backed generation can influence student-facing flows.
### Spec 007 Official Evidence Benchmark Update - 2026-07-24

Phase 7 now has a stronger helper-backed benchmark report. The evaluator loads TecConcursos official filter path snapshots, records helper/local distinct counts, shows official path matches, and explains divergence when official numeric counts are unavailable.

Done now:

- Helper report includes official node metadata, official match sections, local distinct top-candidate count, official count placeholder, divergence explanation, candidates, examples, and warnings.
- Report-shape coverage was added through a unit test.
- The full standard query set was rerun with the new report format under D: storage.
- Short official acronym matching was tightened so `BB` does not show weak official noise.

Remaining gates:

- Obtain or build an official per-filter question-count source before claiming numeric TecConcursos/local divergence.
- Backfill helper coverage beyond the current 10k-question sample before product-quality count decisions.
- Add admin-only API/UI diagnostics and browser smokes.
- Keep analyzer-backed generation lab-gated until benchmark/admin review passes.
