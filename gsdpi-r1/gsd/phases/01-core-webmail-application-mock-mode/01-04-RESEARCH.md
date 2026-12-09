# S04 — Research

**Date:** 2026-12-08

## Summary

S04 adds mailbox organization (system folders + user labels, star/unstar, read/unread, move-to-Trash/restore/Empty-Trash, bulk actions — R003/FR-5/FR-9) and FTS5 search across subject/from/to/body/attachment filenames with folder/label/has-attachment/unread/date-range filters (R007/FR-10), plus the R030/NFR-5 perf bar (5,000-msg list <1 s, search <500 ms).

The data model already supports both features: `messages.folder` (`inbox|sent|drafts|trash`), `messages.isStarred`, `messages.isRead`, `messages.deletedAt`, plus the `labels`/`message_labels` join tables are all present from the D001-era schema. What is missing entirely is the FTS5 surface (D001 mandates a raw-SQL virtual table + sync triggers; no FTS5 table exists yet) and every mutation/organization path — today the only writes are ingest (write `inbox`/`received`) and `MockTransport.send` (writes `sent`), and the only read path is the thread-oriented `GET /api/mailbox` + `GET /api/threads/:id` (D008). The slice is therefore "build FTS5 + a thin organization layer on top of an already-correct model", not a redesign.

Primary recommendation: keep it pure-server and thread-oriented. Add one raw-SQL FTS5 virtual table (`messages_fts`) synced by triggers, a new `src/lib/mail/search.ts` (FTS query + attachment-filename scan + filters → matching `messageId`s → threads), and a new `src/lib/mail/organize.ts` (star/read/label/trash/restore/empty/bulk mutations) behind thin CSRF-checked route handlers, reusing `listThreads` aggregation and emitting `message.updated` for live refresh. The one schema-level gap is body-text searchability of html-only inbound mail (`messages.text` stays null there); fix it at write time in `ingest.ts` by deriving `htmlToText(htmlSanitized)` exactly as `send.ts` already does for outbound.

## Recommendation

1. **FTS5 as a standalone virtual table, not an ORM entity.** A single `messages_fts(message_id UNINDEXED, subject, msg_from, msg_to, msg_cc, msg_body)` table synced by `AFTER INSERT`/`AFTER UPDATE`/`AFTER DELETE` triggers on `messages`. Because `messages.id` is a TEXT `cuid` (not an integer PK), carry `message_id` as an explicit UNINDEXED column rather than leaning on the external-content `content_rowid` mapping (which depends on the hidden integer `rowid` and is fragile to map back through Prisma). Triggers index `subject`, `from`, coalesce(`to`,`cc`) JSON, and `COALESCE(text, snippet)` as the body.
2. **Fix the body-text gap at write time, not in the trigger.** Inbound messages store `text: payload.text ?? null` (`ingest.ts`), so html-only inbound mail is invisible to body FTS. Derive `htmlToText(htmlSanitized)` in `ingestMessage` (mirroring `sendMessage`), giving a complete plain-text body AND a better plain-text fallback (R006) for free. This is a small, safe change and makes `msg_body` reliably non-truncated (the 200-char `snippet` is too short).
3. **Attachment-filename search is a second phase, not part of the messages trigger.** Attachments are a child table written *after* the message row, so message INSERT triggers cannot see filenames. Do a hybrid: FTS over `messages_fts` for subject/from/to/body, plus `prisma.attachment.findMany({ where: { filename: { contains: q } } })` for filenames; union the `messageId`s, map to threads, reuse `listThreads`. A `LIKE '%q%'` scan over `attachments.filename` is ample at 5k scale (or add a tiny `attachments_fts` if profiling shows otherwise).
4. **Keep reads thread-oriented (D008) and add a focused `search.ts`.** Extend `ListThreadsOptions`/`listThreads` with optional `label`, `hasAttachment`, `unread`, `from`/`to` date-range and a `q` search term (delegating to `search.ts` for the FTS + filename phase). The mailbox route stays thin: `GET /api/mailbox?folder=&label=&q=&hasAttachment=&unread=&from=&to=`.
5. **Fold "Starred" and "Drafts" into the same folder filter union.** Starred = `isStarred: true` (virtual); Drafts = `folder:'drafts'` (value already in the schema, filled by S05; S04 wires the filter now so the folder row exists and is empty until S05 lands).
6. **Mutations via `organize.ts` + thin routes**, all returning after `emitMailEvent({ type: 'message.updated', userId, threadId })` so the existing SSE→re-fetch path keeps every open tab live (no event-type change needed).

## Implementation Landscape

### Key Files

- `prisma/migrations/20261208060635_init/migration.sql` — existing baseline schema (all org columns/tables already present; FTS5 absent).
- `prisma/schema.prisma` — models `Message` (`folder`, `isStarred`, `isRead`, `deletedAt`), `Label`, `MessageLabel`, `Attachment`; `@@unique([userId, mailtrapMessageId])` idempotency key (MEM012).
- `src/lib/mail/query.ts` — `listThreads`, `getThreadWithMessages`, `markThreadRead`; the `ThreadListItem` aggregation + `messageTime()`/`parseJsonArray()`/`latestMessage()` helpers S04 extends. Thread-oriented seam (D008).
- `src/lib/mail/ingest.ts` — `ingestMessage` (writes `inbox`/`received`, **does not derive `text` from html** — the gap to fix); emits `message.new`.
- `src/lib/mail/mock.ts` — `MockTransport.send` writes the `sent` copy directly (`folder:'sent'`, `status:'sent'`); S04 mutations must not clobber this.
- `src/lib/send.ts` — `sendMessage` orchestrator; already derives `text = input.text ?? htmlToText(html)` (the pattern to copy into ingest).
- `src/lib/sanitize.ts` — `sanitizeHtml` + `htmlToText`.
- `src/lib/events.ts` — `MailEventType` (`message.new|message.updated|quota.updated`) + `emitMailEvent`; no change expected.
- `src/lib/csrf.ts` / `src/lib/session.ts` — the CSRF peer check + `getSessionUser()` pattern every new mutating route must copy (see `threads/[id]/read` and `messages/send`).
- `src/app/api/mailbox/route.ts`, `src/app/api/threads/[id]/route.ts`, `src/app/api/threads/[id]/read/route.ts`, `src/app/api/messages/send/route.ts` — the thin-route template (401 → CSRF/403 → delegate to lib → JSON).
- `src/app/mailbox/page.tsx` — the list UI to extend (search box, folder/label nav, bulk checkboxes, star/trash actions; SSE re-fetch already wired).
- `src/app/threads/[id]/page.tsx` — thread view to extend with per-message star/label/trash.
- `test/db.ts`, `vitest.config.ts`, `playwright.config.ts` — migration-applying + isolated-DB harnesses (`resetTestDb` runs `prisma migrate deploy`, so the new FTS migration runs automatically in tests).
- `e2e/mailbox.spec.ts` — existing E2E patterns (sign-up/login/deliver-inbound helpers, `exact: true` label matching).

### Build Order

1. **FTS5 migration + triggers (prove first).** Add `prisma/migrations/<ts>_add_fts5/migration.sql` with `CREATE VIRTUAL TABLE messages_fts USING fts5(...)` + the three `messages` triggers. Backfill existing rows with `INSERT INTO messages_fts(...) SELECT ... FROM messages`. Add an integration test: insert via `ingestMessage`, assert a MATCH query returns it, assert UPDATE/DELETE stay in sync (the riskiest unknown — retire early).
2. **Body-text completeness.** In `ingest.ts`, derive `text` from `htmlSanitized` via `htmlToText` when `payload.text` is absent (add a test: html-only inbound is findable by body FTS).
3. **`src/lib/mail/search.ts`** — `searchMessages(userId, { q, folder, label, hasAttachment, unread, from, to })` → FTS phase + attachment-filename phase + Prisma filters → ordered `messageId`s; unit/integration tests per filter.
4. **`src/lib/mail/organize.ts`** — `setStarred`, `setRead`, `applyLabel`/`removeLabel`/`createLabel`/`deleteLabel`, `moveToTrash`, `restore`, `emptyTrash`, and bulk variants (all `userId`-scoped, emitting `message.updated`); tests including cross-user isolation.
5. **Routes** — label CRUD (`GET/POST /api/labels`, `DELETE /api/labels/:id`), message org mutations (`POST /api/messages/:id/star`, `.../read`, `.../labels`, `.../trash`, `.../restore`, `POST /api/messages/empty-trash`, `POST /api/messages/bulk`), and extend `GET /api/mailbox` query parsing for the filters.
6. **Mailbox UI** — folder/label nav + search box + bulk selection + star/trash/empty-trash controls; wired to the existing SSE refresh.
7. **Thread UI** — per-message star/label/trash + restore.
8. **Perf + E2E** — 5,000-message list & search timing assertions (R030/NFR-5); Playwright acceptance item 6 (star, label, search by body + attachment name, trash, restore).

### Verification Approach

- **First proof:** FTS5 migration applies under `resetTestDb`/`prisma migrate deploy`; a seeded message is found by body and subject MATCH; UPDATE (e.g. star a message, change subject) and DELETE keep the index in sync.
- **Unit/integration (Vitest):** every `organize.ts` action returns the right counts and flips the right rows; label apply/remove; trash→restore→empty-trash; cross-user isolation (A's `setStarred` on B's message id is a no-op). Search: each filter (folder/label/has-attachment/unread/date-range) + attachment-filename + html-only body.
- **Perf (R030/NFR-5):** a (possibly CI-skipped) test seeds 5,000 messages through the trigger-populated path (`prisma.message.create`/`ingestMessage`), asserts `listThreads(5000)` <1 s and `searchMessages` <500 ms. Note triggers fire on `createMany`/`create` too; seed must go through a path that fires triggers (no raw backdoor).
- **E2E (Playwright, mock mode):** acceptance item 6 end-to-end; extend `e2e/mailbox.spec.ts` or add `e2e/organize.spec.ts`. Reuse helpers; use `exact:true` for short labels (MEM026 — a "To"/"Search" label can otherwise collide strict-mode).

## Constraints

- SQLite lacks Prisma `enum`/`Json`; `folder`/`direction`/`status` are constrained strings and `to`/`cc`/`bcc`/`references` are JSON text — keep validation in app code.
- `messages` PK is TEXT `cuid`; FTS5 must carry the message id explicitly (UNINDEXED column) — avoid external-content `content_rowid` unless the integer-`rowid` mapping is handled deliberately.
- Reads are thread-oriented (D008); search/filters return *threads*, not messages, to keep the UI and `ThreadListItem` contract stable.
- Never touch `.gsd/gsd.db` directly; no raw DB access in tests beyond the committed migration in `test/db.ts` (which is `prisma migrate deploy`).

## Don't Hand-Roll

- FTS5 MATCH query grammar (prefix `q*`, phrase `"…"`, `AND`/`OR`/`NOT`, column filters `msg_from:`) — use SQLite's FTS5 directly; don't re-implement tokenization.
- Text → plain-body extraction: reuse `htmlToText` (already the canonical single normalizer), don't duplicate snippet-stripping logic.
- Emitting events/live refresh: reuse `emitMailEvent` + the existing `message.updated` → list re-fetch, don't build a new event type or SSE channel.
- Migration application in tests: `resetTestDb` already runs `prisma migrate deploy`; don't add manual schema DDL to test setup.

## Common Pitfalls

- **FTS5 triggers + idempotency:** `ingestMessage` skips duplicates; triggers only fire on real inserts/updates, so re-ingests won't double-index (correct), but a Nitro/repair that updates a row must keep the FTS row in sync. Update trigger must do the FTS5 `'delete'`+re-`'insert'` dance (FTS5 has no UPDATE).
- **`COALESCE(text, snippet)` truncation:** if body derivation isn't fixed, html-only bodies are only searchable through the 200-char `snippet` (trailing `…`); fix via write-time `text` derivation instead.
- **NULL idempotency key (MEM012):** the S04 tests and any new write path must keep `mailtrapMessageId` non-null so the `@@unique` idempotency never silently breaks.
- **Restore target:** `folder` encodes both live folder and trash; on trash, `folder:'trash'` + `deletedAt:now` loses the prior folder. Recommend direction-based restore (out→`sent`, else→`inbox`) for S04, flagging the `drafts` (S05) intersection as a known limitation (or add a nullable `previous_folder` column if the planner prefers lossless restore).
- **`exact:true` in E2E (MEM026):** short visible labels ("To", "Search", "Star") collide with Next Dev Tools / field labels; use exact matching.
- **Do not index `htmlSanitized`** as the body — it carries markup; index the plain-text `text` (or stripped text) only.

## Open Risks

- **FTS5 + Prisma raw-SQL trigger correctness** is the main unproven seam — retired first via the migration + sync test.
- **Attachment-filename search via `LIKE '%q%'`** vs a second FTS table: the former is simpler and sufficient at 5k, but should be validated under the perf test; escalate to `attachments_fts` only if needed.
- **Restore destination semantics** (direction vs `previous_folder`) — small decision the planner should pin before the organize layer is written.
- **Star/read granularity:** columns are message-level but the list aggregates per-thread ("any" semantics). UI star on the list needs a defined target (latest message vs whole thread) — pin before the mailbox UI task.

## Skills Discovered

None needed — FTS5 is raw SQL (against an already-committed Prisma+/SQLite stack) and all other work reuses established local patterns (thin routes, `query.ts` aggregation, `emitMailEvent`, `resetTestDb`). No `npx skills find` gap for this slice.

## Sources

- `SPEC.md` FR-5, FR-9, FR-10, NFR-5, acceptance items 6–8, data model §5 (FTS5 note on subject/from/to/text).
- `.gsd/DECISIONS.md` D001 (FTS5 raw SQL + triggers), D008 (thread-oriented reads), D011 (per-recipient usage).
- `.gsd/REQUIREMENTS.md` R003, R007, R030 (owner M001/S04).
- Memory: MEM001 (FTS5 migration strategy), MEM012 (compound unique key), MEM016 (S02 thread-oriented API), MEM018 (`messageTime` JS ordering), MEM026 (E2E `exact:true`).
- Code: `prisma/schema.prisma`, `src/lib/mail/{query,ingest,mock,transport}.ts`, `src/lib/{send,sanitize,events,csrf,quota}.ts`, `src/app/api/**`, `test/db.ts`, `vitest.config.ts`, `playwright.config.ts`.
<!-- gsd:state-version=242:1 -->
