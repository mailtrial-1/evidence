---
id: T07
parent: S03
milestone: M001
key_files:
  - (none)
key_decisions:
  - (none)
duration:
verification_result: mixed
completed_at:
blocker_discovered: false
---

# T07: Shipped e2e/send.spec.ts proving the full compose → guarded-send → per-recipient inbox delivery (+attachment) + Sent-copy → quota-banner 25→24 loop through the browser, green alongside auth and mailbox specs.

**Shipped e2e/send.spec.ts proving the full compose → guarded-send → per-recipient inbox delivery (+attachment) + Sent-copy → quota-banner 25→24 loop through the browser, green alongside auth and mailbox specs.**

## What Happened

Created `e2e/send.spec.ts` implementing the T07 acceptance flow as a `test.describe.serial` block against the existing isolated mock-DB harness (`playwright.config.ts` boots `next dev` + migrates a fresh `mkdtempSync` SQLite DB). `beforeAll` provisions the two actors (Alice sender, Bob recipient) via the `/api/auth/signup` request fixture, then the UI flow runs through the browser.

Flow: log in Alice → open `/compose` → assert the "25 of 25 sends left" banner → fill To/Subject → type into the labeled Tiptap editor (`aria-label="Message body"`) → attach an in-memory file with `setInputFiles` → Send → assert "Message sent." and the "24 of 25 sends left" banner. Then log in Bob, assert the message + attachment appear in the inbox/thread (plain-text body toggle confirms the sanitize→htmlToText round-trip). Finally assert Alice's Sent folder holds the message via `page.request.get('/api/mailbox?folder=sent')` (shares the page cookie jar, since the mailbox UI only renders the inbox folder).

Two decisions worth noting: (1) distinct local parts `alice2`/`bob2` avoid colliding with the `alice`(admin)/`bob`/`ratelimit` actors that `auth.spec.ts` already creates in the same shared DB; (2) the first run surfaced a Playwright strict-mode violation where `getByLabel("To")` substring-matched the Next.js dev-tools button (`aria-label="Open Next.js Dev Tools"`), fixed with `{ exact: true }`.

Final result: `npm run test:e2e` runs 11 tests — auth (5) + mailbox (3) + send (3) — all green, and `npx tsc --noEmit` is clean.

## Verification

`npm run test:e2e` → 11/11 passed (auth.spec 5, mailbox.spec 3, send.spec 3). The send spec asserts the quota banner 25→24, the success state, Bob's inbox thread + attachment filename + plain-text body, and Alice's Sent folder (via `page.request`). `npx tsc --noEmit` → clean (the new e2e/send.spec.ts is inside the tsconfig `**/*.ts` include).

## Verification Evidence

| # | Command | Exit Code | Verdict | Duration |
|---|---------|-----------|---------|----------|
| 1 | `npm run test:e2e` | 1 | fail | 25472ms |
| 2 | `npm run test:e2e` | 0 | pass | 28535ms |
| 3 | `npx tsc --noEmit` | 0 | pass | 3103ms |

## Deviations

None.

## Known Issues

None.

## Files Created/Modified

None.
<!-- gsd:state-version=285:1 -->
