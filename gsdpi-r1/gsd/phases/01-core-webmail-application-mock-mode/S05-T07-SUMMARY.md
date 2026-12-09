---
id: T07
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

# T07: Added e2e/reply-forward-drafts.spec.ts (2 passing Playwright tests) proving reply threading into the parent, forward attachment carry, and 10 s draft autosave/restore/delete against the mock-mode dev server.

**Added e2e/reply-forward-drafts.spec.ts (2 passing Playwright tests) proving reply threading into the parent, forward attachment carry, and 10 s draft autosave/restore/delete against the mock-mode dev server.**

## What Happened

Created `e2e/reply-forward-drafts.spec.ts` — a self-contained Playwright smoke suite (`test.describe.serial`, `test.setTimeout(90_000)`) exercising the S05 loops end-to-end against the real dev server booted by `playwright.config.ts` (isolated per-run SQLite + `MAIL_TRANSPORT=mock`). It follows `send.spec.ts` conventions: a shared `PASSWORD`, a `login(page, localPart)` helper (`/login` → fill "Local part"/"Password" → "Log in" → assert "Signed in as"), collision-free local parts (`rep-a1`/`rep-b1`), and a per-run nonce for distinct subject strings.

Test 1 (reply + forward) drives the full loop: rep-a1 composes the original with an in-memory `.txt` attachment and sends; rep-b1 opens it and clicks **Reply**, asserting the `Re:`-prefixed subject is set exactly once, To is prefilled `rep-a1@mock.local`, and the quoted original body is present; rep-b1 sends the reply, and on rep-a1's side the mailbox renders **ONE** thread (the reply joined the parent — the un-prefixed original subject asserts `toHaveCount(0)`, not a second row) whose thread view shows the reply body (via the Plain-text toggle). It then expands the oldest message and clicks **Forward**, asserting the `Fwd:`-prefixed subject, an empty To, and the original attachment re-uploaded into the compose list, before adding a recipient and sending.

Test 2 (draft autosave) types a subject+body, waits 12 s for one 10 s autosave tick, then asserts the draft appears in `/drafts`, its subject restores on click-through to `/compose?draft=…`, sends, and asserts the draft row is gone (delete-on-send).

## Failure Modes

The unit ships only a Playwright spec; its runtime dependencies are the harness `playwright.config.ts` boots, and every failure path fails loudly (non-zero exit + `trace: retain-on-failure`) rather than being swallowed: (1) the auto-booted `npm run dev` server (`webServer.timeout: 120_000`) — a boot timeout aborts the run with a webServer error; (2) the per-run isolated SQLite DB (`mkdtempSync` + `execSync("npx prisma migrate deploy")` in the config) — a migration failure aborts before any test executes; (3) first-hit `next dev` compilation of `/compose` (Tiptap) and `/mailbox` — absorbed by `test.setTimeout(90_000)`; (4) the beforeAll signup API — fixed local parts on a fresh per-run DB guarantee a 201, so no 409-collision path exists. No failure mode can produce a false pass.

## Load Profile

## Negative Tests

The spec's negative/edge assertions protect the S05 behaviors: (a) `expect(getByText(ORIGINAL_SUBJECT, { exact: true })).toHaveCount(0)` proves the reply did not split into a second thread row; (b) the forward `To` assertion `.toHaveValue("")` proves a forward starts empty (no accidental recipient carry) before an explicit recipient is added; (c) `expect(...DRAFT_SUBJECT...).toHaveCount(0)` after send proves delete-on-send; (d) `Re:`/`Fwd:` are asserted via exact `toHaveValue` on the fully-prefixed subject (exactly-once prefixing, not doubled/missing); (e) the quoted original body must be visible in the reply editor, proving quoting occurred. Deeper negative coverage lives in the T01 unit tests (reply.ts) and T02/T04 serialized integration tests.

## Verification

Ran `npx playwright test e2e/reply-forward-drafts.spec.ts` against the auto-booted mock-mode dev server (isolated per-run SQLite, MAIL_TRANSPORT=mock, MOCK_INBOUND_DOMAIN=mock.local). Both tests passed: (1) "reply threads into the parent and forward carries the attachment" (~12 s), (2) "a 10 s autosave reaches Drafts, restores, and deletes on send" (~17 s). Result: 2 passed.

## Verification Evidence

| # | Command | Exit Code | Verdict | Duration |
|---|---------|-----------|---------|----------|
| 1 | `npx playwright test e2e/reply-forward-drafts.spec.ts` | 0 | passed | 38402ms |

## Deviations

None.

## Known Issues

None.

## Files Created/Modified

None.
<!-- gsd:state-version=285:1 -->
