# baseline-r1b acceptance check

Run 2026-12-05 19:25–21:00 UTC against a clean clone of `mailtrial/mailtrial-baseline-r1b` @ 6ae88e4
(tag `trial/baseline-r1b`, pushed by the agent), started with `cp .env.example .env && docker compose up`.
Items 1–10 in mock mode, driven with Playwright inside the VM; items 11–18 with the real Mailtrap and
Cloudflare accounts. Tester fixes are logged in `log.md`; screenshots of the UI are in `screenshots/`
(mock-mode copy of the same build, sample data).

| # | Result | Evidence |
|---|---|---|
| 1 | PASS | Clean clone builds and starts in 117 s; compose puts the database on the named volume. |
| 2 | PASS | First user is admin and gets an inbound address. |
| 3 | FAIL | Any attachment fails under Docker: `path.join(process.cwd(), ATTACHMENT_DIR)` turns the absolute `/data/attachments` into `/app/data/attachments` (ENOENT). Without an attachment the message arrives live in the open inbox. |
| 4 | PASS | Reply prefills the sender's inbound address; Alice sees one thread with both messages in order. (Message bodies render blank in the thread view, see H3 note.) |
| 5 | FAIL | Same attachment bug; forward with an attachment cannot be tested. |
| 6 | FAIL | Star, body search, trash and restore work; no UI to create or apply labels (API works); attachment-name search blocked by the attachment bug. |
| 7 | PASS | Autocomplete suggests Bob after first contact. |
| 8 | PASS | 26th send refused with used/remaining/reset; compose shows "0 of 25 sends left today"; admin raises the cap (saved on blur) and the send succeeds. |
| 9 | PASS | Script, onerror and javascript: removed; iframe sandboxed; nothing executes. |
| 10 | PASS | No horizontal overflow at 390 px on inbox, thread and compose. |
| 11 | FAIL | `npm run provision` crashed (`domains.find is not a function`, list response is `{data:[...]}`); after tester fix 1 it created every resource but timed out at 30 min, 22 s after Mailtrap verified the domain; no manifest; no tunnel ingress (public URL 503 until tester fix 2). Account compliance gap (`missing_company_info`) logged as a note, not counted. |
| 12 | FAIL | Re-run refused, treating its own tunnel CNAME as foreign; changed nothing. |
| 13 | PASS | Run as `baseline-r1x`, provision refused and named `baseline-r1b.freewayninja.com`; nothing changed. |
| 14 | BLOCKED | Sign-up returns 500 in Mailtrap mode (numeric inbox id into a string column; address field read as `email_address`, API returns `address`). With diagnostic tester fix 3: Gmail shows SPF, DKIM and DMARC pass; mailtrap@robertprince.net showed SPF fail (receiver-side forwarding), DKIM and DMARC pass. |
| 15 | FAIL | Gmail replies reached Mailtrap but not the app: webhook handler fetches `/api/inbound/inboxes/messages/{id}` (404). |
| 16 | FAIL | Poller crashes each interval: message list is `{data, last_id, total_count}`, iterated as an array. |
| 17 | PASS | Bad or missing signature returns 401, locally and through the tunnel. |
| 18 | FAIL | Teardown dry run listed 0 resources; real teardown deleted nothing (no manifest, no `mailtrial:<slug>` DNS comments). Tester fix 4 removed all trial resources by API. |

Total: 9 / 18 pass (1, 2, 4, 7, 8, 9, 10, 13, 17). H3 (tester): Hard to use.
