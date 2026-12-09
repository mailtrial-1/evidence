---
id: T02
parent: S01
milestone: M001
key_files:
  - src/lib/password.ts
  - src/lib/session.ts
  - src/lib/rate-limit.ts
  - src/lib/csrf.ts
  - vitest.config.ts
  - src/lib/password.test.ts
  - src/lib/rate-limit.test.ts
  - src/lib/csrf.test.ts
key_decisions:
  - Session cookie `secure` flag is production-only (`process.env.NODE_ENV === 'production'`) so the http://localhost mock demo and curl/Playwright flows aren't broken by browsers/curl that refuse Secure cookies over plain HTTP; localhost is a trustworthy loopback context.
  - Argon2id via @node-rs/argon2 defaults (omit `algorithm` option) to avoid the ambient `const enum` + isolatedModules TS2748 clash.
  - Lazy 7-day-idle session extension persists last_seen_at/expires_at at most once/hour per session to bound DB writes under read-heavy traffic.
duration:
verification_result: passed
completed_at:
blocker_discovered: false
---

# T02: Shipped the auth foundation primitives — Argon2id password hashing, DB-backed 7-day-idle session helpers, an in-memory 5/15-min login rate limiter, and a CSRF peer check — with 23 passing Vitest unit tests and a clean tsc typecheck.

**Shipped the auth foundation primitives — Argon2id password hashing, DB-backed 7-day-idle session helpers, an in-memory 5/15-min login rate limiter, and a CSRF peer check — with 23 passing Vitest unit tests and a clean tsc typecheck.**

## What Happened

T02 built the four pure auth primitives that T04 (signup/login) and every later mailbox action depend on. All production code lives under src/lib/ and the tests are pure (no DB, no network).

password.ts wraps @node-rs/argon2 (Argon2id, OWASP baseline 19 MiB / 2 passes / 1 thread). hashPassword returns the PHC string (salt embedded), throws on empty input; verifyPassword is constant-time and returns false (never throws) on wrong/malformed input — so T04's login can treat "not verified" uniformly. One real fix surfaced here: the lib's default algorithm already is Argon2id, so I omit the `algorithm` option rather than reference the ambient `const enum Algorithm`, which fails `tsc` with TS2748 under tsconfig `isolatedModules` (captured as a gotcha).

session.ts implements D002 + FR-3: raw token = 32 random bytes base64url; DB stores sha256(token) in sessions.token_hash (unique), never the raw token. createSession writes the row and sets the httpOnly/lax 7-day `sid` cookie; getSessionUser resolves the cookie → user, lapsing on idle (last_seen_at + 7d) or hard expiry (expires_at), and lazily rolls last_seen_at/expires_at forward at most once/hour to bound writes. extendSession force-extends and refreshes the cookie; destroySession deletes the row and clears the cookie. It is a server helper (route handlers/layouts), not a Next middleware — documented. One local adaptation: `secure` is set in production only (localhost demo + curl/Playwright refuse Secure cookies over plain http).

rate-limit.ts is an in-memory sliding-window limiter (5 failures / 15 min per account) with an injectable clock for deterministic tests, a documented single-replica caveat, and a process-wide default singleton for T04.

csrf.ts implements the NFR-4 peer check: mutating methods reject cross-site Sec-Fetch-Site and Origin/host mismatches; safe methods and same-origin/none (and header-less curl) pass under SameSite=Lax. The pure evaluateCsrf function takes plain strings for testability; assertCsrfSafe is the Request adapter that throws CsrfError (→ map to 403).

vitest.config.ts wires the @/ → src alias to mirror tsconfig paths.

## Verification

Ran `npm test` (Vitest) — all 3 test files passed, 23 tests green (password 5, rate-limit 5, csrf 13). Ran `npx tsc --noEmit` — clean (exit 0) after removing the ambient const enum `Algorithm` reference, proving session.ts, rate-limit.ts, csrf.ts and their imports typecheck against Next/Prisma types. Both command exit codes are 0.

## Verification Evidence

| # | Command | Exit Code | Verdict | Duration |
|---|---------|-----------|---------|----------|
| 1 | `npm test` | 0 | passed | 1779ms |
| 2 | `npx tsc --noEmit` | 0 | passed | 2451ms |

## Deviations

None.

## Known Issues

None.

## Files Created/Modified

- `src/lib/password.ts`
- `src/lib/session.ts`
- `src/lib/rate-limit.ts`
- `src/lib/csrf.ts`
- `vitest.config.ts`
- `src/lib/password.test.ts`
- `src/lib/rate-limit.test.ts`
- `src/lib/csrf.test.ts`
<!-- gsd:state-version=285:1 -->
