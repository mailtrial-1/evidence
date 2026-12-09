---
id: T07
parent: S02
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

# T07: Added a Playwright E2E spec proving SSE live updates (no reload), reply threading via In-Reply-To/References, and XSS neutralization in the sandboxed iframe with a plain-text fallback.

**Added a Playwright E2E spec proving SSE live updates (no reload), reply threading via In-Reply-To/References, and XSS neutralization in the sandboxed iframe with a plain-text fallback.**

## What Happened

Created `e2e/mailbox.spec.ts` with three self-contained Playwright tests exercising the mock-mode read path end-to-end against the isolated, migrated SQLite DB that `playwright.config.ts` boots for each run.

The spec provisions its own local-part per test (`livealice`/`threadcarol`/`xssdave`) via `POST /api/auth/signup` and signs in through the login UI so the file passes whether or not `auth.spec.ts` has already run; `signUp()` tolerates a 409 re-run. A shared `deliverInbound()` helper drives `POST /api/dev/mock-inbound` to each user's deterministic `…@mock.local` inbox.

1. **SSE live update** — open `/mailbox` to an empty inbox, wait for the native `EventSource` handshake, then post a mock-inbound message and assert its subject appears within ~5 s with no `page.reload()`.
2. **Threading** — a parent message plus a reply (`inReplyTo`/`references` pointing at the parent's `rfcMessageId`) collapse into one conversation; the reply is the expanded latest, the original arrives collapsed (body hidden) and renders after clicking its header, so both bodies live in the same thread.
3. **XSS neutralization** — ingest malicious HTML (`<script>`, an `onerror` handler, and a `javascript:` link); assert the iframe `sandbox` is empty (no `allow-scripts`), the `srcdoc` contains no `<script`/`onerror`/`javascript:`, `window.__pwned` stays undefined, and the plain-text fallback renders via the "Plain text" toggle.

No source files were modified — the spec is assertion-only, per the task contract.

## Verification

Ran `npx playwright test e2e/mailbox.spec.ts` → 3 passed (17.3s), exit 0: the SSE-live-update, threading, and XSS-neutralization tests all pass against a fresh mock-mode dev server. Ran `npx tsc --noEmit` → exit 0 to confirm the new spec type-checks (e2e is inside tsconfig `include`), so the project-wide typecheck gate stays green.

## Verification Evidence

| # | Command | Exit Code | Verdict | Duration |
|---|---------|-----------|---------|----------|
| 1 | `npx playwright test e2e/mailbox.spec.ts` | 0 | passed | 20244ms |
| 2 | `npx tsc --noEmit` | 0 | passed | 4986ms |

## Deviations

None.

## Known Issues

None.

## Files Created/Modified

None.
<!-- gsd:state-version=285:1 -->
