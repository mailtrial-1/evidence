# S02 Research — Message reading: list, threading, safe HTML, live SSE

## Summary

S02 builds the read path on top of S01's foundation. S01 already delivers the full Prisma schema (including `messages.rfcMessageId`/`inReplyTo`/`references`/`htmlSanitized`/`text`/`snippet`/`isRead`/`isStarred`, `threads.subjectNormalized`/`lastMessageAt`/`mailtrapThreadId`, `attachments`), idempotent `ingestMessage()`, `MockTransport`, session auth (`getSessionUser()`), CSRF (`assertCsrfSafe()`), and Tailwind v4. **Three S01 pieces are deliberately stubbed and must be completed in S02**: (1) `ingestMessage()` stores `htmlSanitized: payload.html` *raw* — no sanitization exists yet; (2) `findOrCreateThread()` groups by subject only — no `Message-ID`/`In-Reply-To`/`References` threading; (3) `normalizeSubject()` does no `Re:`/`Fwd:` stripping. There is **no mailbox/thread API, no SSE, and no mailbox UI** yet. `isomorphic-dompurify` is **not installed** (neither is `jsdom`).

The slice is a clean vertical: add a sanitization pipeline + threading refinement at the ingest seam, expose two read APIs + one SSE route, and build the mailbox/thread client UI with a sandboxed-iframe renderer.

## Recommendation

1. **Sanitize at ingest** (D004): add `isomorphic-dompurify` (+ its `jsdom` peer) and a `src/lib/sanitize.ts` module; call it inside `ingestMessage()` so `htmlSanitized` is always clean. This is the single choke point for inbound mail; compose-save (S03) reuses the same module.
2. **Refine threading in place**: extend `normalizeSubject()` to strip `Re:`/`Fwd:` prefixes, and extend `findOrCreateThread()` to join a message to an existing thread when its `inReplyTo`/`references` match a stored `rfcMessageId` (fall back to subject grouping). Keep it in `src/lib/mail/` so `MockTransport.send()` and `ingestMessage()` both benefit.
3. **In-process event bus** (spec §5): a `src/lib/events.ts` singleton `EventEmitter`; `ingestMessage()` and `mock-inbound` emit `message.new` after a successful store. SSE route subscribes and filters by `userId`.
4. **Two read APIs + one SSE route**, all Node runtime, all scoped by `getSessionUser()`: `GET /api/mailbox` (50/page, newest-first, unread/star/attachment indicators), `GET /api/threads/:id` (grouped messages, latest expanded), `GET /api/events` (SSE `message.new`/`message.updated`/`quota.updated`).
5. **Client UI**: a mailbox list page and a thread-view page; render sanitized HTML in a `<iframe sandbox="" srcdoc>` with remote images blocked until "Show images", plus an always-available plain-text fallback; unread count in the tab title via `document.title`.

## Implementation Landscape

### Key Files (existing → new)

**Existing (S01, read-only context):**
- `prisma/schema.prisma` — full model; `messages` already has `rfcMessageId`, `inReplyTo`, `references` (JSON string), `htmlSanitized`, `text`, `snippet`, `isRead`, `isStarred`, `folder`, `receivedAt`; `threads` has `subjectNormalized`, `lastMessageAt`, `mailtrapThreadId`; `attachments` has `contentId`. Indexes: `messages @@index([userId, folder, receivedAt])`, `@@index([threadId])`, `threads @@index([userId, lastMessageAt])`.
- `src/lib/mail/ingest.ts` — `ingestMessage()` (idempotent on `userId_mailtrapMessageId`), `findOrCreateThread()` (subject-only), stores `htmlSanitized: payload.html` **raw**.
- `src/lib/mail/transport.ts` — `normalizeSubject()` (no Re:/Fwd: strip), `buildSnippet()` (crude `stripHtml`), `formatAddress`/`extractEmail`.
- `src/lib/mail/mock.ts` — `MockTransport.send()` writes Sent copy + local delivery via `ingestMessage()`.
- `src/lib/mail/index.ts` — `getMailTransport()` / `mailTransport` singleton.
- `src/lib/session.ts` — `getSessionUser(): Promise<SessionUser|null>` (server-only, reads `next/headers` cookies).
- `src/lib/csrf.ts` — `assertCsrfSafe(request)` for mutating routes.
- `src/lib/prisma.ts`, `src/lib/env.ts`, `src/lib/quota.ts`, `src/lib/settings.ts`.
- `src/app/api/dev/mock-inbound/route.ts` — POST simulator; the natural place to also emit `message.new`.
- `src/app/page.tsx`, `src/app/layout.tsx` — current home (auth state only); mailbox UI will replace/extend this.
- `next.config.ts` — Node runtime default; **never** `runtime="edge"` (Prisma/SQLite).
- `test/db.ts`, `vitest.config.ts`, `playwright.config.ts` — isolated temp SQLite per run, mock mode forced.

**New (S02):**
- `src/lib/sanitize.ts` — `sanitizeHtml(html): string` wrapping `isomorphic-dompurify`; config to strip scripts/event handlers/`javascript:` URLs and neutralize remote images.
- `src/lib/events.ts` — in-process `EventEmitter` singleton + typed event payloads + `subscribe(userId, cb)` helper.
- `src/app/api/mailbox/route.ts` — `GET` list (pagination + indicators).
- `src/app/api/threads/[id]/route.ts` — `GET` thread view.
- `src/app/api/events/route.ts` — `GET` SSE stream.
- `src/app/mailbox/page.tsx` (or `src/app/(app)/mailbox/...`) — list UI.
- `src/app/threads/[id]/page.tsx` — thread view UI.
- `src/components/mail/MessageHtml.tsx` — sandboxed `<iframe srcdoc>` renderer + plain-text fallback + "Show images".
- `src/lib/sanitize.test.ts`, `src/lib/mail/threading.test.ts`, `src/lib/events.test.ts` — unit tests.
- `e2e/mailbox.spec.ts` — E2E (list, thread, SSE live update, XSS neutralization).

### Build Order

1. **Sanitization** — add `isomorphic-dompurify` + `jsdom`; write `src/lib/sanitize.ts`; wire into `ingestMessage()`; unit test (script/onerror/javascript: neutralized). *First proof: sanitizer unit test passes; ingest stores clean HTML.*
2. **Threading** — `Re:`/`Fwd:` strip in `normalizeSubject()`; `findOrCreateThread()` joins by `inReplyTo`/`references` → existing `rfcMessageId`; unit test. *Proof: two messages with matching `In-Reply-To` land in one thread.*
3. **Event bus** — `src/lib/events.ts`; emit `message.new` from `ingestMessage()` (and `mock-inbound`); unit test. *Proof: subscriber receives event on ingest.*
4. **Read APIs** — `GET /api/mailbox` + `GET /api/threads/:id`, scoped by `getSessionUser()`, 50/page newest-first, indicators. *Proof: integration test returns scoped, paginated list.*
5. **SSE route** — `GET /api/events` streaming `text/event-stream`, auth + per-user filter, heartbeat. *Proof: integration test receives `message.new` after a mock-inbound POST.*
6. **Client UI** — mailbox list + thread view + `MessageHtml` iframe renderer + plain-text fallback + "Show images" + tab-title unread count. *Proof: E2E renders list, opens thread, shows sanitized HTML.*
7. **E2E** — `e2e/mailbox.spec.ts`: signup → mock-inbound → message appears via SSE without refresh; malicious HTML neutralized; thread groups reply.

### Verification Approach

- **Unit (Vitest, node env, isolated temp DB):** sanitizer (XSS vectors), threading (Re:/Fwd:, In-Reply-To/References join), event bus emit/subscribe.
- **Integration (Vitest):** `GET /api/mailbox` pagination + user isolation (user A cannot see user B's mail — R029); `GET /api/threads/:id` grouping; SSE receives `message.new` after `POST /api/dev/mock-inbound`.
- **E2E (Playwright, mock mode):** full happy path — signup, inject inbound via `mock-inbound`, assert it appears in the open inbox within 5 s via SSE (no refresh), open thread, assert sanitized render + plain-text fallback, assert `<script>`/`onerror`/`javascript:` neutralized (acceptance item 9).

## Don't Hand-Roll

- **HTML sanitization** — use `isomorphic-dompurify` (DOMPurify + jsdom), not a regex/`stripHtml` approach. The existing `buildSnippet`'s `stripHtml` is fine for snippets only, never for the rendered body.
- **SSE transport** — use the Web Streams `ReadableStream` + `Response` pattern (Next App Router route handler), not a hand-rolled socket. Client uses native `EventSource` (auto-reconnects, satisfying R013's reconnect requirement for free).
- **Threading** — reuse the existing `rfcMessageId`/`inReplyTo`/`references` columns already in the schema; do not add new tables.

## Constraints

- **Node runtime only** — `next.config.ts` forbids `runtime="edge"`; Prisma/SQLite and `isomorphic-dompurify` (jsdom) all require Node. SSE route must be Node runtime.
- **Single-replica in-process event bus** — spec §5 mandates an in-process emitter; acceptable for mock-mode single replica (same caveat as the in-memory rate limiter). No Redis.
- **`isomorphic-dompurify` engines** — v4.x requires Node `^22.22.2 || ^24.15.0 || >=26`. Local Node is `v22.23.5` (satisfies); Docker `node:22-slim` floating tag is currently ≥22.22.2. Verify at install; if the image lags, pin `node:22.23` in the Dockerfile.
- **SQLite single-writer** — SSE + ingest + list all share one Prisma client; keep SSE handlers non-blocking (emit, don't await heavy work in the stream).
- **R029 user isolation** — every mailbox/thread/SSE query must filter by `userId` from `getSessionUser()`; never trust a client-supplied user id.
- **CSRF** — any mutating route (e.g. a minimal mark-read) must call `assertCsrfSafe()`.

## Common Pitfalls

- **Forgetting to sanitize at ingest** — S01 stores raw HTML; if S02 only sanitizes at render time, the DB holds unsanitized HTML and any later consumer (search, export) leaks it. Sanitize at the ingest seam (D004).
- **`userId_mailtrapMessageId` compound key** — reuse the exact underscore-joined name (MEM012); never pass `null` `mailtrapMessageId`.
- **SSE buffering** — set `Cache-Control: no-store` and `Connection: keep-alive`; some proxies buffer `text/event-stream`. Also send a periodic heartbeat/comment to keep the connection alive and detect dead clients.
- **`<iframe srcdoc>` sandbox** — use `sandbox=""` (no `allow-same-origin`) so rendered mail cannot reach the app origin; block remote images by stripping/neutralizing `img[src]` during sanitize (or a CSP meta in srcdoc) until "Show images" re-renders with images enabled.
- **`Re:`/`Fwd:` stripping** — strip only a *leading* prefix (case-insensitive, optional whitespace), and only once, to avoid mangling subjects that legitimately contain "Re:".
- **Threading fallback** — `references`/`inReplyTo` may be absent (mock-inbound callers often omit them); always fall back to subject grouping so messages still thread.

## Open Risks

- **"Mark read" boundary** — R013 requires an unread count in the tab title and "latest expanded" in thread view, which implies marking a message read on open. Full read/unread/star/bulk actions are FR-9 (owned by S04). S02 should include a *minimal* mark-read-on-open (a small mutating endpoint or server action) so indicators are meaningful, but defer the full FR-9 surface to S04. Planner should confirm this seam.
- **Remote-image blocking mechanism** — decide between sanitize-time `img[src]` stripping vs. a CSP meta in the `srcdoc`. Stripping is simpler and testable; CSP is more faithful to "blocked until Show images" (keeps the URL). Recommend sanitize-time neutralization + a "Show images" re-render that re-inserts allowed `src`.
- **`isomorphic-dompurify` Node engine floor** — confirm the Docker `node:22-slim` resolves ≥22.22.2 at build time.

## Sources

- `isomorphic-dompurify` docs (Context7 `/kkomelin/isomorphic-dompurify`): `sanitize(dirty, config?)` named export; server-side uses jsdom; `clearWindow()` releases jsdom memory in long-running processes.
- Next.js App Router streaming docs (Context7 `/vercel/next.js`): SSE via `new Response(new ReadableStream(...), { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' } })`.
- `SPEC.md` §3 (FR-6/7/8/19), §5 (data model), §6 (acceptance items 3, 4, 9, 10).
<!-- gsd:state-version=142:1 -->
