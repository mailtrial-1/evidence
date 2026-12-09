---
id: T05
parent: S03
milestone: M001
key_files:
  - src/app/api/compose/quota/route.ts
  - src/app/api/messages/send/route.ts
  - src/app/api/attachments/[attachmentId]/route.ts
key_decisions:
  - POST /api/messages/send multipart contract: attachments posted under field `attachments` (a `files` alias is also read); to/cc/bcc are single comma-separated string values; body is `html` (editor.getHTML()) with optional `text`.
  - Quota refusal maps to 429 carrying `{used, remaining, cap, resetAt}` directly from `QuotaExceededError.quota` — no second DB read in the handler.
  - Attachment download joins `message.userId` so a foreign or absent attachment is indistinguishable at 404 (no cross-user leak); bytes are copied into a plain `ArrayBuffer` to satisfy Next 16 `BodyInit` under TS 5.9.
duration:
verification_result: passed
completed_at:
blocker_discovered: false
---

# T05: Added the compile/send/attachment HTTP surface — GET /api/compose/quota, POST /api/messages/send, and GET /api/attachments/[attachmentId] — wired to the S03 send orchestrator with full error mapping (429/400/403/401/500) and owner-scoped binary attachment download.

**Added the compile/send/attachment HTTP surface — GET /api/compose/quota, POST /api/messages/send, and GET /api/attachments/[attachmentId] — wired to the S03 send orchestrator with full error mapping (429/400/403/401/500) and owner-scoped binary attachment download.**

## What Happened

Built the three thin route handlers that expose the S03 compose→send→download loop over HTTP, following the established getSessionUser + assertCsrfSafe pattern from S01/S02.

`GET /api/compose/quota` resolves `getSessionUser()` (401 when anonymous) and returns the `getSendQuota(user.id)` shape `{cap, used, remaining, resetAt}` verbatim — the exact payload the compose banner reads.

`POST /api/messages/send` does auth (401) → CSRF peer check (403 on `CsrfError`) → multipart `formData()` parse. Recipient fields `to`/`cc`/`bcc` are comma-separated single values; `subject`/`html`/`text` are coerced to trimmed strings; file rows are read from the `attachments` field (with a `files` alias) and converted to `SendAttachmentInput[]` (`Uint8Array` from `file.arrayBuffer()`). The parsed input is fed straight into `sendMessage()`, mapping `QuotaExceededError` → 429 `{error, used, remaining, cap, resetAt}` (from `error.quota`), `SendValidationError`/`AttachmentValidationError` → 400, and any other throw → 500 with a `console.error` trail. A `MAX_RECIPIENTS_PER_SEND=100` guard bounds a single send's fan-out.

`GET /api/attachments/[attachmentId]` does auth (401), joins the attachment to its owning message (`message.userId`), and returns 404 for an absent or cross-user attachment (no owner leak). It then calls `readAttachment(storagePath)` and serves the bytes with the stored `Content-Type`, a safe `Content-Disposition: attachment`, and `Cache-Control: private, no-store`. Bytes are copied into a plain `ArrayBuffer` so TS 5.9 + Next 16 accept the body as `BodyInit`; a disk read failure maps to 500 "Attachment unavailable".

Diagnostics: send failures log `[messages/send] send failed` and attachment read failures log `[attachments] failed to read <storagePath>`; both surface a client-safe 500 body. Quota state is inspectable via the `usage_events` table and the `GET /api/compose/quota` endpoint; sent messages/attachments are in the `messages`/`attachments` tables with real `storage_path` basenames under `ATTACHMENTS_PATH`.

## Verification

`npx tsc --noEmit` is clean (0 errors) across the three new route files and the whole project. The S03 lib contracts the routes depend on still pass end-to-end: `npx vitest run src/lib/send.test.ts src/lib/mail/mock.test.ts src/lib/quota.test.ts src/lib/attachments.test.ts` → 4 files / 24 tests passed. Route-level HTTP behavior (401/403/400/429/500 mapping and the full compose→send→delivery loop) is exercised in the T07 Playwright spec, as the task plan specifies.

## Verification Evidence

| # | Command | Exit Code | Verdict | Duration |
|---|---------|-----------|---------|----------|
| 1 | `npx tsc --noEmit` | 0 | pass | 3029ms |
| 2 | `npx vitest run src/lib/send.test.ts src/lib/mail/mock.test.ts src/lib/quota.test.ts src/lib/attachments.test.ts` | 0 | pass | 17984ms |

## Deviations

None.

## Known Issues

None.

## Files Created/Modified

- `src/app/api/compose/quota/route.ts`
- `src/app/api/messages/send/route.ts`
- `src/app/api/attachments/[attachmentId]/route.ts`
<!-- gsd:state-version=285:1 -->
