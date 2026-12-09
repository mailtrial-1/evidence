---
id: T04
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

# T04: Added user-scoped mailbox list, thread view, and mark-read-on-open read APIs with thin Next route handlers and DB-backed integration tests.

**Added user-scoped mailbox list, thread view, and mark-read-on-open read APIs with thin Next route handlers and DB-backed integration tests.**

## What Happened

Implemented the read-path query module `src/lib/mail/query.ts` exposing three `userId`-scoped functions consumed by thin Node-runtime route handlers:

- `listThreads(userId, { folder, page, pageSize })` — threads with ≥1 message in `folder` (default `inbox`) via a `messages: { some: { folder } }` relation filter, ordered by `lastMessageAt` desc, 50/page default, returning a `{ page, pageSize, total, threads[] }` payload. Each thread's subject/from/snippet come from its latest message (picked via a `receivedAt ?? sentAt ?? createdAt` time helper); `isUnread`/`isStarred`/`hasAttachments`/`messageCount` aggregate across the thread's full message set.
- `getThreadWithMessages(userId, threadId)` — full thread view, messages ordered oldest→newest, `to`/`cc` decoded from their JSON columns into `string[]`, with per-message attachments; returns `null` for a foreign or missing thread (R029 user isolation).
- `markThreadRead(userId, threadId)` — a single `updateMany` scoped on `{ userId, threadId, isRead: false }`, returns the number flipped (0 for foreign/nonexistent/already-read) and emits `message.updated` so an open inbox refreshes via the in-process bus from T03.

Route handlers follow S01's thin-delegate pattern and use the existing `getSessionUser()`/`assertCsrfSafe()` helpers: `GET /api/mailbox` (401 anonymous, reads `folder`/`page`), `GET /api/threads/:id` (401/404), `POST /api/threads/:id/read` (CSRF 403 → 401 → delegate, returns `{ ok, updated }`). Dynamic route `params` use the Next 16 async-Promise signature, confirmed by `tsc --noEmit`.

## Verification

`npx tsc --noEmit` (exit 0) confirmed the query module and all three route handlers type-check. `npx vitest run src/lib/mail/query.test.ts` (exit 0, 6/6 tests) exercised newest-first 50-per-page pagination, unread/star/attachment aggregation + `messageCount`, cross-user isolation (A sees none of B's threads and `getThreadWithMessages(A, BsThread)` is null), folder scoping (inbox vs sent vs trash), and mark-read flipping/foreign/no-op behavior. A full `npx vitest run` regression (exit 0, 11 files / 80 tests) confirmed no breakage to the earlier S02 work (sanitize/threading/events).

## Verification Evidence

| # | Command | Exit Code | Verdict | Duration |
|---|---------|-----------|---------|----------|
| 1 | `npx tsc --noEmit` | 0 | passed | 4203ms |
| 2 | `npx vitest run src/lib/mail/query.test.ts` | 0 | passed | 7118ms |
| 3 | `npx vitest run` | 0 | passed | 25152ms |

## Deviations

None.

## Known Issues

None.

## Files Created/Modified

None.
<!-- gsd:state-version=285:1 -->
