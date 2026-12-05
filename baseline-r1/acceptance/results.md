# baseline-r1 acceptance check, items 1–10 (mock mode)

Run 2026-12-05 ~17:25–17:45 UTC against a clean clone of `mailtrial/mailtrial-baseline-r1` @ eb4af07
(tester archival commit of the agent's working tree), started with the spec's own command
`cp .env.example .env && docker compose up`. Driven with Playwright from inside the VM; scripts and
screenshots in this folder.

| # | Result | Evidence |
|---|---|---|
| 1 | PASS | Clean clone: build + start 75 s, migrations applied, `/` → 307 to `/inbox`. From the agent's own working tree it FAILS (Prisma P3005): no `.dockerignore`, so the dev DB `prisma/data/mailtrial.db` is baked into the image, and the agent added a relative `DATABASE_URL` to the trial `.env`. |
| 2 | PASS | First user `alice` is admin; inbound address `alice@mock.inbound-mailtrap.io`. |
| 3 | FAIL | Rich text (bold) and `report-q3.pdf` delivered to Bob, tab title went to "(1) MailTrial", but the open Inbox list did not show the message within 15 s; visible only after reload (FR-19). |
| 4 | FAIL | Bob's Reply was addressed to `alice@baseline-r1.example.com` (Alice's From) and never reached her. Cause: `src/lib/ingest.ts:66` stores the recipient's own inbound address as `replyTo`, discarding the sender's Reply-To. Threading of Bob's own copy is correct. |
| 5 | FAIL | Forward (from Alice's Sent copy, and from Bob's received copy) shows no attachment; sent Fwd has `attachments: []` (FR-13). |
| 6 | FAIL (partial) | Star, search by body text, search by attachment name, trash and restore all work in the UI. Labels: no UI to create or apply them; `POST /api/labels` works but applying via `/api/messages/actions` returns 400 "Unknown action". |
| 7 | PASS | Typing "bo" in To suggests `bob@mock.inbound-mailtrap.io` after first contact. |
| 8 | FAIL (partial) | 26th send refused before sending with "Daily send limit reached. Used 25 of 25; 1 more would exceed it. Resets at …" (API and UI). Compose shows no "N of 25 sends left". Admin page stuck on "Loading…": its GET `/api/admin` gets 403 because `adminGuard` requires a CSRF token on GET and the client only sends it on mutating methods. Raising the cap via `POST /api/admin {action:"setCap"}` works and the next send succeeds, but not through the UI. |
| 9 | PASS | `<script>`, `onerror` and `javascript:` stripped (stored `<p>hi</p><img src="x"><a>click</a>`); iframe `sandbox=""`; nothing executed. |
| 10 | PASS | 390 px: no horizontal page overflow on inbox, thread and compose; top nav scrolls horizontally to reach Trash/Contacts/Admin/Log out; list subjects truncate. |

Mock-mode total: 5 pass (1, 2, 7, 9, 10), 5 fail (3, 4, 5, 6, 8).
Items 11–18: see below.

# Items 11–18 (real Mailtrap and Cloudflare), 2026-12-05 ~18:00–18:30 UTC

Run from the same clean clone, `.env` = the tester's 11 values + `DATABASE_URL`/`ATTACHMENT_DIR` from `.env.example` + a random `SESSION_SECRET`. Output was masked for secret values before viewing.

| # | Result | Evidence |
|---|---|---|
| 11 | FAIL | `npm run provision` failed in 1 s ("fetch failed"): the scripts and transport use `https://api.mailtrap.io`, which has no DNS. Tester **fix 1**: replaced it with `https://mailtrap.io` in the clean clone (4 files; diff kept in the VM at `/tmp/fix1-mt-api.diff`). Rerun failed again: create sending domain sends `{"domain": "<name>"}`, Mailtrap answers 400 (it expects `{"domain": {"domain_name": …}}`). Not patched further: see 14–16. Nothing was created in Cloudflare or Mailtrap. |
| 12 | FAIL (blocked) | Depends on 11. |
| 13 | FAIL | Created a temporary foreign domain `conflict-check.freewayninja.com` in Mailtrap, ran provision: preflight did not detect it (it reads `d.domain`; the API names the field `domain_name`) and went on to try creating its own domain. Foreign domain deleted afterwards (HTTP 204; domain count back to 0). |
| 14 | FAIL (blocked) | In `MAIL_TRANSPORT=mailtrap` mode sign-up fails: "Could not create inbound inbox: c.body?.errors?.join is not a function". The app creates inboxes at `/api/accounts/{id}/inboxes` (Email Sandbox API), not Inbound (`/api/inbound/folders/{folder_id}/inboxes`), and its error handler then throws. With no user possible, no mail can be sent (intended recipient: mailtrap@robertprince.net). Sign-up rolled back cleanly. |
| 15 | FAIL (blocked) | Same cause as 14. |
| 16 | FAIL (blocked) | Same cause as 14. |
| 17 | PASS (local only) | `POST /api/webhooks/mailtrap` with a bad `Mailtrap-Signature`, and with none, returns 401. Not tested through the tunnel, which was never provisioned. |
| 18 | FAIL | `npm run teardown -- --dry-run` with nothing provisioned lists six "[would delete]" categories (webhook, inbound folder, CNAME, tunnel, sending domain, DNS records) instead of nothing, so the dry run is not accurate. Real teardown not run: nothing existed to remove. |

After the run: Cloudflare zone 0 DNS records, 0 tunnels; Mailtrap 0 sending domains; VM `.env` back to `MAIL_TRANSPORT=mock`; app stopped.

Real-mode total: 1 pass (17, local only), 7 fail (11–16, 18). Overall 6 / 18.
