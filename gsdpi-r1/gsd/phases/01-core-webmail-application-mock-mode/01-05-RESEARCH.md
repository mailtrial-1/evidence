# S05 — Research

**Date:** 2026-12-08

## Summary

S05 (Reply/Reply-all/Forward + drafts autosave) is a well-bounded slice sitting on top of plumbing that **already exists but is not yet wired end-to-end**. The `messages` table already stores `from`/`to`/`cc`/`bcc`/`reply_to`, `rfc_message_id`, `in_reply_to`, `references`; `MailTransport.send()`/`SendMailInput` and `MockTransport.send()` already accept and persist `inReplyTo`/`references` (writing them into both the sender's Sent copy and each local recipient's inbound copy); `findOrCreateThread()` (in `src/lib/mail/ingest.ts`) already does Reply-threading by matching `inReplyTo`/`references` against a prior message's `rfcMessageId` with a subject-grouping fallback, and `normalizeSubject()` already strips `Re:`/`Fwd:` prefixes for grouping. What is missing is entirely on the **compose/reply/draft** side: there is no reply-header helper, no `inReplyTo`/`references` passthrough in the `sendMessage` orchestrator + `POST /api/messages/send` route, no Reply/Reply-all/Forward UI or prefill source, and **no draft persistence, autosave, or Drafts-folder UI at all** (`status: "draft"` / `folder: "drafts"` are documented schema values but nothing writes them).

Primary recommendation: build S05 as four layered pieces with the pure header-building logic first (it is the R032 unit-test scope and the cheapest first proof): (1) a new pure module `src/lib/mail/reply.ts` with subject-prefix / recipients / references / quoting helpers; (2) thread `inReplyTo`/`references` through `send.ts` and the send route; (3) a prefill endpoint + reply/forward buttons on the thread view and query-param-driven prefill in the existing Tiptap compose page (forward carries attachments by re-uploading the original's attachment blobs client-side through the existing owner-scoped `/api/attachments/:id`); (4) a `src/lib/drafts.ts` module + `POST/PUT/DELETE/GET /api/drafts*` routes (CSRF-checked) + a 10 s autosave interval in the compose page + a minimal Drafts-folder view (message-level, not thread-level).

The most important constraints are: (a) drafts must be a **message-level** listing (the existing `listThreads` thread-list is wrong for Drafts because a reply-draft threaded into a parent would surface the parent's subject/latest message); (b) autosave must be create-then-update (an id returned on first save) so 10 s intervals don't mint a new `messages` row each tick; (c) forward must **not** set In-Reply-To/References (it's a new message), while reply must; (d) reply/reply-all target = `reply_to` when present else `from` (both stored as `formatAddress` strings, so `extractEmail()` is the normalizer).

## Recommendation

**Approach:** Add a pure, DB-free `src/lib/mail/reply.ts` seam (mirroring the existing `threading`/`transport` pattern where pure helpers live beside `normalizeSubject`/`buildSnippet`), then wire it through the already-tolerant transport layer, then build the UI/persistence on top.

**Why:**

- The transport/ingest model already understands `inReplyTo`/`references`/`replyTo`; the only gap in the data path is that `SendMessageInput` (in `src/lib/send.ts`) and `POST /api/messages/send` never accept them. Closing that is a small, low-risk change that makes replies thread correctly for free (both the sender's Sent copy and the recipient's inbox copy already join by `In-Reply-To` via `findOrCreateThread` in mock mode).
- FR-13's routing rule ("Reply-To else From") and Re:/Fwd: prefix-once, plus R032's "Reply/Fwd header building" unit scope, are all *pure string/array transforms* — ideal for a unit-tested module with zero DB/DOM, exactly like the existing `normalizeSubject` and `threading` tests.
- Forward-attachment carry (FR-13 "carry original attachments") is cleanly satisfied by client-side re-upload: the original message's attachments are already owner-scoped and downloadable via `GET /api/attachments/:id`, and the send path already re-persists bytes through `storeAttachment` (`uuid` basename, owner isolation preserved). No server-side byte copy is needed.
- Drafts (R010/FR-14) are a self-contained vertical: one lib module + 3–4 CSRF-checked routes + a `setInterval` in the compose page. Reusing the existing `folder`/`status` string columns means no migration is required.

## Implementation Landscape

### Key Files

**Existing (read-only context for the planner/executors):**

- `prisma/schema.prisma` — `Message` already has `in_reply_to`, `references` (JSON string array), `reply_to`, `rfc_message_id`, `folder` (`inbox|sent|drafts|trash`), `status` (`draft|queued|sent|failed|received`). No migration needed. `messages` has `@@unique([userId, mailtrapMessageId])` (idempotency) and FTS is handled separately (D001).
- `src/lib/mail/transport.ts` — `EmailAddress`, `SendMailInput` (**already has** `inReplyTo?`, `references?`, `replyTo?`), `MailAttachment`, plus pure helpers `formatAddress`, `extractEmail`, `normalizeSubject`, `buildSnippet`. `normalizeSubject` strips leading `Re:`/`Fwd:` (case-insensitive, repeated) — reuse this for thread grouping but NOT for display-prefix (it lowercases/collapses).
- `src/lib/mail/ingest.ts` — `findOrCreateThread(userId, subjectNormalized, lastMessageAt, headers?)` does Reply-threading via `headers.inReplyTo`/`headers.references` matched against `rfcMessageId`, else subject grouping. `ingestMessage()` writes all the reply data. This is the recipient-side threading that already works.
- `src/lib/mail/mock.ts` — `send()` writes the sender's Sent copy (calls `findOrCreateThread` **without** headers today — should pass them so a reply's Sent copy joins the parent by `In-Reply-To`, not just subject) and delivers to local recipients via `ingestMessage(..., { inReplyTo, references, ... })`.
- `src/lib/send.ts` — `SendMessageInput` (lines ~34-43) currently has `to/cc/bcc/subject/html/text/attachments` only; `sendMessage()` calls `mailTransport.send({...})` without `inReplyTo`/`references`. **Needs** two optional fields threaded through.
- `src/app/api/messages/send/route.ts` — multipart parser; parses `to/cc/bcc/subject/html/text/attachments`; would need to also parse `inReplyTo` + `references` (JSON) into `SendMessageInput`. CSRF already checked via `assertCsrfSafe`.
- `src/app/threads/[id]/page.tsx` — thread view; renders messages with `from`/`to`/`cc`/`subject`/attachments. **No Reply/Reply-all/Forward controls yet.** Natural home for the buttons.
- `src/app/compose/page.tsx` — Tiptap compose (D003) with `to/cc/bcc/subject` inputs, `editor` (`useEditor`), `files` state, `onSubmit` → `POST /api/messages/send`. Needs query-param-driven prefill (`?mode=reply|reply-all|forward&message=<id>` or `?draft=<id>`), `editor.commands.setContent(quotedHtml)` on ready, forward attachment preload, and a 10 s autosave interval.
- `src/app/api/attachments/[attachmentId]/route.ts` — owner-scoped attachment download (401/404/500); reusable for forward blob re-upload (and possibly not needed if forward prefill returns attachment ids only).
- `src/lib/csrf.ts` — `assertCsrfSafe(request)` peer-check (Origin/Sec-Fetch-Site). **All** new mutating draft routes must call it; the client autosave fetch must be same-origin (it already is for the send route — same browser origin).
- `src/app/api/mailbox/route.ts` + `src/lib/mail/query.ts` — `GET /api/mailbox?folder=…` already supports any folder string and `listThreads` filters by `messages.some({folder})`. The plumbing exists, but Drafts should use a **message-level** listing, not the thread list.

**New files to introduce:**

- `src/lib/mail/reply.ts` — pure header/quote builders (see below). Unit-tested by `src/lib/mail/reply.test.ts`.
- `src/lib/drafts.ts` — `saveDraft` (create-or-update), `getDraft`, `deleteDraft`, `listDrafts` (message-level). Follows the `src/lib/mail/query.ts` "DB-only, userId-scoped" pattern.
- `src/app/api/messages/[id]/compose/route.ts` (GET) — returns prefill for a message being replied-to/forwarded.
- `src/app/api/drafts/route.ts` (POST create, GET list) + `src/app/api/drafts/[id]/route.ts` (PUT update, GET one, DELETE). All mutating handlers CSRF-checked.

### Build Order

1. **Pure module + unit tests (first proof).** `src/lib/mail/reply.ts` with:
   - `withReplyPrefix(subject, "re" | "fwd")` — strip leading `Re:`/`Fwd:` prefixes once (case-insensitive, whitespace-tolerant) then prepend exactly one `"Re: "` / `"Fwd: "`.
   - `buildInReplyTo(rfcMessageId)` → `string | undefined`.
   - `buildReferences({ rfcMessageId, inReplyTo, references })` → dedup-ordered array: `[...references, ...(inReplyTo ? [inReplyTo] : []), ...(rfcMessageId ? [rfcMessageId] : [])]`, empties filtered, order preserved (RFC 5322 convention: append the parent's Message-ID to the existing chain).
   - `resolveReplyTarget({ replyTo, from })` → `extractEmail(replyTo || from)` (FR-13 rule).
   - `buildReplyRecipients(original, selfEmail, "reply" | "reply-all")` → `{ to, cc }`. Reply: `to = [target]`, `cc = []`. Reply-all: `to = [target]`, `cc = uniqueSet(original.to ++ original.cc ++ original.from)` minus self minus target.
   - `quoteOriginal({ from, sentAt, receivedAt, html, text }, now)` → HTML `<blockquote>` with an "On <date>, <from> wrote:" divider; prefer sanitized `html` (already safe at ingest) else HTML-escaped `text`.
   - Unit tests (`reply.test.ts`) mirror `threading.test.ts` style; cover prefix-once ("Re: Re: Fwd: x" → "Re: x"), reply-target prefers replyTo, reply-all excludes self and dedupes, references dedup/order, quote escaping. **First proof: `npm test` green on this file.**

2. **Thread headers through the send path.** Add `inReplyTo?`/`references?: string[]` to `SendMessageInput` in `send.ts`; pass them to `mailTransport.send()`. In `POST /api/messages/send` parse optional `inReplyTo` (string) + `references` (JSON array) form fields. Update `MockTransport.send()` to call `findOrCreateThread(..., { rfcMessageId, inReplyTo, references })` for the Sent copy. Integration test: A sends, B replies via `sendMessage(..., { inReplyTo: parent.rfcMessageId, references: [...] })`, assert B's Sent copy + A's inbound copy share A's original thread. **Proof: `npm test` green (new/extended send test).**

3. **Reply/forward prefill endpoint.** `GET /api/messages/[id]/compose?mode=reply|reply-all|forward`: 401/404 owner-scoped; load the message; return `{ subject (prefixed), to, cc, quotedHtml, inReplyTo, references, forwardAttachments: [{ id, filename }] (forward only) }`. Compose-side prefill: `/compose` reads `mode`+`message` params, fetches this, prefills `to/cc/subject`, `editor.commands.setContent(quotedHtml)`; forward also fetches each attachment blob via `/api/attachments/:id` and pushes into `files` as `File`. Thread view adds **Reply / Reply-all / Forward** buttons linking to `/compose?mode=…&message=<id>`. **Proof: manual/dev or a small integration test + `npm test`.**

4. **Drafts.** `src/lib/drafts.ts`: `saveDraft(userId, { draftId?, to, cc, bcc, subject, html, inReplyTo, references })` — upsert a `messages` row (`direction: "out"`, `folder: "drafts"`, `status: "draft"`, `snippet` via `buildSnippet`, `threadId` set only when replying so the parent context/threading headers are carried); `listDrafts(userId)` returns message-level `{ id, subject, to, snippet, updatedAt }`; `getDraft(userId, id)`; `deleteDraft(userId, id)`. Routes: `POST /api/drafts` (create, returns `{ draftId }`), `PUT /api/drafts/:id` (update), `DELETE /api/drafts/:id`, `GET /api/drafts` (list) + `GET /api/drafts/:id` (load for edit). Compose page: 10 s `setInterval` that POSTs (or PUTs after first) only when `to||cc||bcc||subject||body` is non-empty and not currently sending; on successful send DELETE the draft and clear `draftId`; `/compose?draft=<id>` restores a saved draft for editing. Drafts-folder UI: add a Drafts nav link (`/mailbox?folder=drafts` or a dedicated `/drafts` list rendering `listDrafts`); clicking a draft opens `/compose?draft=<id>`. **Proof: integration test — saveDraft→appears in listDrafts; autosave id reuse (one row after two saves); delete-on-send.**

5. **Verification closure.** `npm test` (all new + existing), `npx tsc --noEmit`, and a browser/Playwright smoke that A→B, B replies (single thread), A forwards with attachment, and a draft auto-saves and appears. Full E2E suite ownership sits with S06 (R032), but S05 should land the unit + integration coverage and an e2e draft/reply/forward smoke test to prove the loops.

### Verification Approach

- **Unit (R032 scope):** `src/lib/mail/reply.test.ts` — pure, no DB, mirrors `threading.test.ts`. Covers prefix-once, reply-target (replyTo precedence), reply-all recipient math (exclude self, dedupe, no double-target in cc), references chain dedup/order, and quote escaping.
- **Integration:** extend `send.test.ts` (or new `reply-send.test.ts`) for "reply send threads into the parent for both sender's Sent copy and recipient's inbox copy"; a draft test file over `src/lib/drafts.ts` (create/update idempotent-by-id, list, delete) using the existing `resetTestDb()` + `vitest.config.ts` temp-DB/temp-attachments setup.
- **E2E (S06 formalizes):** `npm run test:e2e` — extend or add a spec for the FR-13/FR-14 loop (reply → single thread; forward → attachment carried; draft appears in Drafts). Note the existing convention: short labels need `{ exact: true }`; new user local-parts must not collide with `alice/bob/ratelimit/alice2/bob2`.
- **Owner isolation:** every new query filtered by `userId` (R029/NFR-4); forward attachment re-upload reuses the owner-checked `/api/attachments/:id`.

## Constraints

- **No migration:** `folder`/`status`/`in_reply_to`/`references`/`reply_to` all already exist. S05 is pure application-layer work.
- **Drafts are message-level, not thread-level.** Reusing `listThreads(folder="drafts")` would misfire because `listThreads` shows the thread's *latest* message (a reply-draft threaded into a parent would display the parent's subject/snippet). Use a dedicated `listDrafts` returning draft rows directly.
- **Autosave = create-then-update.** The compose page must persist the returned `draftId` and PUT subsequent saves; otherwise every 10 s tick mints a new row. There is no unique constraint for drafts, so identity must ride on the returned id.
- **Forward ≠ reply on threading.** Forward must send NO `inReplyTo`/`references` (it's a fresh message); reply must send both. Forward still shares subject grouping (it's "Fwd: x", which `normalizeSubject` strips into the same thread — acceptable and consistent with S02/S03).
- **Reply target normalization:** `reply_to`/`from` are stored as `formatAddress` strings (`"Name <x@y>"` or bare). Always `extractEmail()` before comparing/excluding self. The current user's own address (`${localPart}@MOCK_INBOUND_DOMAIN`) is the primitive to exclude from reply-all Cc.
- **CSRF + same-origin fetch:** all draft mutating routes call `assertCsrfSafe`; the compose autosave fetch is same-origin so it passes the peer check (exactly like the existing send fetch).
- **Quote safety:** the original body inserted into the quote is already `htmlSanitized` (from ingest), so it can be embedded in a `<blockquote>`; if only `text` exists, HTML-escape before wrapping. The compose→send path re-sanitizes via `sanitizeHtml` (D004) as defence in depth.

## Don't Hand-Roll

- **Threading/grouping** — reuse `findOrCreateThread` + `normalizeSubject` (already tested). Do not reimplement subject-cluster or In-Reply-To matching.
- **Sanitization** — reuse `sanitizeHtml`/`htmlToText` (D004); do not write new HTML cleaners for the quote or draft bodies.
- **Attachment storage/serving** — reuse `storeAttachment`/`validateAttachments`/`readAttachment` and `/api/attachments/:id`; do not invent a server-side byte-copy path for forward.
- **Address parsing** — reuse `formatAddress`/`extractEmail` in `transport.ts`.
- **CSRF** — reuse `assertCsrfSafe`; session via `getSessionUser`; SSE via `emitMailEvent`/`subscribeToUser` (a `drafts.updated` event is optional; `message.*` events suffice).

## Common Pitfalls

- **Double prefix:** must strip existing `Re:`/`Fwd:` before prepending, otherwise "Re: Re: Hello". The strip regex for display differs from `normalizeSubject` (which lowercases) — keep case preserved.
- **Sent-copy threading:** today `MockTransport.send()` calls `findOrCreateThread` *without* headers, so a reply would join its parent only because `Re:` subject-normalizes — pass the headers there for correctness (also bumps `lastMessageAt`).
- **Draft autosave racing a send:** skip autosave while `sending` is true; clear `draftId` and DELETE the draft only after the send succeeds. Autosave should not fire for a completely empty compose (avoid minting `(no subject)` drafts).
- **`Buffer` → `BodyInit`:** if the forward path reads attachment bytes on the client it's fine (browser `Blob`/`File`), but any server-side byte response must copy into a plain `ArrayBuffer` (see the existing `GET /api/attachments` route comment) — a known TS/Next 16 gotcha.
- **E2E strict-mode label collisions:** use `{ exact: true }` for short labels; avoid "To"/"Tools" ambiguity.

## Open Risks

- **Draft attachments** are not auto-saved in the minimal design (autosave persists text fields only). FR-14 doesn't require draft attachment persistence, but a heavy attachment + reply/forward draft would lose its file picker state across autosave. Low risk; acceptable for mock mode. If needed, autosave can persist file bytes via the same `attachments` multipart field (store once, replace on update).
- **Draft subject grouping** could merge all empty-subject drafts into `(no subject)` if we ever autosave an empty subject — mitigated by only saving when content is non-empty.
- **Forward attachment client re-upload** re-downloads then re-uploads bytes (a double hop) — fine for mock mode and small files; for large real-world attachments a server-side copy would be preferable but is out of M001 scope.

## Skills Discovered

No specialized skill required. The relevant patterns are already in-repo: `src/lib/mail/` pure-module + integration-test conventions, `src/lib/mail/query.ts` userId-scoped read seam, and the thin-route→lib pattern documented in S01–S03 summaries.

## Sources

- `.gsd/phases/01-core-webmail-application-mock-mode/01-ROADMAP.md` (S05 goal, boundary map).
- `SPEC.md` FR-5, FR-7, FR-12, FR-13, FR-14, FR-15; unit-test list "Reply/Fwd header building" (line 195); acceptance items 4–5 (lines 205–206).
- `.gsd/DECISIONS.md` D001/D003/D004/D008/D010/D011 (cited where relevant above).
- `.gsd/REQUIREMENTS.md` R009, R010, R032.
- Source: `prisma/schema.prisma`, `src/lib/send.ts`, `src/lib/mail/{transport,ingest,mock,query}.ts`, `src/app/{compose/page.tsx, threads/[id]/page.tsx}`, `src/app/api/{messages/send,mailbox,threads/[id],attachments/[attachmentId]}/route.ts`, `src/lib/{csrf,attachments,sanitize,events}.ts`, `e2e/send.spec.ts`, `vitest.config.ts`, `test/db.ts`.

**Recommendation for the planner:** allocate 4 tasks in the build-order given above (pure reply module+unit tests → send-passthrough+integration → prefill endpoint + reply/forward UI → drafts lib+autosave+Drafts folder+integration). Each task has an independent proof; tasks 3–4 depend on 1–2.
<!-- gsd:state-version=242:1 -->
