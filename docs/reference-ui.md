# Reference UI

## Prototype Source

- Lovable prototype repository: `references/ia-provado`
- Submodule URL: `https://github.com/guiduck/ia-provado.git`
- Prototype stack: TanStack Start, React, TypeScript, Supabase, Tailwind, GSAP.
- Original product prompt: app para brasileiros estudarem para concursos com planos de estudo gerados por IA, questoes estruturadas, revisao espacada, Anki, simulados, gamificacao, creditos, pagamentos e onboarding LGPD.

## Product Name In Prototype

O prototipo usa `ConcursAI` em telas e metadados. O repositorio principal se chama `ia-prova`. Antes de branding final, tratar `ConcursAI` como nome de referencia visual e `IA Prova` como nome do projeto.

## Design Direction

- Paleta base: fundo claro frio, verde/teal como cor primaria, azul esverdeado no gradiente, amber/gold para XP/gamificacao e status success/warning/destructive.
- Tokens principais no prototipo: `--primary`, `--secondary`, `--accent`, `--success`, `--warning`, `--xp`, `--sidebar`, `--chart-*`.
- Tipografia: Inter.
- Visual: confiavel, educacional, moderno, com bordas arredondadas e cards limpos.
- Landing: usa GSAP para animacoes de entrada e scroll; a direcao pode continuar, mas deve evitar excesso visual.
- App autenticado: sidebar fixa, cards de status, listas de estudo, players de questoes e feedback imediato.

## Screens Do Prototipo

### Public Landing

- Navbar com marca, funcionalidades, como funciona, planos, login e signup.
- Hero com promessa de passar no concurso com IA, CTA de cadastro gratis, creditos gratis e sem cartao.
- Secoes de funcionalidades, funcionamento, precos, CTA e footer.
- A pagina deslogada pode expor materiais de marca/design tokens/documentacao publica se isso for util.

### Login E Signup

- Login por email/senha mockado e botao Google visual.
- Signup com nome, email, senha, concurso-alvo e aceite de termos/LGPD.
- Promessa de 50 creditos gratis.

### Public Pages In Next

- `/landing` e a entrada publica atual; `/` redireciona para ela.
- `/login` e o login bootstrap admin temporario, ainda usando `ADMIN_BOOTSTRAP_EMAIL` e `ADMIN_BOOTSTRAP_TOKEN` ate auth real.
- `/pwa` comunica o app instalavel como direcao de produto; offline avancado, push e service worker ficam fora do escopo atual.
- `/leads` coleta nome, email, concurso alvo, notas opcionais e consentimento para medir interesse no periodo de testes.

### App Shell

- Sidebar com Dashboard, Plano de Estudos, Cadernos, Simulados, Anki Cards, Revisao, Estatisticas, Creditos, Perfil e Admin quando aplicavel.
- Rodape da sidebar exibe usuario, nivel, XP e creditos.
- Decisao: nao colocar link de design tokens no menu logado. Esse conteudo deve ficar na landing/docs, nao na area operacional do aluno.

### Dashboard

- Saudacao e concurso atual.
- Cards de questoes resolvidas, percentual de acerto, streak e nivel.
- Grafico simples de evolucao mensal.
- Revisoes pendentes.
- Desempenho por materia com meta/nota de corte.
- Ultimo simulado.

### Plano De Estudos

- Lista de planos ativos, limite por plano, criacao via IA.
- Dialogo seleciona concursos, horas por dia, data alvo e prompt livre.
- Detalhe do plano mostra materias em ordem da IA, prioridade, meta de acerto, notas de corte, agenda semanal/completa, subtópicos e geracao de cadernos por topico.

### Cadernos De Estudo

- Lista trilhas por concurso, com quantidade de materias, topicos e questoes.
- Geracao de trilha com IA por concurso.
- Detalhe por materia/topico.
- Player de topico com teoria curta, questoes, confirmacao, feedback, XP, explicacao e opcao de salvar como Anki.

### Simulados

- Tabs: meus simulados, ranking e gerar novo.
- Geracao por concurso e numero de questoes, consumindo creditos.
- Player com timer, progresso, feedback, XP, professor IA e tela final.
- Ranking ainda e placeholder no prototipo.

### Revisao

- Lista cadernos pendentes/concluidos.
- Tipos: 7 dias, 30 dias, 90 dias, custom.
- Player parecido com questoes, com conclusao e estatisticas.

### Anki

- Tela de cards totais, cards para revisar hoje e cards em dia.
- Estudo com flip card e respostas `Errei`, `Dificil`, `Facil`.
- Prototipo ainda usa mock nessa tela, embora existam queries reais para Anki.

### Estatisticas

- KPIs gerais, evolucao mensal, desempenho por materia, sugestoes IA e evolucao em simulados.
- Mistura dados reais de dashboard com mocks para secoes ainda nao migradas.

### Creditos E Assinatura

- Saldo atual, compra de creditos avulsos, comparacao Free/Pro e historico de pagamentos.
- Prototipo usa mocks visuais; dominio real ja tem `credit_transactions` e `payment_history`.

### Perfil

- Dados pessoais, concurso, edicao visual, nivel/XP, streak, questoes, conquistas e melhores rankings.
- Ainda usa mocks.

### Admin

- Estatisticas de concursos, questoes e usuarios.
- Coleta curada de questoes reais por concurso.
- Importacao manual de questoes via JSON.
- Lista jobs de scraping/coleta.

### Admin Inicial De Producao

- A primeira implementacao de producao usa a mesma direcao de app operacional com sidebar fixa e cards/tabelas simples.
- O admin atual cobre overview, import jobs, fila de revisao, explorer de questoes, RAG Lab e qualidade de questoes geradas.
- A fila de revisao e propositalmente uma fila de excecoes: questoes JSON licenciadas e estruturalmente validas entram aprovadas, enquanto problemas reais de parser/licenca/gabarito/asset podem exigir revisao.
- O explorer permite conferencia rapida do corpus por concurso, banca, materia/topico, status e origem, com alternativas, resposta e imagens associadas.
- O RAG Lab permite buscar contexto, inspecionar assinatura/cache, solicitar explicacao, gerar draft de
  questao e consultar logs de IA. A pagina de qualidade mostra estados `evaluating`, `promoted`,
  `retired` e `blocked` para questoes geradas.

## Production Notes

- Preservar a estrutura visual e os principais fluxos.
- Migrar gradualmente os mocks para dados reais.
- Corrigir encoding/copy antes de usar texto do prototipo diretamente, pois alguns arquivos exibem caracteres corrompidos.
- Substituir auth mockada por auth real.
- Substituir RLS aberta por politicas de usuario/admin.
- Nao deixar logica de creditos, pagamentos, ranking ou permissao no client.
- O app final deve priorizar telas operacionais, nao uma landing interna.

## Spec 003 UI Alignment Correction

A revisao de 2026-07-12 confirma que as telas do Lovable para `Plano De Estudos`, `Cadernos De Estudo` e `Simulados` sao a referencia principal para a proxima implementacao do aluno.

A tela de pratica livre por filtros pode existir no futuro, mas nao deve ser tratada como MVP principal. A experiencia central deve ser:

1. aluno gera ou abre um plano;
2. plano mostra materias/topicos em ordem didatica, com prioridade e motivo;
3. aluno gera/abre cadernos ligados ao plano;
4. caderno mostra teoria curta antes das questoes quando o assunto exige aprendizado;
5. aluno gera/realiza simulados para medir desempenho;
6. erros alimentam revisoes e a fundacao de respostas ja implementada.

Os labs de geracao sao admin-only: servem para testar prompt, saida estruturada, logs e persistencia antes de polir a UX final do aluno.
## Implemented Test Surface - 2026-07-12

The first production slice is intentionally smaller than the Lovable screens but points in the same direction:

- `/admin/study-lab` lets an admin generate mocked plans, cadernos, and simulados and inspect recent persisted artifacts/logs.
- `/plans` shows generated plans with ordered subjects, reasons, and dependency notes.
- `/cadernos` shows cadernos as ordered sections with theory before linked questions.
- `/simulados` shows generated simulations with fixed question order, quantity, timer metadata, and attempt count.

These pages are for product validation, not final polish. The next UI iteration should bring the Lovable navigation, detail/player states, prompts, loading/error states, and answer interactions into these routes.
## Study Experience Correction - 2026-07-13

The production student screens should not expose answer keys before a response/attempt state allows feedback. Admin/review surfaces may still show the answer key for curation. Notebook detail should be organized as a learning surface with `Teoria` and `Pratica` modes plus folder-like navigation by section/subtopic. The Lovable plan reference remains broader than the current mock slice: plan creation/detail must evolve into an agenda/grade using available study days, hours per day, target exam date, contest priorities, incidence percentages, and cumulative prerequisites.

## Spec 004 Student Study Experience Surface - 2026-07-13

The production student routes now cover the core Lovable-inspired path in a minimal operational form:

- `/plans`: student setup form for prioritized contests, banca hints/deep-search status and plan creation.
- `/plans/[planId]`: ordered plan detail with per-subject caderno generation/opening and generate-all-missing result reporting.
- `/cadernos/[notebookId]`: `Teoria` and `Pratica` views; practice mode persists answers through the existing practice foundation and only reveals correctness after submission.
- `/simulados/[simulationId]`: simulado detail with start/resume and recent attempts.
- `/simulados/[simulationId]/attempts/[attemptId]`: active attempt player with stable order, persisted answers, finish action and final score summary.

This is still a compact production surface, not the final polished agenda. The next UX slice should make scheduling denser and more Lovable-like: days/hours/date inputs, incidence, subtopic priorities and richer completion states.

## Spec 005 Lovable Alignment - 2026-07-14

The student surfaces now move materially closer to the local Lovable reference:

- A persistent left navigation shell surrounds private student pages on desktop and becomes a dismissible drawer on smaller screens.
- Plan setup collects up to three contest priorities, available weekdays, hours per day, target date, weaknesses, banca context, and a free instruction for the AI.
- Plan detail presents a dated agenda and an expandable Trilha de materias grouped by parent subject. Each subtopic exposes priority, target, incidence/context notes, prerequisite guidance, and a generate/open-caderno action.
- Caderno practice keeps the selected option visible after submission and shows Sua resposta plus Gabarito with both letter and text. Reload preserves completed-attempt feedback.
- Simulado generation is available to students through contest, banca, subject, quantity, and duration. Active attempts hide the answer key; completed attempts show the selected and correct alternatives with letters.
- The current theory view is still compact. Multi-page rich theory, media, deep-search jobs, and the full Lovable completion/progress polish remain later work.


## Lab Boundary Correction - 2026-07-15

This section supersedes the production labels used in the Spec 004 and Spec 005 notes above.

- `/plans`, `/plans/[planId]`, `/cadernos`, `/cadernos/[notebookId]`, `/simulados`, and attempt routes currently form an operational AI-generation lab with student-shaped flows.
- The lab exists to validate provider calls, RAG grounding, structured output, persistence, answer visibility, attempts, scoring, and generation quality.
- Passing a functional smoke on these routes does not approve their information architecture, visual fidelity, interaction polish, or copy for production students.
- The production student area must be designed and implemented from `references/ia-provado/`, including its persistent navigation, plan calendar, material trail, expandable subtopics, caderno entry points, simulation experience, review, Anki, and statistics hierarchy.
- Prototype values that are mock data must not be copied as facts. Production progress, accuracy, target scores, cut scores, and statistics must come from real persisted data or explicitly source-attributed evidence.
- Current services and contracts may be reused behind the future UI. Current lab presentation components are not the canonical design baseline.

Current lab-specific UI requirements are intentionally narrower: forms must be operable, errors recoverable, provider/mock provenance visible, generation inputs complete, and generated artifacts inspectable. Lovable-faithful visual acceptance begins only in the later production student slice.
