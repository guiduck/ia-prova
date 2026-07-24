# IA Prova

IA Prova e uma plataforma de estudo para concursos publicos brasileiros, guiada por IA, com foco em transformar bancos de questoes, editais e historico de desempenho em trilhas de estudo, simulados, revisoes espacadas, flashcards e recomendacoes acionaveis.

O projeto parte de um prototipo Lovable versionado como submodule em `references/ia-provado`. Esse prototipo e a referencia visual, de fluxos e de dominio para a futura aplicacao escalavel em Next.js.

## Contexto

O produto resolve uma dor comum de concurseiros: estudar apenas por questoes costuma ser eficiente, mas tambem caotico. O aluno sabe que precisa praticar, porem nem sempre sabe em qual ordem estudar, quais topicos priorizar, quando revisar erros, qual percentual precisa atingir por materia ou como medir evolucao ate a prova.

IA Prova combina:

- trilhas de estudo estruturadas por concurso, materia e topico
- questoes reais e questoes geradas em estilo de banca
- explicacoes teoricas curtas antes dos exercicios
- professor IA para comentar questoes
- simulados personalizados e simulados mensais com ranking
- revisoes de 7, 30 e 90 dias para questoes erradas
- flashcards no estilo Anki
- dashboard de desempenho, metas por materia e sugestoes de foco
- creditos, assinatura, recompensas por gamificacao e historico financeiro

## Referencia Atual

- Documentacao do produto: `docs/`
- Prototipo Lovable: `references/ia-provado`
- Template Lovable: `references/lovable-template`
- Spec Kit runtime: `.specify/`
- Specs futuras: `specs/`

## Ferramentas Locais

As ferramentas ficam em `tools/tecconcursos`. Pense assim:

- `config.local.json`: a lista do que queremos buscar.
- `plan`: olha a arvore do site e monta a lista certa.
- `download`: baixa os PDFs da lista.
- `extract:pdf`: transforma PDFs em JSON.
- `import:json`: coloca os JSONs no banco local.

Entre na pasta da ferramenta:

```powershell
cd C:\Users\guilherme\Downloads\ia-prova\tools\tecconcursos
```

Instale uma vez:

```powershell
npm install
npx playwright install chromium
```

### Comando 1: Planejar

Use primeiro. Ele nao baixa nada. Ele so descobre quais cadernos precisam existir.

```powershell
npm run plan -- --config config.local.json
```

Como explicar para uma crianca: ele olha uma caixa grande. Se a caixa tem ate `30000` questoes, ele fala "pode baixar". Se a caixa tem mais de `30000`, ele abre as caixinhas de dentro. Se uma caixinha tambem for grande demais, ele abre as caixinhas dela.

Resultado:

- `rootNotebooks`: guarda as materias principais.
- `notebooks`: vira a lista dos cadernos pequenos o bastante para baixar.
- `data/tecconcursos/plan-progress.json`: historico para continuar de onde parou.
- `data/tecconcursos/plan-retry.json`: filtros que falharam e serao tentados primeiro na proxima rodada.
- `data/tecconcursos/plan-report.json`: relatorio do que ele decidiu.

Se o site pedir verificacao humana, resolva no navegador aberto e aperte Enter no terminal. Ele usa o `plan-progress.json` para continuar. Se quiser recomecar do zero, apague `data/tecconcursos/plan-progress.json`.

### Comando 2: Baixar

```powershell
npm run download -- --config config.local.json
```

Ele pega a lista pronta e baixa os PDFs. Cada PDF tem no maximo `200` questoes, mas o ultimo pode ter menos.

O navegador vai abrir. Faca login se precisar e aperte Enter no terminal.

Ele vai:

- pular PDFs que ja existem;
- continuar de onde parou;
- criar cadernos novos;
- salvar tudo no `outputDir` do config, normalmente `data/tecconcursos`.

Se aparecer verificacao humana durante o download, resolva no navegador aberto e aperte Enter no terminal. Se ninguem apertar Enter por 3 minutos, ele recarrega a pagina sozinho e tenta continuar. Ele repete o mesmo caderno.
Se a interface do TecConcursos demorar para abrir a aba de impressao, o download tenta o mesmo PDF novamente antes de marcar falha.
O download imprime usando uma nova aba no navegador visivel/autenticado, evitando um Chromium headless separado que pode acionar verificacao de seguranca.
O script bloqueia o `window.print()` automatico da pagina de impressao; o PDF e salvo por automacao, sem depender do dialogo nativo do Chrome.
O `manifest.json` registra, por caderno, os PDFs existentes, `downloadedQuestionCount`, `lastDownloadedRange` e `nextMissingRange`; assim a proxima execucao retoma do primeiro range que ainda nao tem PDF valido.
O download tambem consulta o `plan-report.json` para recuperar a contagem planejada por topico/subtopico quando o config nao tiver esse numero; depois que o caderno existe, a contagem real lida no caderno tem prioridade.
A deteccao de verificacao humana procura frases especificas da tela de seguranca, para nao confundir termos de questoes como `verificabilidade` com bloqueio.
Se o reCAPTCHA aparecer durante a busca da arvore de materias, o download pausa imediatamente em vez de registrar falhas em cascata como `Nao encontrei o item visivel da arvore`.
Paginas normais de caderno/impressao têm prioridade sobre a deteccao de reCAPTCHA, e abas antigas de `/imprimir` sao fechadas antes da proxima impressao.

Uma pagina `/imprimir` que ja mostra o cabecalho do TecConcursos e URLs de questoes e tratada como imprimivel e segue direto para salvar o PDF.

Baixar em outra pasta nesta rodada:

```powershell
npm run download -- --config config.local.json --target-path "D:\QuestoesTec"
```

Nesse caso, os PDFs e o `manifest.json` dessa rodada vao para `D:\QuestoesTec`.

### Comando 3: Criar Cadernos Sem Baixar PDFs

Use quando voce quer so criar os cadernos no site.

```powershell
npm run download -- --config config.local.json --only-create
```

Com pasta destino diferente:

```powershell
npm run download -- --config config.local.json --only-create --target-path "D:\QuestoesTec"
```

### Comando 4: Baixar PDFs De Cadernos Ja Criados

Use quando os cadernos ja existem e voce quer so imprimir/baixar os PDFs.

```powershell
npm run download -- --config config.local.json --only-print
```

Com pasta destino diferente:

```powershell
npm run download -- --config config.local.json --only-print --target-path "D:\QuestoesTec"
```

### Comando 5: Testar Sem Fazer De Verdade

Use para ensaiar. Ele tenta passar pelo fluxo sem criar/baixar de verdade.

```powershell
npm run download -- --config config.local.json --dry-run
```

### Comando 6: Extrair Questoes Dos PDFs

Depois de baixar PDFs, transforme em JSON.

### Conferir Se O Download Esta Completo

Use sem abrir navegador. Ele confere o `manifest.json`, os ranges esperados por caderno e os PDFs existentes na pasta destino.

```powershell
npm run check:downloads -- --config config.local.json --target-path "C:\Users\guilherme\Downloads\ia-prova\data\questions"
```

Ele grava `download-check-report.json` na pasta destino e retorna erro se encontrar caderno sem manifesto, PDF faltando ou PDF muito pequeno.

Um PDF:

```powershell
npm run extract:pdf -- --input ..\..\data\tecconcursos\alguma-pasta\arquivo.pdf
```

Um PDF escolhendo o nome do JSON:

```powershell
npm run extract:pdf -- --input ..\..\data\tecconcursos\alguma-pasta\arquivo.pdf --output ..\..\data\saida\arquivo.questions.json
```

Uma pasta inteira:

```powershell
npm run extract:pdf -- --input ..\..\data\tecconcursos --output ..\..\data\extracted
```

Pasta atual dos downloads revisados:

```powershell
npm run extract:questions
```

Isso le `data/questions` e grava os JSONs em `data/questions-json`, preservando a estrutura de pastas. O extrator tambem salva imagens embutidas do PDF em uma pasta `.assets` ao lado de cada JSON:

- `.png` para conferir visualmente.
- `.image.json` com metadados, hash e `data` em base64 para importar a imagem no banco.

O `.questions.json` principal referencia essas imagens em `questions[].imagens` e aponta para o sidecar base64 em `data_file_path`, sem carregar a string gigante dentro do JSON de questoes.

Esse comando e retomavel e tolerante a falhas pontuais: se parar no meio, rode `npm run extract:questions` de novo. Ele pula JSONs completos que ja existem e continua a fila. Se a extracao de imagens derrubar o worker de um PDF, ele tenta salvar as questoes sem imagens e registra warning no JSON. O progresso fica em `data/questions-json/_progress.json` e o historico auditavel fica em `data/questions-json/_history.json`.

Para tentar novamente apenas PDFs listados no plano de auditoria (`data/questions-json/_redownload-plan.json`), incluindo conversao zerada, contagem divergente e fallback de imagem:

```powershell
npm run extract:failed
```

Esse atalho usa `--retry-plan --force --continue-on-error`. No Git Bash/MINGW, use esse atalho ou caminhos com `/`; barras invertidas em argumentos do `npm` podem ser consumidas pelo shell.

Se a auditoria apontar PDFs salvos como `403 - Nao autorizado`, `Let's confirm you are human` ou `Verificamos que seu acesso...`, mova esses arquivos para quarentena antes de baixar de novo:

```powershell
npm run repair:blocked
npm run repair:blocked -- --apply
npm run check:downloads -- --config config.local.json
npm run download -- --config config.local.json
npm run extract:questions
```

Para PDFs parciais severos, em que o JSON tem muito menos questoes do que o range do arquivo promete:

```powershell
npm run repair:problem
npm run repair:problem -- --apply
npm run check:downloads -- --config config.local.json
npm run download -- --config config.local.json
npm run extract:questions
```

Para reprocessar tudo do zero:

```powershell
npm run extract:pdf -- --input ..\..\data\questions --output ..\..\data\questions-json --force
```

Varias pastas alvo na mesma rodada:

```powershell
npm run extract:pdf -- --input ..\..\data\questions --input D:\QuestoesTec --output ..\..\data\questions-json
```

Testar so alguns PDFs:

```powershell
npm run extract:pdf -- --input ..\..\data\tecconcursos --output ..\..\data\extracted-sample --limit 5
```

Ignorar QR codes/imagens pequenas e o padrao (`150px`). Se precisar recuperar imagens menores:

```powershell
npm run extract:pdf -- --input ..\..\data\tecconcursos --output ..\..\data\extracted --image-threshold 80
```

### Comando 7: Importar JSON Para O Banco

Suba o banco local:

```powershell
docker compose up -d postgres
```

Importar uma pasta inteira:

```powershell
npm run import:json -- --input ..\..\data\extracted
```

Importar os JSONs extraidos de `data/questions`:

```powershell
npm run import:questions
```

Importar um arquivo:

```powershell
npm run import:json -- --input ..\..\data\extracted\alguma-pasta\arquivo.questions.json
```

Testar importacao sem gravar:

```powershell
npm run import:json -- --input ..\..\data\extracted --dry-run
```

Importar so alguns arquivos:

```powershell
npm run import:json -- --input ..\..\data\extracted --limit 5
```

Forcar reimportacao de arquivo ja importado:

```powershell
npm run import:json -- --input ..\..\data\extracted --force
```

Usar outro banco:

```powershell
npm run import:json -- --input ..\..\data\extracted --database-url "postgres://usuario:senha@localhost:5432/banco"
```

### Receita Mais Comum

Na maioria das vezes, faca nesta ordem:

```powershell
cd C:\Users\guilherme\Downloads\ia-prova\tools\tecconcursos
npm run plan -- --config config.local.json
npm run download -- --config config.local.json
npm run extract:questions
docker compose up -d postgres
npm run import:questions
```

Regra de ouro: primeiro `plan`, depois `download`, depois `extract:questions`, depois `import:questions`.

## Stack Planejada

- Frontend: Next.js, React, TypeScript
- UI: design tokens e fluxos derivados do prototipo Lovable
- Backend: Next.js full-stack em TypeScript, com rotas/server actions e limites claros para dominios criticos
- Banco: PostgreSQL como fonte autoritativa, com Prisma como ORM preferencial
- Vetores/RAG: `pgvector` inicialmente no proprio PostgreSQL para embeddings e busca de contexto
- IA: chamadas server-side para provedores externos, respostas estruturadas, validacao Zod e logs de prompt/resposta/custo/versao
- Jobs: workers/cron em TypeScript para ingestao de questoes, embeddings, classificacao, revisoes, notificacoes e simulados mensais
- Deploy: Vercel para app web, com servicos auxiliares conforme necessidade

Deno e Supabase Edge Functions aparecem no prototipo Lovable, mas nao sao requisitos da arquitetura de
producao. Supabase ainda pode ser escolhido como provedor de Postgres/Auth/Storage, desde que a
aplicacao preserve a stack Next.js + TypeScript + Prisma e os limites de dominio definidos em `docs/architecture.md`.

## Fluxo SDD

1. Consolidar a documentacao em `docs/`.
2. Usar `references/ia-provado` como referencia navegavel de UI/UX e dominio.
3. Criar specs focadas com Spec Kit.
4. Planejar e implementar a aplicacao escalavel em Next.js.
5. A cada implementacao, atualizar docs, handoff, roadmap e proximo prompt de spec.

## Proximo Passo

O proximo ciclo recomendado e criar a primeira spec de fundacao do produto: autenticacao/onboarding LGPD, selecao de concurso-alvo, perfil inicial, creditos iniciais e estrutura base do app autenticado em Next.js. Veja `docs/next-spec-prompt.md`.
