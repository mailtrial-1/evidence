# S03 — Compose & send: rich text, attachments, quota guard — Research

**Date:** 2026-12-08

## Summary

S03 builds on the completed S01 foundation (`accounts/session/MailTransport`, `usage_events` ledger, `MockTransport`, idempotent `ingestMessage`). Almost all of the **send path plumbing already exists**: `MockTransport.send()` (mock.ts) already persists the sender's Sent copy (`direction=out/folder=sent/status=sent`), writes attachment metadata rows, records a `send` usage event, and — when a recipient address matches a local user's `inbound_address` — delivers a copy through `ingestMessage`. `quota.ts` already exposes the read surface (`DEFAULT_DAILY_SEND_CAP`, `getEffectiveDailySendCap`, `countSendsToday`, `recordUsage`). The schema already has every column the compose path needs (`messages.from/to/cc/bcc/reply_to/status/error`, `attachments` with `content_type/size_bytes/storage_path/content_id`, `usage_events`).

What S03 must **add**: (1) the quota **enforcement** guard (refuse-before-send with used/remaining/reset), (2) a fix to per-recipient usage accounting, (3) server-side HTML sanitization + HTML→text (D003/D004 libs are **not yet installed**), (4) attachment **validation + local-disk storage + ownership-checked serving**, (5) the compose UI (Tiptap rich text + to/cc/bcc + subject + attachments + "N of 25 sends left"), and (6) the send route + quota display endpoint. S03 depends only on S01 — it does **not** need S02's reading UI; the demo ("lands in recipient inbox", "appears in Sent") is verified via the MockTransport behavior S01 already ships.

## Recommendation

Ship S03 as one vertical that proves the full **compose → guarded send → Sent copy + local delivery → quota read** loop, then lock it with tests. Concretely:

1. **Add the two missing libraries** (pinned, stable majors): the Tiptap editor (client) for rich text, and `isomorphic-dompurify` + `html-to-text` (server) for the sanitize-and-derive-text normalize step (D003/D004).
2. **Centralize sanitize + text in `src/lib/mail/sanitize.ts`** marked `server-only` (isomorphic-dompurify pulls `jsdom`, so it must never be imported from a client component). Reuse the same `sanitizeHtml` later in S02's inbound path — keep it a shared module, not compose-specific.
3. **Introduce a `send` orchestrator** (`src/lib/send.ts`) that is the single choke point: validate → sanitize → quota guard (refuse *before* any transport call) → `mailTransport.send()`. The route handler stays a thin auth/CSRF/parse adapter.
4. **Fix per-recipient usage accounting now**: `MockTransport.send` currently records exactly **one** `send` event per message (mock.ts:101), but FR-22 counts **each** To/Cc/Bcc recipient as one email. Move the usage recording out of the transport and into the orchestrator (loop over `to+cc+bcc`), so a single send to 3 recipients records 3 events and the guard's `countSendsToday` stays truthful.
5. **Implement a real local-disk attachment store** (configurable `ATTACHMENTS_PATH`, default `./data/attachments`, mounted volume) because R011/F-16 own "local disk volume; served only to owning user". Write bytes on upload, store `storage_path`, and add an ownership-checked download route. Do **not** leave the fake `mock://…` paths — that satisfies only the demo, not FR-16.
6. **Keep the compose page a client component** using Tiptap + `fetch` to route handlers (matches S01's explicit "route handlers, not Server Actions" convention and stays Playwright-testable).

## Implementation Landscape

### Key Files (current state → S03 change)

**Already present (S01, read-only unless noted):**

- `prisma/schema.prisma` (lines 45–115) — `Message` (direction/folder/status/error/from/to/cc/bcc/reply_to), `Attachment` (filename/content_type/size_bytes/storage_path/content_id), `UsageEvent` (kind send/receive), `@@unique([userId, mailtrapMessageId])`. No schema change needed for S03.
- `src/lib/mail/transport.ts` (lines 20–104) — `MailTransport` interface, `SendMailInput` (has `attachments?: MailAttachment[]` with `content: Uint8Array`), `formatAddress`/`extractEmail`/`normalizeSubject`/`buildSnippet`. `MailAttachment` carries bytes, not a storage path — this is the seam S03 works through for disk storage.
- `src/lib/mail/mock.ts` (lines 43–130) — `send()`: stores Sent copy+attachments, **records ONE `send` event (line 101 — must become per-recipient)**, delivers to local recipients via `ingestMessage` with composite id `${sendMailtrapId}->${recipientId}`. `resolveLocalUsers` matches on `inbound_address`.
- `src/lib/mail/ingest.ts` (lines 15–155) — `ingestMessage` idempotent on `(user_id, mailtrap_message_id)`, writes `attachments` rows with the given `storagePath`. Reuse as-is.
- `src/lib/quota.ts` (lines 17–67) — `DEFAULT_DAILY_SEND_CAP`, `startOfUtcDay`/`startOfNextUtcDay`, `getEffectiveDailySendCap`, `countSendsToday`, `recordUsage`. **No guard yet** — add enforcement here or in a new helper.
- `src/lib/session.ts` (lines 20–160) — `getSessionUser(): SessionUser | null` returns `{id, localPart, displayName, role, status}` — **does not include `inboundAddress`**, so the send path must load the full user row to build From/Reply-To.
- `src/lib/env.ts` (lines 20–36) — typed fail-fast loader. **Add `ATTACHMENTS_PATH`** (defaulted). `MAIL_FROM_DOMAIN` is *not* in the schema (blank in mock; sender domain is `MOCK_INBOUND_DOMAIN`).
- `src/lib/csrf.ts` — `assertCsrfSafe(request)` for the mutating send/download routes.
- `test/db.ts`, `vitest.config.ts`, `playwright.config.ts` — established test isolation patterns to extend.

**New files (S03 introduces):**

- `src/lib/mail/sanitize.ts` — `sanitizeHtml(html): string` (isomorphic-dompurify), `htmlToText(html): string` (html-to-text). `import "server-only"`.
- `src/lib/attachments.ts` — `validateAttachments(files)` (≤10 files, ≤2 MB total, blocked ext list), `storeAttachment(...)`, `readAttachment(storagePath)`.
- `src/lib/send.ts` — orchestrator `sendMessage(senderUserId, input)` → quota guard + sanitize + build From/Reply-To + `mailTransport.send`. Returns `{sentId}` or a structured refusal.
- `src/lib/quota.ts` (extend) — `getSendQuota(userId)` → `{cap, used, remaining, resetAt}`; `assertSendWithinCap(userId, recipientCount)`.
- `src/app/api/compose/quota/route.ts` (`GET`) — auth + `getSendQuota` for the "N of 25" banner.
- `src/app/api/messages/send/route.ts` (`POST`) — auth + CSRF + `request.formData()` → validate + sanitize (via `send.ts`) → send; maps quota refusal to HTTP 429 with `{error, used, remaining, cap, resetAt}`.
- `src/app/api/attachments/[attachmentId]/route.ts` (`GET`) — ownership-checked download (and inline-image serving by `content_id`).
- `src/app/compose/page.tsx` (+ optional `editor.tsx`) — client component: Tiptap toolbar, to/cc/bcc, subject, attachment list, "N of 25 sends left", send button.
- Tests: `src/lib/mail/sanitize.test.ts`, `src/lib/quota.test.ts` (extend), `src/lib/attachments.test.ts`, `src/lib/send.test.ts` (integration), `e2e/send.spec.ts` (or extend `e2e/auth.spec.ts`).

**Modified files (S03 touches):**

- `package.json`/`package-lock.json` — add Tiptap + sanitize/text deps.
- `src/lib/mail/mock.ts` — per-recipient usage recording; move `recordUsage` out (or accept a `recipientCount`); real attachment storage path instead of `mock://`.
- `src/lib/env.ts` + `.env.example` + `docker-compose.yml` — `ATTACHMENTS_PATH` + volume mount (`attachments-data` → `/data/attachments`).
- `src/app/layout.tsx` or a small nav — link to `/compose` (the app currently has no in-app navigation).

### Build Order (natural seams for the planner)

1. **Sanitize + text (pure logic, highest test-value).** `src/lib/mail/sanitize.ts` + `sanitize.test.ts`. Prove `<script>`/`onerror`/`javascript:` stripped and HTML→text is correct. Retires the D003/D004 risk early and is reusable by S02.
2. **Quota enforcement (pure logic + DB).** Extend `quota.ts` with `getSendQuota`/`assertSendWithinCap`. Prove used/remaining/reset math + refusal boundary (send #26 refused) with unit tests feeding `countSendsToday`.
3. **Attachment validation + disk store.** `src/lib/attachments.ts` + env/volume wiring + `attachments.test.ts`. Prove count/size/type rejection and disk round-trip.
4. **Send orchestrator + per-recipient accounting fix.** `src/lib/send.ts` + `mock.ts` change. Integration test: send → Sent copy + N recipient copies + exactly `recipientCount` `send` events; 26th send refused with no transport call.
5. **API surface.** `GET /api/compose/quota`, `POST /api/messages/send`, `GET /api/attachments/[id]`. CSRF + auth + ownership checks.
6. **Compose UI (last, depends on 1–5).** Tiptap editor + attachment picker + quota banner + send. Wire From/Reply-To.
7. **E2E.** Playwright: A sends B a rich-text message with an attachment → lands in B's inbox + A's Sent; the quota-banner shows decrementing "N of 25"; (optional but valuable) 26th-send refusal via seeded `usage_events`.

The **first proof / gate** of the slice is end-to-end integration (step 4), not the UI: a send call persists a Sent copy, delivers to a recipient, and records per-recipient usage. The UI (step 6) then proves the same loop through the browser.

### Verification Approach

- **Unit (Vitest):** `sanitizeHtml` neutralizes `<script>`, `onerror=…`, `href="javascript:…"`, `src="javascript:…"` and removes `data:`/remote `img` per policy; `htmlToText` produces a sane plain-text fallback. Quota: `used + recipientCount > cap` → refused with correct used/remaining/reset maths; boundary at exactly cap is allowed. Attachment validation: 11th file, >2 MB total, and each blocked extension (`.exe/.bat/.cmd/.js/.msi/.scr`) rejected.
- **Integration (Vitest, temp SQLite):** `sendMessage` → Sent row (`out/sent/sent`) + one `in/inbox/received` row per local recipient + `usage_events` count == recipient count; duplicate recipient addresses dedupe (or count once — decide + pin); the 26th recipient-send is refused *before* any `messages`/`usage_events` write (assert DB unchanged).
- **E2E (Playwright, mock):** A composes a rich-text message with an attachment to B → B sees it (API/DB or list), A's Sent has it with delivery status; quota banner decrements; attachment downloads only for the owning user (404/403 for the other user).
- **Gate:** `npm test` and `npm run test:e2e` green from a clean checkout; `npx tsc --noEmit` clean; `docker compose up` still one-step with the new attachment volume.

## Don't Hand-Roll

| Problem | Existing solution | Why |
|---------|-------------------|-----|
| Rich text editor | **Tiptap `@tiptap/react@3.35.2`** + `@tiptap/starter-kit@3.35.2` (bold/italic/lists/quote/code/history) + `@tiptap/extension-underline@3.35.2` + `@tiptap/extension-link@3.35.2` + `@tiptap/pm@3.35.2` | D003 fixed Tiptap; StarterKit covers bold/italic/lists/quote (plus heading/code/history), underline+link are the two opt-in extensions FR-11 also needs. Pin all to one 3.x line. |
| Server-side XSS-safe HTML | **`isomorphic-dompurify@4.10.0`** (`sanitize(html)`) | D004 fixed it; runs DOMPurify in Node via jsdom; one function used for compose-save (S03) *and* inbound ingest (S02). |
| HTML → plain-text part | **`html-to-text@10.0.1`** (`htmlToText(html)`) | Purpose-built, battle-tested; avoids a fragile regex strip (the existing `stripHtml` in transport.ts is only a snippet heuristic, not a real converter). |
| Form validation for multipart | **`zod-form-data@3.0.4`** (optional) + existing `zod@4.6.7` | Next 16 docs explicitly suggest it for `request.formData()`; coexists with the existing zod. |
| Multipart body parsing | **`await request.formData()`** (Next 16 route handler); `formData.get('payload')` + `formData.getAll('attachments')` | Built-in; no `busboy`/`multer`. Uploaded files arrive as `File` with `.arrayBuffer()`. |

## Constraints

- **S03 depends only on S01** (S02 and S03 both descend from S01 and are independent). MockTransport already does local delivery + Sent storage, so S03's demo does not require S02's reading UI. Keep the sanitize module shared so S02 reuses it rather than re-implementing.
- **`server-only` for sanitize:** `isomorphic-dompurify` → `jsdom` must never be bundled into a client component. Mark `sanitize.ts` `server-only` and only call it from Node route handlers / `send.ts`.
- **Per-recipient quota (FR-22):** each To/Cc/Bcc recipient costs one send. The current single `recordUsage` call is wrong — fixing it is a correctness requirement, not an optimization.
- **From/Reply-To (FR-12):** in mock mode the sender domain is `MOCK_INBOUND_DOMAIN` (`mock.local`) since `MAIL_FROM_DOMAIN` is blank/unvalidated. Build `From = "Display Name" <localPart@mock.local>` (= the user's deterministic `inboundAddress`) and `Reply-To = inboundAddress`. Future mailtrap mode swaps From domain to `MAIL_FROM_DOMAIN` — keep that seam obvious but out of M001 scope.
- **`getSessionUser` lacks `inboundAddress`:** the send route must load the full user row (id → `inbound_address`, `display_name`, `local_part`, `daily_send_cap`), or add `inboundAddress` to `SessionUser` (cheap; pick one and be consistent).
- **Attachments on a named volume:** add `ATTACHMENTS_PATH` (`./data/attachments`) to env + `.env.example` + Dockerfile build-stage placeholder + compose volume so files survive container recreation; `mkdir -p` the dir at write time.
- **SQLite single-writer:** the guard is check-then-act; under a single app replica (mock/CI) this is acceptable, but note the theoretical race (see Open Risks). Wrap non-idempotent writes (usage + message) in `prisma.$transaction` where feasible.
- **`params`/`searchParams` are `Promise` in Next 16** (`await params`) — applies to the dynamic `GET /api/attachments/[attachmentId]` route.

## Common Pitfalls

- **`request.formData()` returns `File` for uploads, strings for text fields** — read file bytes via `file.arrayBuffer()`; do not `JSON.stringify` a `File`.
- **One usage event per message, not per recipient** — mock.ts:101 does exactly this today; leaving it makes the "26th send" and "N of 25" figures wrong.
- **Trusting the client editor** — D004 requires server-side sanitize; the route handler is reachable without the editor.
- **Blocked-extension matching by bare filename only** — compare the `.toLowerCase()` extension but beware nested/obfuscated names; enforce the FR-16 blocklist (`.exe/.bat/.cmd/.js/.msi/.scr`).
- **2 MB is the aggregate limit, not per-file** — sum `File.size` across all files; also enforce ≤10 files.
- **Ownership leak on download** — verify `attachment → message.user_id === sessionUser.id` via a DB join (or by message lookup), never by trusting the `storagePath` string.
- **Transitively importing jsdom into a client bundle** — keep `sanitize.ts` `server-only`; never import it from `compose/page.tsx` (client).
- **Quota 00:00 UTC reset** — use the existing `startOfUtcDay()`/`startOfNextUtcDay()`; don't use server-local time.

## Open Risks

- **Quota check-then-act race:** two near-simultaneous sends could both pass `used + n ≤ cap` before either records usage. Acceptable in mock/single-replica; if hardened later, wrap guard+record in a `$transaction` (or a per-user/day accounting row).
- **Tiptap 3.x + React 19 compatibility** — v3.35.x supports React 19; pin the whole Tiptap family to one version and install `@tiptap/pm` (peer dependency).
- **Attachment storage in mock delivery:** the Sent copy and each recipient copy share identical bytes; prefer writing the file once and sharing `storage_path` (content is immutable), while each `attachments` row still resolves to the message-owner at serve time.
- **Deferred `MAIL_FROM_DOMAIN`:** mock mode hardcodes the From domain to `mock.local`; confirm the From-building code has a single obvious swap point for the future mailtrap slice.
- **Autocomplete scope:** FR-11 mentions "address autocomplete", but full saved-contacts autocomplete (FR-18) is S06. S03 should ship the recipient fields with, at most, a bare-local-part→`@mock.local` resolution and defer contacts-driven suggestions.

## Skills Discovered

| Technology | Skill | Status |
|------------|-------|--------|
| Tiptap | `jezweb/claude-skills@tiptap` (478 installs) · `agents-inc/skills@web-editor-tiptap` | available (not installed) — suggest `npx skills add jezweb/claude-skills@tiptap` for the executor |
| Next.js App Router | `vercel-labs/agent-skills@vercel-react-best-practices` · `giuseppe-trisciuoglio/developer-kit@nextjs-app-router` | available (not installed) |
| XSS / sanitizer | `voidmatcha/frontend-niche-skills@frontend-security-baseline` · `h-mmer/pentest-agents@hunt-xss` | available (not installed) — reference only |

## Sources

- Inlined `SPEC.md` §2 (rich text editor / local-disk attachments / `MailTransport`), §3 FR-11/FR-12/FR-15/FR-16, §6 FR-22/FR-23/FR-24 + automated-tests list.
- Read: `prisma/schema.prisma`, `src/lib/mail/{transport,mock,ingest,index}.ts`, `src/lib/quota.ts`, `src/lib/session.ts`, `src/lib/env.ts`, `src/lib/csrf.ts`, `src/lib/prisma.ts`, `src/lib/settings.ts`, `src/app/api/dev/mock-inbound/route.ts`, `src/app/api/auth/signup/route.ts`, `test/db.ts`, `vitest.config.ts`, `playwright.config.ts`, `Dockerfile`, `docker-compose.yml`, `.env.example`.
- `memory_query` — MEM003 (Tiptap), MEM004 (isomorphic-dompurify + sandboxed render), MEM005/013 (MailTransport/mock deterministic address + per-recipient composite id), MEM012 (compound unique name), MEM015 (env fail-fast build), MEM010 (docker network_mode host).
- `resolve_library`/`get_library_docs`: Tiptap (`generateHTML`/`generateJSON` from `@tiptap/html` vs `@tiptap/core`), isomorphic-dompurify `sanitize()` server-side behavior, html-to-text.
- Next.js 16 in-repo docs (`node_modules/next/dist/docs/app/api-reference/file-conventions/route.md`) — `await request.formData()`, async `params`, `zod-form-data` suggestion.
- npm registry: Tiptap 3.35.2, isomorphic-dompurify 4.10.0, html-to-text 10.0.1, zod-form-data 3.0.4.
<!-- gsd:state-version=191:1 -->
