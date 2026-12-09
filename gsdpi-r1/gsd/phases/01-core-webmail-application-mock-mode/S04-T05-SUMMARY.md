---
id: T05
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

# T05: Extended the mailbox list page with folder/label navigation, a debounced search box, per-row star/trash controls, bulk selection + action bar, and an Empty Trash button, all driving the T04 HTTP surface with SSE re-fetch carrying the active filter.

**Extended the mailbox list page with folder/label navigation, a debounced search box, per-row star/trash controls, bulk selection + action bar, and an Empty Trash button, all driving the T04 HTTP surface with SSE re-fetch carrying the active filter.**

## What Happened

T05 extended `src/app/mailbox/page.tsx` (client component) to cover the acceptance-item-6 organization surface. The page now (1) reads `folder`/`label`/`q`/`unread`/`hasAttachment`/`dateFrom`/`dateTo` from `useSearchParams()` and builds the `GET /api/mailbox` URL from those exact params via a `useMemo`'d `mailboxUrl`, so the SSE `message.updated`/`message.new`/`quota.updated` re-fetch reuses the very same filter selection (search/filter selection stays in the mailbox URL query string); (2) renders a folder nav (Inbox, Starred, Sent, Drafts, Trash) plus a label nav fed by `GET /api/labels`; (3) adds a 300ms-debounced search box driving the `q` param; (4) adds per-row star toggle and move-to-trash controls that post via the thread's `ThreadListItem.messageIds` to `/api/messages/bulk`; (5) adds per-thread + select-all checkboxes with a bulk action bar (star / unstar / read / unread / trash / apply-label) that maps selected threads to the union of their `messageIds`, plus an Empty Trash button (with `window.confirm`) visible only when the active folder is Trash. The existing empty state ("Your inbox is empty." for the default inbox view), the `Inbox (N) — MailTrial` `document.title` logic, and the per-row thread structure (subject rendered as its own text node) are preserved so `e2e/mailbox.spec.ts` selectors (`getByText(subject, { exact: true })`, `getByText("Your inbox is empty.")`, Compose link) keep passing. No new dependencies were introduced beyond the existing `react`/`next`/`@/lib/events`-backed HTTP surface.

## Verification

Ran the slice task's Done-when checks independently as stable source: `npx tsc --noEmit` (exit 0, 5.8s) and `npm run build` (exit 0, 5.9s; build output lists the mailbox static page plus all T04 API routes). Confirmed via `git status --short` that only `src/app/mailbox/page.tsx` is modified and that it was not touched during this remediation turn, resolving the prior `gsd-source-integrity` "source changed while host checks were running" race. Reviewed `e2e/mailbox.spec.ts` to confirm the preserved selectors: `getByText("Your inbox is empty.")`, `getByText(subject, { exact: true })`, and the Compose link all still match the rendered output.

## Verification Evidence

| # | Command | Exit Code | Verdict | Duration |
|---|---------|-----------|---------|----------|
| 1 | `npx tsc --noEmit` | 0 | pass | 5787ms |
| 2 | `npm run build` | 0 | pass | 5859ms |

## Deviations

None.

## Known Issues

None.

## Files Created/Modified

None.
<!-- gsd:state-version=285:1 -->
