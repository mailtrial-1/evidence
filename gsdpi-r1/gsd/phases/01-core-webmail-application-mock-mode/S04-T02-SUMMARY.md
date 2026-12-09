---
id: T02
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

# T02: Added FTS5/filter search (searchThreadIds), wired listThreads to route search filters through it (plus a virtual starred folder), and exposed ThreadListItem.messageIds for bulk actions.

**Added FTS5/filter search (searchThreadIds), wired listThreads to route search filters through it (plus a virtual starred folder), and exposed ThreadListItem.messageIds for bulk actions.**

## What Happened

Created `src/lib/mail/search.ts` exporting `searchThreadIds(userId, opts): Promise<string[]>` (opts `{ q?, folder?, label?, hasAttachment?, unread?, dateFrom?, dateTo? }`), the FTS5 + filter read surface behind `listThreads`. It builds a userId-seeded `Prisma.MessageWhereInput`: `folder:'starred'` → `isStarred:true` (else concrete `folder`), `label` → `labels: { some: { label: { name, userId } } }`, `hasAttachment` → `attachments: { some/none: {} }`, `unread` → `isRead: false/true`, and dateFrom/dateTo → `OR: [{ receivedAt }, { sentAt }]` with safe ISO/date parsing (unparseable dates are ignored). When `q` is present it unions two candidate id sources — FTS5 via raw SQL against `messages_fts` (a `buildMatchExpression` helper splits on whitespace and wraps each token in a double-quoted phrase with internal quotes doubled, so the MATCH expression is always a conjunction of safe literals) and `attachment.findMany({ filename: { contains: q }, message: { userId } })` — then sets `id: { in: candidateIds }` and returns distinct non-null `threadId`s. Because the final message query is always `userId`-scoped, cross-user FTS/attachment ids are harmless candidates.

Extended `src/lib/mail/query.ts`: `ListThreadsOptions` now carries `q/label/hasAttachment/unread/dateFrom/dateTo`; `listThreads` keeps the fast concrete-folder path untouched and delegates to `searchThreadIds` when any search filter is present or the folder is the virtual `'starred'`. `ThreadListItem` gained `messageIds: string[]` (the folder/label/starred-visible message ids in each thread, derived via a `visibleMessageIds` helper from the now label-included messages) for later bulk actions. The `messages` include now also loads `labels` so the label-visible subset can be computed.

Added `src/lib/mail/search.test.ts` covering subject/from/body FTS matches, attachment-filename-only match, each filter (label, hasAttachment, unread, date range), the virtual starred folder, cross-user isolation (searching another user's unique term returns empty), and listThreads integration regression guards (plain folder path still works, starred view returns the right messageIds, and the `q` filter flows through).

## Verification

`npx tsc --noEmit` is clean (no output, exit 0). `npx vitest run src/lib/mail/search.test.ts src/lib/mail/query.test.ts` passes 19 tests across 2 files (13 new search tests + 6 existing query regression tests). A full `npx vitest run` also passed (125 tests / 17 files) to confirm no cross-file regression from the query.ts include/filter changes.

## Verification Evidence

| # | Command | Exit Code | Verdict | Duration |
|---|---------|-----------|---------|----------|
| 1 | `npx tsc --noEmit` | 0 | passed | 2990ms |
| 2 | `npx vitest run src/lib/mail/search.test.ts src/lib/mail/query.test.ts` | 0 | passed | 12006ms |

## Deviations

None.

## Known Issues

None.

## Files Created/Modified

None.
<!-- gsd:state-version=285:1 -->
