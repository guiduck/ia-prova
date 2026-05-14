# Agent SDD Boilerplate

Reusable starter kit for projects that use:

- documentation-first product discovery in `docs/`
- Lovable prototypes from `references/lovable-template/`
- GitHub Spec Kit artifacts in `.specify/` and `specs/`
- shared Cursor and Codex agent workflows
- mandatory documentation closeout after implementation

## How To Use

Copy this folder's contents into a new repository root, then replace placeholder text such as
`{{PROJECT_NAME}}`, `{{PRIMARY_STACK}}`, and `{{ACTIVE_SPEC_PLAN}}`.

Recommended bootstrap order:

1. Copy `AGENTS.md`, `CODEX.md`, `.cursor/`, `.codex/`, `docs/`, and `references/`.
2. Install or initialize GitHub Spec Kit so `.specify/` exists.
3. Fill `docs/overview.md`, `docs/vision.md`, `docs/architecture.md`, `docs/roadmap.md`, and
   `docs/handoff.md`.
4. Add stack-specific skills under `.agents/skills/` when a project needs them.
5. Run the first `/speckit.constitution` or `/speckit.specify` using the prompt-engineer workflow.

## Design

Cursor is the source of truth for long-form workflow skills:

- `.cursor/rules/project-sdd-rules.mdc`
- `.cursor/skills/**/SKILL.md`

Codex loads the same behavior through mirrors:

- `AGENTS.md`
- `.codex/skills/**/SKILL.md`

This keeps both agents aligned without maintaining two divergent instruction sets.

## Expected Project Loop

1. Develop idea and product docs in `docs/`.
2. Generate a navigable Lovable prototype from docs plus `references/lovable-template/`.
3. Use the prototype as frontend/model reference while specifying the scalable application.
4. Run Spec Kit: constitution, specify, clarify, plan, tasks, implement.
5. After implementation, update affected docs, `docs/handoff.md`, `docs/roadmap.md`, and
   `docs/next-spec-prompt.md`.

