# Domain Model

Este modelo consolida a ideia original e o que o prototipo Lovable ja materializou em migrations, rotas e queries.

## Core Entities

### `User/Profile`

- Identifica o aluno.
- Campos esperados: nome, email, concurso atual, plano, creditos, XP, nivel, streak, total de questoes respondidas, total de acertos, aceite LGPD, perfil admin.
- Relacionamentos: planos de estudo, historico de respostas, revisoes, Anki cards, simulados, pagamentos, conquistas.
- Invariantes: usuario so acessa dados proprios; aceite LGPD deve ser registrado com data/versao dos termos.

### `LeadInterest`

- Interesse publico para testar o app durante o periodo de testes.
- Campos implementados: nome, email, concurso alvo, notas opcionais, rota de origem, consentimento aceito em e criado em.
- Invariantes: coleta minima, validada por Zod, sem IP ou user-agent bruto nesta fase; usada para estimar demanda e conversao antes da abertura para usuarios reais.

### `Concurso`

- Representa um concurso ou edital alvo.
- Campos esperados: nome, banca, cargo, ano, status ativo, metadados de edital.
- Relacionamentos: materias, notas de corte, planos de estudo, simulados.
- Invariantes: concursos usados por usuarios nao devem ser removidos sem estrategia de arquivamento.

### `Subject`

- Materia de um concurso.
- Campos esperados: nome, ordem, concurso.
- Relacionamentos: topicos, notas de corte, progresso no plano.

### `Topic`

- Topico estudavel dentro de uma materia.
- Campos esperados: nome, ordem, resumo teorico curto, materia.
- Relacionamentos: questoes e geracoes de caderno.

### `Question`

- Questao real, importada, curada ou gerada por IA.
- Campos esperados: enunciado, alternativas, indice correto, explicacao, fonte, banca, ano, dificuldade, topico, tipo de origem.
- Invariantes: alternativas e gabarito precisam ser validos; questoes geradas por IA devem ser identificadas como tal; questoes reais devem carregar fonte/prova. Questoes importadas de JSON autorizado entram aprovadas por padrao quando estrutura/licenca estao validas; duplicidade e imagem candidata sao metadados operacionais, nao revisao manual obrigatoria.

### `QuestionImportJob` E `QuestionImportFile`

- Operacao rastreavel de importacao de `.questions.json`.
- Campos esperados: fonte, tipo/licenca, caminho de entrada, status, cursor de retomada, totais de arquivos, inseridos, atualizados, duplicados, revisao, rejeitados, imagens e ultimo erro.
- Invariantes: importacao deve ser idempotente por hash de arquivo, identidade de fonte e hash normalizado de questao; rodadas repetidas nao devem duplicar questoes.

### `QuestionAsset` E `QuestionAssetAssociation`

- Imagens e outros assets vinculados a questoes.
- Campos esperados: tipo de armazenamento, bytes `BYTEA`, MIME, tamanho, sha256, dimensoes, caminhos de origem, pagina, status de associacao e evidencia do parser.
- Invariantes: base64 dos sidecars e apenas transporte; o app serve assets por rota backend estavel sem expor caminho local. Associacao candidata pode ser revisada, mas nao bloqueia automaticamente questoes importadas limpas.

### `QuestionExplanation`

- Explicacao persistida para uma questao, criada por IA, curadoria humana ou fonte autorizada.
- Campos esperados: questao, tipo, texto, modelo, versao de prompt, status de qualidade, custo, criado em.
- Invariantes: explicacoes podem ser reaproveitadas entre alunos; uma explicacao ruim deve poder ser substituida sem apagar historico/auditoria.

### `QuestionEmbedding`

- Vetor semantico usado para RAG e deduplicacao assistida.
- Campos esperados: questao, modelo de embedding, vetor `pgvector`, texto base, hash do texto, dimensoes, criado em.
- Invariantes: embeddings devem ser recalculaveis por versao de modelo; o banco relacional continua sendo a fonte autoritativa.
- Implementacao atual: o worker `question_embedding` grava vetores para questoes `approved`, usando receita
  de texto versionada que combina enunciado, alternativas, resposta, explicacao e metadados relevantes.

### `CorpusSnapshot` E `RagRetrieval`

- Snapshot de corpus e recuperacao RAG reutilizavel.
- Campos esperados: escopo/filtros, contagem aprovada, hashes agregados, versao de modelo/receita de embedding, assinatura do corpus, query normalizada e ids de questoes selecionadas.
- Invariantes: recuperacao so pode ser reutilizada quando escopo/filtros/caso de uso forem equivalentes e a assinatura do corpus continuar igual.
- Implementacao atual: snapshots agregam contagem, hashes, timestamps, modelo e receita; recuperacoes
  guardam contexto selecionado, diversidade, assinatura e metadados de cache para explicar por que um
  resultado foi reutilizado ou recalculado.

### `UserQuestionState`

- Registro de exposicao e estado da questao para um usuario.
- Campos esperados: usuario, questao, vista em, respondida em, acerto, origem da entrega, lote/caderno.
- Invariantes: novidade e individual por aluno; a mesma questao pode ser reutilizada para varios alunos sem aparecer repetida para o mesmo aluno fora de revisoes intencionais.

### `AIGenerationLog`

- Auditoria de chamadas de IA.
- Campos esperados: usuario ou job, finalidade, modelo, versao de prompt, entrada resumida, resposta bruta segura, resposta validada, custo, latencia, status, erro.
- Invariantes: nenhuma saida de IA usada no produto deve ficar sem rastreabilidade minima de modelo, prompt, custo e validacao.
- Implementacao atual: RAG Lab grava logs para explicacao e geracao de questoes, vinculando retrieval,
  prompt versionado, status e saida validada.

### `GeneratedQuestionMetadata` E `GeneratedQuestionFeedback`

- Metadados e votos de qualidade para questoes geradas por IA.
- Campos esperados: prompt/context hash, retrieval, modelo, validacao, similaridade, estado de qualidade, votos positivos/negativos e exposicao.
- Invariantes: questao gerada permanece `ai_generated`; feedback promove reutilizacao ou aposenta entrega futura, sem converter a questao em real/importada.
- Implementacao atual: feedback positivo/negativo e avaliado por thresholds configuraveis. Questoes
  promovidas podem ganhar entrega mais ampla; questoes aposentadas ou bloqueadas saem da distribuicao
  futura sem perder a trilha de auditoria.

### `StudyPlan`

- Plano gerado por IA ou configurado pelo usuario.
- Campos esperados: usuario, titulo, resumo, prompt original, horas por dia, data alvo, status ativo, modo de agenda.
- Relacionamentos: concursos, materias priorizadas, agenda, progresso.

### `StudyPlanSubject`

- Materia dentro de um plano.
- Campos esperados: nome, materia fonte, ordem, prioridade, meta de acerto, justificativa da IA, concursos relevantes, concluido em.
- Invariantes: ordem e prioridade devem ser interpretaveis pelo usuario.

### `StudyPlanSchedule`

- Agenda semanal recorrente ou cronograma completo.
- Campos esperados: plano, materia planejada, data ou dia da semana, horas, notas, concluido.

### `StudyPlanSubjectProgress`

- Progresso de uma materia do plano.
- Campos esperados: materia do plano, metas consecutivas atingidas, ultimo percentual, marcado manualmente, marcado automaticamente.
- Invariante: auto-conclusao deve depender de criterio explicavel, por exemplo duas tentativas recentes acima da meta.

### `ReviewNotebook`

- Caderno de revisao baseado em erros.
- Campos esperados: usuario, titulo, tipo `7days`, `30days`, `90days` ou `custom`, questoes, vencimento, status concluido.
- Invariantes: erros devem gerar revisoes periodicas; revisoes concluidas ficam no historico.

### `AnkiCard`

- Flashcard de repeticao espacada.
- Campos esperados: usuario, questao origem, frente, verso, materia, topico, proxima revisao, intervalo, facilidade, contagem de revisoes.
- Invariante: a mesma questao nao deve duplicar card para o mesmo usuario.

### `SimuladoAttempt`

- Tentativa de simulado.
- Campos esperados: usuario, concurso, titulo, total de questoes, data de inicio/fim, acertos, score, posicao no ranking, participantes.
- Relacionamentos: respostas do simulado.

### `SimuladoAnswer`

- Resposta dentro de uma tentativa.
- Campos esperados: tentativa, questao, alternativa selecionada, acerto.

### `CreditTransaction`

- Movimento de creditos.
- Campos esperados: usuario, tipo `purchase`, `spend`, `bonus`, `refund`, valor, descricao, saldo apos, data.
- Invariante: todo gasto, compra e recompensa deve ser rastreavel.

### `PaymentHistory`

- Historico financeiro.
- Campos esperados: usuario, descricao, valor, status, data de pagamento, provedor externo.

### `Achievement` E `UserAchievement`

- Conquistas e vinculo do usuario com conquistas recebidas.
- Campos esperados: titulo, descricao, icone, recompensa de XP, data de obtencao.

### `ScrapeJob`

- Execucao de importacao/coleta de questoes.
- Campos esperados: fonte, status, concurso, total alvo, inseridos, ignorados, inicio, fim, log.

### `WorkerJob`

- Execucao assincrona para tarefas longas.
- Campos esperados: tipo, payload validado, status, progresso, tentativas, erro, inicio, fim, idempotency key.
- Invariantes: importacao, embeddings, classificacao, geracao em lote, notificacoes e simulados mensais nao devem depender de request longa do app.

### `CutScore`

- Meta ou estimativa de percentual minimo por materia/concurso.
- Campos esperados: concurso, materia, percentual minimo, ano de referencia, notas, fonte, data de coleta.

## Invariants

- IA nunca deve persistir diretamente sem validacao de schema pela aplicacao.
- RAG deve recuperar contexto a partir de dados persistidos e embeddings, mas o prompt nao deve receber corpus inteiro quando houver centenas ou milhares de questoes no assunto.
- Questoes e explicacoes existentes devem ser reaproveitadas antes de gerar novas, respeitando o historico individual do aluno.
- Saldo de creditos nao deve ser alterado apenas no client.
- Historico de respostas e transacoes financeiras devem ser auditaveis.
- Questoes erradas devem alimentar revisoes de 7, 30 e 90 dias.
- Dados pessoais devem respeitar LGPD, com consentimento e meios futuros de acesso/exclusao.
- Admins podem operar catalogo e jobs, mas usuarios comuns nao podem ver dados de outros alunos.

## Open Questions

- Qual sera a fonte juridicamente segura da base gigante de questoes: provas oficiais, parcerias, licenciamento, scraping permitido ou conteudo gerado/curado?
- O nome publico sera IA Prova, ConcursAI ou outro?
- Qual provedor operacional deve hospedar Postgres/Auth/Storage mantendo Next.js + TypeScript + Prisma como stack de aplicacao?
- Como precificar creditos, assinaturas e recompensas sem incentivar abuso de geracao por IA?
- Qual criterio inicial define ranking mensal: concurso, banca, materia, score bruto, tempo ou combinacao?

## Spec 003 Revised Study Orchestration Entities

A revisao de 2026-07-12 corrigiu o foco: o produto principal persiste artefatos de estudo gerados por IA, com tentativas/respostas próprias para cadernos e simulados.

### `StudyPlan` revisado

- Representa um plano estruturado gerado por IA para um aluno.
- Campos esperados: usuario, titulo, resumo, prompt original, concursos alvo, horas por semana/dia, prazo, status, log de geracao e timestamps.
- Invariantes: o plano precisa explicar a ordem das materias e nao pode ser apenas uma lista aleatoria de assuntos.

### `StudyPlanSubject` revisado

- Materia/topico dentro do plano.
- Campos esperados: plano, nome, ordem didatica, prioridade, meta de acerto, horas estimadas, motivo da ordem, notas de dependencia e status.
- Invariantes: materias acumulativas devem aparecer depois dos pre-requisitos, exceto quando houver justificativa explicita.

### `StudyPlanScheduleItem`

- Bloco de agenda do plano.
- Campos esperados: plano, materia/topico, data ou dia recorrente, duracao, notas, status e conclusao.
- Invariantes: agenda deve ser derivada das prioridades, disponibilidade e prazo do aluno.

### `SubjectDependency`

- Relacao didatica entre materias/topicos.
- Campos esperados: origem, destino, tipo (`prerequisite`, `recommended_before`, `same_track`), fonte (`curated`, `ai_inferred`, `imported`), confianca e motivo.
- Invariantes: quando a dependencia for inferida por IA, o sistema deve guardar essa suposicao em vez de tratar como verdade silenciosa.

### `StudyNotebook`

- Caderno/trilha gerado para um plano, materia, topico ou prompt.
- Campos esperados: usuario, plano opcional, materia/topico, prompt original, escopo, status, log de geracao e timestamps.
- Invariantes: caderno e experiencia de aprendizado, nao apenas lote de questoes.

### `StudyNotebookSection`

- Secao ordenada dentro do caderno.
- Campos esperados: caderno, ordem, titulo, objetivo, materia/topico, razao de dependencia, teoria, questoes e status.
- Invariantes: teoria curta vem antes das questoes quando o objetivo e ensinar um topico novo.

### `NotebookTheoryBlock`

- Teoria curta persistida para uma secao.
- Campos esperados: conteudo validado, exemplos, versao de prompt, log de geracao e status de qualidade.
- Invariantes: teoria deve ser curta, contextual e ligada ao topico/questoes; nao deve virar apostila generica sem estrutura.

### `StudyNotebookQuestion`

- Vinculo ordenado entre uma secao de caderno e uma questao existente ou gerada.
- Campos esperados: secao, questao, ordem, fonte (`existing` ou `generated`), dificuldade e motivo da escolha.
- Invariantes: questoes existentes aprovadas devem ser reaproveitadas antes de gerar novas, quando forem suficientes.

### `Simulation`

- Simulado gerado para concurso/banca/escopo.
- Campos esperados: usuario, titulo, concurso/banca/escopo, quantidade, duracao, prompt original, status, log de geracao e timestamps.
- Invariantes: simulado precisa ter conjunto estavel de questoes e regra de tempo/resultado, diferente de pratica livre.

### `SimulationQuestion`

- Questao ordenada dentro de um simulado.
- Campos esperados: simulado, questao, posicao, fonte, peso/pontos e motivo da selecao.
- Invariantes: a ordem do simulado deve ser persistida para reload, tentativa e auditoria.

### `SimulationAttempt`

- Tentativa do aluno em um simulado.
- Campos esperados: simulado, usuario, status, inicio/fim, tempo gasto, acertos, total, score e analise final.
- Invariantes: tentativa nao deve depender apenas de estado client-side; precisa sobreviver reload.

### Relacao com respostas guiadas

A camada de planos e cadernos decide *por que* e *em que ordem* o aluno estuda. Caderno guiado registra progresso em `StudyNotebookAttempt` e `StudyNotebookAnswer`. Simulados registram progresso em `SimulationAttempt` e `SimulationAttemptAnswer`.
## Implementation Update - 2026-07-12

Spec 003 now has concrete Prisma models for the study-orchestration slice:

- `StudyPlan`, `StudyPlanSubject`, and `StudyPlanScheduleItem` persist generated plans, didactic subject order, priorities, target score, schedule blocks, assumptions, and `AiGenerationLog` links.
- `SubjectDependency` stores prerequisite/recommended-before hints with source, confidence, and reason so accumulated subjects can be ordered intentionally.
- `StudyNotebook`, `StudyNotebookSection`, `NotebookTheoryBlock`, and `StudyNotebookQuestion` persist cadernos as theory-first ordered sections with reusable existing question links and room for generated-question requests.
- `Simulation`, `SimulationQuestion`, and `SimulationAttempt` persist stable simulados with ordered question sets, timer metadata, scoring placeholders, attempts, and final analysis.

The first frontend-testable slice uses mocked admin generation to persist real records. Supplemental generated questions are still deferred: the services collect missing-question requests, but they do not yet create new `Question` rows through the generated-question pipeline.
## Study Context Decisions - 2026-07-13

Planning context is richer than a manual `banca` field:

- A study plan should support up to three simultaneous contests, represented with priority dropdowns `1`, `2`, and `3`. Defaults should be `1`, `2`, `3`, but ties such as `1`, `2`, `2` are allowed. If all selected contests have the same non-1 priority, normalize as all priority `1`.
- The banca input should be auto-filled from the most recent known exam for that contest, with a visible note/warning explaining that it came from the previous exam and should be manually verified.
- Deep search is an explicit opt-in control, for example a checkbox below/near the banca input. When enabled, the banca input is disabled and the backend searches for the most relevant next-exam banca; if none is published, it falls back to the most recent previous banca with a warning; if no reliable source exists, it leaves the value unresolved with an error/warning state.
- Cargo, contest, banca, request date, parent subject, subtopic, and plan priority all affect whether an existing question is suitable for reuse. The student should not need to fill an exam year manually; recency should be inferred from known exams and generation/request dates.
- Parent subjects and subtopics are not equivalent. Any parent subject may appear more than once in a plan when different subtopics have different priority, contest relevance, or dependency placement. `Lingua Portuguesa` was only an example.
- Question reuse should prefer recent/same-context questions. If another user generated questions for the same contest/cargo/banca context recently and no newer relevant exam happened, those questions can be reused. If a newer relevant exam exists or the gap is at least one year, new generation/retrieval should be considered.
## DDD Boundary Decision - 2026-07-13

The project should continue using a DDD-style separation:

- business rules, invariants, schemas, ordering logic, matching rules, and reusable domain decisions belong in `src/domain` or explicit domain/application service boundaries;
- UI routes and server actions should orchestrate use cases but should not hide core study-planning rules inside page components;
- infrastructure details such as Prisma, providers, RAG retrieval, imports, and workers should depend on validated domain contracts instead of becoming the source of business truth.
## Study Agenda Domain Note - 2026-07-13

Study plans must model scheduled learning at the subject/subtopic segment level, not only parent subject labels. Future scheduling logic should combine available days, daily hours, target exam date, contest priority, expected incidence percentage, and prerequisite order. Question and generated-content reuse must remain scoped to the plan context so similar parent subjects from different contests, cargos, bancas, years, or subtopics do not get mixed accidentally.

## Spec 004 Student Study Experience Model Update - 2026-07-13

`SimulationAttemptAnswer` is an additive persisted answer ledger for simulado attempts. It links a user-owned `SimulationAttempt` to a stable `SimulationQuestion`, stores the selected answer, correctness, elapsed time and answer timestamp, and enforces one current answer per attempt/question. Simulado answers may update in-place until the attempt is completed; completion snapshots score and final analysis onto `SimulationAttempt`.

Caderno answers intentionally use `StudyNotebookAttempt` and `StudyNotebookAnswer`. A caderno player creates/reuses `StudyNotebookAttempt`, stores answers in `StudyNotebookAnswer`, and links each answer to the original `StudyNotebookQuestion`.
## Caderno Attempt Correction - 2026-07-13

Caderno progress is not a practice session. The guided product flow is `StudyPlan` -> `StudyNotebook` -> `StudyNotebookAttempt` -> `StudyNotebookAnswer`.

`StudyNotebookAttempt` represents one student's run through a specific caderno generated from a plan/materia/topico. It stores status, start/completion timestamps, total questions, answered count and correct count.

`StudyNotebookAnswer` stores one current answer per caderno attempt/question pair. It links directly to `StudyNotebookQuestion` and `Question`, preserving the caderno's own order and section context.

Obsolete practice-session persistence was removed. Future casual simulados should use simulado-specific naming and persistence.

## Spec 005 JSON Reuse And Retrieval Linkage - 2026-07-14

No additive Prisma migration was required for the implemented slice.

- StudyPlan.availability stores selected weekdays, hours per available day, weekly capacity, target date, weaknesses, and the student's free prompt.
- StudyPlanScheduleItem.scheduledFor stores the date of each agenda block. Its existing notes field stores validated JSON metadata such as subtopic, incidence source/weight, contest relevance, capacity status, prerequisite note, and deferred reason.
- RagRetrieval persists the bounded selection, hashes, filters, and corpus signature used by study generation. AiGenerationLog.ragRetrievalId links the validated provider call to that retrieval.
- StudyNotebookAttempt lookup now returns the latest active or completed attempt. This preserves submitted answers and their feedback after completion/reload instead of creating a blank attempt.
- Selected answers can be stored as a label or legacy option text; the presentation formatter resolves either representation to a stable A) text form without changing historical rows.


## Lab Facets And Caderno Accuracy - 2026-07-15

- `QuestionFilterFacet.kind` includes `banca`. Banca values are materialized during facet refresh/backfill and queried with stable bounded ordering; free text remains allowed when no prepared value matches.
- Caderno accuracy is derived from owner-scoped `StudyNotebookAttempt` aggregates (`correctCount` divided by `answeredCount`). It is displayed as a badge only when at least one answer exists; otherwise the UI reports `Sem respostas`.
- A generated plan target has provenance. Mock targets are labelled mock; real-provider estimates are `Meta IA`; only curated or source-attributed deep-search evidence may be treated as a factual cut-score target.
- Successful real study artifacts retain both `AiGenerationLog` and `RagRetrieval` linkage so quality review can trace which bounded context supported the generated output.

## Facet Search And Cargo Context Note - 2026-07-16

`QuestionFilterFacet` remains the fast corpus hint layer. The lab now supports string search over contest, cargo, banca, and materia facets so operators can inspect long-tail values before deciding whether full deep-search contest/cargo resolution is required. Optional cargo selections from plan setup are preserved and passed as generation/RAG context, but they are not yet treated as verified official role resolution.

## Raw Facet UX Note - 2026-07-16
QuestionFilterFacet values are corpus-derived diagnostics. Cargo/orgao values may be abbreviations or source-specific labels, so product flows must treat them as evidence candidates rather than canonical student-facing contest/cargo names. A confirmed learner target should store the user's human-readable intent plus matched corpus filters and confidence/provenance.


## Retrieval Facet Priority - 2026-07-16
For study generation, use materia/topic and banca as the strongest structured retrieval keys. Concurso may refine the candidate set when it contains useful orgao/cargo labels from the source corpus. Cargo facets are treated as raw labels only until a resolver maps user-readable roles to corpus-specific abbreviations.


## Corpus Target Scope Resolver - 2026-07-17

The imported question row remains the immutable/raw audit record. Current `Question` metadata such as `orgao`, `cargo`, `concurso`, `areaEspecialidade`, `banca`, and `materiaAssunto` should be treated as source-derived raw fields, not canonical student-facing labels. Do not rewrite those columns as the first resolver step.

The next data layer should be additive and many-to-many:

- `CorpusTargetScope`: a normalized candidate target such as orgao, contest, career/role, area, specialty, or a composed display scope. It stores display label, normalized search text, aliases, optional description for abbreviations, source/provenance, confidence, and counts.
- `QuestionTargetScopeMatch`: links one `Question` to one or more `CorpusTargetScope` records with confidence, evidence, source fields used, resolver version, and review status.

This preserves auditability and supports cases where a single question belongs to more than one target scope. It also avoids duplicating the large `questions` table: the derived layer should store compact ids, hashes, labels, and evidence snippets, not question bodies or PDF assets.

Before adding durable mappings, create a TecConcursos filter-harvest artifact in JSON. The harvester should inspect the authorized filter UI, especially `Orgao e cargo`, `Materia e assunto`, and `Banca`, save raw tree/search nodes with counts and paths, and produce an audit report comparing those nodes to existing imported question metadata. Only reviewed mappings should be promoted to `CorpusTargetScope` / `QuestionTargetScopeMatch`.
## Target Scope Resolver Foundation

Spec 006 introduced the first non-durable target-scope domain layer. `src/domain/target-scope.ts` defines harvest snapshot parsing, normalized labels, raw slash-segment extraction, target-scope kind classification, candidate ranking, ambiguity detection, retrieval eligibility, and audit report shape. These helpers are additive and do not redefine raw `Question` metadata. Durable `CorpusTargetScope` and `QuestionTargetScopeMatch` tables are still planned, not yet migrated.
## Spec 007 Filter Search Helper Entities

### `QuestionSearchValue`

Additive helper/read model for indexed filter search. Each row links to one `Question` and one searchable source field such as `banca`, `orgao`, `cargo`, `concurso`, `area_especialidade`, `materia_assunto`, `raw_orgao_cargo`, `raw_payload`, or `target_scope`.

Fields implemented: raw value, normalized value, normalized value hash, tokens, aliases, source priority, optional compact official evidence, compact helper evidence, helper version, and timestamps. Uniqueness is scoped to `(question_id, source_field, normalized_value_hash, helper_version)` so interrupted backfills can resume without duplicating helper rows.

Invariants: raw `Question` metadata remains immutable; helper rows are rebuildable; counts must use distinct `question_id`; helper evidence must not duplicate question bodies, alternatives, image bytes, PDFs, or huge raw payloads.

### Analyzer And Context Package Contracts

Spec 007 also adds code-level contracts for filter candidate analysis, exam deep-search analysis, and deterministic study context packaging. Analyzer outputs may classify supplied deterministic candidates, but they cannot invent candidate ids, counts, source URLs, or question ids. The context packager is application logic and deduplicates question ids before generation receives them.