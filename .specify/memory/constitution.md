# IA Prova Constitution

## Core Principles

### I. Product Direction Lives In Docs

`README.md` and `docs/` are the source of product truth. Specs, plans, tasks, and implementation must
preserve documented decisions or update the affected docs in the same change.

### II. TypeScript Production Stack

The production app must use Next.js full-stack with React and TypeScript for UI, authenticated app
flows, server-side APIs, dashboards, and the question player. PostgreSQL is the authoritative database.
Prisma is the preferred ORM unless a spec explicitly justifies Drizzle or raw SQL for a bounded case.

### III. Postgres-Backed RAG Before Model Training

The default AI architecture is retrieval-augmented generation, not fine-tuning. Question banks,
theory snippets, explanations, edital metadata, and performance signals must be stored, validated,
indexed, and retrieved by topic/concurso/banca/difficulty before model calls. `pgvector` in PostgreSQL
is the initial vector store so embeddings and relational data can stay close together.

For large subjects, the system may index every relevant question in the same topic or subtopic,
including candidate corpora from roughly 500 to 30000 questions. Generation prompts must receive a
curated retrieval subset that fits model context, not the entire corpus.

### IV. AI Outputs Are Application Data, Not Authority

AI may generate plans, routes, questions, explanations, tags, and theoretical summaries, but every
output must be returned as structured data, validated with schemas such as Zod, checked against domain
rules, cost-logged, and persisted only by application services. AI must not query or mutate the
database directly on behalf of a user.

### V. Workers Own Long-Running Work

Long-running or retryable work must run outside normal user requests. Ingestion, parsing, embeddings,
classification, bulk generation, monthly simulations, notifications, and route recalculation jobs
belong in TypeScript workers or queues with observable status, retries, idempotency, and audit logs.

### VI. Reuse Before Regeneration

The platform should first reuse suitable existing questions, explanations, embeddings, and generated
assets before spending credits on new model calls. User-specific novelty is tracked separately from
global uniqueness: a question can be reused across students while still being new for a particular
student.

### VII. Prototype Guides UX, Not Architecture

`references/ia-provado` remains the navigable UI/domain reference. Its Supabase, Deno Edge Function,
mock auth, and mixed mock/real data choices are not production requirements. Production must follow
this constitution, the project docs, and explicit Spec Kit artifacts.

### VIII. Compatibility And Closeout Are Required

Prefer additive changes and established project patterns. Breaking API, schema, workflow, or data
contract changes require explicit approval. Every implementation must update affected docs plus
`docs/handoff.md`, `docs/roadmap.md`, and `docs/next-spec-prompt.md` before being reported complete.

### IX. Frontend Architecture And Logging Are Governed

Next.js frontend work must preserve clear public/private route boundaries, with route/page
authentication redirects centralized in `middleware.ts` or the current Next.js equivalent. Public and
private routes must be explicit enough for middleware, docs, and future agents to reason about them.

Reusable UI should use modular component folders for non-trivial components, favoring composition,
nearby prop types, separated reusable constants/types, local loading/error surfaces, and page-local
`_components` before promoting abstractions globally. JSX should favor readable named booleans,
extracted components, and `&&` branches over hard-to-read ternaries; nested guards should be flattened
when a compound condition is clearer.

Business rules must remain outside presentational components, preferably in `src/domain` or an
explicit application/domain boundary. Shared presentation helpers belong in `src/utils/formatters`;
shared non-domain validators belong in `src/utils/validators`.

Application logging must go through a shared environment-aware logger. Development may use normal
console output. Production must not emit console logs by default and must keep a provider boundary for
future Datadog, Sentry, or equivalent observability.

## AI Model Policy

The default model strategy is:

- a stronger reasoning/generation model for study plans, study-route recalculation, and high-quality
  question generation;
- a cheaper model for classification, tags, normalization, extraction assistance, and simple
  explanations when quality is sufficient;
- a dedicated embedding model for vector search;
- schema validation, prompt/response/version/cost logs, and fallback handling for every AI call.

Fine-tuning may be evaluated later only after the product has reviewed, licensed, high-quality
examples and clear evidence that RAG plus prompting is insufficient.

## Governance

Changes to this constitution must explain why the process or architecture changed and what docs,
templates, rules, skills, specs, or operational notes must be updated to stay aligned.

## Amendments

- 2026-07-01: Added frontend architecture and logging governance from the frontend code review before
  continuing the next implementation spec. Related artifacts: `specs/002-frontend-architecture-governance/spec.md`,
  `AGENTS.md`, `.cursor/rules/project-sdd-rules.mdc`, and `docs/next-spec-prompt.md`.
