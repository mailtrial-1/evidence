---
id: T04
parent: S03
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

# T04: Added the sendMessage() orchestrator (validate → quota-guard → store → resolve-sender → sanitize/derive → transport) and switched MockTransport to per-recipient usage events + real attachment storagePath, with DB-integration coverage.

**Added the sendMessage() orchestrator (validate → quota-guard → store → resolve-sender → sanitize/derive → transport) and switched MockTransport to per-recipient usage events + real attachment storagePath, with DB-integration coverage.**

## What Happened

Created `src/lib/send.ts` exporting `sendMessage(senderUserId, input)`, the single choke point for outgoing mail. It runs the ordered pipeline the plan specified: (1) trim/filter recipients and validate ≥1 `to` plus `validateAttachments`; (2) `assertSendWithinCap(senderUserId, to+cc+bcc.length)` — the refuse-before-send guard that throws `QuotaExceededError` before any file write or transport work; (3) `storeAttachment` each file to build `MailAttachment[]` with a real on-disk `storagePath`; (4) load the full `prisma.user` to set `from = {name: displayName, email: localPart@MOCK_INBOUND_DOMAIN}` and `replyTo = {email: inboundAddress}`; (5) `sanitizeHtml(html)` and derive `text` via `htmlToText(html)` when absent; (6) `mailTransport.send()`. After a successful send it recomputes the quota via `getSendQuota` (so the returned `{messageId, quota}` reflects the just-recorded per-recipient `send` rows) and emits a `quota.updated` event so an open compose tab refreshes its "N of 25" banner.

Extended `src/lib/mail/transport.ts` with optional `storagePath?: string` on `MailAttachment`, and updated `src/lib/mail/mock.ts` to (a) record one `send` usage event per To/Cc/Bcc recipient (a loop over `[...to, ...cc, ...bcc]`, matching the guard's `recipientCount`) instead of a single event, and (b) write `attachment.storagePath ?? mock://…` for both the Sent-copy and each recipient's inbox-copy attachment rows so real store paths flow through while plain `MockTransport.send()` callers still get the demo fallback.

`src/lib/send.test.ts` (DB integration, `@test/db` reset) proves a 3-recipient send produces exactly 1 Sent copy + 3 recipient inbox copies + exactly 3 `send` events (and the attachment rows carry real `storagePath` basenames, not `mock://`), and that a seeded-24 + 2-recipient send is refused with zero new messages/usage/attachment rows and no file write. It also covers empty-`to` and blocked-executable refusal as negative cases.

I also pointed `ATTACHMENTS_PATH` at the per-run temp dir in `vitest.config.ts` so `sendMessage`'s `storeAttachment` writes bytes into the test temp dir (a minor supporting change beyond the task's file list, needed so tests never touch the dev `data/` volume).

## Verification

`npx tsc --noEmit` is clean. `npx vitest run src/lib/send.test.ts src/lib/mail/mock.test.ts` passes (7 tests, 2 files). A full `npx vitest run` passes (109 tests, 15 files), confirming the per-recipient usage-semantics change to `mock.ts` did not regress the existing quota/mail/ingest suites.

## Verification Evidence

| # | Command | Exit Code | Verdict | Duration |
|---|---------|-----------|---------|----------|
| 1 | `npx tsc --noEmit` | 0 | passed | 4432ms |
| 2 | `npx vitest run src/lib/send.test.ts src/lib/mail/mock.test.ts` | 0 | passed | 15933ms |
| 3 | `npx vitest run` | 0 | passed | 35520ms |

## Deviations

None.

## Known Issues

None.

## Files Created/Modified

None.
<!-- gsd:state-version=285:1 -->
