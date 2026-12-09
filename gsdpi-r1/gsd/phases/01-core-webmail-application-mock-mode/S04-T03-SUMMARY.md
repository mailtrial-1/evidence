---
id: T03
parent: S04
milestone: M001
key_files:
  - src/lib/mail/organize.ts
  - src/lib/mail/organize.test.ts
key_decisions:
  - Idempotent no-op semantics: helper where-clauses are scoped with `{ not: targetValue }` so the integer result is 'actually changed' (0 for already-applied/trashed/non-trashed), not Prisma's matched-row count.
  - SSE emission is deduplicated per distinct threadId via a private `threadIdsFor` helper; `deleteLabel` and `emptyTrash` capture affected thread ids before the delete because the join/rows no longer exist afterward.
  - Label apply/remove verifies both message and label ownership in one Promise.all before writing the `MessageLabel` join, so no cross-user join can ever be created.
duration:
verification_result: passed
completed_at:
blocker_discovered: false
---

# T03: Added user-scoped organize.ts mutation helpers (star/read/label/trash/restore/empty-trash + bulk) with idempotent no-op guards and SSE message.updated emission, plus integration tests.

**Added user-scoped organize.ts mutation helpers (star/read/label/trash/restore/empty-trash + bulk) with idempotent no-op guards and SSE message.updated emission, plus integration tests.**

## What Happened

Created `src/lib/mail/organize.ts` exporting the full organization mutation surface: `setStarred`, `setRead`, `listLabels`, `createLabel`, `deleteLabel`, `applyLabel`, `removeLabel`, `moveToTrash`, `restore`, `emptyTrash`, and bulk variants `bulkSetStarred`/`bulkSetRead`/`bulkMoveToTrash`/`bulkApplyLabel`/`bulkRemoveLabel`.

Every mutation is `userId`-scoped (`updateMany`/`deleteMany`/`findFirst` all carry the user filter), so a session user can never mutate or learn about another user's rows. Helpers return the integer count of rows *actually changed*: where-clauses are scoped with `{ not: target }` (e.g. `isStarred: { not: starred }`, `folder: { not: "trash" }`, `deletedAt: { not: null }`), so an already-applied / already-trashed / non-trashed-restore no-op returns 0 rather than Prisma's matched-row count. `restore` returns an inbound message to `inbox` and an outbound one to `sent` (per `direction`), matching the task spec.

SSE: a private `threadIdsFor(userId, messageIds)` helper resolves distinct owning thread ids, and an `emitThreadsUpdated` helper emits `message.updated` (threadId-scoped) only when count > 0. `deleteLabel` and `emptyTrash` capture the affected thread ids *before* the delete (since the join/rows are gone afterward). Label apply/remove verifies both message and label ownership so the `MessageLabel` join can never span a user boundary; `createLabel` relies on the `@@unique([userId, name])` constraint for name uniqueness.

Added `src/lib/mail/organize.test.ts` (10 cases) covering every mutation, the trash→restore→empty transition, the outbound restore-to-sent path, label CRUD + name uniqueness, bulk variants with exact counts, and cross-user isolation (mutating a foreign/nonexistent id returns 0 and emits nothing, asserted via `subscribeToUser`).

## Verification

`npx tsc --noEmit` is clean (0 diagnostics) and `npx vitest run src/lib/mail/organize.test.ts` passes 10/10 tests. The test suite asserts per-mutation behavior end-to-end against the isolated temp SQLite DB: star/read toggling and idempotent 0 returns, folder/deletedAt transitions for trash→restore→empty, outbound restore to `sent`, label CRUD + duplicate-name rejection (P2002), apply/remove join counts, bulk exact counts over a mixed owned/foreign subset, cross-user isolation (foreign id → 0 + zero events), and a threadId-scoped `message.updated` emission via `subscribeToUser`.

## Verification Evidence

| # | Command | Exit Code | Verdict | Duration |
|---|---------|-----------|---------|----------|
| 1 | `npx tsc --noEmit` | 0 | passed | 4109ms |
| 2 | `npx vitest run src/lib/mail/organize.test.ts` | 0 | passed | 5282ms |

## Deviations

None.

## Known Issues

None.

## Files Created/Modified

- `src/lib/mail/organize.ts`
- `src/lib/mail/organize.test.ts`
<!-- gsd:state-version=285:1 -->
