---
sliceId: S01
uatType: runtime-executable
verdict: PASS
attempt: 1
runId: uat:M001:S01:attempt-1
worktreeRoot: /home/ubuntu/mailtrial-gsdpi-r1
date: 2026-12-08T07:19:49.104Z
---

# UAT Result - S01

## Checks

| Check | Mode | Result | Evidence | Notes |
|-------|------|--------|----------|-------|
| One-step boot: docker compose up -d --build boots app on :3000 in mock mode with migrations applied; curl HTTP 200; logs show migration messages. | runtime | PASS | gsd_uat_exec:f824c101-641b-4cb9-9e58-8b0d861486ad<br>gsd_uat_exec:1696b2fa-5d6f-4a31-b2f0-c832d8cfa404 | Fresh `docker compose down -v` then `up -d --build` (exit 0, image cached). Warm-up + UAT-specified `curl --retry-connrefused` both return HTTP 200. Fresh-boot logs: '1 migration found in prisma/migrations', 'Applying migration 20261208060635_init', 'All migrations have been successfully applied.' Restart logs: 'No pending migrations to apply.' (idempotent) + HTTP 200. |
| First-signup → admin + deterministic inbox (POST /api/auth/signup alice → 201 role=admin inboundAddress=alice@mock.local). | runtime | PASS | gsd_uat_exec:86580ed2-93c1-4a56-a1bd-1829b09c374c | HTTP 201; body {"localPart":"alice","role":"admin","inboundAddress":"alice@mock.local"}. |
| Duplicate local-part: repeat signup localPart=alice → 409 (case-insensitive Alice also collides). | runtime | PASS | gsd_uat_exec:86580ed2-93c1-4a56-a1bd-1829b09c374c | Both `alice` and `Alice` returned 409 'Local part "alice" is already taken', confirming lowercase-canonicalized collision. |
| Second user → non-admin (signup localPart=bob → 201 role=user inboundAddress=bob@mock.local). | runtime | PASS | gsd_uat_exec:86580ed2-93c1-4a56-a1bd-1829b09c374c | HTTP 201; body {"localPart":"bob","role":"user","inboundAddress":"bob@mock.local"}. |
| Login sets session (POST /api/auth/login → 200, HTTP-only sid cookie; Secure in production; SameSite=Lax). | runtime | PASS | gsd_uat_exec:e95b0080-440f-4e8f-a43e-42c66cc0078c | HTTP 200. Set-Cookie: `sid=...; Path=/; Expires=...; Max-Age=604800; Secure; HttpOnly; SameSite=lax` (production container → Secure present), body resolves alice/admin. |
| Session resolution: GET /api/auth/me with sid cookie → 200 {user:{localPart:alice, role:admin, status:active}}. | runtime | PASS | gsd_uat_exec:e95b0080-440f-4e8f-a43e-42c66cc0078c | HTTP 200; {"user":{"id":"...","localPart":"alice","displayName":"Alice","role":"admin","status":"active"}}. curl sends the Secure cookie to localhost (trustworthy loopback context). |
| Logout: POST /api/auth/logout → 200 {ok:true}; subsequent /api/auth/me → {user:null}. | runtime | PASS | gsd_uat_exec:e95b0080-440f-4e8f-a43e-42c66cc0078c | logout HTTP 200 {"ok":true}; immediate /me HTTP 200 {"user":null}. |
| Login rate limit: 6 wrong-password logins for one account; 6th returns 429 with retryAfterSeconds:900. | runtime | PASS | gsd_uat_exec:8fc06410-34e9-45c0-9990-539fff69603b | Attempts 1-5 returned 401 'Invalid credentials'; attempt 6 returned 429 {"error":"Too many failed login attempts...","retryAfterSeconds":900}. |
| Automated regression: npm run test:e2e (Playwright e2e/auth.spec.ts) and npm test (51 Vitest tests) — all pass. | runtime | PASS | gsd_uat_exec:1f3b3faa-1ef3-4c2f-9da8-cea3316e3d48<br>gsd_uat_exec:ce5a4303-9e25-446a-9394-dab1189b9333 | npm test: 7 files / 51 tests passed (exit 0). npm run test:e2e: 5 passed in 12.0s (exit 0). |
| Edge case: short password (<12 chars) → 400. | runtime | PASS | gsd_uat_exec:86580ed2-93c1-4a56-a1bd-1829b09c374c | HTTP 400 {"error":"Password must be at least 12 characters"}. |
| Edge case: app_settings.signup_enabled=false → signup returns 403 'Public sign-up is currently disabled'. | runtime | PASS | gsd_uat_exec:df39cd23-467c-4f11-ae61-d0997dc4c814 | Toggled setting via prisma inside the container; signup returned 403 'Public sign-up is currently disabled'; restored true and a fresh signup returned 201 again. |
| Edge case: POST /api/dev/mock-inbound — malformed JSON → 400; no local-user match → 404; valid recipient → 200 delivered. | runtime | PASS | gsd_uat_exec:374dacf8-d82e-4e8c-a28c-b803d474b51a | Malformed JSON → 400 'invalid JSON body'; unknown recipient → 404 'no local user matches'; alice@mock.local → 200 {"delivered":1}. The 'MAIL_TRANSPORT != mock → 404' branch is the inverse of this slice's mock runtime and not exercisable without flipping transport (mock-mode behavior fully verified). |
| Edge case: local-part is lowercase-canonicalized at signup and login (Alice ≡ alice). | runtime | PASS | gsd_uat_exec:86580ed2-93c1-4a56-a1bd-1829b09c374c | Verified via tc3 collision: signup with localPart 'Alice' canonicalized to 'alice' and returned 409 (already taken). |
| Edge case: createInbox failure during signup → 502 with no partial user row (transactional rollback). | artifact | PASS | gsd_uat_exec:d1c86579-f386-4a24-93d7-44c4313d6c6f | Verified by source structure: mailTransport.createInbox (signup route line 105) runs BEFORE prisma.$transaction { tx.user.create } (lines 117-120) and returns 502 'Could not create your inbound inbox' on throw (lines 107-110), so a createInbox failure writes no user row. Not runtime-triggerable in mock mode (createInbox only throws on empty local-part, which validation rejects first); no fault-injection path exists. |

## Overall Verdict

PASS - All 9 test cases and 5 edge cases pass: one-step docker boot (migrations applied + idempotent no-pending on restart, HTTP 200), first-user admin deterministic inbox, duplicate/case-insensitive 409, second-user non-admin, login session cookie (HttpOnly/Secure/SameSite=Lax), /api/auth/me resolution, logout, login rate-limit (6th→429 retryAfterSeconds:900), and 51 Vitest + 5 Playwright regression tests all green.

## Tool Presentation

```json
{
  "surface": "mcp",
  "presentedTools": [
    "gsd_uat_exec",
    "gsd_uat_result_save",
    "gsd_resume",
    "gsd_milestone_status",
    "gsd_journal_query",
    "find",
    "glob",
    "grep",
    "ls",
    "read"
  ],
  "blockedTools": [
    {
      "name": "edit",
      "reason": "forbidden during run-uat"
    },
    {
      "name": "write",
      "reason": "forbidden during run-uat"
    },
    {
      "name": "gsd_exec",
      "reason": "forbidden during run-uat"
    },
    {
      "name": "gsd_summary_save",
      "reason": "forbidden during run-uat"
    },
    {
      "name": "gsd_save_gate_result",
      "reason": "forbidden during run-uat"
    },
    {
      "name": "search-the-web",
      "reason": "forbidden during run-uat"
    },
    {
      "name": "WebSearch",
      "reason": "forbidden during run-uat"
    },
    {
      "name": "Bash",
      "reason": "forbidden during run-uat"
    },
    {
      "name": "Write",
      "reason": "forbidden during run-uat"
    },
    {
      "name": "Edit",
      "reason": "forbidden during run-uat"
    }
  ],
  "toolPresentationPlanId": "run-uat/default-v1"
}
```

## Gate

Aggregate UAT gate saved as pass.
<!-- gsd:state-version=100:1 -->
