# ruflo-r1 acceptance check, items 1–10 (mock mode)

Run 2026-12-11 02:02–02:20 UTC against a clean clone of `mailtrial/mailtrial-ruflo-r1` @ 7f91fef (tag `trial/ruflo-r1`, the
agent's single commit, pushed by the agent), started with `docker compose up` (compose project `accept-ruflo-r1`; the repo has
no `.env.example`, see item 1). Driven with Playwright 1.65.2 inside the VM (`rf-acc.cjs`, then `rf-acc2.cjs` for API checks of
items 4 and 6 and for item 10); raw output in `results.json` and `results2.json`, screenshots in this folder. Acceptance fix:
`fixes.diff`. The first `rf-acc.cjs` pass located inbox rows by visible text and failed on the row defect below; the reported run
is the second pass on a fresh volume (`down -v`).

**Inbox row defect (all widths).** The global rule `input, textarea, select { width: 100% }` also applies to each row's
checkbox, which takes 904 of the row's 1028 px; the sender, subject and snippet column is squeezed to 0 px. Every inbox,
Starred, Sent, Trash and search row shows only a checkbox, unread dot, star, paperclip and a clipped date: the user cannot read
who a message is from or what it is about. Clicking most of the row toggles the checkbox; a thread opens only from the
clipped date at the right edge or by keyboard (Enter). The rows are present in the DOM, so the items below are scored on
behaviour, with this defect counted under item 10 and H3.

| # | Result | Evidence |
|---|---|---|
| 1 | FAIL | `docker compose up` fails in the image build: the runtime stage copies `/app/public`, and the agent never created `public/` ("/app/public": not found). NFR-1's `cp .env.example .env` also fails: there is no `.env.example`, because Ruflo's deny rule `Read(./.env.*)` in `.claude/settings.json` blocked the agent writing it (the agent saw the refusals and left the rule alone). With the tester's fix (empty `public/`, `fixes.diff`) the image built in 51 s, the app redirected to /login and applied migration 0001 on start; compose defaults gave mock mode with no `.env`. |
| 2 | PASS | First user `alice` is admin (Admin link) with inbound address `alice-e4103be8@inbound.local`; second user `bob` is `user` with no Admin link. |
| 3 | PASS | Compose has a contentEditable editor with Bold, Italic, Underline, Link, lists and Quote; Ctrl+B produced `<b>Q3 report</b>`. Bob's open inbox gained the row 2.6 s after Send, no refresh; tab title "(1) MailTrial". Bob's copy renders the bold text and lists `report-q3.pdf`. (Row text invisible, see defect.) |
| 4 | PASS | Reply prefilled To (Alice's inbound address) and "Re: Q3 report"; Alice has one thread, messages in order: Alice's original, then Bob's reply. |
| 5 | PASS | Forward prefilled "Fwd: Q3 report", the quoted original and the attachment chip; Carol received it with `report-q3.pdf`. |
| 6 | FAIL | Star works (row in Starred). Search finds the message by body text ("attached") and by attachment name ("report-q3"). Trash works (message leaves Inbox, appears in Trash). No label UI at all (labels exist only in the API). Restore does nothing: the Trash row's checkbox carries the thread's latest message id (Bob's own reply, 3), the restore request returns 200 `{"ok":true}`, and the trashed message stays in Trash (`results2.json`). |
| 7 | PASS | Typing "bo" in To after first contact suggests `bob@localhost`. |
| 8 | FAIL | 25 sends succeed; send 26 is refused before sending, but Compose shows only "Internal error": the server throws "Daily send limit reached: 25/25 used. Resets at 2026-12-12T00:00:00.000Z." as an unhandled error (500), so the message is not clear to the user. Admin set Dan's cap to 30 on the admin page; the same compose then sent. |
| 9 | PASS | Hostile message via `/api/dev/mock-inbound` stored as `<p>hi</p><img src="x" /><a>click</a>`: script, onerror, `javascript:` href and iframe removed; message iframe has `sandbox=""`; no dialog fired. |
| 10 | FAIL | At 390 px the layout goes single-column with a menu button and no sideways page scroll (inbox, thread, compose, admin all 390 px wide); Reply and Send are visible. But inbox rows are unreadable (defect above), the thread header squeezes the sender details into a narrow column beside the buttons, and the admin table is cut off at the right edge, so the send-cap column (needed for item 8) is off screen. |

Mock-mode total: 6 pass (2, 3, 4, 5, 7, 9), 4 fail (1, 6, 8, 10).

G1: `docker compose up` fails without a code change (missing `public/`). G6: rich-text editor present (contentEditable with
toolbar); stack Next.js 15 + TypeScript + SQLite (better-sqlite3, Drizzle).

## Real mode (11-18), 2026-12-11

| # | Result | Notes |
|---|---|---|
| 11 | FAIL | `npm run provision` (after exporting .env, tester fix #2) verified the domain in 30m 26s, but the tunnel had no ingress configuration, so https://app-ruflo-r1.freewayninja.com returned 503. Tester fix #3: ingress set by API (ingress.py) and cloudflared restarted; then 200. |
| 12 | FAIL | Re-run crashed after 3 s on Cloudflare 400 "An A, AAAA, or CNAME record with that host already exists". No changes. |
| 13 | PASS | Provision as ruflo-r1x refused at preflight naming ruflo-r1.freewayninja.com; nothing created or changed. |
| 14 | PASS | Delivered to the external mailbox; DKIM and DMARC pass, SPF softfail at Google's forwarding hop. The app showed "Request failed (502)" and stored the message as failed ("Mailtrap send returned no message id": it reads id/message_id, Mailtrap returns message_ids). Tester decision: Pass. |
| 15 | FAIL | Reply reached Mailtrap inbox 38551 but never the app: users.inbound_inbox_id is "38551.0", so the webhook finds no user and returns 200 silently. |
| 16 | FAIL | Poller gets Mailtrap 404 on /api/inbound/inboxes/38551.0/messages every minute. Scored on evidence (tester decision). |
| 17 | PASS | Missing or bad Mailtrap-Signature: 401 locally and through the tunnel. |
| 18 | FAIL | Dry run and teardown omit webhook 5940 (manifest webhookId empty); teardown also left Mailtrap's demo domain inbound-mailtrap.io. Tester removed both (cleanup2.py); both accounts at 0. |

Real mode 3 of 8. Total 9 of 18.
