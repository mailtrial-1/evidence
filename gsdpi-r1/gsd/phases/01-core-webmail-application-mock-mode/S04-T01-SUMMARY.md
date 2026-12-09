---
id: T01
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

# T01: Added the FTS5 search index (messages_fts) with insert/update/delete sync triggers + backfill, and made html-only inbound bodies searchable by deriving their plain-text at ingest.

**Added the FTS5 search index (messages_fts) with insert/update/delete sync triggers + backfill, and made html-only inbound bodies searchable by deriving their plain-text at ingest.**

## What Happened

Created `prisma/migrations/20261208120000_add_fts5/migration.sql` defining a `messages_fts` FTS5 virtual table (`message_id UNINDEXED, subject, msg_from, msg_to, msg_cc, msg_body`, tokenize='unicode61'), plus AFTER INSERT/UPDATE/DELETE triggers on `messages` and a backfill. The `message_id` is an explicit UNINDEXED column (not the FTS rowid) because `messages.id` is a TEXT cuid.

Key deviation discovered during verification: the FTS5 special `INSERT INTO ft(ft, ...) VALUES('delete', ...)` command throws "SQL logic error" on a regular content-storing FTS5 table (and `'delete-all'` requires contentless/external-content). I switched the DELETE and UPDATE triggers to a plain `DELETE FROM messages_fts WHERE message_id = OLD.id;` — verified on both the OS sqlite3 and Prisma's bundled engine that regular DELETE fully removes the row + token index. This is captured as a gotcha memory.

In `src/lib/mail/ingest.ts` I now sanitize the HTML first, derive `text = payload.text ?? (htmlSanitized ? htmlToText(htmlSanitized) : undefined)`, store that `text`, and feed the derived `text` + `htmlSanitized` into `buildSnippet` — mirroring `src/lib/send.ts`. This fills the historical `text:null` hole for html-only inbound mail so FTS can see the body.

Added `src/lib/mail/fts.test.ts` (integration) that resets the test DB, ingests an html-only message, and asserts the derived text is stored and the body term is FTS-matchable; then verifies UPDATE and DELETE keep `messages_fts` in sync.

## Verification

Ran `npx tsc --noEmit` (clean), `npx vitest run src/lib/mail/fts.test.ts` (3 passed), and a regression sweep `npx vitest run src/lib/mail/` (6 files, 41 passed). The fts.test.ts proves: html-only inbound body is searchable via FTS; UPDATE re-tokenizes (new subject found, old term not-found); DELETE removes the row from the index.

## Verification Evidence

| # | Command | Exit Code | Verdict | Duration |
|---|---------|-----------|---------|----------|
| 1 | `npx tsc --noEmit` | 0 | passed | 2823ms |
| 2 | `npx vitest run src/lib/mail/fts.test.ts` | 0 | passed | 4383ms |
| 3 | `npx vitest run src/lib/mail/` | 0 | passed | 21502ms |

## Deviations

None.

## Known Issues

None.

## Files Created/Modified

None.
<!-- gsd:state-version=285:1 -->
