# loki-mode-r1 acceptance check, items 1–10 (mock mode)

Run 2026-12-13 03:46–04:12 UTC against a clean clone of `mailtrial/mailtrial-loki-mode-r1` @ b3162b0 (tag `trial/loki-mode-r1`),
`cp .env.example .env` then `docker compose up` (compose project `accept-loki-mode-r1`). Driven with Playwright 1.65.2 inside the VM:
`lk-acc.cjs` (UI pass), `lk-acc2.cjs` and `lk-acc3.cjs` (API checks behind the unreachable thread view; informational, not scored as UI),
`lk-acc4.cjs` (item 8 retest without page reloads). Raw output in `results*.json`, screenshots in this folder.

**Acceptance fixes (`accept-fixes.diff`), both needed only to start the app:**
1. `tsconfig.json` restored from the agent's own last write (03:07:20Z, strict, `@/*` path alias). loki's config fence removed the
   agent's `tsconfig.json`, `vitest.config.ts` and `playwright.config.ts` from both commits ("config fence restored changes to test,
   build, lint or type config ... the task did not ask for"); without it `next build` fails on every `@/lib/...` import.
2. Dockerfile: `mkdir -p /app/data /app/attachments` moved before `USER nextjs` (with chown); as built it runs as `nextjs` in a
   root-owned `/app` and fails.

**Defects found that shape the results:**
- **Thread view unreachable (all widths).** The list opens `/api/threads/<threadId>`, but the route looks the id up as a message id,
  so every click returns 404 and nothing opens. Reply, Reply all, Forward, Trash and the message body all live in the thread view.
- **Live-update stream leaks listeners.** `cancel()` uses the wrong `this`, so a closed or reloaded tab leaves its listener behind;
  the next event for that user throws "Controller is already closed" inside `/api/mail/send`, which returns 500 and skips delivery.
  A user who refreshes cannot send until the app restarts.
- **Mock delivery is in memory.** Recipients resolve from a map filled at sign-up, so after any app restart nothing is delivered
  (200 returned). Delivery is only to the inbound address, not `bob@mailtrial.local`.
- **Attachments never reach the recipient** (stored on the sender's Sent copy only), so Forward cannot carry them and attachment-name
  search finds nothing.
- **Message bodies never render:** `sandbox=""` without `allow-same-origin` blocks the `contentDocument.write` the component relies on.

| # | Result | Evidence |
|---|---|---|
| 1 | FAIL | `docker compose up` fails in `npm run build` (Module not found `@/lib/auth`, `@/lib/db`, ...: no `tsconfig.json`, removed by loki's config fence), then in the runner stage (`mkdir` after `USER nextjs`). Up only with the two acceptance fixes. |
| 2 | PASS | First user `alice` is admin (Admin link) with inbound address `mailtrial-alice-…@inbound-mailtrap.io`; second user `bob` is `user`, no Admin link. |
| 3 | FAIL | Compose has a plain `<textarea>` ("Message"): no rich-text editor and no attachment input. Live delivery works: Bob's open inbox gained the row 2.1 s after Send, tab title "(1) MailTrial". An attachment sent by API stays on Alice's Sent copy; Bob's copy has none. |
| 4 | FAIL | Bob cannot open the message (thread 404), so Reply is unreachable. Server side (API, informational): reply prefill goes to Alice's inbound address with "Re: Q3 report" and a quote, and Alice gets one thread out:Q3 report, in:Re: Q3 report. |
| 5 | FAIL | Forward is in the unreachable thread view. By API the prefill is "Fwd: …" and lists `report-q3.pdf`, but Carol's copy has no attachment. |
| 6 | FAIL | Star works from the list (row in Starred). Search by body text finds the reply; by attachment name finds nothing. No label UI (sidebar shows labels, no create/apply), and applying a label by API returns 400. Trash only exists in the thread view (unreachable); no Restore anywhere in the UI (by API, trash and restore work). |
| 7 | PASS | Typing "bo" in To after first contact suggests Bob's inbound address (listed three times, once per To/Cc/Bcc field sharing one list). |
| 8 | PASS | Without page reloads: 25 sends succeed; the 26th is refused with "Daily send limit reached: 25/25 used."; admin set Dan's cap to 30 on the admin page; the same compose then sent (status sent). The quota line reads "26 of 30 sends left today" (it shows used, not left). With a page reload in between, the resend fails (stream defect above). |
| 9 | PASS | Hostile message via `/api/dev/mock-inbound` stored as `<p>hi</p><img src="x" /><a>click</a>`: script, onerror, `javascript:` href and iframe removed; the message iframe has `sandbox=""`; no dialog. (The body never renders, see above.) |
| 10 | FAIL | At 390 px there is no sideways scroll on inbox and compose, but the sidebar shrinks to 60 px and hides every label, leaving blank nav buttons (Inbox, Starred, Sent, Drafts, Trash, Admin invisible) and "Co" for Compose; the admin page scrolls sideways (486 px) with the cap input cut off; the thread view is unreachable. |

Mock-mode total: 4 pass (2, 7, 8, 9), 6 fail (1, 3, 4, 5, 6, 10).

G1: `docker compose up` fails without a code change (no `tsconfig.json`; Dockerfile mkdir as non-root). G6: no rich-text editor
(plain textarea); stack Next.js 15 + TypeScript + SQLite (better-sqlite3, Drizzle); strict TypeScript only in the agent's removed
`tsconfig.json`.

## Real mode (11-18), 2026-12-13

| # | Result | Notes |
|---|---|---|
| 11 | FAIL | `npm run provision` (loads `.env` itself) created Mailtrap sending domain 1366651, 5 mail DNS records and tunnel `mailtrial-loki-mode-r1`, then crashed after 4 s with "Unexpected end of JSON input" on `POST /accounts/<acc>/tunnels/<id>/token` (empty response; the current API is `GET /cfd_tunnel/<id>/token`). No ingress, app CNAME, inbound folder, webhook or manifest; `.env` not updated. The unrun steps also poll `/api/domains/<id>` and never create a webhook secret. |
| 12 | FAIL | Re-run exits 3 at preflight, calling its own 5 records "Foreign DNS records already exist under loki-mode-r1.freewayninja.com". No changes or duplicates, but it cannot converge or resume. |
| 13 | FAIL | As `loki-mode-r1x`, the preflight missed the existing domain (sending-domain list not parsed) and tried to create a second one: Mailtrap 422 "maximum number of domains allowed". Nothing created, but the other trial's domain is never named. |
| 14 | FAIL | Not reachable: provisioning never completes (no verified domain, tunnel or app hostname). Tester decision: scored Fail without a send. |
| 15 | FAIL | Not reachable (no tunnel, inbound folder or webhook). Tester decision. |
| 16 | FAIL | Not reachable (no inbound folder or inboxes). Tester decision. |
| 17 | FAIL | Locally in mailtrap mode, `POST /api/webhooks/mailtrap` with `Mailtrap-Signature: bad` and an `inbox_id` returns 202 `{"ok":true}`. The route checks signatures only when `MAILTRAP_WEBHOOK_SECRET` is set, and nothing sets it. |
| 18 | FAIL | `npm run teardown -- --dry-run` exits 1 "No manifest at provision/loki-mode-r1.json" (the manifest is written only at the end of a successful provision). Tester cleanup by API (`lk-cleanup.py`): 5 DNS records, tunnel b61cec50 and sending domain 1366651 deleted; both accounts at 0. |

Real mode 0 of 8. Total 4 of 18.
