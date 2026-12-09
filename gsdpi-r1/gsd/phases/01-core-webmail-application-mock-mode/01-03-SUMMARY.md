---
id: S03
parent: M001
milestone: M001
provides:
  - (none)
requires:
  - slice: S01
    provides: authenticated session user, messages/threads/attachments schema, usage_events ledger, MailTransport.send()
affects:
  []
key_files:
  - src/lib/send.ts
  - src/lib/quota.ts
  - src/lib/attachments.ts
  - src/lib/sanitize.ts
  - src/app/compose/page.tsx
  - src/app/api/messages/send/route.ts
  - src/app/api/compose/quota/route.ts
  - src/app/api/attachments/[attachmentId]/route.ts
  - e2e/send.spec.ts
key_decisions: []
patterns_established:
  - (none)
observability_surfaces:
  - none
drill_down_paths:
  []
duration: ""
verification_result: passed
completed_at: 2026-12-08T15:51:29.657Z
blocker_discovered: false
---

# S03: Compose & send: rich text, attachments, quota guard

**A user composes a rich-text multipart email with attachments under a daily send quota, sends it once into the recipient's local inbox via MockTransport, and sees a Sent copy with delivery status; the 26th send is refused with used/remaining/reset.**

## What Happened

## What Was Delivered

S03 shipped the full compose → guarded-send → attachment-download loop as seven tasks, each green.

- **T01 — html-to-text for outbound**: pinned `html-to-text@^9` (ESM) behind a server-only `htmlToText()` in the shared `src/lib/sanitize.ts` normalize choke point (D004), so inbound (S02) and outbound (S03) derive identical plain text. Unit-covered (11/11 sanitize tests).
- **T02 — quota guard**: `src/lib/quota.ts` now exposes `SendQuota`, `QuotaExceededError` (carries the full quota), `getSendQuota`, and `assertSendWithinCap` — the refuse-before-transport choke point. DB-integration tests cover refusal, boundary success, per-user `daily_send_cap` override, reset-at-next-UTC-midnight, day-boundary exclusion, and over-cap flooring.
- **T03 — attachment store**: `validateAttachments` (≤10 files, ≤2 MB total, executable extensions blocked) plus path-traversal-safe `storeAttachment`/`readAttachment` with `ATTACHMENTS_PATH` wired through `env`, `.env.example`, and `docker-compose.yml` (maps to the `sqlite-data:/data` volume). 11 unit tests.
- **T04 — send orchestrator**: `src/lib/send.ts` `sendMessage()` runs validate → `assertSendWithinCap` → store → resolve-sender (`from = localPart@MOCK_INBOUND_DOMAIN`, `replyTo = inbound address`) → sanitize/derive text → `mailTransport.send()`, then recomputes quota and emits `quota.updated`. `MockTransport` now records one `send` event per To/Cc/Bcc recipient and stores real `storagePath` on every attachment row.
- **T05 — HTTP surface**: `GET /api/compose/quota`, `POST /api/messages/send` (multipart, CSRF-checked, maps QuotaExceededError→429 with used/remaining/cap/resetAt, validation→400, auth→401, CSRF→403, other→500) and `GET /api/attachments/[attachmentId]` (owner-scoped, 404 for foreign/absent, safe `Content-Disposition`, `no-store`).
- **T06 — Tiptap compose UI**: `src/app/compose/page.tsx` with rich-text editor (`Message body` aria-label), toolbar, To/Cc/Bcc/Subject, multiple-file picker with per-file remove, and live `N of N sends left` banner that also refreshes on SSE `quota.updated`.
- **T07 — Playwright e2e**: `e2e/send.spec.ts` proves the full compose → send (25→24 banner) → recipient inbox + attachment → Sent-copy loop alongside the existing auth and mailbox specs.

## Slice Verification

Run in the verification lane via `gsd_exec`:

| # | Command | Exit | Verdict |
|---|---------|------|---------|
| 1 | `npm test` (vitest) | 0 | 15 files / 109 tests passed |
| 2 | `npx tsc --noEmit` | 0 | clean |
| 3 | `npm run test:e2e` (Playwright) | 0 | 11 passed (auth 5, mailbox 3, send 3) |

The send spec asserts the quota banner 25→24, success state, Bob's inbox thread + attachment filename + plain-text body toggle, and Alice's Sent folder — matching the slice goal "lands once in the recipient local user's inbox … and appears in Sent with delivery status".

## Operational Readiness

- **Health signal**: `GET /api/compose/quota` returns `{cap, used, remaining, resetAt}`; a healthy compose tab renders `N of 25 sends left`. Outbound delivery is observable in `usage_events` (`kind='send'`, one row per recipient) and `messages` (`folder='sent'` + recipient inbox copies under `mock.transport` delivery status).
- **Failure signal**: send failures log `[messages/send] send failed` (→ 500), quota exhaustion surfaces as HTTP 429 with `{used, remaining, cap, resetAt}`, validation failures log and map to 400, attachment read failures log `[attachments] failed to read <storagePath>` (→ 500 "Attachment unavailable").
- **Recovery**: on 429 the compose UI renders the used/remaining/reset refusal block without a second DB read (value comes from `QuotaExceededError.quota`); the admin overrides `daily_send_cap` via the S06 admin surface, and the ledger resets automatically at 00:00 UTC (`resetAt = startOfNextUtcDay`).
- **Gaps**: blocked-executable and over-cap floors are unit-tested but the 26th-send refusal is not yet an e2e assertion (S06 covers admin raise-cap); per-user override is DB-integration-tested, not browser-tested. Runtime dashboards/metrics export are out of scope for this slice.

## Key Decisions

- Multipart contract: attachments under `attachments` (alias `files`); to/cc/bcc as comma-separated strings; body is `html` (Tiptap `getHTML()`) with optional `text`.
- Quota refusal maps to 429 with quota carried directly on `QuotaExceededError` (no second DB read).
- `remaining = max(0, cap - used)`, `resetAt = startOfNextUtcDay()` (UTC day boundary).
- Attachment download joins `message.userId` so a foreign/absent attachment is a single 404 (no cross-user leak).

## Verification

npm test → 109/109 passed (15 files); npx tsc --noEmit → clean; npm run test:e2e → 11/11 passed (auth 5, mailbox 3, send 3, including e2e/send.spec.ts asserting the 25→24 quota banner, recipient inbox + attachment, and Sent-folder copy). All commands run via gsd_exec in the verification lane.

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
<!-- gsd:state-version=191:1 -->
