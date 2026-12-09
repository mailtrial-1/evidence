---
id: T03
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

# T03: Added an in-process event bus (emitMailEvent/subscribeToUser) and emit message.new from ingestMessage only when a new row is created.

**Added an in-process event bus (emitMailEvent/subscribeToUser) and emit message.new from ingestMessage only when a new row is created.**

## What Happened

Created `src/lib/events.ts` as a process-local pub/sub bridge for SPE/spec §5 live events. It wraps a Node `EventEmitter` singleton behind a typed `MailEvent` (`message.new` | `message.updated` | `quota.updated`, plus optional `threadId`/`messageId`/`folder`) and exports `emitMailEvent(event)` and `subscribeToUser(userId, listener)`. `subscribeToUser` uses a single shared `mail-event` channel with userId filtering inside a wrapper (rather than one channel per user) to avoid Node's special `error`/`newListener` channel-name collisions, and returns a safe idempotent `unsubscribe()`.

Wired the emit into `ingestMessage()` in `src/lib/mail/ingest.ts`: after the message row, its attachments and the `receive` usage event are persisted, it emits `message.new` with `userId` + `threadId` + `messageId` + `folder: "inbox"` — but only on the truly-new path. The idempotent skip returns early (no emit), and `MockTransport`'s sender "Sent" copy is written directly via `prisma.message.create` in `mock.ts` (not through `ingestMessage`), so that path never fires an inbox event, matching the S02 contract. No behavior changed for the Sent copy or the existing ingest tests.

Added `src/lib/events.test.ts` covering: emit → matching subscriber receives; a different user's subscriber does not; unsubscribe (including double-unsubscribe) stops delivery; and via integration tests that `ingestMessage` emits exactly one `message.new` on a new row, never re-emits on an idempotent duplicate (`created=false`), and does not leak a user's event to another user's subscriber.

## Verification

`npx tsc --noEmit` passed (exit 0). `npx vitest run src/lib/events.test.ts src/lib/mail/ingest.test.ts` passed (8 tests). Full suite `npx vitest run` passed (74 tests, 10 files) confirming no regressions across transport/threading/sanitize/session/etc.

## Verification Evidence

| # | Command | Exit Code | Verdict | Duration |
|---|---------|-----------|---------|----------|
| 1 | `npx tsc --noEmit` | 0 | passed | 3808ms |
| 2 | `npx vitest run src/lib/events.test.ts src/lib/mail/ingest.test.ts` | 0 | passed | 6894ms |
| 3 | `npx vitest run` | 0 | passed | 20447ms |

## Deviations

None.

## Known Issues

None.

## Files Created/Modified

None.
<!-- gsd:state-version=285:1 -->
