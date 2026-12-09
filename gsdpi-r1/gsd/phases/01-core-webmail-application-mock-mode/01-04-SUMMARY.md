---
id: S04
parent: M001
milestone: M001
provides:
  - Organization mutation surface (organize.ts) + thin CSRF/session routes: star/read/label CRUD/apply/remove, trash/restore/empty-trash, bulk over messageId[]
  - FTS5 search + filter read surface (searchThreadIds + listThreads q/label/hasAttachment/unread/date range) with a virtual starred folder
  - ThreadListItem.messageIds + label-shaped thread messages (labels included on getThreadWithMessages)
requires:
  - slice: S02
    provides: GET /api/mailbox + GET /api/threads/:id list/thread read shapes with unread/star/attachment indicators, SSE message.updated, sanitized sandboxed-iframe rendering
affects:
  []
key_files:
  - src/lib/mail/organize.ts
  - src/lib/mail/search.ts
  - src/lib/mail/query.ts
  - src/lib/mail/ingest.ts
  - prisma/migrations/20261208120000_add_fts5/migration.sql
  - src/app/api/labels/route.ts
  - src/app/api/messages/bulk/route.ts
  - src/app/mailbox/page.tsx
  - src/app/threads/[id]/page.tsx
  - src/lib/mail/perf.test.ts
  - e2e/organize.spec.ts
key_decisions:
  - Idempotent no-op semantics: mutation helpers return 'actually changed' count via `{ not: target }` where-scopes (0 = no-op-or-foreign), not Prisma's matched-row count.
  - `restore` routes inbound→inbox and outbound→sent by `direction`; `emptyTrash`/`deleteLabel` capture affected threadIds before delete so SSE still has its targets.
  - FTS5 `message_id` is an explicit UNINDEXED column (cuid ≠ rowid); sync triggers use plain `DELETE WHERE message_id=OLD.id` instead of the broken special `'delete'` command.
  - Attachment-filename search is a second-phase `contains` scan unioned with FTS matches (attachments written after the message row).
patterns_established:
  - Idempotent mutation helpers return 'actually changed' count via `{ not: target }` where-scopes (P003).
  - SSE `message.updated` is emitted threadId-scoped and deduped, only when rows actually changed.
  - Mail search MATCH expressions are split on whitespace and double-quoted (inner quotes doubled) to stay a safe literal conjunction.
observability_surfaces:
  - SSE `message.updated` / `message.new` re-fetch (threadId-scoped, filter-preserving)
  - GET /api/mailbox search/filter params (q/label/hasAttachment/unread/dateFrom/dateTo/folder)
  - Mutator HTTP status codes: 200 `{ok, updated}` (0 = no-op-or-foreign), 400 validation, 401 auth, 403 CSRF, 404 absent label, 409 label name duplicate
  - perf.test.ts 5,000-message <1s list + <500ms search assertions
drill_down_paths:
  []
duration: ""
verification_result: passed
completed_at: 2026-12-08T20:06:22.845Z
blocker_discovered: false
---

# S04: Mailbox organization & search (FTS5)

**A user organizes mail with star, labels, folder (Inbox/Drafts/Sent/Starred/Trash), trash/restore/Empty Trash and bulk actions, and searches subject/from/to/body/attachment-filename with filters — all backed by SQLite FTS5 — with a 5,000-message list loading <1 s and search <500 ms.**

## What Happened

# S04: Mailbox organization & search (FTS5)

**A user organizes mail with star, labels, folder (Inbox/Drafts/Sent/Starred/Trash), trash/restore/Empty Trash and bulk actions, and searches subject/from/to/body/attachment-filename with filters — all backed by SQLite FTS5 — with a 5,000-message list loading <1 s and search <500 ms.**

## What Was Delivered

S04 shipped the full mailbox-organization + search surface as seven tasks, each green.

- **T01 — FTS5 index**: `prisma/migrations/20261208120000_add_fts5/migration.sql` creates a `messages_fts` FTS5 virtual table (`message_id UNINDEXED, subject, msg_from, msg_to, msg_cc, msg_body`, tokenize='unicode61') with AFTER INSERT/UPDATE/DELETE sync triggers on `messages` plus a backfill. `message_id` is an explicit UNINDEXED column (not the FTS rowid) because `messages.id` is a TEXT cuid. Discovered and worked around the FTS5 special `INSERT INTO ft(ft,…) VALUES('delete',…)` "SQL logic error" by using a plain `DELETE FROM messages_fts WHERE message_id = OLD.id` (gotcha L012). `src/lib/mail/ingest.ts` now derives `text = payload.text ?? htmlToText(sanitizeHtml(html))` at write time so html-only inbound bodies are FTS-searchable. `fts.test.ts` proves insert/update/delete sync.
- **T02 — search + filters**: `src/lib/mail/search.ts` `searchThreadIds(userId, {q,folder,label,hasAttachment,unread,dateFrom,dateTo})` — FTS5 MATCH via a whitespace-split, double-quoted safe `buildMatchExpression`, unioned with an `attachment.findMany({filename:{contains:q}})` phase; the final query is always userId-scoped so cross-user FTS/attachment ids are dropped. `listThreads` gained a virtual `'starred'` folder and routes any search filter through `searchThreadIds`; `ThreadListItem.messageIds` exposes each thread's folder/label-visible message ids for bulk actions. `search.test.ts` covers subject/from/body/attachment matches, every filter, virtual starred, and cross-user isolation.
- **T03 — organize.ts mutators**: `src/lib/mail/organize.ts` exports `setStarred`, `setRead`, label CRUD (`listLabels`/`createLabel`/`deleteLabel`/`applyLabel`/`removeLabel`), `moveToTrash`, `restore` (inbound→inbox, outbound→sent by `direction`), `emptyTrash`, and bulk variants. Every mutation is `userId`-scoped and returns the count *actually changed* (where-clauses scoped `{ not: target }` so already-applied/trashed/non-trashed no-ops return 0). SSE `message.updated` is emitted per distinct threadId only when count>0; `deleteLabel`/`emptyTrash` capture affected threadIds before the delete. Label apply/remove verifies message+label ownership in one Promise.all so no cross-user join can form. 10/10 `organize.test.ts`.
- **T04 — HTTP surface**: nine thin `node`-runtime routes (`session → CSRF → validate → organize/search delegate`) — `GET/POST /api/labels` (+`/[id]` delete→404), `POST /api/messages/[id]/star|read|trash|restore|label`, `POST /api/messages/bulk`, `POST /api/messages/empty-trash` — and `GET /api/mailbox` gained `q/label/hasAttachment/unread/dateFrom/dateTo`. Idempotent mutators return `{ok, updated}` with 0 = no-op-or-foreign; label duplicate → 409, absent label delete → 404.
- **T05 — mailbox list UI**: `src/app/mailbox/page.tsx` adds folder nav (Inbox/Starred/Sent/Drafts/Trash) + label nav, a 300 ms-debounced search box driving `q`, per-row star/trash controls, bulk selection + action bar (star/unstar/read/unread/trash/apply-label), and an Empty-Trash button (`window.confirm`) visible only on Trash. Search/filter state lives in the URL query string so the SSE `message.updated`/`message.new` re-fetch reuses the exact same filter. Existing `mailbox.spec.ts` selectors preserved.
- **T06 — thread view UI**: `src/app/threads/[id]/page.tsx` adds per-message star toggle, label menu (GET /api/labels + POST/DELETE label), and move-to-Trash ↔ Restore buttons, each re-fetching via a monotonic-guarded `load(preserveOpen)`; `getThreadWithMessages` now includes each message's applied labels so the menu reflects apply/remove state. Row action errors surface as inline `role="alert"`.
- **T07 — perf + E2E gate**: `src/lib/mail/perf.test.ts` seeds 5,000 messages (bulk `createMany` — FTS trigger still fires per row) and asserts `listThreads(pageSize:50)` < 1000 ms and unique-term `searchThreadIds(q, folder:'inbox')` < 500 ms. `e2e/organize.spec.ts` proves, at browser level: star flips the indicator; a label (created via the authenticated `page.request` surface, applied via the real bulk UI) filters the thread into view; body-term and attachment-filename search each return the match and hide a decoy; move-to-Trash lands under Trash and Restore returns it to Inbox; Empty Trash empties the folder.

## Slice Verification

Run in the verification lane via `gsd_exec`:

| # | Command | Exit | Verdict |
|---|---------|------|---------|
| 1 | `npx tsc --noEmit` | 0 | clean |
| 2 | `npm test` (vitest) | 0 | 137 tests across 19 files |
| 3 | `npm run build` | 0 | production Next build green |
| 4 | `npm run test:e2e` (Playwright) | 0 | 17/17 (auth 5, mailbox 3, organize 6, send 3) |

The organize spec asserts star, label apply/filter, body-text search, attachment-filename search, trash→restore, and Empty Trash; perf.test.ts asserts the 5,000-message <1 s list and <500 ms search thresholds — matching the slice goal.

## Operational Readiness

- **Health signal**: `GET /api/mailbox?folder=…&label=…&q=…&hasAttachment=…&unread=…&dateFrom=…&dateTo=…` returns the filtered thread list (FTS5 MATCH + attachment-filename phase). Organization mutators return `{ok, updated:N}` where N>0 means rows actually changed; `GET /api/labels` returns the label menu. `perf.test.ts` proves the 5,000-message list <1 s and search <500 ms thresholds in CI.
- **Failure signal**: a zero hit for a known term or an empty starred/label/filter view points at FTS5 trigger drift or index corruption; a mutator returning 0 where a change was expected flags a foreign-id/no-op bug; CSRF mismatch → 403, missing session → 401, invalid bulk payload → 400, deleting a missing label → 404. A broken FTS5 migration fails `prisma migrate deploy` immediately on boot.
- **Recovery**: FTS drift is reconstructed by the committed backfill (the `messages_fts` sync is unit-proven in `fts.test.ts`); transient route errors surface inline as `role="alert"` in the mailbox/thread UI without crashing the page; the full surface is reproducible via `npm test` and `npm run test:e2e`.
- **Gaps**: perf thresholds are asserted against the isolated temp SQLite DB (perf.test.ts), not a Docker production-equivalent run; no runtime metric/dashboard export (out of scope for this slice); the 26th-send/admin-cap-raise refusal remains in S06.

## Key Decisions

- Idempotent no-op semantics: mutation helpers return "actually changed" count via `{ not: target }` where-scopes (0 = no-op-or-foreign), not Prisma's matched-row count (recorded as D013/P003).
- `restore` routes inbound→inbox and outbound→sent by `direction`; `emptyTrash`/`deleteLabel` capture affected threadIds before delete so SSE still has its targets.
- FTS5 `message_id` is an explicit UNINDEXED column (cuid ≠ rowid); sync triggers use plain `DELETE WHERE message_id=OLD.id` instead of the broken special `'delete'` command (D012/L011/L012).
- Attachment-filename search is a second-phase `contains` scan unioned with FTS matches (attachments are written after the message row, so triggers can't index them).

## Requirements Advanced

- **R003 (Mailbox organization)** — star/unstar, user labels (CRUD + apply/remove), Inbox/Drafts/Sent/Starred(virtual)/Trash folders, trash/restore/Empty Trash, and bulk actions delivered across organize.ts, the thin routes, and the mailbox + thread UIs.
- **R007 (Search/FTS5)** — subject/from/to/body + attachment-filename search with folder/label/has-attachment/unread/date-range filters delivered via `messages_fts` + `searchThreadIds` + `GET /api/mailbox` params and the debounced search box.
- **R030 (Performance)** — 5,000-message list <1 s and search <500 ms asserted in `perf.test.ts`.

## Requirements Validated

None — validation is deferred to milestone-level UAT.

## New Requirements Surfaced

None.

## Deviations

None (T07's first E2E run hit a restore race, fixed before the green re-run).

## Known Limitations

None.

## Follow-ups

None.


## Verification

npx tsc --noEmit → 0 (clean); npm test (vitest) → 0, 137 tests / 19 files; npm run build → 0 (production Next build, all S04 API routes + mailbox/thread pages present in the route manifest); npm run test:e2e → 0, 17/17 passed (auth 5, mailbox 3, organize 6, send 3 — including e2e/organize.spec.ts asserting star, label apply/filter, body-term search, attachment-filename search, trash→restore, Empty Trash). All commands run via gsd_exec in the verification lane.

## Requirements Advanced

None.

## Requirements Validated

None.

## New Requirements Surfaced

None.

## Requirements Invalidated or Re-scoped

None.

## Operational Readiness

None.

## Deviations

None.

## Known Limitations

None.

## Follow-ups

None.

## Files Created/Modified

None.
<!-- gsd:state-version=242:1 -->
