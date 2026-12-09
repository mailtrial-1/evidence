---
id: T02
parent: S02
milestone: M001
key_files:
  - src/lib/mail/transport.ts
  - src/lib/mail/ingest.ts
  - src/lib/mail/threading.test.ts
key_decisions:
  - Reply threading joins via a userId-scoped message lookup on rfcMessageId IN {inReplyTo, ...references}; absent/unmatched headers fall back to subject grouping, keeping findOrCreateThread backward-compatible via an optional ThreadHeaders param.
duration:
verification_result: passed
completed_at:
blocker_discovered: false
---

# T02: Extended normalizeSubject to strip leading Re:/Fwd: prefixes and added In-Reply-To/References reply-threading to findOrCreateThread so replies join their parent's thread.

**Extended normalizeSubject to strip leading Re:/Fwd: prefixes and added In-Reply-To/References reply-threading to findOrCreateThread so replies join their parent's thread.**

## What Happened

T02 wired reply threading into the ingest seam. First, normalizeSubject (src/lib/mail/transport.ts) now strips any number of leading, case-insensitive `Re:`/`Fwd:` prefixes (repeat prefixes collapse to one strip) before the existing whitespace-collapse/lowercase/`(no subject)` logic, so the current transport tests stay green and non-prefixed subjects are untouched. Second, findOrCreateThread (src/lib/mail/ingest.ts) accepts an optional `ThreadHeaders` object (`rfcMessageId`, `inReplyTo`, `references`): when `inReplyTo` or any `references` entry matches an already-stored message's `rfcMessageId` (same `userId`), the reply joins that message's thread and bumps `lastMessageAt`; otherwise it falls back to the existing subject-grouping path. The signature stays backward-compatible (optional 4th param), so `MockTransport.send()` compiles unchanged. ingestMessage now passes `rfcMessageId`/`inReplyTo`/`references` through. A new `src/lib/mail/threading.test.ts` covers prefix stripping, reply-join (via In-Reply-To and via References-only), subject fallback, and cross-user isolation. No source files outside `transport.ts`/`ingest.ts` changed.

## Verification

`npx tsc --noEmit` passes clean. `npx vitest run src/lib/mail/threading.test.ts src/lib/mail/transport.test.ts` passes 26/26 (11 threading + 15 transport). The full `npx vitest run` suite passes 69/69 across 9 files, confirming the shared findOrCreateThread change caused no regressions in ingest/session/sanitize/csrf/rate-limit/password.

## Verification Evidence

| # | Command | Exit Code | Verdict | Duration |
|---|---------|-----------|---------|----------|
| 1 | `npx tsc --noEmit` | 0 | passed | 2537ms |
| 2 | `npx vitest run src/lib/mail/threading.test.ts src/lib/mail/transport.test.ts` | 0 | passed | 4778ms |
| 3 | `npx vitest run` | 0 | passed | 17666ms |

## Deviations

None.

## Known Issues

None.

## Files Created/Modified

- `src/lib/mail/transport.ts`
- `src/lib/mail/ingest.ts`
- `src/lib/mail/threading.test.ts`
<!-- gsd:state-version=285:1 -->
