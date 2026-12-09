---
id: T06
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

# T06: Shipped the mailbox list page, thread-view page, and a sandboxed-iframe MessageHtml renderer (plain-text toggle + DOM-based "Show images"), plus an "Open inbox" link on the home page.

**Shipped the mailbox list page, thread-view page, and a sandboxed-iframe MessageHtml renderer (plain-text toggle + DOM-based "Show images"), plus an "Open inbox" link on the home page.**

## What Happened

T06 built the client read-path UI over the T04/T05 read APIs and the T01 sanitized-html guarantee.

MessageHtml (src/components/mail/MessageHtml.tsx): a "use client" component rendering htmlSanitized inside <iframe sandbox="" srcDoc="…"> — the empty sandbox blocks scripts/forms/top-navigation/same-origin so even if sanitization regressed, the iframe is a second layer of isolation. A "Plain text" toggle (and an automatic fallback when html is absent) renders the text part React-escaped in a <pre>. Remote images remain neutralized (data-original-src with no src) until "Show images", which restores src via DOMParser (parse → setAttribute → re-serialize), never string substitution, so no attribute value can break into markup. "Show images" only renders when neutralized images are actually present.

Mailbox (src/app/mailbox/page.tsx): on mount it resolves /api/auth/me (redirects to /login if anonymous), fetches GET /api/mailbox (newest-first, 50-per-page), and renders each thread with sender/subject/snippet/date plus unread/star/attachment indicators as links to /threads/:id. It opens a native EventSource('/api/events') and re-fetches on every message.new/message.updated/quota.updated frame, and sets document.title to `Inbox (N) — MailTrial` from the unread-thread count. EventSource auto-reconnects on drop; the component closes it on unmount.

Thread view (src/app/threads/[id]/page.tsx): reads the id via useParams() with `export const dynamic = "force-dynamic"`; fetches GET /api/threads/:id (messages oldest→newest), renders the latest message expanded and earlier collapsed (accordion), bodies via MessageHtml, and fires POST /api/threads/:id/read on mount (fire-and-forget; the same-origin CSRF peer check passes with no body) so opening marks the thread read and emits message.updated to other tabs. Handles 401 (→ /login), 404 ("Thread not found"), and network errors.

Home (src/app/page.tsx): added an "Open inbox" link to /mailbox in the signed-in branch.

Verification: `npx tsc --noEmit` (exit 0) and `npm run build` (exit 0). The build output confirms both new pages compile — /mailbox (static client shell) and /threads/[id] (ƒ Dynamic). No lib/API changes were made, so the T04/T05 DB/SSE unit suites are unaffected.

## Verification

Ran `npx tsc --noEmit` — TypeScript passed with no errors across the four touched files. Then `npm run build` (Next 16 production build) exited 0 and the route summary listed /mailbox and /threads/[id] as compiled routes (the latter ƒ Dynamic, confirming the force-dynamic export). Visual/browser behavior (SSE live update, XSS neutralization in the iframe, threading render) is intentionally deferred to T07's Playwright E2E per the task plan.

## Verification Evidence

| # | Command | Exit Code | Verdict | Duration |
|---|---------|-----------|---------|----------|
| 1 | `npx tsc --noEmit` | 0 | passed | 3343ms |
| 2 | `npm run build` | 0 | passed | 10582ms |

## Deviations

None.

## Known Issues

None.

## Files Created/Modified

None.
<!-- gsd:state-version=285:1 -->
