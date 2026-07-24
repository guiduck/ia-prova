# Implementation Notes: Question Bank + RAG Foundation

## T001 App Discovery

Checked the repository root with `rg --files` for production app markers:

- `package.json`
- `next.config.*`
- `app/**`
- `pages/**`
- `prisma/**`
- `tsconfig.json`

Result: no production Next.js app existed in the repository root. Existing JavaScript packages were limited to:

- `tools/tecconcursos`: operational downloader/extractor/importer tooling.
- `references/ia-provado`: Lovable/TanStack prototype reference.

Chosen production app layout:

- Root package: `package.json`
- Next.js app: `src/app`
- Shared app code: `src/lib`
- Worker entrypoints: `src/workers`
- Future Prisma schema: `prisma`

The existing `tools/tecconcursos` package remains separate.

## Phase 0 Validation

Completed bootstrap tasks:

- T002 scaffolded a root Next.js App Router + TypeScript app with `src/app`, `src/lib`, and root `package.json`.
- T003 added baseline Prisma configuration in `prisma/schema.prisma`.
- T004 added a minimal TypeScript worker runner at `src/workers/runner.ts`.
- T005 added interim admin bootstrap authentication via `x-admin-token`, bearer token, or `ia_prova_admin` cookie.

Validation commands run:

```powershell
npm.cmd install --no-audit --no-fund
$env:DATABASE_URL='postgresql://ia_prova:ia_prova@localhost:5432/ia_prova'; npx.cmd prisma validate
npm.cmd run typecheck
npm.cmd run worker:noop
npm.cmd run build
npx.cmd tsx -e "import { NextRequest } from 'next/server'; import { getAdminFromRequest } from './src/lib/admin-auth.ts'; const no = getAdminFromRequest(new NextRequest('http://localhost/api/admin/health')); const yes = getAdminFromRequest(new NextRequest('http://localhost/api/admin/health', { headers: { 'x-admin-token': 'dev-admin' } })); console.log(JSON.stringify({ no, yes })); if (no !== null || yes?.role !== 'admin') process.exit(1);"
```

Results:

- Prisma schema validation passed with local `DATABASE_URL`.
- TypeScript typecheck passed.
- Worker noop printed `ia-prova worker noop completed`.
- Next production build passed.
- Admin auth helper distinguished missing admin credentials from valid bootstrap token.
- Foreground `npm.cmd run start -- -H 127.0.0.1 -p 3000` stayed alive until the command timeout and printed the local server URL. Background `Start-Process` smoke was unreliable in this PowerShell environment, so HTTP smoke remains for later browser/dev-server validation.

## Phase 1 Schema And Contracts

Completed schema and contract tasks:

- T006-T010 added the initial production Prisma data model and generated migration at `prisma/migrations/20260602170000_question_bank_rag_foundation/migration.sql`.
- The migration includes `CREATE EXTENSION IF NOT EXISTS vector` for `pgvector` and tables for questions, imports, assets, catalog scopes, embeddings, corpus snapshots, RAG retrievals, AI logs, generated-question metadata/feedback, and user question state.
- T011 added Zod schemas in `src/domain/schemas.ts` with tests in `src/domain/schemas.test.ts`.
- T012 added app config parsing in `src/config.ts` with tests in `src/config.test.ts`.
- T013 added shared domain constants in `src/domain/constants.ts`.

Validation commands run:

```powershell
$env:DATABASE_URL='postgresql://ia_prova:ia_prova@localhost:5432/ia_prova'; npx.cmd prisma validate
npm.cmd run test
npm.cmd run typecheck
npm.cmd run build
```

Results:

- Prisma schema validation passed.
- `npm.cmd run test` passed 9 tests.
- TypeScript typecheck passed.
- Next production build passed.

## Phase 2 Pure Domain Helpers

Completed pure helper and test tasks:

- T014/T020 added image sidecar decode, byte-size enforcement, SHA-256 verification, and file loading in `src/domain/image-sidecar.ts`.
- T015/T021 added normalized question hash and source identity helpers in `src/domain/question-hash.ts`.
- T016/T022 added import availability decision logic in `src/domain/import-availability.ts`.
- T017 added corpus signature construction in `src/domain/corpus-signature.ts`.
- T018 added generated-question feedback lifecycle evaluation in `src/domain/generated-feedback.ts`.
- T019 added shared `.questions.json` parsing helpers in `src/domain/questions-json.ts`.

Validation commands run:

```powershell
npm.cmd run test
npm.cmd run typecheck
npm.cmd run build
```

Results:

- `npm.cmd run test` passed 22 tests.
- TypeScript typecheck passed.
- Next production build passed.
