---
id: T05
parent: S01
milestone: M001
key_files:
  - playwright.config.ts
  - e2e/auth.spec.ts
  - vitest.config.ts
  - test/db.ts
  - src/lib/session.test.ts
  - src/lib/mail/ingest.test.ts
  - src/lib/mail/mock.test.ts
  - tsconfig.json
key_decisions:
  - E2E drives `next dev` (NODE_ENV=development) so the `sid` cookie stays non-Secure over http://localhost, consistent with the T02 session-cookie decision and avoiding Secure-cookie-over-http ambiguity.
  - Vitest integration tests mock `next/headers` cookies with an in-memory jar (vi.hoisted + vi.mock) because the session helpers are request-scoped and cannot run under a bare node environment.
  - Isolated per-run temp SQLite, migrated via committed migrations (`prisma migrate deploy`), keeps tests deterministic and never touches dev data; serialized execution avoids SQLite single-writer contention.
  - Added a `@test/*` path alias and a shared `test/db.ts` reset helper (migrate + FK-safe wipe) reusable by S02/S03 integration tests.
duration:
verification_result: passed
completed_at:
blocker_discovered: false
---

# T05: Shipped Vitest DB integration tests (session/ingest/mock), Playwright E2E auth coverage, and isolated test-DB wiring — 51 unit+integration tests and 5 E2E tests green in mock mode.

**Shipped Vitest DB integration tests (session/ingest/mock), Playwright E2E auth coverage, and isolated test-DB wiring — 51 unit+integration tests and 5 E2E tests green in mock mode.**

## What Happened

Built S01's automated test evidence: DB-backed Vitest integration tests for the session, ingest, and mock-transport units, plus a Playwright E2E suite driving the full auth flow against an isolated SQLite DB.

Added a `@test/*` path alias and a shared `test/db.ts` helper (idempotent `prisma migrate deploy` + FK-safe table wipe) so each integration file starts from a clean, committed-schema database. `vitest.config.ts` now creates a per-run temp SQLite DB under os.tmpdir() and serializes files (single-writer SQLite); `session.test.ts` overrides `next/headers` cookies with an in-memory jar (vi.hoisted + vi.mock) to exercise the request-scoped session helpers against a real DB.

`playwright.config.ts` migrates a fresh temp DB at config load and launches `next dev` (mock mode) as the web server. `e2e/auth.spec.ts` covers first-user admin signup with a deterministic `alice@mock.local` inbox, second-user signup, login session-cookie persistence via `/api/auth/me`, logout, and the 5-failures/15-min login rate limit.

One test in `mock.test.ts` initially failed because whole-table counts collided with the previous test's rows; switched its serial setup from `beforeAll` to `beforeEach` so each whole-table assertion starts clean (ordinary debugging, not a plan change).

## Verification

`npx tsc --noEmit` clean. `npm test` runs 51 tests (7 files) green, including the new session/ingest/mock integration tests against a migrated temp SQLite. `npm run build` succeeds (Next typechecks the new test files and the @test alias). `npm run test:e2e` runs 5 Playwright tests green in mock mode (first-admin signup, second-user signup, session persistence, logout, login rate-limit).

## Verification Evidence

| # | Command | Exit Code | Verdict | Duration |
|---|---------|-----------|---------|----------|
| 1 | `npx tsc --noEmit` | 0 | passed | 3623ms |
| 2 | `npm test` | 0 | passed | 11979ms |
| 3 | `npm run build` | 0 | passed | 4628ms |
| 4 | `npm run test:e2e` | 0 | passed | 14764ms |

## Deviations

none

## Known Issues

Prisma CLI prints a pre-existing deprecation warning for `package.json#prisma` during migrate (harmless; Prisma 7 will want a config file). E2E uses `next dev` rather than `next build`+`next start`; a production-build E2E path is not wired but is out of T05 scope.

## Files Created/Modified

- `playwright.config.ts`
- `e2e/auth.spec.ts`
- `vitest.config.ts`
- `test/db.ts`
- `src/lib/session.test.ts`
- `src/lib/mail/ingest.test.ts`
- `src/lib/mail/mock.test.ts`
- `tsconfig.json`
<!-- gsd:state-version=285:1 -->
