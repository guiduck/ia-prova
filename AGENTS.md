# Agent Instructions

This repository supports both Cursor and Codex-style agents. Keep the Cursor workflow intact:
`.cursor/rules/project-sdd-rules.mdc` and `.cursor/skills/**` are the canonical source of truth.

For Codex, use this file as the top-level project brief and load mirrored workflow instructions from
`.codex/skills/**` when a task matches one of those skills.

## Project Context

Treat `README.md` and the files in `docs/` as the current product context.

Replace these placeholders for each project:

- `{{PROJECT_NAME}}`: project name
- `{{PRODUCT_ONE_LINER}}`: short description of the product
- `{{PRIMARY_STACK}}`: main stack, for example FastAPI/PostgreSQL, Next.js/PostgreSQL, or another stack
- `{{DEPLOYMENT_TARGET}}`: target deployment/runtime
- `{{PRIMARY_UI}}`: prototype, extension, web app, mobile app, CLI, or other operational UI

Default product workflow:

1. develop idea and initial documentation in `docs/`
2. maintain the Lovable prototype reference in `references/ia-provado/`
3. use `references/ia-provado/` as the mandatory frontend/reference model for the scalable application
4. specify, plan, task, and implement through Spec Kit
5. keep handoff, roadmap, and next spec prompt current after each implementation


## Mandatory Prototype Reference

The Lovable prototype in `references/ia-provado/` is the canonical navigable frontend reference for this project. New agents must treat it as the concrete source for IA Prova student/admin flows, especially Dashboard, Plano de Estudos, Cadernos de Estudo, Simulados, Revisao, Anki, Estatisticas, Creditos, Perfil, and Admin.

When a task touches frontend UX, navigation, screen structure, copy hierarchy, or student workflow, inspect `docs/reference-ui.md` and the relevant files under `references/ia-provado/` before deciding the production behavior. Do not interpret "Lovable-style" as a generic visual style; it means alignment with this local prototype unless the user explicitly changes the product direction.

## Spec Kit Workflow

The shared Spec Kit runtime lives in `.specify/`; generated feature artifacts live in `specs/`.
Use those folders for both Cursor and Codex.

When the user invokes or discusses Spec Kit commands such as `speckit.specify`,
`speckit.constitution`, `speckit.clarify`, `speckit.plan`, `speckit.tasks`, or implementation from
`tasks.md`, first load the relevant Codex mirror under `.codex/skills/`.

Before `speckit.constitution`, `speckit.clarify`, `speckit.specify`, or `speckit.plan`, load and
follow:

- `.codex/skills/project-context/SKILL.md`
- `.codex/skills/specify-prompt-engineer/SKILL.md`

For general prompt refinement or change-risk review, consider:

- `.codex/skills/project-prompt-engineer/SKILL.md`
- `.codex/skills/change-impact-review/SKILL.md`

For Lovable prototypes, load:

- `.codex/skills/lovable-prompt-engineer/SKILL.md`

The active plan reference is:

- `{{ACTIVE_SPEC_PLAN}}`

## Conflict Handling

If `README.md`, `docs/`, `.specify/memory/constitution.md`, and generated artifacts in `specs/`
disagree, surface the conflict before proceeding. Resolve the smallest coherent interpretation with
the user instead of silently choosing one source.

## Optional Stack Skills

For frontend, web, or Next.js work, also consider relevant skills under `.agents/skills/`, for example:

- `.agents/skills/vercel-react-best-practices/SKILL.md`
- `.agents/skills/vercel-composition-patterns/SKILL.md`

For AI UI, chat UI, prompt workbench, or AI product flows, also consider:

- `.agents/skills/ai-elements/SKILL.md`
- `.agents/skills/ai-sdk/SKILL.md`

Do not load optional skills unnecessarily for unrelated backend, worker, scraper, or infra work.

## Engineering Guardrails

- Preserve existing public API contracts unless the user explicitly accepts a breaking change.
- Prefer additive changes and established project patterns over new abstractions.
- Keep implementation aligned with `docs/roadmap.md` and `docs/handoff.md`.
- Do not store secrets in source files; use environment-specific configuration.
- In the Next.js app, route/page authentication redirects must be implemented in `middleware.ts`
  (or the current Next.js equivalent if the framework renames it), not ad hoc inside individual pages.
- Any potentially large listing must use explicit pagination with total count, current page, page size,
  and stable ordering. Silent limits are allowed only as internal safety guards, never as the main UX.
  Admin pages must not run broad scans or aggregations over million-row tables during initial render;
  use indexed queries, materialized/helper tables, background refresh jobs, and paginated APIs.
- Frontend routes must keep explicit public/private boundaries. Public routes should be registered in
  a shared route list; private routes should be registered separately; redirects for auth must remain
  centralized in middleware.
- Non-trivial reusable UI components should use PascalCase component folders with `index.tsx`,
  separated reusable `constants.ts` and `types.ts`, and local `skeleton.tsx`/`error.tsx` surfaces where
  applicable. Prefer composition patterns and mounted defaults for common app usage.
- Keep page JSX short by extracting page-specific repeated UI into local `_components` folders. Shared
  presentation helpers belong in `src/utils/formatters`; shared non-domain validators belong in
  `src/utils/validators`; business rules belong in `src/domain` or an explicit domain/application
  boundary.
- Prefer readable conditional structure: avoid JSX ternaries in touched code when named booleans plus
  `&&` branches or extracted components are clearer; flatten nested `if` guards into compound
  conditions when behavior stays equivalent.
- Application, worker, import, API, and frontend-adjacent logs must go through a shared logger. In
  development it may use normal console output; in production it must not emit console logs by default
  and must keep a placeholder boundary for future Datadog/Sentry integration.
- Update docs, tests, migrations, contracts, and operational notes when the change affects them.
- At the end of every implementation, update all affected documentation plus `docs/handoff.md` and
  `docs/roadmap.md`, and prepare the next Spec Kit `/speckit-specify` prompt in
  `docs/next-spec-prompt.md`. Treat this as a required closeout step even when the code change is
  otherwise complete.

