# Implementation Plan: Frontend Architecture Governance

**Branch**: `002-frontend-architecture-governance`
**Spec**: `specs/002-frontend-architecture-governance/spec.md`
**Created**: 2026-07-01
**Status**: Draft

## Summary

Refactor the current Next.js frontend foundation before resuming the question-bank/RAG implementation. This plan introduces a production-safe scoped logger, explicit public/private route governance, public entry pages for landing/login/PWA/leads, a baseline PWA manifest, and modular frontend conventions for components, utilities, shared types, and domain boundaries.

This is intentionally a short architecture pass. It should reduce frontend drift and make the next functional work easier to review, without rewriting the admin app or changing import/RAG behavior.

## Technical Context

- **Framework**: Next.js App Router 15.x, React 19, TypeScript strict.
- **Current app**: Admin bootstrap routes under `/admin`, import jobs, review queue, question explorer, API routes, middleware-based admin protection.
- **Persistence**: PostgreSQL + Prisma. A small lead table is planned because public lead capture needs durable storage.
- **Workers/import**: Existing import workers and bulk import behavior must remain unchanged except for replacing direct `console.*` with the shared logger.
- **UI reference**: `docs/reference-ui.md` and `references/ia-provado`, especially public landing/login direction and authenticated app shell.
- **Route convention**: Use Next.js route groups `(public)` and `(private)` to organize files without changing public URLs.
- **Auth redirects**: Keep centralized in root `middleware.ts` for Next 15. If the project upgrades to Next 16 later, migrate to `proxy.ts` as the framework equivalent.

## Constitution Check

- **Product Direction Lives In Docs**: This plan follows the frontend review now documented in spec 002 and requires closeout updates to handoff/roadmap/next prompt.
- **TypeScript Production Stack**: All frontend, routes, logger, server actions, and Prisma changes stay in TypeScript.
- **Workers Own Long-Running Work**: No worker behavior changes except logger adoption; long import/RAG work remains outside request/response.
- **Prototype Guides UX, Not Architecture**: Public pages follow the reference direction but stay in Next.js conventions, not TanStack/Supabase prototype architecture.
- **Compatibility And Closeout Are Required**: Preserve admin URLs and APIs. `/admin/login` remains compatible during the transition.
- **Frontend Architecture And Logging Are Governed**: This plan implements the new route, component, utility, domain, and logger rules.

## Key Decisions

- Use `/landing` as the public landing page and redirect `/` to `/landing`.
- Use `/login` as the canonical public login route.
- Keep `/admin/login` as a compatibility redirect or thin alias to `/login` until full auth replaces bootstrap admin.
- Use `/pwa` for the public PWA promotional page.
- Use `/leads` for public testing-interest capture.
- Persist leads immediately in PostgreSQL through Prisma with a minimal `LeadInterest` model/table.
- Keep route auth redirects in root `middleware.ts`; do not rely on page-level auth redirects for route protection.
- Use a shared route registry module, not ad hoc string checks in middleware.
- Use a shared logger module under `src/lib/logger.ts` or `src/lib/logger/`, with production console suppression and a future provider adapter boundary.
- Prefer project readability rules over generic React advice when they conflict: touched JSX should avoid hard-to-read ternaries, using named booleans, `&&` branches, or extracted components. If three or more states make `&&` worse, extract a named component or helper instead of forcing inline branches.
- Do not introduce Zustand unless a concrete shared client state need appears during implementation. This spec can reserve the convention without adding the dependency.

## Architecture Overview

```text
src/
  app/
    (public)/
      landing/page.tsx
      login/page.tsx
      pwa/page.tsx
      leads/page.tsx
    (private)/
      admin/...
    manifest.ts
    page.tsx                  -> redirect("/landing")
  routes/
    constants.ts              -> public/private route lists
    types.ts
    guards.ts                 -> path matching helpers
  lib/
    logger/
      index.ts                -> log()
      types.ts
      adapters.ts             -> noop/future observability boundary
  utils/
    formatters/
    validators/
  domain/
    ...business rules remain here
```

The exact file layout can be adjusted during tasks if the current code shape suggests a smaller move, but the public/private route boundary and logger boundary are required.

## Logger Plan

### API Shape

Create a small logger facade:

- `log(scope: string, input, options?)`
- `logError(scope: string, error, options?)`
- level methods: `debug`, `info`, `warn`, `error`
- structured payload support: `{ event, message, context, error }`
- `serializeError(error)` includes `name`, `message`, `stack`, and optional safe code/cause fields
- production adapter defaults to no console output
- development adapter writes to normal `console` methods
- future adapter placeholder exposes the point where Datadog/Sentry can be wired

### Scope Examples

- `worker.question_import_bulk`
- `worker.question_filter_facets`
- `import.question_bulk`
- `import.question_filter_facets`
- `middleware.auth`
- `admin.import_jobs`
- `admin.questions`
- `leads.capture`

### Replacement Scope

Replace direct `console.*` in touched application code, especially:

- `src/workers/runner.ts`
- `src/import/question-filter-facets.ts`
- `src/import/question-bulk-import.ts`

Direct console usage may remain only in the logger implementation or explicitly documented exceptional bootstrap code.

### Safety

Logger context must not include:

- tokens, cookies, credentials, auth headers
- full raw request bodies
- large imported JSON payloads
- image/base64 data
- unnecessary personal data from leads

## Route And Auth Plan

### Public Routes

Required public routes:

- `/`
- `/landing`
- `/login`
- `/admin/login` compatibility alias or redirect
- `/pwa`
- `/leads`
- framework/static paths: `/_next/*`, favicon/icon/manifest assets

`/` should redirect to `/landing`.

### Private Routes

Current private/admin routes:

- `/admin`
- `/admin/import-jobs`
- `/admin/review`
- `/admin/questions`

Future private student routes should be registered when created.

### Middleware

Refactor middleware to use route helpers:

- `isPublicRoute(pathname)`
- `isPrivateRoute(pathname)`
- `isAdminRoute(pathname)`
- `isLoginRoute(pathname)`
- `getLoginRedirectUrl(request)`

Preserve current bootstrap admin behavior:

- authenticated admin visiting `/login` or `/admin/login` redirects to `/admin`
- unauthenticated admin/private routes redirect to `/login`
- public routes remain accessible
- no page-level auth redirects except compatibility redirects that are not auth decisions

## Public Pages And PWA Plan

### Landing

Create `/landing` as the public first viewport using IA Prova branding. It should preserve the reference UI direction: clear product promise, concise sections, and CTA toward `/leads` or `/login`. Keep it usable and product-facing, not an internal docs page.

### Login

Move or expose the current bootstrap admin login at `/login`. Keep copy clear that this is temporary admin/bootstrap access until real auth exists. Preserve `ADMIN_BOOTSTRAP_EMAIL` and `ADMIN_BOOTSTRAP_TOKEN` behavior.

### PWA Promo

Create `/pwa` as a public page explaining the planned installable app value for students. It should not imply offline/push functionality is already complete.

### Lead Capture

Create `/leads` with a minimal form:

- name
- email
- target concurso
- optional notes
- optional consent checkbox copy suitable for testing-interest contact

Use a server action or route handler with Zod validation and Prisma persistence. Prefer server action for form submission because it is UI-originated.

### Manifest

Add `src/app/manifest.ts` with baseline fields:

- `name`
- `short_name`
- `description`
- `start_url: "/landing"`
- `display: "standalone"`
- `background_color`
- `theme_color`
- icons using existing/generated static icon assets or a documented placeholder if final icon design is deferred

Advanced service worker/offline behavior is out of scope.

## Data And Contract Plan

### LeadInterest

Add a minimal Prisma model/table if it does not exist:

- `id`
- `name`
- `email`
- `targetConcurso`
- `notes`
- `sourcePath`
- `createdAt`

Optional implementation fields if useful:

- `userAgentHash` or `ipHash` for basic abuse analysis without storing raw IP
- `consentAcceptedAt`

Validation:

- email format
- max lengths on all text fields
- trim and normalize whitespace
- no secrets or tokens in persisted notes

API/Action response should support field errors and a success state without exposing stored lead IDs publicly unless needed.

## Component And File Organization Plan

### Shared Components

Refactor non-trivial shared components into PascalCase folders:

```text
src/app/_components/AdminShell/
  index.tsx
  constants.ts
  types.ts
  shell-sidebar.tsx
  shell-content.tsx
  skeleton.tsx
  error.tsx

src/app/_components/StatusBadge/
  index.tsx
  types.ts

src/app/_components/EmptyState/
  index.tsx
  types.ts
```

Component prop types may stay near their component unless reused externally. Shared non-prop types belong in `types.ts`.

### Page-Local Components

Refactor long admin pages with local `_components` folders:

```text
src/app/(private)/admin/import-jobs/_components/
  import-job-create-panel.tsx
  import-jobs-table.tsx
  import-job-row.tsx

src/app/(private)/admin/questions/_components/
  question-filter-bar.tsx
  facet-list.tsx
  question-card.tsx
  pagination-bar.tsx
```

Do not promote page-specific components globally until another page uses them.

### Composition

Use composition patterns where they remove real branching or boolean prop growth. For this refactor:

- `AdminShell` can export a mounted default and smaller subcomponents.
- Avoid adding broad context/provider patterns unless the component has shared interactive state.
- Use explicit variants/components instead of many boolean props.

## Utilities, Types, And Domain Boundaries

### Formatters

Move shared presentation helpers to `src/utils/formatters`, for example:

- compact error messages
- date/time display
- input path display
- question labels
- JSON option text formatting when presentation-only

### Validators

Move shared non-domain validators to `src/utils/validators`, for example:

- form string normalization
- lead form validation helpers if not already in Zod schema modules
- route/path helper validation if needed

### Domain

Keep business decisions in `src/domain`, such as:

- import availability decisions
- generated feedback thresholds
- corpus signature rules
- question hash/source identity logic

If a page currently mixes business decisions into display code, extract to domain/application boundary only when it is shared or semantically meaningful. Do not create abstractions for one-line display fallbacks.

### Shared Question Types

Move reusable frontend/application question types out of page files when they are likely to be reused:

- `FacetField`
- `FacetPage`
- status option lists
- page size option lists
- query state types

Recommended location:

- `src/app/(private)/admin/questions/types.ts` for page-local reuse
- or `src/domain/question-filters.ts` if the type represents domain/application contract

## JSX And Branch Readability Plan

Apply the project convention in touched files:

- Replace nested JSX ternaries with named booleans plus separate `&&` branches or extracted components.
- Replace nested `if` guard patterns with compound guard conditions when clearer.
- Keep early returns when they make the function shorter and easier to scan.
- For more than two mutually exclusive visual states, prefer an extracted component or named renderer function over multiple inline `&&` blocks.
- Do not churn untouched files just to satisfy style preferences.

## Migration Strategy

### File Moves

Move files carefully and update imports:

- `src/app/admin/_components/admin-shell.tsx` to shared component folders
- `src/app/admin/*` under `src/app/(private)/admin/*`
- current login route to `/login`, with `/admin/login` compatibility
- root page to redirect only
- new public pages under `src/app/(public)/*`

Next.js route groups do not affect URLs, so admin URLs should remain stable.

### Database

If `LeadInterest` is added:

- update `prisma/schema.prisma`
- create a Prisma migration
- regenerate Prisma client during validation

This is the only expected schema change in spec 002.

### Compatibility

Preserve:

- `/admin`
- `/admin/import-jobs`
- `/admin/review`
- `/admin/questions`
- existing admin APIs
- import worker commands
- bootstrap admin env vars and cookie behavior

Intentional additions/changes:

- `/` redirects to `/landing`
- `/login` becomes canonical login
- `/pwa` and `/leads` are public

## Validation Plan

### Static Validation

- `npm.cmd run typecheck`
- `npm.cmd run test`
- `npm.cmd run build`

If Prisma schema changes:

- `npx.cmd prisma generate`
- `npx.cmd prisma validate`
- migration validation against local Postgres when available

### Logger Validation

- In development mode, logger emits normal console output.
- With `NODE_ENV=production`, logger methods do not call console.
- `rg "console\\." src` shows only logger implementation or documented exceptions.
- Error serialization includes message/name/stack without throwing on unknown values.

### Route/Auth Smoke

With dev server:

- `/` redirects to `/landing`
- `/landing` returns 200 without cookies
- `/login` returns 200 without cookies
- `/pwa` returns 200 without cookies
- `/leads` returns 200 without cookies
- `/admin` redirects to `/login` without admin cookie
- `/admin` returns 200 with valid bootstrap admin cookie
- `/admin/login` preserves compatibility behavior
- `/api/admin/*` protection remains intact

### Lead Capture Smoke

- Submitting valid lead stores a row and shows success.
- Invalid email or missing required fields returns field errors.
- Long notes or suspicious oversized input is rejected/truncated according to schema.

### UI Smoke

- Admin overview/import/review/questions pages still render.
- Import jobs table still shows progress and resume controls.
- Questions explorer still avoids initial broad corpus scans and preserves explicit pagination.
- Public pages do not expose admin data.

## Phased Implementation

### Phase 1: Logger And Route Governance

- Add logger facade and tests.
- Replace direct logs in worker/import paths.
- Add route registry/helpers.
- Refactor middleware to use registries and preserve current auth behavior.

### Phase 2: Public Routes, PWA, And Lead Capture

- Move/expose login to `/login` and keep `/admin/login` compatibility.
- Create `/landing`, `/pwa`, and `/leads`.
- Add baseline `manifest.ts` and metadata updates.
- Add `LeadInterest` schema/migration/action if persistence is confirmed in tasks.

### Phase 3: Shared Component Refactor

- Move `AdminShell`, `StatusBadge`, and `EmptyState` into modular component folders.
- Split constants/types/subcomponents.
- Add skeleton/error files where useful and consistent with Next conventions.
- Update imports without changing UI behavior.

### Phase 4: Page-Local Component Extraction

- Extract `import-jobs` table/create panel/row components.
- Extract `questions` filter/facet/card/pagination components.
- Move shared formatters and types to planned folders.
- Reduce JSX ternaries/nested guards in touched files.

### Phase 5: Validation And Closeout

- Run static validation and smokes.
- Update docs affected by final behavior.
- Update `docs/handoff.md`, `docs/roadmap.md`, and `docs/next-spec-prompt.md`.
- Prepare next prompt to resume `/speckit-implement` for `specs/001-question-bank-rag-foundation/tasks.md` from T039 or the first pending task.

## Risks And Mitigations

- **Route move regressions**: Use route groups to preserve URLs and keep `/admin/login` compatibility.
- **Middleware overreach**: Use explicit route registries and route helper tests to avoid accidental public/private drift.
- **Logger hides useful production errors**: Keep provider adapter boundary and structured error payloads; production console is quiet by default until Datadog/Sentry is wired.
- **Lead spam or sensitive data**: Validate lengths, keep data minimal, avoid raw IP storage by default, and document privacy limits.
- **Prisma migration slows the refactor**: Keep `LeadInterest` isolated and small; if migration cannot be validated locally, document the blocker and keep UI/API contract ready.
- **JSX style churn**: Restrict branch-style cleanup to touched files and readability wins.
- **Composition overengineering**: Use compound/composed components only where repeated UI or boolean-prop pressure exists.
- **Conflict with generic React guidance**: Project readability rules override generic ternary guidance in this repo; extracted components are preferred when `&&` would become noisy.

## Documentation Closeout

Before implementation is reported complete:

- Update `docs/reference-ui.md` if public landing/login/PWA/leads behavior materially changes the public UI direction.
- Update `docs/architecture.md` with logger, route registry, PWA baseline, and frontend module boundaries if the implementation finalizes those patterns.
- Update `docs/domain-model.md` if `LeadInterest` is persisted.
- Update `docs/roadmap.md` with spec 002 implementation status and gates.
- Update `docs/handoff.md` with validation commands, outcomes, decisions, and remaining work.
- Update `docs/next-spec-prompt.md` to resume `/speckit-implement` for `specs/001-question-bank-rag-foundation/tasks.md` from T039 or the first pending task.

## Open Planning Decisions For Tasks

- Confirm whether `LeadInterest` should include raw consent copy/version now or only `consentAcceptedAt`.
- Decide whether lead source attribution needs a simple `sourcePath` only or later campaign parameters.
- Decide whether initial PWA icon assets are generated in this spec or represented by simple static placeholders.
- Decide whether `/admin/login` is a redirect to `/login` or a thin page importing the same login component. Redirect is preferred unless it disrupts current admin smoke tests.
