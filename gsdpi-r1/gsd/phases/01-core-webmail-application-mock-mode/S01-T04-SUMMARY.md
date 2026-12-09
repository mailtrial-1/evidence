---
id: T04
parent: S01
milestone: M001
key_files:
  - (none)
key_decisions:
  - (none)
duration:
verification_result: passed
completed_at:
blocker_discovered: false
---

# T04: Delivered the user-facing auth flow — signup/login/logout/me route handlers plus Tailwind signup/login/home pages — so the first user signs up as admin with a deterministic `alice@mock.local` inbox and logs in/out against a DB-backed session.

**Delivered the user-facing auth flow — signup/login/logout/me route handlers plus Tailwind signup/login/home pages — so the first user signs up as admin with a deterministic `alice@mock.local` inbox and logs in/out against a DB-backed session.**

## What Happened

Implemented the S01 auth surface on top of the T02 primitives (password/session/rate-limit/csrf) and the T03 MailTransport boundary. Four route handlers:

- `api/auth/signup` (POST): validates FR-1 (display name, local-part canonicalized to lowercase, 12+ char password), enforces the `signup_enabled` gate (FR-4, default open), fails fast with 409 on a taken local-part, calls `MailTransport.createInbox()` to obtain the deterministic `<localPart>@mock.local` address (FR-2, wrapped so an inbox failure returns 502 before any user row is written), then assigns `admin` to the first user inside a single Prisma transaction (count + insert) so two concurrent first signups cannot both become admin. A lost uniqueness race is caught as P2002 → 409.
- `api/auth/login` (POST): CSRF-checked, rate-limited (5/15 min per account) before any verify; verifies Argon2id, then `createSession()` (sets the HTTP-only `sid` cookie). Unknown account and wrong password return a uniform 401 (only wrong password registers a limiter failure); disabled account → 403; success resets the limiter.
- `api/auth/logout` (POST): CSRF-checked, `destroySession()` + cookie clear.
- `api/auth/me` (GET): `getSessionUser()` → `{ user }` cheap hook.

Pages: signup (client component — shows the deterministic inbox address + admin badge on success), login (client — fetch then `router.push("/")`), and the home page rewritten as a client component that reads `/api/auth/me` and offers logout (no build-time cookie reads).

Key behavior decision: signup does NOT auto-create a session — account creation and login stay separate, matching the slice demo ("first user signs up … then logs in/out") and keeping login the single session entry point. Local-parts are lowercase-canonicalized at both signup and login so `Alice` ≡ `alice`, consistent with MockTransport's deterministic lowercase address.

## Verification

Typecheck, build, and the pre-existing unit suite all pass, and the flow was exercised end-to-end against an isolated temp SQLite (migrated with `prisma migrate deploy`) served by the production `next start` build:

- `npx tsc --noEmit` → clean (exit 0).
- `npm run build` → green; routes `/`, `/login`, `/signup` static and `/api/auth/{signup,login,logout,me}` + `/api/dev/mock-inbound` dynamic.
- `npm test` → 38 tests pass (no regression).
- Runtime curl smoke: first signup → 201 `role=admin` `inboundAddress=alice@mock.local`; second user → `role=user`; duplicate local-part → 409; short password → 400; login → 200 with HttpOnly `sid` cookie; `/api/auth/me` → the user; logout → `{"ok":true}`; `/api/auth/me` after logout → `{"user":null}`; 6th wrong-password login → 429 `retryAfterSeconds:900`; `signup_enabled=false` → 403 "Public sign-up is currently disabled".

## Verification Evidence

| # | Command | Exit Code | Verdict | Duration |
|---|---------|-----------|---------|----------|
| 1 | `npx tsc --noEmit` | 0 | pass | 3712ms |
| 2 | `npm run build` | 0 | pass | 7314ms |
| 3 | `npm test` | 0 | pass | 1510ms |

## Deviations

None.

## Known Issues

None.

## Files Created/Modified

None.
<!-- gsd:state-version=285:1 -->
