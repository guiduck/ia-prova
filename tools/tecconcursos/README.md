# TecConcursos Downloader

Ferramenta Playwright para automatizar o fluxo autorizado de criacao de cadernos e exportacao em PDFs por faixa de questoes.

## Setup

```bash
cd tools/tecconcursos
npm install
npx playwright install chromium
```

Copie `config.example.json` para `config.local.json` e ajuste a lista `notebooks`, se quiser iniciar com itens manuais.

```bash
copy config.example.json config.local.json
```

## Uso

O fluxo agora tem duas etapas.

### 1. Planejar

O planejador abre a arvore, conta questoes e preenche `config.local.json` com cadernos baixaveis.

```bash
npm run plan -- --config config.local.json
```

Regra:

- Ate `30000` questoes: vira caderno para baixar.
- Mais de `30000` questoes: abre filhos e repete a regra.
- Se um filho tambem passar de `30000`, abre netos, bisnetos etc.
- Se o item nao tiver `Todo o conteudo de "..."`, o proprio item e usado como filtro.

O progresso fica em `data/tecconcursos/plan-progress.json`. Os filtros que falharam ficam resumidos em `data/tecconcursos/plan-retry.json` e sao tentados primeiro na proxima vez que voce rodar o `plan`. Se o site pedir verificacao humana, resolva no navegador aberto e aperte Enter no terminal; ele continua no mesmo item. Se apagar o `plan-progress.json`, o planejamento recomeca do zero.

O relatorio final fica em `data/tecconcursos/plan-report.json`.

### 2. Baixar

Depois do plano:

```bash
npm run download -- --config config.local.json
```

Para salvar os PDFs em outra pasta local nessa execucao:

```bash
npm run download -- --config config.local.json --target-path "D:\QuestoesTec"
```

O download cria cadernos, imprime PDFs em lotes de ate `200` questoes e salva em `data/tecconcursos`. Antes de baixar, ele olha o `manifest.json`; se um PDF ja existe, ele pula. Se aparecer verificacao humana, resolva no navegador aberto e aperte Enter no terminal; ele tenta o mesmo caderno de novo. Ao imprimir cada range, o downloader valida a pagina imprimivel e o PDF salvo contando links reais de questoes; por padrao, ranges com menos de `95%` do esperado falham e entram no retry em vez de serem marcados como completos.

### Reparar PDFs Bloqueados

Se a auditoria do extrator apontar PDFs zerados com `403 - Nao autorizado`, `Let's confirm you are human` ou `Verificamos que seu acesso ao site esta fora dos padroes de um aluno habitual`, primeiro mapeie sem mover nada:

```bash
npm run repair:blocked
```

Para mover os PDFs bloqueados, seus `.questions.json` e assets para quarentena, preservando os caminhos relativos:

```bash
npm run repair:blocked -- --apply
```

Depois rode a checagem para confirmar os ranges faltantes:

```bash
npm run check:downloads -- --config config.local.json
```

Para uma auditoria profunda que abre os PDFs e conta links reais de questoes, use:

```bash
npm run check:downloads -- --config config.local.json --validate-pdf-content
```

Essa checagem e mais lenta. O `download` tambem faz essa validacao ao reconciliar ranges existentes; PDFs parciais sao removidos e tratados como faltantes antes de tentar baixar novamente.

E baixe novamente apenas os ranges ausentes:

```bash
npm run download -- --config config.local.json
```

Como os JSONs dos PDFs 403 tambem foram movidos, depois do download basta rodar `npm run extract:questions`; o modo `--resume` vai converter os JSONs que ficaram faltando.

### Reparar PDFs Parciais

Quando a auditoria mostrar PDFs convertidos com muito menos questoes do que o range promete, gere primeiro a previa:

```bash
npm run repair:problem
```

Por padrao, esse comando seleciona PDFs zerados e PDFs parciais severos, quando faltam pelo menos `50` questoes e `parsed/expected <= 0.9`. Para mover PDF/JSON/assets para quarentena:

```bash
npm run repair:problem -- --apply
```

Depois rode:

```bash
npm run check:downloads -- --config config.local.json
npm run download -- --config config.local.json
npm run extract:questions
```

Nao use esse comando para `image_fallback` puro: nesse caso as questoes foram extraidas e o problema esta na extracao de imagens, nao necessariamente no PDF baixado.

Observacao: rebaixar PDFs parciais antigos sem a validacao de print pode repetir o mesmo arquivo incompleto. A versao atual do downloader reprova automaticamente PDFs com poucos links de questao na pagina imprimivel ou no PDF salvo, usando `pdfQuestionUrlMinRatio` no config quando for necessario ajustar o limiar.

## Observacoes

- Na primeira execucao, o navegador abre com perfil persistente. Faca login e pressione Enter no terminal.
- Os PDFs ficam em subpastas baseadas no `subjectPath`.
- O manifesto registra URL do caderno, total, arquivos gerados e progresso.
- A automacao deve ser usada apenas dentro da autorizacao concedida ao usuario e nao deve redistribuir, vender ou publicar os PDFs/conteudo baixado.

## Extracao De Questoes Dos PDFs

Depois que os PDFs estiverem em `data/tecconcursos`, gere JSONs locais para validar o parser antes de qualquer banco:

```bash
npm run extract:pdf -- --input ..\..\data\tecconcursos\administracao-de-recursos-materiais\administracao-de-recursos-materiais_00001-00200.pdf
```

Por padrao, um arquivo alvo gera outro ao lado do PDF com sufixo `.questions.json`. Tambem e possivel escolher a saida:

```bash
npm run extract:pdf -- --input ..\..\data\tecconcursos\administracao-de-recursos-materiais\administracao-de-recursos-materiais_00001-00200.pdf --output ..\..\data\tecconcursos\administracao-de-recursos-materiais\sample.questions.json
```

Para varrer uma pasta recursivamente e escrever os JSONs em outro diretorio:

```bash
npm run extract:pdf -- --input ..\..\data\tecconcursos --output ..\..\data\extracted
```

Para processar a pasta revisada de PDFs com um comando so:

```bash
npm run extract:questions
```

Esse atalho le `data/questions` e grava em `data/questions-json`, preservando subpastas. Tambem e possivel informar varias pastas alvo na mesma execucao:

```bash
npm run extract:pdf -- --input ..\..\data\questions --input D:\QuestoesTec --output ..\..\data\questions-json
```

O atalho `extract:questions` roda em modo retomavel e tolerante a falhas pontuais: se cair no meio, rode o mesmo comando de novo e ele pula os `.questions.json` completos que ja existem. Se a extracao de imagens derrubar o worker de um PDF, o extrator tenta automaticamente salvar as questoes sem imagens e registra um warning no JSON. O progresso fica em `_progress.json` e o historico auditavel fica em `_history.json` dentro da pasta de saida.

O historico guarda, por PDF, `status` (`ok`, `skipped`, `image_fallback` ou `error`), `pdfPath`, `jsonPath`, materia, contagens, mensagem e stack quando houver erro.

Para tentar novamente apenas os PDFs listados no plano de auditoria (`_redownload-plan.json`), incluindo conversao zerada, contagem divergente e fallback de imagem:

```bash
npm run extract:failed
```

Esse atalho usa `--retry-plan --force --continue-on-error` e evita problemas de escape de `..\..` no Git Bash/MINGW. Em comandos manuais nesse terminal, prefira caminhos com `/`, como `../../data/questions`. Para usar apenas o historico antigo de `error`/`image_fallback`, ainda existe `--retry-errors`.

Para reprocessar tudo do zero, use:

```bash
npm run extract:pdf -- --input ..\..\data\questions --output ..\..\data\questions-json --force
```

O atalho ja inclui `--continue-on-error`. Se quiser usar o comando completo com o mesmo comportamento:

```bash
npm run extract:pdf -- --input ..\..\data\questions --output ..\..\data\questions-json --resume --continue-on-error
```

Durante testes, limite a quantidade de PDFs processados:

```bash
npm run extract:pdf -- --input ..\..\data\tecconcursos --output ..\..\data\extracted --limit 5
```

Por padrao o extrator tambem recupera imagens embutidas do PDF. Elas sao salvas em uma pasta `.assets` ao lado de cada JSON, em dois formatos:

- `.png`, para inspecao visual humana.
- `.image.json`, com metadados e `data` em base64 para importacao no banco sem depender de bucket.

O `.questions.json` principal fica leve: ele nao carrega a string base64 gigante, mas aponta para o sidecar com `data_file_path`. O JSON gerado contem `source`, `stats`, `assets`, `parse_warnings` e `questions`. Cada questao inclui `banca`, `orgao_cargo`, `orgao`, `cargo`, `concurso`, `area_especialidade`, `ano`, `materia_assunto`, `pergunta`, `opcoes`, `imagens`, `gabarito`, `source_url`, `source_question_id`, `page_number`, `local_number` e `source_number`.

Imagens pequenas, como QR codes da exportacao, sao ignoradas por padrao quando largura ou altura e menor ou igual a `150px`. Ajuste isso quando precisar:

```bash
npm run extract:pdf -- --input ..\..\data\tecconcursos --output ..\..\data\extracted --image-threshold 80
```

Para desligar a extracao de imagens:

```bash
npm run extract:pdf -- --input ..\..\data\tecconcursos --output ..\..\data\extracted --no-images
```

## Banco Local E Importacao Dos JSONs

O reposititorio tem um Postgres local em Docker para testar a persistencia antes da aplicacao final.

Suba o banco na raiz do projeto:

```bash
cd ..\..
docker compose up -d postgres
```

Conexao padrao:

```text
postgres://ia_prova:ia_prova@localhost:5432/ia_prova
```

Depois importe um arquivo `.questions.json` especifico:

```bash
cd tools\tecconcursos
npm run import:json -- --input ..\..\data\tecconcursos\administracao-de-recursos-materiais\administracao-de-recursos-materiais_00001-00200.questions.json
```

Ou importe uma pasta inteira recursivamente, incluindo filhos, netos e qualquer profundidade:

```bash
npm run import:json -- --input ..\..\data\tecconcursos
```

Para testar sem gravar no banco:

```bash
npm run import:json -- --input ..\..\data\tecconcursos --dry-run
```

Para limitar a amostra:

```bash
npm run import:json -- --input ..\..\data\tecconcursos --limit 5
```

O importador cria/garante o schema, registra cada arquivo em `question_import_files`, grava as questoes em `questions` e liga arquivo/questao em `question_import_file_questions`. Ele e idempotente: se o mesmo JSON ja foi importado pelo mesmo hash, o arquivo e pulado; se a questao ja existe pelo par `source_name` + `source_question_id`, os campos sao atualizados sem duplicar.
