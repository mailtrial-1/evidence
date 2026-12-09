# S01 — Accounts, Session & MailTransport foundation (mock run loop) — Research

**Date:** 2026-12-08

## Summary

This is a **greenfield** repository: the working tree contains only `SPEC.md`, `.env`, `.gitignore`, and a single `chore: init project` commit. There is no `package.json`, no `tsconfig`, no `Dockerfile`, no `docker-compose.yml`, and no `.env.example`. S01 must therefore stand up the entire application skeleton — the Next.js App Router + Prisma/SQLite + Docker one-step run loop — **and** deliver auth (sign-up/login/logout, first-user-admin, HTTP-only 7-day-idle DB session) **and** the `MailTransport` boundary with `MockTransport` and idempotent `ingestMessage()`. Decisions D001–D006 already fix the hard architectural choices: Prisma + committed migrations (D001), DB-backed opaque session tokens (D002), and a mock-first `MailTransport` interface (D005).

The dominant research risk is **version drift in the npm ecosystem**, not the app logic. `prisma@latest` resolves to `8.0.0-rc.40` (the contract-first rewrite — a release candidate) while `@prisma/client@latest` resolves to `7.10.1`, and `typescript@latest` resolves to `7.0.2` (the tsgo/native-port rewrite). A naïve `npm i prisma @prisma/client typescript` produces mutually incompatible, unreleased majors. The environment is Node `22.23.5` (spec-fixed Node 22 LTS), npm `10.9.9`, Docker `29.10.1`, Compose `v5.8.1`.

## Recommendation

Pin everything to **stable majors and freeze them**: **Prisma `6.19.3`** (classic `schema.prisma` + `@prisma/client` + `prisma migrate dev/deploy`; no driver adapters, no new `prisma.config.ts`), **TypeScript `5.9.3`** (avoid the 7.0 tsgo rewrite until it is proven compatible with Prisma/Next), **Next.js `16.5.1`** + React `19.3.1`, **`@node-rs/argon2` `2.2.2`** for argon2id password hashing (prebuilt N-API binaries — no node-gyp in Docker), and **`node:crypto`** for the opaque session token. Do **not** adopt Better-Auth/Auth.js/Lucia — D002 fixes a hand-rolled DB-backed opaque token model, and the spec's `sessions` table + revocation semantics are simpler to implement directly than to bend a framework into. `MailtrapTransport` and Cloudflare provisioning (FR-25–FR-28, acceptance 11–18) are **out of M001 scope** — the roadmap and 6 slices target acceptance items 1–10 in mock mode; S01 ships only the `MailTransport` interface + `MockTransport`.

## Implementation Landscape

### Key Files

**Infrastructure / run loop (R026, NFR-1)**
- `package.json` — pinned deps; scripts `dev`, `build`, `start`, `db:generate`, `db:migrate`, `db:seed`, `test` (Vitest), `test:e2e` (Playwright). Keep `prisma` + `@prisma/client` as regular (non-dev) deps so `prisma migrate deploy` runs in the runtime image.
- `.env.example` — **must be created** (NFR-1 does `cp .env.example .env`). Mock-safe defaults: `MAIL_TRANSPORT=mock`, `DATABASE_URL=file:./data/app.db`, `DEFAULT_DAILY_SEND_CAP=25`, `INBOUND_POLL_SECONDS=0`, `MOCK_INBOUND_DOMAIN=mock.local`, and blank placeholders for `MAILTRAP_API_TOKEN`/`CLOUDFLARE_API_TOKEN`/`MAIL_FROM_DOMAIN`/`PUBLIC_BASE_URL`/`MAILTRAP_WEBHOOK_SECRET`. (The current `.env` already carries these keys but is **missing `DATABASE_URL`** — S01 must add it to both files.)
- `tsconfig.json` — `strict: true` (spec-mandated), `moduleResolution: bundler`, `paths` alias `@/* → src/*`.
- `next.config.ts` — minimal; Node runtime default (do not export `runtime = 'edge'` anywhere — edge is deprecated and cannot run Prisma/SQLite).
- `Dockerfile` — multi-stage on `node:22-slim` (glibc; avoids musl rebuilds of native modules): build stage `npm ci` → `prisma generate` → `next build`; runtime stage `npm ci --omit=dev`, copy `.next` + `prisma/`, `docker-entrypoint.sh`.
- `docker-entrypoint.sh` — `npx prisma migrate deploy && exec npm start`. This is the single step that satisfies "migrations applied with no other steps".
- `docker-compose.yml` — one `app` service (`build: .`, ports `3000:3000`, `DATABASE_URL=/data/app.db`, named volume `sqlite-data:/data`). Keep `.env.example`-driven env passthrough; **omit** the deprecated top-level `version:` key (Compose v5).

**Database (D001, spec §5 data model)**
- `prisma/schema.prisma` — all 11 entities from the boundary map + spec table: `users`, `sessions`, `threads`, `messages`, `attachments`, `labels`, `message_labels`, `contacts`, `usage_events`, `sync_state`, `app_settings`. Add the D001/D002 columns the spec list omits: `sessions.token_hash` (unique, SHA-256 of the cookie token — never store the raw token), `attachments.content_id?`. `daily_send_cap` nullable on `users`. `messages.mailtrap_message_id` with a `@@unique([user_id, mailtrap_message_id])` for ingest idempotency.
- `prisma/migrations/*` — committed. Use `prisma migrate dev --name init` once. Defer the **FTS5** virtual-table + sync-trigger raw SQL migration to S04 (search is first exercised there; keeps S01 tight and finalizes FTS5 against the stable `messages` columns). D001 is satisfied either way — record it as a deferred migration, not a `schema.prisma` model.
- `prisma/seed.ts` — optional; not required for FR-4 (first user is admin via the UI), but handy for local/dev.

**Auth (R001 / FR-1, FR-3, FR-4; D002)**
- `src/lib/env.ts` — typed, fail-fast env loader (zod or a small manual validator). Missing `DATABASE_URL` etc. should throw at boot, not mid-request.
- `src/lib/prisma.ts` — singleton `PrismaClient` (guards dev HMR re-instantiation).
- `src/lib/password.ts` — `hashPassword` / `verifyPassword` wrapping `@node-rs/argon2` (argon2id, default params).
- `src/lib/session.ts` — `createSession(userId)`, `getSessionUser()`, `destroySession()`, `extendSession()` (lazy 7-day idle roll); `crypto.randomBytes(32).toString('base64url')` token, store `sha256(token)` in `sessions.token_hash`, set cookie `sid` = raw token with `httpOnly, secure, sameSite: 'lax', path: '/'`. `getSessionUser` is the "middleware" the boundary map references — a **server helper called from route handlers/layouts**, not a Next `middleware.ts`/`proxy.ts` file.
- `src/lib/rate-limit.ts` — in-memory login limiter keyed by account, 5 failures / 15 min, injectable clock for tests. Document the single-replica caveat (fine for mock/CI).
- `src/lib/csrf.ts` (small) — NFR-4: reject cross-origin mutating requests by verifying `Origin`/`Sec-Fetch-Site` when `sameSite: lax`; used by mutating route handlers.

**MailTransport boundary (R016 / R002; D005)**
- `src/lib/mail/transport.ts` — `MailTransport` interface (`send`, `createInbox`, `listMessages(since)`, `getMessage(id)`, `getAttachment(id)`) + shared input/output types.
- `src/lib/mail/mock.ts` — `MockTransport`: `createInbox()` returns a **deterministic** address `${local_part}@${MOCK_INBOUND_DOMAIN}` (deterministic because `local_part` is unique — downstream slices and Playwright must be able to predict it); `send()` stores sent mail in DB and, when a recipient is a local user's address, routes through `ingestMessage()`; returns a deterministic stored message id.
- `src/lib/mail/index.ts` — selector reading `MAIL_TRANSPORT`; defaults to `mock`, throws a clear error on unknown value.
- `src/lib/mail/ingest.ts` — `ingestMessage(payload)` idempotent (upsert/ignore on `(user_id, mailtrap_message_id)`), maps to `messages` + `attachments`.
- `src/lib/quota.ts` — `DEFAULT_DAILY_SEND_CAP` read + nullable per-user `daily_send_cap` override (S01→S03 surface); `usage_events` ledger type.
- `src/lib/settings.ts` — `app_settings` read/write, defaulting `signup_enabled = true`.

**API + UI (route handlers per spec component 2)**
- `app/api/auth/signup/route.ts` (`POST`) — FR-1 (display name, unique local-part, 12+ char password); FR-4 (first user → `role=admin`); FR-2 mock inline: call `transport.createInbox()`, store `inbound_address`, roll back on failure; blocks when `signup_enabled=false`.
- `app/api/auth/login/route.ts` (`POST`) — rate-limit, `verifyPassword`, `createSession` (set cookie).
- `app/api/auth/logout/route.ts` (`POST`) — `destroySession`, clear cookie.
- `app/api/auth/me/route.ts` (`GET`) — current session user (cheap test/UI hook).
- `app/api/dev/mock-inbound/route.ts` (`POST`) — guarded to `MAIL_TRANSPORT=mock` (404/403 otherwise); accepts a message payload (with threading headers + attachments) and calls `ingestMessage`.
- `app/(auth)/signup/page.tsx`, `app/(auth)/login/page.tsx` — minimal forms; `app/page.tsx` — trivial "logged in as X / logout" placeholder (real inbox is S02). Use route handlers (fetch) rather than Server Actions to keep the API surface explicit and Playwright-testable.
- Styling: decide once here — recommend **Tailwind v4** as the app-wide approach since S02–S06 UI builds on it; S06 owns responsive polish. (If avoiding a styling dep, plain CSS modules work; just don't change the decision mid-build.)

### Build Order

Natural seams (independent work units for the planner):

1. **Scaffold + run loop (first proof, highest risk).** `package.json` (pinned deps) → `tsconfig`/`next.config`/`.env.example`/env loader → a trivial `app/page.tsx` → `Dockerfile` + `docker-compose.yml` + entrypoint. **Prove `cp .env.example .env && docker compose up` boots at `localhost:3000`** before any feature code. Retires the milestone's #1 run-loop risk (D006 risk-first ordering).
2. **Database.** `prisma/schema.prisma` (all 11 tables) + `init` migration + `prisma` singleton + `src/lib/env.ts` wiring for `DATABASE_URL`. Unblocks auth and mail. (Can run in parallel with #1 once deps are pinned — schema doesn't need the UI.)
3. **Auth foundation.** `password.ts` + `session.ts` + `rate-limit.ts` (+ Vitest unit tests). Pure logic, no UI dependency.
4. **Auth surface.** Signup/login/logout/me route handlers + minimal pages (`getSessionUser` wiring, first-admin, signup_enabled, rate limit, CSRF check).
5. **MailTransport + mock.** `transport.ts` interface → `mock.ts` → `ingest.ts` → `quota.ts`/`settings.ts` → `mock-inbound` route. Depends on #2 (schema) and #3 (session user for ingest scoping).
6. **Determinism + ledger.** Lock the deterministic mock address scheme (#5) and the `usage_events`/`daily_send_cap` read so S03 has a stable contract.
7. **Tests + seed.** Vitest (password/session/rate-limit/ingest-idempotency/mock-determinism) + minimal Playwright (signup-first-user-admin, login/logout) + `db:seed` if desired. `npm test` + `npm run test:e2e`.

### Verification Approach

- **Run loop (item 1 / NFR-1):** `cp .env.example .env && docker compose up` → app on `http://localhost:3000`; `docker compose exec app npx prisma migrate deploy` is a no-op on re-run (idempotent); `prisma migrate status` shows all applied.
- **Unit (Vitest):** argon2 hash/verify round-trip; session create/read/extend/destroy and revocation (delete row → `getSessionUser` returns null); login rate-limit rejects 6th failure within 15 min; `ingestMessage` ignores a duplicate `(user_id, mailtrap_message_id)`; `MockTransport.createInbox` is deterministic for the same `local_part`.
- **Integration (Vitest, temp SQLite file):** signup → user persists with `role=admin` and `inbound_address`; login sets the `sid` cookie and `getSessionUser` resolves it; mock-inbound route pushes a message into the DB exactly once.
- **E2E (Playwright, mock):** first signup lands admin with a mock inbound address; logout clears the session and login re-establishes it. Desktop + 390 px viewport (full responsive matrix is S06; S01 just keeps the auth flow usable).
- **Gate:** `npm test` and `npm run test:e2e` pass from clean checkout; `docker compose up` requires no manual steps.

## Don't Hand-Roll

| Problem | Existing Solution | Why Use It |
|---------|------------------|------------|
| Argon2id password hashing | `@node-rs/argon2` (2.2.2) | Spec requires argon2id or bcrypt; prebuilt N-API binaries = no `node-gyp`/`g++` in the Docker build; memory-hard vs. bcrypt. |
| Opaque session token + hashing | `node:crypto` `randomBytes` / `createHash('sha256')` | Exactly matches D002; no dependency, no secret to rotate. |
| Typed, fail-fast env config | `zod` (or a ~20-line manual validator) | Fails closed at boot on missing `DATABASE_URL`/`MAIL_TRANSPORT`; avoids scattered `process.env` reads. |
| SQLite driver / query engine | Prisma 6 classic `@prisma/client` | Stays on the battle-tested bundled engine; avoids the Prisma 7 driver-adapter + `better-sqlite3` native-dep surface. |

## Constraints

- **Node.js 22 LTS** fixed by spec (env has 22.23.5).
- **TypeScript `strict: true`** fixed by spec.
- **SQLite on a named volume** — `DATABASE_URL` must point at a writable mounted path (`/data/app.db`), and SQLite is single-writer: use the Prisma singleton and a single `app` replica in mock/dev.
- **`cookies()` is async** in Next 15+/16 — always `await cookies()` before `.get/.set/.delete` (confirmed in Next 16 docs).
- **Edge runtime is deprecated in Next 16** and cannot run Prisma/SQLite — use the Node runtime and a `getSessionUser` server helper instead of a `middleware.ts`/`proxy.ts` for DB session checks.
- **Pin Prisma and TypeScript to stable majors** — `prisma@latest` is an RC of the contract-first rewrite; `typescript@latest` is the 7.0 native-port rewrite.
- **Native modules must be prebuilt** (no compile step) — `@node-rs/argon2` ships prebuilt; use `node:22-slim` (glibc) base, not Alpine/musl, to avoid rebuilds.
- **`.env` is gitignored; `.env.example` is tracked** (already the exception in `.gitignore`) — the latter is a deliverable, not a nicety.

## Common Pitfalls

- **`npm i prisma @prisma/client` installs mismatched majors** (`8.0.0-rc.40` vs `7.10.1`). Pin both to `6.19.3` (or both to `7.10.1`); never mix.
- **Prisma 7 changed the shape** (mandatory `prisma.config.ts` + driver adapters like `@prisma/adapter-better-sqlite3`). If the team wants Prisma 7, adopt it wholesale (config + adapter + `better-sqlite3`); otherwise stay on 6.x. Don't follow 6.x tutorials against 7.x tooling.
- **Don't run DB session checks in Next middleware/proxy** — historically edge-bound and couldn't reach Prisma; even though Next 16's `proxy` is nodejs-runtime, a plain server helper is simpler and works everywhere (route handlers, layouts, server components). Note: `proxy.ts` also cannot set cookies the same way and complicates composition.
- **Raw session token in the DB** — store `sha256(token)`; a leaked `.db` file must not expose live sessions. Revocation = deleting/expiring the row (admin disable, D002).
- **`prisma migrate deploy` vs `migrate dev`** — `deploy` applies committed migrations deterministically (what Docker should run); reserve `migrate dev` for generating them.
- **CSRF (NFR-4) is easy to skip** on `POST` route handlers — `sameSite: 'lax'` mitigates most cases, but still verify `Origin`/`Sec-Fetch-Site` on mutating handlers (or use Server Actions' built-in origin checks). Bad-webhook-signature is a later (mailtrap) concern, but the pattern lands here.
- **In-memory rate limiter resets on restart** — acceptable in mock/CI; keep it injectable for tests and document the limitation (multi-replica would need a DB-backed limiter).

## Open Risks

- **Prisma 7 → 8 / tsgo churn** — if a stable Prisma 8 or stable TypeScript 7 lands mid-build and the team upgrades, migration/`schema.prisma` shape changes materially. Freezing 6.19.3 + 5.9.3 is the mitigation.
- **Next 16 novelty** — Cache Components and the `middleware`→`proxy` rename are recent; low risk for route handlers but worth pinning exact `16.5.1` and not pulling `canary`.
- **Deterministic mock address scheme must be locked in S01** — downstream slices and Playwright predict inbound addresses; changing the format later breaks tests. Define `MOCK_INBOUND_DOMAIN` + `${local_part}@domain` once.
- **FTS5 migration timing** — deferring the raw-SQL virtual table + triggers to S04 risks a mid-slice migration conflict if `messages` columns drift; keep the `messages` schema stable across S02/S03 or pull FTS5 into S01.

## Skills Discovered

| Technology | Skill | Status |
|------------|-------|--------|
| Prisma (schema/migrations/client) | `prisma/skills@prisma-client-api`, `prisma/skills@prisma-database-setup`, `prisma/skills@prisma-cli` | available (not installed) — suggest `npx skills add prisma/skills@prisma-database-setup` for the executor |
| React/Next.js best practices | `vercel-labs/agent-skills@vercel-react-best-practices` | available (not installed) |
| Auth frameworks (Better-Auth etc.) | `kryptobaseddev/awesome-skills@better-auth` | available (not installed) — **not recommended**, conflicts with D002 |

## Sources

- Inlined `SPEC.md` (§2 stack + components, §3 FR-1…FR-4, §4 mock transport + env vars, §5 data model, §6 NFR-1/security + tests) and `.gsd` ROADMAP.md/BOUNDARY MAP (S01 → S02/S03 produces) — authoritative scope.
- `memory_query` (MEM002 session model, MEM005 MailTransport/mock, MEM006 slice decomposition) and `DECISIONS.md` D001–D006.
- npm registry version checks (`next` 16.5.1, `prisma` 8.0.0-rc.40 vs `@prisma/client` 7.10.1, `typescript` 7.0.2 vs 5.9.3, `@node-rs/argon2` 2.2.2, prisma 6.19.3 / 7.10.1 stable lines).
- Next.js 16 docs (async `cookies()`, route-handler session cookie, `runtime` edge-deprecated, `middleware`→`proxy`).
- Prisma ORM docs (`/prisma/orm`) confirming the contract-first/driver-adapter direction in Prisma 7/8 that motivates pinning the classic 6.x line.
<!-- gsd:state-version=100:1 -->
