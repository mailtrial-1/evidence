---
id: T04
parent: S04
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

# T04: Added the full HTTP surface for mailbox organization and search filters — label CRUD, per-message star/read/trash/restore/label, bulk ops, empty-trash — plus the mailbox GET search/filter params, as thin session+CSRF-scoped route handlers.

**Added the full HTTP surface for mailbox organization and search filters — label CRUD, per-message star/read/trash/restore/label, bulk ops, empty-trash — plus the mailbox GET search/filter params, as thin session+CSRF-scoped route handlers.**

## What Happened

Implemented nine thin `node`-runtime App Router route handlers that expose T03's `organize.ts` and T02's `search.ts`/`query.ts` lib surface over HTTP, and extended `GET /api/mailbox` with the search/filter params.

Each mutating route follows the same contract: `getSessionUser()` (401 anonymous) → `assertCsrfSafe()` (403 CsrfError) → parse/validate a JSON body where needed (400) → delegate to the `userId`-scoped lib helper → `{ ok: true, updated|deleted }` (200). Routes added: `labels/route.ts` (GET listLabels / POST createLabel, returning 201 and mapping a P2002 duplicate-name to 409); `labels/[id]/route.ts` (DELETE → 404 when `deleteLabel` returns 0, the only genuinely ambiguous-free absence case); `messages/[id]/star`, `messages/[id]/read`, `messages/[id]/trash`, `messages/[id]/restore`, `messages/[id]/label` (POST apply / DELETE remove `{ labelId }`); `messages/empty-trash`; and `messages/bulk` (POST `{ action, messageIds, labelId? }` dispatching to the bulk helpers, with strict `action` enum + `messageIds` string-array + `labelId`-required-for-label validation → 400). Dynamic segments use the `{ params }: { params: Promise<{ id: string }> }` shape from `threads/[id]/read`.

`GET /api/mailbox` now parses `q`, `label`, `hasAttachment`, `unread`, `dateFrom`, `dateTo` (booleans parsed strictly via `"true"`/`"false"`, unset → undefined) alongside the existing `folder`/`page`, passing them to `listThreads`. The route layer leaves all business logic in the already-tested lib, matching the S01/S03 thin-route seam.

Response convention followed (recorded as MEM032): idempotent org mutators return 200 with an affected-count where 0 means no-op-or-foreign; 404 reserved for unambiguous absence (label delete).

## Verification

`npx tsc --noEmit` exited 0 (all ten files type-check clean). `npm run build` exited 0 and the production build's route manifest lists every new/updated route: `/api/labels`, `/api/labels/[id]`, `/api/mailbox`, `/api/messages/[id]/label`, `/api/messages/[id]/read`, `/api/messages/[id]/restore`, `/api/messages/[id]/star`, `/api/messages/[id]/trash`, `/api/messages/bulk`, `/api/messages/empty-trash`. No route-level unit tests are added (out of the written contract; the files list enumerates only handlers + mailbox, and there is no existing API-route test harness) — the negative surface is covered at the lib layer (organize.test.ts / search.test.ts) and browser flows land in T07.

## Verification Evidence

| # | Command | Exit Code | Verdict | Duration |
|---|---------|-----------|---------|----------|
| 1 | `npx tsc --noEmit` | 0 | passed | 3884ms |
| 2 | `npm run build` | 0 | passed | 12050ms |

## Deviations

None.

## Known Issues

None.

## Files Created/Modified

None.
<!-- gsd:state-version=285:1 -->
