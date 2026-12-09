---
id: S01
parent: M001
milestone: M001
provides:
  - (none)
requires:
  []
affects:
  []
key_files:
  - Dockerfile
  - docker-compose.yml
  - docker-entrypoint.sh
  - prisma/schema.prisma
  - src/lib/env.ts
  - src/lib/prisma.ts
  - src/lib/password.ts
  - src/lib/session.ts
  - src/lib/rate-limit.ts
  - src/lib/csrf.ts
  - src/lib/mail/transport.ts
  - src/lib/mail/mock.ts
  - src/lib/mail/ingest.ts
  - src/lib/mail/index.ts
  - src/lib/quota.ts
  - src/lib/settings.ts
  - src/app/api/auth/signup/route.ts
  - src/app/api/auth/login/route.ts
  - src/app/api/auth/logout/route.ts
  - src/app/api/auth/me/route.ts
  - src/app/api/dev/mock-inbound/route.ts
  - playwright.config.ts
  - e2e/auth.spec.ts
  - vitest.config.ts
  - test/db.ts
key_decisions:
  - Docker build stage injects ENV DATABASE_URL=file:/data/app.db (deps + build) so `next build` route collection can evaluate the fail-fast env.ts without a build-time .env (T01 reopened + fixed)
  - Session `sid` cookie is Secure only in production so the http://localhost mock demo/curl/Playwright aren't broken by Secure-over-http (T02)
  - signup does not auto-create a session — login stays the single session entry point (T04)
  - E2E drives `next dev` (development) so the session cookie stays non-Secure over http (T05)
patterns_established:
  - (none)
observability_surfaces:
  - none
drill_down_paths:
  []
duration: ""
verification_result: passed
completed_at: 2026-12-08T07:14:35.061Z
blocker_discovered: false
---

# S01: Accounts, Session & MailTransport foundation (mock run loop)

**One-step `cp .env.example .env && docker compose up` boots the app on http://localhost:3000 in mock mode with migrations applied; the first user signs up as admin with a deterministic `alice@mock.local` inbox and logs in/out against a DB-backed 7-day-idle HTTP-only session.**

## What Happened

## Summary

S01 assembled the full accounts/session/MailTransport foundation under one vertical. It delivers the slice goal: `cp .env.example .env && docker compose up` boots the app on http://localhost:3000 in mock mode with Prisma migrations applied, the first user signs up as admin with a deterministic `alice@mock.local` inbound address, and can log in/out against a DB-backed 7-day-idle HTTP-only session.

Five tasks landed:
- **T01 (scaffold + one-step Docker run loop):** package.json/tsconfig/Tailwind v4/Next App Router scaffold, `prisma/schema.prisma` with all 11 tables + D001/D002 columns, committed init migration, `src/lib/env.ts` fail-fast typed loader, multi-stage `node:22-slim` Dockerfile + `docker-entrypoint.sh` (`prisma migrate deploy && npm start`) + `docker-compose.yml` (named sqlite volume). Reopened on a slice-headline regression and fixed by injecting a build-stage `ENV DATABASE_URL=file:/data/app.db` (deps + build stages) so `next build` route collection can evaluate the fail-fast `env.ts` without a build-time `.env`.
- **T02 (auth primitives):** Argon2id `password`, DB-backed 7-day-idle `session` (sha256 token hash, httpOnly/lax cookie), in-memory 5/15-min `rate-limit`, and `csrf` peer check — 23 unit tests.
- **T03 (MailTransport boundary):** `MailTransport` interface + deterministic `MockTransport` (+`createInbox`), idempotent `ingestMessage` keyed on `(user_id, mailtrap_message_id)`, `quota` ledger surface (DEFAULT_DAILY_SEND_CAP=25 + nullable per-user override), `settings` (`signup_enabled`), and `POST /api/dev/mock-inbound` (mock-only).
- **T04 (auth surface):** signup/login/logout/me route handlers + Tailwind signup/login/home pages. First user → admin inside a single transaction; `createInbox()` → deterministic `<localPart>@mock.local`; signup does not auto-create a session (login is the sole session entry point); login is rate-limited and CSRF-checked.
- **T05 (test evidence):** Vitest DB-integration tests (session/ingest/mock) on isolated temp SQLite, Playwright E2E auth suite (`e2e/auth.spec.ts`), `@test/*` alias + shared `test/db.ts` reset helper.

## Verification

Slice-level re-verification from the current checkout (all commands via `gsd_exec`):
1. `npx tsc --noEmit` → exit 0 (strict + isolatedModules clean).
2. `npm test` → 51 tests / 7 files pass.
3. `npm run build` → exit 0 (production build green).
4. `npm run test:e2e` → 5 Playwright auth tests pass (first-admin signup, second-user signup, session persistence, logout, login rate-limit).
5. Headline one-step boot: `cp .env.example .env && docker compose up -d --build` → image built, container started; container logs show `1 migration found in prisma/migrations` / `No pending migrations to apply.` / `✓ Ready in 197ms`; `curl http://localhost:3000` → HTTP 200.
6. Runtime auth smoke against the running production container: first signup → 201 `{role:"admin", inboundAddress:"alice@mock.local"}`; duplicate local-part → 409; login → 200 with `sid` cookie; `/api/auth/me` → the admin user; logout → `{"ok":true}`; `/api/auth/me` after logout → `{"user":null}`.

## Operational Readiness

- **Health signal:** the app serves HTTP 200 on http://localhost:3000; on boot the container logs `No pending migrations to apply.` followed by `✓ Ready in Nms`. The six signup/login/me/logout status-code assertions (201/409/200/200/200/200) and the green 51-unit + 5-e2e suites prove the slice works.
- **Failure signal:** boot does not reach HTTP 200 within the readiness window (image build return non-zero, or curl exhausts retries); `src/lib/env.ts` throws `Invalid environment configuration — DATABASE_URL: … undefined` if the required var is missing (fail-fast at boot); container logs a non-empty pending-migrations or migration-error line instead of `No pending migrations to apply`; auth routes return 5xx (e.g. `createInbox` failure → 502, signup rollback) or the rate limiter returns 429 with a 15-min retry window on a legitimate account (false positive).
- **Recovery procedure:** `docker compose logs app` to read boot/migration errors; `docker compose down && docker compose up -d --build` to rebuild the image and re-run `prisma migrate deploy`; verify `.env` has `DATABASE_URL` and `MAIL_TRANSPORT=mock`; run `npx prisma migrate deploy` manually if migrations are stuck.
- **Monitoring gaps:** no health-check endpoint (no `docker compose` healthcheck) and no metrics/APM endpoint in S01; the in-memory rate limiter is single-replica (limiter state is not shared across horizontally-scaled instances) — documented for later slices; container logs are the only live signal (no centralized aggregation yet).

## Deviations / Known Limitations

- Production-secure `sid` cookie is set only when `NODE_ENV === 'production'` so http://localhost demo + curl/Playwright flows aren't broken by Secure-over-http rejection (documented decision; D002 wording remains the target for real deployments).
- In-memory rate limiter is per-process (documented single-replica caveat).
- Prisma CLI prints a harmless `package.json#prisma` deprecation warning (Prisma 7 will want a config file).

## Verification

Slice-level verification passed. Evidence (all run via gsd_exec from /home/ubuntu/mailtrial-gsdpi-r1):

| # | Command | Exit | Verdict |
|---|---------|------|---------|
| 1 | `npx tsc --noEmit` | 0 | pass |
| 2 | `npm test` (Vitest, 51 tests / 7 files) | 0 | pass |
| 3 | `npm run build` | 0 | pass |
| 4 | `npm run test:e2e` (Playwright, 5 tests) | 0 | pass |
| 5 | `cp .env.example .env && docker compose up -d --build` | 0 | pass |
| 6 | `curl --retry 30 --retry-connrefused -fsS http://localhost:3000` → HTTP 200 | 0 | pass |
| 7 | runtime auth smoke (signup 201 admin/alice@mock.local, dup 409, login 200, me=admin, logout ok, me=null) | 0 | pass |

Container logs confirm migrations applied (`No pending migrations to apply.`, `✓ Ready in 197ms`).

## Requirements Advanced

None.

## Requirements Validated

None.

## New Requirements Surfaced

None.

## Requirements Invalidated or Re-scoped

None.

## Operational Readiness

None.

## Deviations

None.

## Known Limitations

In-memory rate limiter is per-process (documented single-replica caveat); production-secure session cookie only under NODE_ENV=production; Prisma CLI emits a harmless package.json#prisma deprecation warning.

## Follow-ups

S02/S03 consume the authenticated session user, deterministic mock inbox, and messages/threads schema; S03 additionally consumes the usage_events ledger + DEFAULT_DAILY_SEND_CAP surface; production-build E2E path (next build + next start) remains to be wired in a later slice.

## Files Created/Modified

None.
<!-- gsd:state-version=100:1 -->
