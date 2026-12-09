---
id: T02
parent: S03
milestone: M001
key_files:
  - src/lib/quota.ts
  - src/lib/quota.test.ts
key_decisions:
  - QuotaExceededError carries the full SendQuota so D004 consumers (send route/orchestrator) can surface used/remaining/reset without a second DB read; assertSendWithinCap is the single refuse-before-transport choke point.
duration:
verification_result: passed
completed_at:
blocker_discovered: false
---

# T02: Added the quota enforcement guard (SendQuota, QuotaExceededError, getSendQuota, assertSendWithinCap) to src/lib/quota.ts with DB-integration coverage of refusal, boundary success, per-user override, reset timing, day-boundary, and over-cap flooring.

**Added the quota enforcement guard (SendQuota, QuotaExceededError, getSendQuota, assertSendWithinCap) to src/lib/quota.ts with DB-integration coverage of refusal, boundary success, per-user override, reset timing, day-boundary, and over-cap flooring.**

## What Happened

Extended `src/lib/quota.ts` (already shipping `countSendsToday`/`getEffectiveDailySendCap` from S01) with the S03 enforcement surface. Added a typed `SendQuota` shape `{cap, used, remaining, resetAt}` and a `QuotaExceededError extends Error` that carries the computed `SendQuota`; `getSendQuota(userId)` derives cap from `getEffectiveDailySendCap`, `used` from `countSendsToday`, floors `remaining = max(0, cap-used)`, and sets `resetAt = startOfNextUtcDay().toISOString()` (next 00:00 UTC). `assertSendWithinCap(userId, recipientCount)` computes the quota and throws `QuotaExceededError` when `used + recipientCount > cap`, otherwise returns the quota — the refuse-before-any-transport choke point T04's send orchestrator will call before any attachment write or transport call.

Created `src/lib/quota.test.ts` (DB integration via `@test/db` reset) that seeds `usage_events` and proves: used=24 + recipientCount=2 → throws `QuotaExceededError` with `{used:24, remaining:1}` and `resetAt` the next UTC midnight; used=24 + recipientCount=1 → allowed (reaches the cap exactly); a per-user `daily_send_cap` override of 10 is honored over the default 25; `resetAt` equals `startOfNextUtcDay().toISOString()`; a stale ledger row from the previous UTC day is excluded from today's count; and `remaining` floors to 0 when a user is already over cap. All 6 tests pass and `npx tsc --noEmit` is clean.

## Verification

`npx vitest run src/lib/quota.test.ts` → 6/6 tests passed (1 file). `npx tsc --noEmit` → exit 0, no type errors.

## Verification Evidence

| # | Command | Exit Code | Verdict | Duration |
|---|---------|-----------|---------|----------|
| 1 | `npx vitest run src/lib/quota.test.ts` | 0 | passed | 3679ms |
| 2 | `npx tsc --noEmit` | 0 | passed | 3995ms |

## Deviations

None.

## Known Issues

None.

## Files Created/Modified

- `src/lib/quota.ts`
- `src/lib/quota.test.ts`
<!-- gsd:state-version=285:1 -->
