# Feature Specification: Frontend Architecture Governance

**Feature Branch**: `002-frontend-architecture-governance`
**Created**: 2026-07-01
**Status**: Draft
**Input**: User asked to turn the current frontend review feedback into a Spec Kit feature before continuing implementation. The requested direction covers scoped logging, public/private route organization, PWA and lead capture public pages, component folder conventions, JSX readability preferences, shared utilities/types, and keeping business rules separated in `domain`.

## User Scenarios & Testing

### Primary User Story

As the IA Prova product owner and frontend reviewer, I want the current Next.js frontend to follow explicit architecture and readability conventions before the next feature spec, so future UI work stays modular, auditable, production-safe, and aligned with the project's DDD direction.

### Acceptance Scenarios

1. **Development logs are useful and production logs are quiet**
   - **Given** code needs to record worker, import, API, or UI diagnostic information
   - **When** the app runs in development
   - **Then** logs are emitted through a scoped logger using normal console output with concise structured payloads.
   - **When** the app runs in production
   - **Then** the logger does not emit console output, while keeping a placeholder adapter boundary for a future Datadog or Sentry integration.

2. **Routes are organized by access level**
   - **Given** a user opens `/`, `/landing`, `/login`, `/pwa`, `/leads`, or an authenticated area
   - **When** middleware evaluates the route
   - **Then** public routes remain accessible, `/` redirects to `/landing`, private routes require credentials, and redirects are centralized in middleware instead of scattered page redirects.

3. **Public product entry points exist**
   - **Given** a visitor arrives before signup or auth is complete
   - **When** they browse public pages
   - **Then** they can view the landing page, log in, learn about the future PWA, and submit lead interest for the testing period.

4. **Components follow modular folder conventions**
   - **Given** a reusable component such as `AdminShell`
   - **When** the component is refactored
   - **Then** it lives in a PascalCase folder with `index.tsx`, local subcomponents, `constants.ts`, `types.ts` for shared non-prop types, and reserved `skeleton.tsx` / `error.tsx` files or folder slots where useful.

5. **Page JSX stays focused**
   - **Given** a page renders tables, rows, cards, filter panels, empty states, or repeated UI blocks
   - **When** the JSX becomes long or mixes formatting/business rules into markup
   - **Then** page-specific UI is moved into a local `_components` folder and shared formatting/validation is moved into `src/utils/formatters` or `src/utils/validators`.

6. **Frontend code avoids hard-to-read branches**
   - **Given** JSX or application code needs conditional rendering or guard clauses
   - **When** a ternary or nested `if` makes the code harder to scan
   - **Then** prefer separate `&&` render branches in JSX and compound guard conditions such as `if (info.isFile() && !resolved.endsWith(".questions.json"))`, while keeping early returns where they improve readability.

7. **Domain rules remain separated**
   - **Given** a rule determines business meaning rather than display-only formatting
   - **When** the rule is shared across UI, API, workers, or future product flows
   - **Then** it belongs in `src/domain` or another explicit domain/application boundary instead of inside a page or component.

### Edge Cases

- A route belongs to both marketing and authenticated app namespaces by prefix collision.
- A private route is accidentally added without being registered in the private route list.
- A public route is added without being registered in the public route list.
- Production logging accidentally calls `console.log`, `console.warn`, or `console.error` directly.
- A future Datadog/Sentry implementation needs errors, stack traces, scope, and important context but not noisy raw payloads.
- A component has simple props but also reusable domain-facing types.
- A JSX branch has three or more states, where `&&` branches may become less clear than extracting named booleans or subcomponents.
- Utilities drift into business rules that should live in `domain`.
- PWA metadata exists but required manifest fields or icons are incomplete.
- Lead capture is available publicly but must not store secrets or collect unnecessary personal data.

## Requirements

### Functional Requirements

- **FR-001**: The app MUST provide a shared logger module for server, worker, and frontend-adjacent application code.
- **FR-002**: The logger MUST be environment-aware: development uses normal console output; production suppresses console output by default.
- **FR-003**: The logger MUST expose a placeholder adapter boundary for a future observability provider such as Datadog or Sentry without requiring that provider in this spec.
- **FR-004**: Logger calls MUST support scope/service names, event/message, level, important context fields, and basic error serialization including message, name, and stack when available.
- **FR-005**: Direct `console.*` usage SHOULD be replaced in application, worker, import, API, and UI code where the shared logger is available.
- **FR-006**: Logging payloads MUST avoid secrets, tokens, credentials, raw cookies, and unnecessary large payloads.
- **FR-007**: The Next.js app SHOULD use route groups or an equivalent clear folder convention for public and private areas, preserving current URLs where possible.
- **FR-008**: The app MUST maintain explicit public and private route registries used by middleware.
- **FR-009**: Middleware MUST centralize route/page authentication redirects for the Next.js app.
- **FR-010**: `/` MUST redirect to `/landing`.
- **FR-011**: Public routes MUST include `/landing`, `/login`, and a PWA promotional page.
- **FR-012**: The app MUST include a public lead capture page for users interested in testing the app during the test period.
- **FR-013**: Lead capture MUST collect only the minimum useful information for estimating interested users and conversion, such as name, email/contact, target concurso, and optional notes.
- **FR-014**: The app MUST include a Web App Manifest and baseline metadata required for PWA installability, while deferring advanced offline behavior unless explicitly planned.
- **FR-015**: Private/admin routes MUST keep current bootstrap admin protection until full auth is implemented.
- **FR-016**: Component folders SHOULD use PascalCase names, for example `AdminShell/`.
- **FR-017**: Reusable component folders SHOULD expose their mounted public component through `index.tsx`.
- **FR-018**: Reusable component constants SHOULD live in `constants.ts`, not inline in `index.tsx`, when they are not purely local one-off values.
- **FR-019**: Shared non-prop types SHOULD live in `types.ts`; component prop types may stay near the component unless they are reused externally.
- **FR-020**: Component-local loading and error surfaces SHOULD use `skeleton.tsx` and `error.tsx` naming where applicable, aligning with Next.js conventions.
- **FR-021**: Component APIs SHOULD favor composition patterns for multi-part UI, with mounted defaults exported for the app's common usage.
- **FR-022**: Zustand MAY be introduced for modular UI/application state when a component or feature has real shared mutable state; it SHOULD NOT be added only for static data or simple server-rendered pages.
- **FR-023**: Page-specific repeated JSX SHOULD move into local `_components` folders when it improves readability without creating global abstractions.
- **FR-024**: Shared formatters SHOULD live in `src/utils/formatters`; shared validators SHOULD live in `src/utils/validators`.
- **FR-025**: Existing domain rules SHOULD remain in `src/domain`; new business rules shared by UI/API/workers SHOULD be added there or in an explicit application/domain boundary.
- **FR-026**: Question-related shared frontend/application types SHOULD move out of page files into a shared type module when reused or likely to be reused.
- **FR-027**: JSX conditional rendering SHOULD avoid ternary expressions when separate named booleans and `&&` branches are clearer.
- **FR-028**: Nested `if` statements SHOULD be flattened into compound guard conditions when doing so improves readability and preserves behavior.
- **FR-029**: The refactor MUST preserve current public API contracts, database contracts, import worker behavior, and current admin functionality.
- **FR-030**: The refactor MUST update affected docs, `docs/handoff.md`, `docs/roadmap.md`, `docs/next-spec-prompt.md`, `.specify/memory/constitution.md`, `AGENTS.md`, and `.cursor/rules/project-sdd-rules.mdc` when implementation completes.

### Non-Functional Requirements

- **NFR-001**: The refactor must be behavior-preserving except for intentional route additions and `/` redirect behavior.
- **NFR-002**: The implementation must avoid broad frontend rewrites unrelated to the requested architecture cleanup.
- **NFR-003**: Admin pages that touch large datasets must preserve explicit pagination, totals, page size, stable ordering, and indexed/materialized query patterns.
- **NFR-004**: The public pages must be usable without authentication and must not expose admin-only controls or data.
- **NFR-005**: The codebase must remain TypeScript strict and pass the existing validation commands.
- **NFR-006**: New route and component conventions must be documented enough for future Cursor/Codex agents to follow them.

## Key Entities

- **Logger**: Shared environment-aware logging facade with scoped methods and future observability adapter boundary.
- **Log Scope**: Service or feature namespace such as `worker.question_import_bulk`, `import.question_filter_facets`, `admin.questions`, or `middleware.auth`.
- **Route Registry**: Explicit public/private route definitions used by middleware and documentation.
- **Public App Area**: Route group or folder convention for landing, login, PWA promotion, and lead capture.
- **Private App Area**: Route group or folder convention for admin and future authenticated student app routes.
- **Component Module**: PascalCase folder with `index.tsx`, optional subcomponents, constants, types, skeleton, and error surfaces.
- **Formatter Utility**: Shared presentation transformation such as date, path, compact error, or question labels.
- **Validator Utility**: Shared non-domain validation helper for UI/application inputs.
- **Domain Rule**: Business decision logic that belongs in `src/domain` or a similarly explicit boundary.
- **Lead**: Public testing-interest submission used to estimate demand and conversion before broader launch.

## Success Criteria

- **SC-001**: `rg "console\\." src` shows no direct production application logging outside the shared logger or explicitly justified framework/bootstrap exceptions.
- **SC-002**: Production mode logger calls do not write to console, while development mode logger calls do.
- **SC-003**: `/` redirects to `/landing`, and `/landing`, `/login`, `/pwa`, and the lead capture page are accessible without admin credentials.
- **SC-004**: Private/admin routes still redirect unauthenticated users through centralized middleware.
- **SC-005**: The admin shell is refactored into a component folder with constants/types separated and existing admin pages still render.
- **SC-006**: Import jobs and questions pages have shorter page files, with repeated row/card/facet/table JSX moved into local components.
- **SC-007**: Shared formatting helpers used by admin pages live under `src/utils/formatters`.
- **SC-008**: The questions page no longer defines reusable question/facet constants and types inline when they are shared or likely to be reused.
- **SC-009**: JSX ternaries in touched frontend files are replaced with clearer named booleans, `&&` branches, or extracted components where appropriate.
- **SC-010**: Typecheck, tests, and build pass after the implementation.

## Non-Goals

- Integrating Datadog, Sentry, or another paid observability provider.
- Implementing full production auth, signup, payments, or LGPD onboarding.
- Building advanced PWA offline caching, push notifications, or service worker sync.
- Replacing the full admin UI design.
- Refactoring all backend/domain code unrelated to logger usage or obvious branch readability.
- Introducing Zustand globally without a concrete shared-state use case.
- Changing database schema unless lead capture persistence explicitly requires it in a later plan.

## Assumptions

- Current admin bootstrap auth remains temporary and protected by middleware until a later auth spec.
- Public lead capture can initially persist through a minimal backend route/table or a clearly documented placeholder, depending on the implementation plan.
- The route grouping can preserve external URLs through Next.js route groups such as `(public)` and `(private)`.
- The project prefers DDD-style separation: domain rules stay outside UI and route handlers where practical.
- Existing import workers and admin pages must keep behavior stable because they support the current question-bank operation.

## Remaining Open Questions

- Should lead capture persist to PostgreSQL immediately, or should the first pass create the public UI and API contract with storage deferred?
- Should `/admin/login` remain as a compatibility alias for `/login` during the transition?
- Which exact public URL should be used for lead capture: `/leads`, `/waitlist`, or another product-facing name?
- Should baseline PWA include generated icons now or reserve icon design for the next UI polish pass?
