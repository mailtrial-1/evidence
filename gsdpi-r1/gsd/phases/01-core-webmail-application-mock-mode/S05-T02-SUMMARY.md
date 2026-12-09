---
id: T02
parent: S05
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

# T02: Threaded In-Reply-To/References end-to-end (SendMessageInput → /api/messages/send → MockTransport) and minted a single reused rfcMessageId per send so the Sent copy and every inbound copy join the parent thread by header, not subject.

**Threaded In-Reply-To/References end-to-end (SendMessageInput → /api/messages/send → MockTransport) and minted a single reused rfcMessageId per send so the Sent copy and every inbound copy join the parent thread by header, not subject.**

## What Happened

Implemented the send-path half of RFC 5322 reply threading and fixed the per-copy Message-ID defect.

1. `src/lib/send.ts` — added optional `inReplyTo?: string` and `references?: string[]` to `SendMessageInput` and forwarded both into `mailTransport.send({...})` alongside the existing to/cc/bcc/replyTo/subject/html/text/attachments. Validation, quota guard, and sanitization are untouched.

2. `src/app/api/messages/send/route.ts` — added `parseReferences(value)` (JSON.parse a string, keep only non-empty string entries, return [] on absence/non-string/non-array/parse failure) and parsed `inReplyTo` via the existing `asString()`; both are added to the `SendMessageInput` literal. The 100-recipient cap and the 400/401/403/429/500 error mapping are unchanged.

3. `src/lib/mail/mock.ts` — `send()` now mints ONE `rfcMessageId` (`mock-<uuid>@<MOCK_INBOUND_DOMAIN>`) at the top and reuses it on the Sent copy AND every recipient's `ingestMessage` inbound copy (dropping the per-copy randomUUID). The Sent copy's `findOrCreateThread(...)` now receives `{ inReplyTo, references }`, so a sender's reply Sent copy joins the parent — whose inbound copy carries that same rfcMessageId — via In-Reply-To rather than subject normalization.

4. `src/lib/send.test.ts` — added a reply-threading integration test (Alice→Bob original, Bob replies with an intentionally *changed* subject so only header-joining can link the thread; asserts (a) Bob's Sent copy persists inReplyTo/references, (b) Bob's Sent copy + inbound original share a threadId, (c) Alice's inbound reply joins Alice's original Sent-copy thread by header, (d) all copies of one send share one rfcMessageId). Also added a negative subject-fallback test (empty references[] persists null; a separate subject yields a distinct thread).

## Verification

Ran `npx tsc --noEmit` (clean, exit 0) and `npx vitest run src/lib/send.test.ts` (6 passed, exit 0). As a safety check since mock.ts was touched, also ran `npx vitest run src/lib/mail src/lib/send.test.ts` (108 passed across 11 files, exit 0) to confirm the threading/query/reply/transport tests are unaffected by the shared-rfcMessageId change.

## Verification Evidence

| # | Command | Exit Code | Verdict | Duration |
|---|---------|-----------|---------|----------|
| 1 | `npx tsc --noEmit` | 0 | pass | 4500ms |
| 2 | `npx vitest run src/lib/send.test.ts` | 0 | pass | 14193ms |
| 3 | `npx vitest run src/lib/mail src/lib/send.test.ts` | 0 | pass | 49568ms |

## Deviations

None.

## Known Issues

None.

## Files Created/Modified

None.
<!-- gsd:state-version=285:1 -->
