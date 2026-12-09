# M001: Core Webmail Application (mock mode)

**Vision:** A multi-user webmail application (Next.js App Router + React + SQLite/Prisma + TypeScript strict, Docker + compose, Vitest + Playwright) that boots one-step in mock mode. Users sign up (first = admin), exchange rich-text multipart email with attachments through the MockTransport path (zero Mailtrap quota), read it threaded, sanitized and searchable with live SSE updates, reply/forward, manage contacts, and an admin controls per-user send caps — satisfying acceptance items 1–10 with automated test evidence.

## Success Criteria

- `cp .env.example .env && docker compose up` starts the app on http://localhost:3000 in mock mode with migrations applied and no other manual steps (item 1).
- The first user signs up, becomes admin, and receives a deterministic mock inbound address; a second user can also sign up (items 2–3).
- User A composes a rich-text email with an attachment and sends it to B; it lands once in B's inbox via mock delivery (item 3).
- B replies and A sees a single thread with both messages in order; A forwards the thread with its attachment attached (items 4–5).
- Star, label, search (body text and attachment filename), trash and restore all work in the UI (item 6).
- Autocomplete suggests B's address after first contact (item 7).
- The 26th send of the day is refused with a clear used/remaining + reset message; admin raises the cap and the send succeeds (item 8).
- Malicious inbound HTML (script tag, onerror, javascript: URL) is neutralized and rendered inert in a sandboxed iframe (item 9).
- All core flows remain usable at 390 px (item 10).
- `npm test` and `npm run test:e2e` pass from a clean checkout (R032).

## Slices

- [x] **S01: Accounts, Session & MailTransport foundation (mock run loop)** `risk:high` `depends:[]`
  > After this: `cp .env.example .env && docker compose up` boots the app on http://localhost:3000 in mock mode with migrations applied; the first user signs up, becomes admin, gets a deterministic mock inbound address, and can log in/out with a 7-day-idle HTTP-only session.

- [x] **S02: Message reading: list, threading, safe HTML, live SSE** `risk:high` `depends:[S01]`
  > After this: A user opening their inbox sees the newest-first 50-per-page list with unread/star/attachment indicators; a mock-inbound message appears within 5 s via SSE without refresh; threads group by Message-ID/In-Reply-To/References with the latest expanded; HTML renders sanitized in a sandboxed iframe with a plain-text fallback.

- [x] **S03: Compose & send: rich text, attachments, quota guard** `risk:high` `depends:[S01]`
  > After this: A user composes a rich-text multipart email with attachments (≤10 files / 2 MB total, executable types blocked), sees 'N of 25 sends left', and sends it; it lands once in the recipient local user's inbox via MockTransport and appears in Sent with delivery status; the 26th send is refused with used/remaining + reset.

- [x] **S04: Mailbox organization & search (FTS5)** `risk:medium` `depends:[S02]`
  > After this: Star, label, move-to-Trash, restore, Empty Trash and bulk actions all work in the UI; search across subject/from/to/body/attachment filename with filters returns results; a 5,000-message list loads <1 s and search returns <500 ms.

- [ ] **S05: Reply-Reply-all-Forward & drafts autosave** `risk:medium` `depends:[S02,S03]`
  > After this: Replying routes to the original's Reply-To (else From), quotes the original, and sets In-Reply-To/References so it threads; forward carries the original attachments; Re:/Fwd: prefixed exactly once; drafts auto-save every 10 s and appear in Drafts.

- [ ] **S06: Contacts, admin, responsive & accessibility, full test suite** `risk:medium` `depends:[S02,S03,S04,S05]`
  > After this: Autocomplete suggests a previously-contacted address (saved contacts first); the admin lists users, disables/enables, overrides a send cap, and sees account-wide usage figures; all flows work at 360/768/1280 px (phone list/thread separate, compose full-screen); `npm test` and `npm run test:e2e` pass from a clean checkout.

## Boundary Map

### S01 → S02
Produces:
- Session middleware attaching the authenticated user to every request (HTTP-only `sid` cookie, Secure, SameSite=Lax, 7-day idle expiry, DB-backed for immediate revocation).
- Prisma schema + migrations: `users`, `sessions`, `threads`, `messages`, `attachments`, `labels`, `message_labels`, `contacts`, `usage_events`, `sync_state`, `app_settings`.
- `MailTransport` interface (`send`/`createInbox`/`listMessages`/`getMessage`/`getAttachment`) + `MockTransport` under `MAIL_TRANSPORT=mock` (default).
- Idempotent `ingestMessage()` (unique `mailtrap_message_id` per user) + `POST /api/dev/mock-inbound` (mock only).
- `app_settings.signup_enabled` flag toggling public sign-up (FR-4).
Consumes: nothing (first slice).

### S01 → S03
Produces:
- `usage_events` ledger + `DEFAULT_DAILY_SEND_CAP` (default 25) and nullable per-user `daily_send_cap` override read.
- `MailTransport.send()` returning a stored message id (mock = deterministic id).
Consumes: authenticated session user; messages/threads schema (both from S01).

### S02 → S04
Produces:
- Mailbox list + thread-view APIs (`GET /api/mailbox`, `GET /api/threads/:id`) with 50-per-page pagination and unread/star/attachment indicators.
- Sanitization pipeline (`isomorphic-dompurify`) + sandboxed `<iframe srcdoc>` renderer + plain-text fallback.
- SSE `GET /api/events` (message.new, message.updated, quota.updated).
Consumes: session user; messages/threads + mock-inbound ingest from S01.

### S02/S03 → S05
Produces:
- Message object model incl. `from`/`to`/`cc`/`bcc`/`reply_to`, `rfc_message_id`, `in_reply_to`, `references`; Sent-folder storage with delivery status (queued/sent/failed).
Consumes: thread view (S02) + compose/send engine (S03).
<!-- gsd:state-version=285:1 -->
