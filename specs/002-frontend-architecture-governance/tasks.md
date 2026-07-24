# Tasks: Frontend Architecture Governance

**Spec**: `specs/002-frontend-architecture-governance/spec.md`
**Plan**: `specs/002-frontend-architecture-governance/plan.md`
**Created**: 2026-07-01
**Status**: Implemented

## Task Format

- `[ ]` pending, `[x]` completed.
- `[P]` can run in parallel after its dependency group is satisfied.
- Each task should be completed with its listed validation before marking done.

## Phase 0: Baseline Review And Safety

- [x] T001 Inspect current frontend/app file layout, route URLs, middleware behavior, and direct `console.*` usage.
  - Validation: implementation notes list current app routes, files to move, and logger replacement targets.

- [x] T002 Inspect Prisma schema/migrations and decide final `LeadInterest` field set before creating the migration.
  - Depends on: T001.
  - Validation: implementation notes confirm fields, consent storage choice, and whether raw IP/user agent are avoided.

- [x] T003 Capture current admin/public behavior baseline for `/`, `/admin`, `/admin/login`, `/admin/import-jobs`, `/admin/review`, and `/admin/questions`.
  - Depends on: T001.
  - Validation: baseline notes define expected compatibility before refactor.

## Phase 1: Logger Foundation

- [x] T004 Add shared logger types and adapters under `src/lib/logger/`.
  - Depends on: T001.
  - Validation: TypeScript compiles the exported logger API.

- [x] T005 Add `log(scope, input, options?)`, `logError(scope, error, options?)`, and `serializeError(error)` implementation with development console adapter, production noop adapter, and future observability provider placeholder.
  - Depends on: T004.
  - Validation: logger can be imported from server/worker code without client-only dependencies.

- [x] T006 Add unit tests for logger environment behavior and error serialization.
  - Depends on: T005.
  - Validation: tests confirm development emits through console spies, production does not call console, and unknown thrown values serialize safely.

- [x] T007 Replace direct logging in `src/workers/runner.ts` with scoped logger calls.
  - Depends on: T005.
  - Validation: worker output behavior remains useful in development and no raw secrets are logged.

- [x] T008 Replace direct logging in `src/import/question-filter-facets.ts` with scoped logger calls.
  - Depends on: T005.
  - Validation: facet refresh still logs progress in development and returns the same summary shape.

- [x] T009 Replace direct logging in `src/import/question-bulk-import.ts` with scoped logger calls.
  - Depends on: T005.
  - Validation: bulk import progress payloads keep event names/counters while using the shared logger.

- [x] T010 Audit remaining `console.*` usage in `src` and document or replace any application logging outside the logger.
  - Depends on: T007, T008, T009.
  - Validation: `rg "console\\." src` shows only logger implementation or documented exceptions.

## Phase 2: Route Registry And Middleware

- [x] T011 Add route registry types/constants for public routes, private routes, admin routes, login aliases, and static/framework exclusions.
  - Depends on: T001.
  - Validation: route constants cover `/`, `/landing`, `/login`, `/admin/login`, `/pwa`, `/leads`, and current admin routes.

- [x] T012 Add route guard helper functions such as `isPublicRoute`, `isPrivateRoute`, `isAdminRoute`, and `isLoginRoute`.
  - Depends on: T011.
  - Validation: unit tests or table-driven checks cover exact paths and nested admin paths.

- [x] T013 Refactor `src/middleware.ts` to use route guard helpers and preserve bootstrap admin cookie behavior.
  - Depends on: T012.
  - Validation: unauthenticated private/admin routes redirect to `/login`; public routes pass; authenticated admin login routes redirect to `/admin`.

- [x] T014 Refactor root `/` page to redirect to `/landing`.
  - Depends on: T013.
  - Validation: `/` no longer renders the old operational shell and redirects to `/landing`.

## Phase 3: Route Groups And Public Pages

- [x] T015 Move existing admin routes under `src/app/(private)/admin/` using Next.js route groups without changing URLs.
  - Depends on: T013.
  - Validation: imports updated and `/admin`, `/admin/import-jobs`, `/admin/review`, `/admin/questions` paths remain stable.

- [x] T016 Move or expose the current bootstrap login as canonical `/login`.
  - Depends on: T015.
  - Validation: `/login` renders the existing bootstrap login flow and still uses `ADMIN_BOOTSTRAP_EMAIL`/`ADMIN_BOOTSTRAP_TOKEN`.

- [x] T017 Add `/admin/login` compatibility redirect or thin alias to the canonical `/login`.
  - Depends on: T016.
  - Validation: existing `/admin/login` bookmarks/smokes keep working or redirect predictably.

- [x] T018 Create `/landing` public page following the reference UI direction and linking to `/leads` and `/login`.
  - Depends on: T014.
  - Validation: page is accessible without cookies and does not expose admin data.

- [x] T019 Create `/pwa` public promotional page with clear copy that advanced offline/push behavior is future scope.
  - Depends on: T014.
  - Validation: page is accessible without cookies and links back to landing/leads.

- [x] T020 Add baseline `src/app/manifest.ts` and any required metadata updates for PWA installability.
  - Depends on: T018, T019.
  - Validation: manifest includes name, short name, description, start URL, display, theme/background colors, and icon placeholders/assets.

## Phase 4: Lead Capture Data And UI

- [x] T021 Add Prisma `LeadInterest` model with minimal durable fields and safe consent/source metadata.
  - Depends on: T002.
  - Validation: Prisma schema validates locally.

- [x] T022 Create Prisma migration for `LeadInterest`.
  - Depends on: T021.
  - Validation: migration file exists and is scoped only to lead capture.

- [x] T023 Add Zod schema and normalization helpers for lead capture input.
  - Depends on: T021.
  - Validation: tests cover valid input, invalid email, missing required fields, max lengths, and whitespace normalization.

- [x] T024 Add server action for `/leads` submission using Zod validation and Prisma persistence.
  - Depends on: T022, T023.
  - Validation: action returns field errors for invalid input and success state for valid input.

- [x] T025 Create `/leads` public page and form using the server action.
  - Depends on: T024.
  - Validation: page is accessible without cookies and form does not collect unnecessary personal data.

## Phase 5: Shared Component Organization

- [x] T026 Move `AdminShell` into `src/app/_components/AdminShell/` with `index.tsx`, `constants.ts`, `types.ts`, and local shell subcomponents.
  - Depends on: T015.
  - Validation: admin pages import the new component path and render the same navigation/sidebar behavior.

- [x] T027 Add `AdminShell` skeleton/error surfaces where useful, following Next.js naming expectations without wiring unnecessary runtime behavior.
  - Depends on: T026.
  - Validation: files compile and are documented as component-local surfaces.

- [x] T028 Move `StatusBadge` into `src/app/_components/StatusBadge/` with local prop types.
  - Depends on: T026.
  - Validation: all status badge imports update and visual classes remain unchanged.

- [x] T029 Move `EmptyState` into `src/app/_components/EmptyState/` with local prop types.
  - Depends on: T026.
  - Validation: all empty state imports update and markup remains equivalent.

- [x] T030 Remove or replace old `src/app/admin/_components/admin-shell.tsx` after imports are migrated.
  - Depends on: T026, T028, T029.
  - Validation: `rg "admin-shell"` finds no stale imports.

## Phase 6: Utilities And Page-Local Components

- [x] T031 Add shared formatter utilities under `src/utils/formatters/` for date display, compact path display, compact errors, and JSON option text where presentation-only.
  - Depends on: T015.
  - Validation: existing formatting behavior is covered by unit tests or explicit examples.

- [x] T032 Add shared validator utilities under `src/utils/validators/` only for non-domain reusable validation helpers needed by this refactor.
  - Depends on: T023.
  - Validation: no business rule is moved out of `src/domain`.

- [x] T033 Extract `/admin/import-jobs` create panel into local `_components/import-job-create-panel.tsx`.
  - Depends on: T031.
  - Validation: form action/default path/force behavior remains unchanged.

- [x] T034 Extract `/admin/import-jobs` table and row rendering into local `_components/import-jobs-table.tsx` and `_components/import-job-row.tsx`.
  - Depends on: T031, T033.
  - Validation: table still shows status, input path, date, progress, counts, warnings, and resume control.

- [x] T035 Extract `/admin/questions` shared page constants/types into local `constants.ts` and `types.ts` or a domain/application module when appropriate.
  - Depends on: T015.
  - Validation: page size/status/facet types no longer live inline in `page.tsx`.

- [x] T036 Extract `/admin/questions` filter bar into local `_components/question-filter-bar.tsx`.
  - Depends on: T035.
  - Validation: filter form preserves query parameter names and default values.

- [x] T037 Extract `/admin/questions` facet list and pagination into local `_components/facet-list.tsx` and `_components/pagination-bar.tsx`.
  - Depends on: T035.
  - Validation: facet pagination keeps total, current page, page size, stable ordering, and query href behavior.

- [x] T038 Extract `/admin/questions` card/options/answer rendering into local `_components/question-card.tsx`.
  - Depends on: T031, T035.
  - Validation: question cards still show metadata, options, answer, status, and image links.

## Phase 7: Branch Readability Cleanup

- [x] T039 Replace hard-to-read JSX ternaries in touched shared components with named booleans, `&&` branches, or extracted components.
  - Depends on: T026-T038.
  - Validation: no behavior changes; code review confirms readability did not regress.

- [x] T040 Flatten nested `if` guards in touched files where compound conditions are clearer and behavior stays equivalent.
  - Depends on: T007-T038.
  - Validation: relevant tests/typecheck pass; early returns remain where clearer.

- [x] T041 Audit touched files for accidental business-rule movement into UI/utilities and move any such rule back to `src/domain` or an application boundary.
  - Depends on: T039, T040.
  - Validation: implementation notes list any domain/application extraction decisions.

## Phase 8: Validation

- [x] T042 Run Prisma generation and schema validation.
  - Depends on: T022.
  - Validation: `npx.cmd prisma generate` and `npx.cmd prisma validate` pass, or unavailable database/tooling is documented.

- [x] T043 Validate migration against local PostgreSQL when Docker/Postgres is available.
  - Depends on: T022, T042.
  - Validation: migration applies cleanly locally, or blocker is documented in handoff.

- [x] T044 Run unit test suite.
  - Depends on: T006, T023, T031, T041.
  - Validation: `npm.cmd run test` passes.

- [x] T045 Run TypeScript typecheck.
  - Depends on: T041, T042.
  - Validation: `npm.cmd run typecheck` passes.

- [x] T046 Run production build.
  - Depends on: T045.
  - Validation: `npm.cmd run build` passes.

- [x] T047 Run logger audit.
  - Depends on: T010, T044.
  - Validation: development logger emits, production logger is quiet, and `rg "console\\." src` only shows allowed locations.

- [x] T048 Run public/private route smoke.
  - Depends on: T013-T020, T046.
  - Validation: `/`, `/landing`, `/login`, `/pwa`, `/leads`, `/admin`, `/admin/login`, and admin API protection behave as specified.

- [x] T049 Run lead capture smoke.
  - Depends on: T024, T025, T043, T046.
  - Validation: valid lead persists, invalid lead shows field errors, and no admin cookie is required.

- [x] T050 Run admin UI smoke.
  - Depends on: T026-T038, T046.
  - Validation: `/admin`, `/admin/import-jobs`, `/admin/review`, and `/admin/questions` render and preserve pagination/progress behavior.

## Phase 9: Documentation Closeout

- [x] T051 Update `docs/reference-ui.md` with public landing/login/PWA/leads behavior if final implementation materially changes public UI direction.
  - Depends on: T048, T049.

- [x] T052 Update `docs/architecture.md` with logger, route registry, route groups, PWA baseline, and frontend module boundaries.
  - Depends on: T047, T048.

- [x] T053 Update `docs/domain-model.md` with `LeadInterest` if lead persistence is implemented.
  - Depends on: T049.

- [x] T054 Update `docs/roadmap.md` with spec 002 implementation status, completed gates, and remaining risks.
  - Depends on: T044-T053.

- [x] T055 Update `docs/handoff.md` with commands run, validation outcomes, implementation decisions, blockers, and remaining work.
  - Depends on: T044-T054.

- [x] T056 Update `docs/next-spec-prompt.md` to resume `/speckit-implement` for `specs/001-question-bank-rag-foundation/tasks.md` from T039 or the first pending task.
  - Depends on: T055.

- [x] T057 Final closeout audit before reporting complete.
  - Depends on: T051-T056.
  - Validation: affected docs updated, validation results recorded, and next prompt points back to spec 001.

## Dependency Summary

- Start with T001-T003.
- Logger work T004-T010 can proceed after T001.
- Route work T011-T020 depends on baseline route inspection.
- Lead persistence T021-T025 depends on final model decision in T002.
- Shared component/page extraction T026-T038 depends on route moves being complete.
- Readability cleanup T039-T041 happens only in touched files after extraction.
- Validation T042-T050 runs after implementation phases.
- Closeout T051-T057 is final and must not be skipped.

## Parallel Work Opportunities

- T004-T006 logger foundation can run in parallel with T011-T012 route registry after T001.
- T018-T020 public pages/PWA can run in parallel after route groups and middleware are stable.
- T026-T030 shared component refactor can run in parallel with T031-T038 page-local extraction once route moves settle.
- Documentation drafts T051-T053 can start after final behavior is known, then be reconciled before T054-T056.
