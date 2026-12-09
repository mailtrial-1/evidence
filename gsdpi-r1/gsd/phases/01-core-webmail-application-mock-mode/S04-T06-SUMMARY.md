---
id: T06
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

# T06: Extended the thread view with per-message star, label (apply/remove), move-to-Trash, and restore controls that each re-fetch the thread, and added per-message labels to the thread read shape so the label menu reflects applied state.

**Extended the thread view with per-message star, label (apply/remove), move-to-Trash, and restore controls that each re-fetch the thread, and added per-message labels to the thread read shape so the label menu reflects applied state.**

## What Happened

Added per-expanded-message organization controls to `src/app/threads/[id]/page.tsx`: a star toggle (POST `/api/messages/:id/star`), a label menu (GET `/api/labels` to list, POST/DELETE `/api/messages/:id/label` to apply/remove), and a move-to-Trash button that becomes a Restore button when `folder === 'trash'` (POST `/api/messages/:id/trash` vs `/restore`). The existing mark-read-on-open and `MessageHtml` sandboxed rendering are unchanged, and the message-row expand/collapse structure is preserved so the S02 E2E threading/XSS assertions keep passing. Each mutation is same-origin (passes the CSRF peer check), disables its row via a `pendingIds` set while in flight, then re-fetches `GET /api/threads/:id` via a monotonic-sequence-guarded `load(preserveOpen)` so newly-expanded messages stay expanded on refresh. To let the label menu show which labels are currently applied (and therefore whether to apply or remove), `getThreadWithMessages` in `src/lib/mail/query.ts` now includes each message's applied labels (`labels: { include: { label: true } }` → `{ id, name }[]`); the page's `ThreadMessage` type gained a `labels` field. A network/401/404/non-ok failure is surfaced as an inline `role="alert"` or the existing thread error state rather than crashing; the label-list fetch is best-effort (an empty menu on failure). No new tests are required by this unit's Done-when (`tsc` + build), and the thread-shape change is regression-guarded by the existing `query.test.ts`.

## Verification

Ran `npx tsc --noEmit` (clean), `npm run build` (production Next build green — `/threads/[id]` and `/api/threads/[id]` still present in the route manifest), and `npx vitest run src/lib/mail/query.test.ts` (6/6 pass) as a regression guard for the `getThreadWithMessages` labels change. All three exited 0.

## Verification Evidence

| # | Command | Exit Code | Verdict | Duration |
|---|---------|-----------|---------|----------|
| 1 | `npx tsc --noEmit` | 0 | passed | 4400ms |
| 2 | `npm run build` | 0 | passed | 7788ms |
| 3 | `npx vitest run src/lib/mail/query.test.ts` | 0 | passed | 6337ms |

## Deviations

None.

## Known Issues

None.

## Files Created/Modified

None.
<!-- gsd:state-version=285:1 -->
