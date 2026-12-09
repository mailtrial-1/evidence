---
id: T04
parent: S05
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

# T04: Added DB-only draft persistence (saveDraft/listDrafts/getDraft/deleteDraft) with CSRF-checked /api/drafts and /api/drafts/:id routes, plus 6 serialized integration tests.

**Added DB-only draft persistence (saveDraft/listDrafts/getDraft/deleteDraft) with CSRF-checked /api/drafts and /api/drafts/:id routes, plus 6 serialized integration tests.**

## What Happened

Implemented the drafts library and its HTTP surface for R010/FR-14 (draft persistence + Drafts listing, S05).

`src/lib/drafts.ts` is DB-only and userId-scoped, mirroring `src/lib/mail/query.ts`. It imports `prisma`, `sanitizeHtml`+`htmlToText` from `@/lib/sanitize`, and `buildSnippet` from `@/lib/mail/transport`:
- `saveDraft(userId, input)` upserts. CREATE writes `direction:"out"`, `folder:"drafts"`, `status:"draft"`, `threadId:null` (drafts are NOT threaded — the reply/forward threading headers are carried on the row as JSON and re-applied at send time), `isRead:true`; serializes `to/cc/bcc` (comma-split, empties dropped) and `references` to JSON arrays (`null` when empty); sanitizes `html` via `sanitizeHtml`; derives `text` via `htmlToText` when absent; `snippet = buildSnippet(text, htmlSanitized)`; and never mints a `mailtrapMessageId` (drafts are unsent; the `@@unique([userId, mailtrapMessageId])` tolerates NULL). UPDATE (`draftId` present) is `updateMany({ where: { id, userId, folder:"drafts" }, data })`; returns the supplied id when the update matched, else falls back to create (so a foreign/absent id never leaks).
- `listDrafts(userId)` selects message-level rows (no thread join) ordered `createdAt desc`, returning `id/subject/to(string[])/snippet/createdAt`. Documented the `createdAt` deviation (no `updated_at` column; no migration).
- `getDraft(userId, id)` returns an owner-scoped `findFirst` with JSON columns parsed (`htmlSanitized` returned as `html`).
- `deleteDraft(userId, id)` returns `deleteMany().count` (0 for foreign/absent).

Routes (both `force-dynamic`, auth-first 401, CSRF 403 on the mutating methods, malformed JSON 400):
- `src/app/api/drafts/route.ts` — `GET` → `{ drafts }`, `POST` → `saveDraft` → `{ draftId }`.
- `src/app/api/drafts/[id]/route.ts` — `GET` → `{ draft }` or 404, `PUT` → `{ draftId }` (body like POST minus `draftId`, id passed as `draftId`), `DELETE` → `{ ok:true }`; uses Next 16 async `params: Promise<{ id }>`.

`src/lib/drafts.test.ts` uses `resetTestDb` and is serialized like `send.test.ts`, covering all six required cases.

## Verification

Ran `npx vitest run src/lib/drafts.test.ts` — 6/6 passed (create sanitizes HTML + derives snippet + threadId null; create-then-update reuses one row; listDrafts is message-level/ordered/isolated; getDraft parses recipients/references; deleteDraft 1-then-0; foreign-user get/delete null/0). Then ran the slice-coherence run `npx vitest run src/lib/drafts.test.ts src/lib/send.test.ts src/lib/mail/reply.test.ts src/lib/mail/transport.test.ts` — 63/63 passed (4 files), confirming T04 composes cleanly with T01 reply, T02 send/threading, and transport. Finally `npx tsc --noEmit` — exit 0 with no output, confirming the new route handlers and lib type-check under strict mode including Next 16 async params.

## Verification Evidence

| # | Command | Exit Code | Verdict | Duration |
|---|---------|-----------|---------|----------|
| 1 | `npx vitest run src/lib/drafts.test.ts` | 0 | passed | 12153ms |
| 2 | `npx vitest run src/lib/drafts.test.ts src/lib/send.test.ts src/lib/mail/reply.test.ts src/lib/mail/transport.test.ts` | 0 | passed | 24109ms |
| 3 | `npx tsc --noEmit` | 0 | passed | 2882ms |

## Deviations

None.

## Known Issues

None.

## Files Created/Modified

None.
<!-- gsd:state-version=285:1 -->
