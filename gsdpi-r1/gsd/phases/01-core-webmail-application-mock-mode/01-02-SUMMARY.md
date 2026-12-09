---
id: S02
parent: M001
milestone: M001
provides:
  - Mailbox list + thread-view read APIs (GET /api/mailbox, GET /api/threads/:id, POST /api/threads/:id/read) with 50-per-page pagination and unread/star/attachment indicators
  - Sanitization pipeline sanitizeHtml() (isomorphic-dompurify) + sandboxed <iframe srcdoc> renderer + plain-text fallback
  - SSE GET /api/events streaming message.new/message.updated/quota.updated to the session user
  - Threading by Message-ID/In-Reply-To/References (refined findOrCreateThread)
requires:
  - slice: S01
    provides: authenticated session user (getSessionUser) + messages/threads schema + MockTransport local delivery + idempotent ingestMessage + POST /api/dev/mock-inbound
affects:
  []
key_files:
  - src/lib/sanitize.ts
  - src/lib/mail/ingest.ts
  - src/lib/mail/transport.ts
  - src/lib/events.ts
  - src/lib/mail/query.ts
  - src/lib/sse.ts
  - src/app/api/mailbox/route.ts
  - src/app/api/threads/[id]/route.ts
  - src/app/api/threads/[id]/read/route.ts
  - src/app/api/events/route.ts
  - src/components/mail/MessageHtml.tsx
  - src/app/mailbox/page.tsx
  - src/app/threads/[id]/page.tsx
  - src/app/page.tsx
  - e2e/mailbox.spec.ts
key_decisions:
  - Sanitization is a single choke point at the ingest seam (D004) via isomorphic-dompurify's sanitize() with a restrictive allowlist; the afterSanitizeAttributes hook rewrites remote img src → data-original-src so no fetch occurs until the client 'Show images' restores it (T01).
  - Reply threading joins by a userId-scoped message lookup on rfcMessageId IN {inReplyTo, ...references}, falling back to subject grouping when headers are absent/unmatched — findOrCreateThread stays backward-compatible (T02).
  - The event bus uses one shared mail-event channel with in-subscriber userId filtering (not per-user channels) to dodge Node's reserved error/newListener channel-name collisions (T03).
  - SSE stream construction lives in a next/headers-free src/lib/sse.ts helper so streaming is unit-testable via the ReadableStream reader; ': ping' heartbeat + teardown-on-enqueue-failure keep it resilient (T05).
  - 'Show images' restores neutralized image URLs via DOMParser (parse → setAttribute → re-serialize), never string substitution, so no attribute value can break out into markup (T06).
patterns_established:
  - Thin Node-runtime route handlers delegate to pure src/lib modules (session/query/sse), each tested directly without next/headers — the S01 test-the-lib pattern extended to read APIs + SSE.
  - The sandboxed <iframe sandbox="" srcdoc> is a second isolation layer on top of sanitization (defense in depth for HTML rendering).
observability_surfaces:
  - SSE GET /api/events stream (: ping heartbeat + message.new/message.updated frames)
  - Unread-thread count surfaced in document.title (Inbox (N) — MailTrial)
drill_down_paths:
  []
duration: ""
verification_result: passed
completed_at: 2026-12-08T08:06:14.460Z
blocker_discovered: false
---

# S02: Message reading: list, threading, safe HTML, live SSE

**S02 delivers the full mail read path: a signed-in user's inbox renders as a newest-first 50-per-page threaded list with unread/star/attachment indicators; a mock-inbound message appears within ~5 s via SSE with no refresh; replies thread by Message-ID/In-Reply-To/References (latest expanded); and HTML renders sanitized in a sandboxed iframe with a plain-text fallback and a "Show images" reveal.**

## What Happened

S02 assembled the complete read path as one vertical: sanitized HTML storage at the ingest seam, reply threading, an in-process event bus, user-scoped mailbox/thread read APIs, a live SSE stream, the client mailbox + thread-view UI with a sandboxed HTML renderer, and Playwright E2E evidence. Together they deliver the slice goal.

## What Happened

Seven tasks landed the read path:

- **T01 — Sanitization (isomorphic-dompurify):** `src/lib/sanitize.ts` exports `sanitizeHtml()` built on isomorphic-dompurify 4.10.0 (DOMPurify on jsdom 31.0.1) with a restrictive ALLOWED_TAGS/ALLOWED_ATTR allowlist; DOMPurify's defaults strip `on*` handlers and `javascript:` URLs; a module-level `afterSanitizeAttributes` hook rewrites remote `img[src^=http(s)://]` into `data-original-src` (no live `src`) so no network fetch fires until "Show images". Wired into the `ingestMessage()` choke point (D004), so received and (later, S03) sent mail get the identical guarantee.
- **T02 — Threading refinement:** `normalizeSubject` strips a single leading case-insensitive `Re:`/`Fwd:` prefix; `findOrCreateThread` joins a reply to its parent's thread when `inReplyTo`/`references` match an existing (userId-scoped) message's `rfcMessageId`, falling back to subject grouping for absent/unmatched headers.
- **T03 — Event bus:** `src/lib/events.ts` — a Node `EventEmitter` singleton with typed `MailEvent` + `emitMailEvent()`/`subscribeToUser()`; `ingestMessage` emits `message.new` (userId/threadId/messageId/folder=inbox) only on the truly-new create path, never on an idempotent skip or MockTransport's Sent copy.
- **T04 — Read APIs:** `src/lib/mail/query.ts` (`listThreads`, `getThreadWithMessages`, `markThreadRead`) + thin Node-runtime routes `GET /api/mailbox`, `GET /api/threads/:id`, `POST /api/threads/:id/read` — every query scoped to `getSessionUser()`, the mutation CSRF-checked, mark-read emits `message.updated`.
- **T05 — SSE:** pure `src/lib/sse.ts` `createEventStream()` (ReadableStream serializing bus events to `event:`/`data:` SSE frames + `: ping` heartbeat, clean teardown on disconnect) + thin `GET /api/events` route with `text/event-stream`, `no-store`, `keep-alive`, `X-Accel-Buffering: no`.
- **T06 — Client UI:** `MessageHtml` (sandboxed `<iframe sandbox="" srcdoc>` renderer as a second isolation layer, plain-text toggle/fallback, DOM-based "Show images" restore), `src/app/mailbox/page.tsx` (EventSource + live re-fetch + unread `document.title`), `src/app/threads/[id]/page.tsx` (latest expanded, mark-read-on-open), home "Open inbox" link.
- **T07 — E2E evidence:** `e2e/mailbox.spec.ts` proves SSE live update (no reload), In-Reply-To/References threading, and XSS neutralization in the sandboxed iframe.

## Requirements

Delivers the read-path acceptance: R004/R005 (threaded list + threading by Message-ID/In-Reply-To/References), R006/R029 (sanitized HTML, XSS neutralized, every query user-isolated), R013/FR-19 (live SSE updates to the session user), and the acceptance-item-9 malicious-HTML neutralization proof.

## Operational Readiness

- **Health signal:** `GET /api/mailbox` and `GET /api/threads/:id` return HTTP 200 for an authenticated user; `GET /api/events` opens a `text/event-stream` response and emits a `: ping` heartbeat every 15 s (liveness), with `message.new`/`message.updated` frames flowing on mock-inbound delivery and mark-read. The mailbox page reflects live state via the `Inbox (N) — MailTrial` document title. Automated proof: `npm test` (84 unit/DB tests) and `npm run test:e2e` (8 Playwright tests incl. SSE-live-update, threading, XSS) are green.
- **Failure signal:** the SSE stream stops emitting heartbeats within ~30 s (client `EventSource` times out and reconnects); a mock-inbound message fails to appear in the open inbox within ~5 s; sanitized output regresses to contain `<script`/`on*`/`javascript:` (the XSS E2E fails); the read endpoints return 401/403/404 unexpectedly (session/CSRF/ownership break); or `npm run test:e2e` fails on `e2e/mailbox.spec.ts`.
- **Recovery procedure:** `curl -N http://localhost:3000/api/events` with a session cookie to observe `: ping`/event frames; inspect dev/prod server logs for the `/api/events` and `/api/mailbox` routes; re-run `npx tsc --noEmit && npm test && npm run build && npm run test:e2e`; restart the server (`npm run dev`, or `docker compose down && docker compose up -d --build`); confirm `MAIL_TRANSPORT=mock` and `MOCK_INBOUND_DOMAIN=mock.local`.
- **Monitoring gaps:** no server-side metrics on the SSE route (connection count, event throughput, dropped connections) and no structured logging of connection open/close; the in-process event bus is single-replica, so a horizontally-scaled deployment would need a shared pub/sub (e.g. Redis) for cross-node SSE — the heartbeat is currently the only live liveness signal.

## Deviations / Known Limitations

- No source deviations from the task plans; all seven tasks completed as planned.
- The in-process `EventEmitter` bus is per-replica (single-process) — cross-process/cross-node SSE and quota events are out of scope for S02 (consistent with the mock-mode single-node deployment).
- "Show images" restores remote images client-side only after explicit user consent; before that, no remote image fetch occurs (privacy/tracking control).

## Follow-ups

- S03 reuses `sanitizeHtml` for compose-save and consumes the read path for the Sent folder.
- S04 extends `listThreads` with folder/label filters + FTS5 search over the S02 read APIs.
- S05 relies on the refined In-Reply-To/References threading and the `/api/threads/:id` surface for reply/forward.

## Verification

Slice-level verification passed from the current checkout (all commands run via gsd_exec from /home/ubuntu/mailtrial-gsdpi-r1):

| # | Command | Exit | Verdict | Evidence |
|---|---------|------|---------|----------|
| 1 | `npx tsc --noEmit` | 0 | pass | strict typecheck clean (src + e2e) |
| 2 | `npm test` (Vitest) | 0 | pass | 12 files / 84 tests pass — sanitize, threading, events, query, sse plus S01 suites |
| 3 | `npm run build` | 0 | pass | Next 16 production build green; /mailbox, /threads/[id], /api/mailbox, /api/threads/[id], /api/threads/[id]/read, /api/events all compiled |
| 4 | `npm run test:e2e` | 0 | pass | 8 Playwright tests pass (5 auth + 3 mailbox: SSE live update, threading, XSS neutralization) |

SSE live-update and XSS-neutralization are additionally proven at the browser level by `e2e/mailbox.spec.ts`, matching the slice Proof Level (system: Vitest unit + DB integration, production build, Playwright E2E).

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
<!-- gsd:state-version=142:1 -->
