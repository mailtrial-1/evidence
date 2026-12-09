---
id: T07
parent: S04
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

# T07: Added a 5,000-message list/search perf timing test and an acceptance-item-6 Playwright E2E spec (star / label / search-by-body / search-by-attachment / trash / restore / empty-trash), then green-lit the full slice gate (tsc, 137 unit tests, production build, 17 E2E tests).

**Added a 5,000-message list/search perf timing test and an acceptance-item-6 Playwright E2E spec (star / label / search-by-body / search-by-attachment / trash / restore / empty-trash), then green-lit the full slice gate (tsc, 137 unit tests, production build, 17 E2E tests).**

## What Happened

T07 closed S04's verification gate with two new test assets. (1) `src/lib/mail/perf.test.ts` seeds 5,000 messages via the bulk `prisma.thread.createMany` + `prisma.message.createMany` path (one thread per message, not a 5,000× `ingestMessage` loop — the `messages_fts` AFTER INSERT trigger still fires per-row on `createMany`), then asserts `listThreads(userId, { pageSize: 50 })` completes in <1000 ms and a unique-term `searchThreadIds(userId, { q, folder: 'inbox' })` in <500 ms, measured with `performance.now()` from `node:perf_hooks` on the isolated temp SQLite DB. (2) `e2e/organize.spec.ts` reuses the `signUp`/`logIn`/`deliverInbound` helper pattern from `e2e/mailbox.spec.ts` to prove, at browser level: star flips the indicator (Star→Unstar + the `Starred` badge), label apply filters the thread into view, a body-text term search returns the match and hides a decoy, an attachment-filename search returns the match and hides a decoy, move-to-Trash lands the message under Trash and restore brings it back to Inbox, and Empty Trash leaves Trash empty (confirmation dialog accepted).

Two local adaptations to the plan. First, label *creation* has no UI surface (T05/T06 only built a label nav + apply menus fed by `GET /api/labels`), so the E2E creates the label through the authenticated `page.request` surface (which shares the `sid` session cookie and, sending no Origin header, passes the no-Origin CSRF branch) and then applies it through the real bulk-action UI. Second, the initial restore E2E raced: the test navigated back to `/mailbox` before the in-flight `POST /api/messages/:id/restore` committed. Fixed by asserting the thread-row button flips from "↺ Restore" back to "🗑 Move to Trash" (the server-committed signal) before navigating away — the Empty Trash test used the same trash flow but awaited the same-page re-fetch, which is why it passed on the first run.

## Verification

Full slice gate executed and green: `npx tsc --noEmit` (clean), `npx vitest run src/lib/mail/perf.test.ts` (2/2 pass, seed+assert ~2.9s), `npm test` (19 files / 137 tests pass), `npm run build` (Next production build green), and `npm run test:e2e` (17/17 pass — 6 new organize tests + 11 existing auth/mailbox/send tests). The first E2E run hit a restore race (1 failure); after the fix the suite re-ran green.

## Verification Evidence

| # | Command | Exit Code | Verdict | Duration |
|---|---------|-----------|---------|----------|
| 1 | `npx tsc --noEmit` | 0 | passed | 3856ms |
| 2 | `npx vitest run src/lib/mail/perf.test.ts` | 0 | passed | 4133ms |
| 3 | `npm test` | 0 | passed | 54167ms |
| 4 | `npm run build` | 0 | passed | 7390ms |
| 5 | `npm run test:e2e` | 1 | failed | 51141ms |
| 6 | `npm run test:e2e` | 0 | passed | 43817ms |

## Deviations

None.

## Known Issues

None.

## Files Created/Modified

None.
<!-- gsd:state-version=285:1 -->
