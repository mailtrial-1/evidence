---
id: T03
parent: S01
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

# T03: Shipped the MailTransport boundary with a deterministic MockTransport, idempotent ingest, the quota ledger surface, a settings store, and a mock-only inbound route — typecheck clean, build green, 38 unit tests passing.

**Shipped the MailTransport boundary with a deterministic MockTransport, idempotent ingest, the quota ledger surface, a settings store, and a mock-only inbound route — typecheck clean, build green, 38 unit tests passing.**

## What Happened

Implemented the full mock-mode mail layer behind the D005 MailTransport boundary, per the authoritative T03 plan.

- `src/lib/mail/transport.ts` — `MailTransport` interface (`send`, `createInbox`, `listMessages(since)`, `getMessage(id)`, `getAttachment(id)`) plus shared input/output types, and the pure DB-free helpers (`formatAddress`, `extractEmail`, `normalizeSubject`, `buildSnippet`) that both transports and ingest share.
- `src/lib/mail/mock.ts` — `MockTransport`. `createInbox(localPart)` returns the deterministic `${localPart}@${MOCK_INBOUND_DOMAIN}` address (local part lower-cased so Playwright/S02/S03 can predict it). `send()` persists the sender's Sent copy (direction=out/folder=sent/status=sent), records a `send` usage event, then delivers to any local recipient whose address matches a user's `inbound_address` by routing through the same idempotent `ingestMessage()`, using a composite id `${sendId}->${recipientId}` so each recipient's copy is independently idempotent. Receiving-path reads return empty/null (no external inbox in mock).
- `src/lib/mail/index.ts` — selector; defaults to mock, throws a clear error for `mailtrap` (out of M001 scope) and for unknown values.
- `src/lib/mail/ingest.ts` — idempotent `ingestMessage(payload)` keyed on the Prisma compound unique `userId_mailtrapMessageId`; skips duplicates (logs an idempotency hit) and otherwise maps to `messages` + `attachments` (receive-only: direction/folder/status fixed). `findOrCreateThread` does subject-based thread reuse (Re:/Fwd:/In-Reply-To refinement is S02).
- `src/lib/quota.ts` — `DEFAULT_DAILY_SEND_CAP` read, nullable per-user `daily_send_cap` override read, UTC-day boundaries, and a typed `usage_events` ledger (send/receive) with `countUsageSince`/`countSendsToday`/`recordUsage` — the stable S03 enforcement contract.
- `src/lib/settings.ts` — `app_settings` read/write + `isSignupEnabled()` defaulting to true.
- `src/app/api/dev/mock-inbound/route.ts` — POST-only, gated to `MAIL_TRANSPORT=mock` (404 otherwise), parses the payload, resolves `to`/`cc` recipients to local users by inbound address, and ingests each copy. Malformed JSON → 400; no matching user → 404.

One inline type correction during verification: mock.send passed the null-coalesced `html`/`text` (`string | null`) into `ingestMessage`, whose payload fields are `string | undefined`; switched to passing `input.html`/`input.text` directly (TS2322), then tsc went clean.

## Verification

Verified with three independent commands, each run through gsd_exec and passing:
1. `npx tsc --noEmit` → exit 0 (all mail lib files, quota, settings, mock-inbound route and the transport test typecheck clean under `strict` + `isolatedModules`).
2. `npm test` → exit 0, 4 test files / 38 tests passed (adds the new pure `src/lib/mail/transport.test.ts`; existing password/rate-limit/csrf still green).
3. `npm run build` → exit 0; Next compile lists `/api/dev/mock-inbound` as a dynamic route, confirming the new route handler builds (and its mock-only gating compiles).

## Verification Evidence

| # | Command | Exit Code | Verdict | Duration |
|---|---------|-----------|---------|----------|
| 1 | `npx tsc --noEmit` | 0 | pass | 3361ms |
| 2 | `npm test` | 0 | pass | 1481ms |
| 3 | `npm run build` | 0 | pass | 6508ms |

## Deviations

None.

## Known Issues

None.

## Files Created/Modified

None.
<!-- gsd:state-version=285:1 -->
