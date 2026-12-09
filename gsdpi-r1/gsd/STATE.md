# GSD State

**Active Milestone:** M001: Core Webmail Application (mock mode)
**Active Slice:** S05: Reply-Reply-all-Forward & drafts autosave
**Phase:** executing
**Requirements Status:** 32 active · 0 validated · 0 deferred · 5 out of scope

## Milestone Registry
- 🔄 **M001:** Core Webmail Application (mock mode)
- ⬜ **M002:** Mailtrap Real Integration
- ⬜ **M003:** Cloudflare Domain & Tunnel Provisioning

## Recent Decisions
- D011 (): Quota enforcement location and per-recipient usage accounting -> The refuse-before-send guard lives in the `sendMessage` orchestrator (`assertSendWithinCap(senderUserId, to+cc+bcc.length)` throws `QuotaExceededError` before any file write or transport call). Per-recipient usage recording stays inside `MockTransport.send`, looping `[...to, ...cc, ...bcc]` to write one `send` event per recipient, instead of the S01 single-event-per-message record.
- D012 (): Implement mail search with an FTS5 virtual table + sync triggers and a thread-oriented search layer, plus write-time body-text completeness. -> A raw-SQL `messages_fts(message_id UNINDEXED, subject, msg_from, msg_to, msg_cc, msg_body, tokenize='unicode61')` virtual table synced by AFTER INSERT/UPDATE/DELETE triggers on `messages`, with a backfill of existing rows. `message_id` is carried as an explicit UNINDEXED column (not the FTS `rowid`) because `messages.id` is a TEXT cuid. `ingestMessage` derives the body text at write time: `text = payload.text ?? htmlToText(sanitizeHtml(html))`, so html-only inbound mail is body-searchable and the plain-text fallback is complete. Attachment-filename search is a second phase (`attachments.filename` LIKE scan) unioned with FTS matches, not part of the messages trigger (attachments are written only after the message row). `searchThreadIds(userId, opts)` computes matching message ids → thread ids, and `listThreads` delegates to it for filters (folder incl. virtual `starred`, label, hasAttachment, unread, dateFrom/dateTo, q).
- D013 (): Organization mutations are message-scoped behind thin CSRF-checked routes in `organize.ts`; bulk actions resolve thread-selection to concrete message ids exposed on the list row. -> `src/lib/mail/organize.ts` exports user-scoped mutators: `setStarred`, `setRead`, label CRUD + `applyLabel`/`removeLabel`, `moveToTrash` (folder='trash', deletedAt=now), `restore` (deletedAt=null, folder by direction — 'sent' for out, 'inbox' for in), `emptyTrash`, and bulk variants over a `messageId[]`. Each collects affected threadIds first, then `updateMany` (userId-scoped) and emits `message.updated` per distinct threadId only when count>0. `ThreadListItem.messageIds` exposes each thread's folder/label-visible message ids so the mailbox UI can map selected threads to exact message targets for `/api/messages/bulk`.
- D014 (): MockTransport mints a single rfcMessageId per send and reuses it across the sender's Sent copy and every recipient's inbound copy -> Generate `rfcMessageId` once at the top of `MockTransport.send()` and write the SAME value to the Sent copy and to every `ingestMessage` inbound copy, instead of the prior fresh `randomUUID()` per copy. Also pass `{ inReplyTo, references }` to `findOrCreateThread` when creating the Sent copy.
- D015 (): Drafts are message-level, unthreaded rows (folder=drafts, status=draft, threadId=null) -> Store drafts as `messages` rows with `direction="out"`, `folder="drafts"`, `status="draft"`, and `threadId=null`. Carry `inReplyTo`/`references` on the row and re-apply them at send time. List them via a dedicated `listDrafts` message-level query (not `listThreads`), rendered on `/drafts`.

## Blockers
- None

## Next Action
Execute T05: Compose page: prefill (reply/reply-all/forward), forward attachment carry, autosave + draft restore in slice S05.
