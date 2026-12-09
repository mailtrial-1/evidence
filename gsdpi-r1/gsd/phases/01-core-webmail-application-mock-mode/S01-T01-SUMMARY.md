---
id: T01
parent: S01
milestone: M001
key_files:
  - Dockerfile
key_decisions:
  - Inject a build-stage ENV DATABASE_URL=file:/data/app.db placeholder in both deps and build stages (build-safe) rather than deferring the DATABASE_URL lookup out of env.ts module scope — preserves the fail-fast-at-boot gate while making the Docker build deterministic.
duration:
verification_result: passed
completed_at:
blocker_discovered: false
---

# T01: Made the one-step Docker run loop build-safe by injecting a build-stage DATABASE_URL placeholder so `next build` route collection can evaluate the fail-fast env loader, fixing the slice-headline acceptance regression.

**Made the one-step Docker run loop build-safe by injecting a build-stage DATABASE_URL placeholder so `next build` route collection can evaluate the fail-fast env loader, fixing the slice-headline acceptance regression.**

## What Happened

This task was reopened on a slice-level gate failure: `cp .env.example .env && docker compose up` failed at the Docker image build because `npm run build` (Next 16 "collect configuration" phase) threw `Invalid environment configuration — DATABASE_URL: Invalid input: expected string, received undefined` for `/api/auth/signup` and `/api/dev/mock-inbound`.

Root cause confirmed by reproduction: `src/lib/env.ts` does `export const env = loadEnv()` at module import (fail-fast) and throws when `DATABASE_URL` is absent; the T03/T04 route handlers import that module, so `next build` evaluates it during route collection. The Docker `build` stage (`RUN npm run build`) has no `.env` (it is in `.dockerignore` as `.env` / `.env.*`) and no `DATABASE_URL` (docker-compose supplies it only at runtime via `environment:` + `env_file:`, which do not apply during image build). I reproduced the exact throw with `node --import tsx` importing `src/lib/env.ts` without `DATABASE_URL`.

Fix (T01 scope — Dockerfile): add `ENV DATABASE_URL=file:/data/app.db` to BOTH the `deps` stage (so `postinstall: prisma generate` run inside `npm ci` can resolve the datasource env var) and the `build` stage (so `next build` route collection can evaluate `env.ts`). No DB is touched during build; the real value is still injected by docker-compose at runtime. This preserves the fail-fast-at-boot property while making the image build deterministic — chosen over deferring the DATABASE_URL lookup out of module scope to avoid weakening the boot-time gate and changing the env API used by T03/T04 code.

End-to-end re-verification from a clean checkout passed: the Docker image built (deps `npm ci` + `prisma generate` + `next build` all succeeded with no env error), Prisma `migrate deploy` reported "1 migration found ... No pending migrations to apply", the app served HTTP 200 on http://localhost:3000, and `docker compose down` cleaned up. Full regression suite green: `npx tsc --noEmit`, `npm test` (51 Vitest tests), `npm run build` (local), and `npm run test:e2e` (5 Playwright auth tests) all exit 0.

## Verification

Reproduced the failure, applied the Dockerfile fix, and re-ran the full slice-headline chain plus the complete regression suite.

1. Repro (before fix): `node --import tsx -e "import('./src/lib/env.ts')...` with DATABASE_URL unset → threw `Invalid environment configuration — DATABASE_URL: Invalid input: expected string, received undefined` (matches the gate diagnosis).
2. `cp .env.example .env && docker compose up -d --build` → image built cleanly; `next build` inside the image completed with no env error (routes /api/auth/signup and /api/dev/mock-inbound collected fine).
3. Container logs: "1 migration found in prisma/migrations / No pending migrations to apply" and "✓ Ready".
4. `curl --retry 24 --retry-connrefused --retry-delay 5 -fsS http://localhost:3000` → HTTP 200 (served the mock-mode app).
5. `docker compose down` → container removed cleanly.
6. `npx tsc --noEmit` → exit 0.
7. `npm test` → 7 files / 51 tests passed.
8. `npm run build` → exit 0.
9. `npm run test:e2e` → 5 passed (Playwright auth suite).

## Verification Evidence

| # | Command | Exit Code | Verdict | Duration |
|---|---------|-----------|---------|----------|
| 1 | `docker compose up -d --build` | 0 | pass | 42400ms |
| 2 | `curl --retry 24 --retry-connrefused --retry-delay 5 -fsS http://localhost:3000` | 0 | pass | 91ms |
| 3 | `npx tsc --noEmit` | 0 | pass | 4420ms |
| 4 | `npm test` | 0 | pass | 12049ms |
| 5 | `npm run build` | 0 | pass | 4590ms |
| 6 | `npm run test:e2e` | 0 | pass | 14812ms |

## Deviations

None.

## Known Issues

None.

## Files Created/Modified

- `Dockerfile`
<!-- gsd:state-version=285:1 -->
