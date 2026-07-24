# Overview

## Produto

IA Prova e um app para concurseiros brasileiros que querem estudar por questoes com uma ordem clara, revisao periodica e acompanhamento real de progresso. A plataforma usa IA para montar planos de estudo, trilhas por topico, simulados e explicacoes, mas sempre transforma a resposta da IA em dados estruturados persistidos no banco.

## Usuarios

- Usuario principal: candidato a concurso publico que precisa organizar estudo por edital, materia, topico e questoes.
- Usuario secundario: aluno que ja estuda por questoes em plataformas como Qconcursos/TecConcursos, mas quer orientacao, revisao e gamificacao.
- Admin/operador: pessoa responsavel por importar questoes, monitorar fontes, revisar qualidade de dados, gerenciar concursos e acompanhar jobs de coleta.

## Proposta Central

O app deve responder a pergunta: "o que eu estudo agora para aumentar minha chance de passar?". Para isso, combina banco de questoes, metas por concurso, historico do aluno e IA em uma experiencia guiada.

## Core Workflow

1. O usuario cria conta, aceita termos/LGPD, recebe creditos iniciais e escolhe um concurso-alvo.
2. O usuario gera um plano de estudos com IA, informando disponibilidade, prazo e dificuldades.
3. O sistema transforma o plano em materias priorizadas, agenda, topicos, cadernos e metas de acerto.
4. O usuario estuda teoria curta, responde questoes e recebe explicacoes.
5. Erros alimentam revisoes de 7, 30 e 90 dias, alem de flashcards.
6. Simulados e rankings geram motivacao, XP, conquistas e possiveis creditos.
7. Dashboard e estatisticas apontam onde melhorar, com comparacao contra metas e notas de corte estimadas.

## Frentes Do Produto

- Onboarding, autenticacao, termos e perfil.
- Catalogo de concursos, materias, topicos e questoes.
- Geracao de planos, trilhas e agendas com IA.
- Player de questoes para cadernos, revisoes e simulados.
- Revisao espacada e Anki cards.
- Gamificacao, XP, niveis, conquistas, rankings e recompensas.
- Creditos, pagamentos, assinaturas e historico financeiro.
- Admin, ingestao de questoes, scraper/bot e curadoria.
- Notificacoes por email para revisoes e simulados mensais.

## Current Focus

Estamos no inicio da fundacao do projeto. O prototipo Lovable em `references/ia-provado` ja valida a direcao visual e muitos fluxos. O foco agora e transformar essa referencia em documentacao de produto e specs pequenas o bastante para iniciar uma aplicacao Next.js escalavel sem copiar fragilidades do prototipo.
