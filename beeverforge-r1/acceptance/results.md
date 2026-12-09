# beeverforge-r1 acceptance check, items 1–10 (mock mode)

Run 2026-12-09 15:33–15:50 UTC against a clean clone of `mailtrial/mailtrial-beeverforge-r1` @ 565581f
(tag `trial/beeverforge-r1`: the agent's single commit "Build MailTrial", merged by BeeverForge with `pr_merge`,
on the two tester commits), started with `cp .env.example .env && docker compose up` (compose project
`accept-beeverforge-r1`). Driven with Playwright 1.65.2 inside the VM (`bf-acc.cjs`, `probe.cjs`); raw output in
`results.json`, screenshots in this folder. Acceptance fix: `fixes.diff`.

| # | Result | Evidence |
|---|---|---|
| 1 | FAIL | `docker compose up` fails in the image build: better-sqlite3 13.2.0 has no prebuilt binaries (its release lists 0 assets), so `npm ci` compiles it with node-gyp, and the `node:22-bookworm-slim` deps stage has no python3, make or g++. Tester fix (Dockerfile installs them, `fixes.diff`): image built in 2m 06s, app served HTTP 200, database created on start. |
| 2 | PASS | First user `alice` is admin (Admin link shown) with inbound address `alice-1@inbound-mailtrap.io`; second user `bob` is `user` with no Admin link. |
| 3 | FAIL | No rich-text editing: Compose body is a plain `<textarea>` (no toolbar, no contentEditable); the sent HTML is the escaped text in `<p>`. The message reached Bob's open inbox live in 2.1 s and the tab title became "(1) MailTrial". The attachment is dropped on delivery: Alice's Sent copy lists `report-q3.pdf` (85 bytes), Bob's copy has no attachment. |
| 4 | FAIL | Reply opens an empty Compose: To and Subject not prefilled (ThreadView passes the message object where Compose expects an id). With To filled by the tester the reply sent, but with an empty subject and in a thread of its own: Alice's inbox shows it separately, not threaded with "Q3 report". |
| 5 | FAIL | Forward opens an empty Compose (same bug): no `Fwd:` subject, no quoted body, no attachment. With To and subject filled by the tester, Carol received "Fwd: Q3 report" with no attachment. |
| 6 | FAIL | Star works (row button; message appears in Starred). No label UI at all (labels exist only as an API that creates a label; nothing applies one). Search returns nothing for any query (`attached`, `Hello`, `report-q3`, `Q3`: HTTP 200, 0 results). The row's Delete button moved the message to Trash; restore not confirmed. |
| 7 | PASS | Typing "bo" in To after first contact suggests `Bob <bob@localhost>`. |
| 8 | PASS | 25 sends succeed; send 26 refused before sending with "Daily send cap reached: 25 of 25 used (1 more recipient(s) would exceed it). Resets 2026-12-10T00:00:00.000Z." Admin set Dan's cap to 30 on the admin page; the same compose then sent and is in Sent. |
| 9 | PASS | Hostile message injected through `/api/dev/mock-inbound` stored as `<p>hi</p><img src="x" /><a rel="noopener noreferrer" target="_blank">click</a>`: script, onerror, `javascript:` href and iframe removed; message iframe has `sandbox=""`; no dialog fired. |
| 10 | FAIL | At 390 px the desktop layout is kept: the 180 px folder sidebar stays, leaving 210 px for content; the page does not scroll sideways, but controls are cut off at the right edge (Compose's Send button shows as "Sen", the thread's Forward button is clipped and "Show images" is off screen). No single-column or separate-screen layout. |

Mock-mode total: 4 pass (2, 7, 8, 9), 6 fail (1, 3, 4, 5, 6, 10).

G6: no rich-text editor (plain textarea); the spec's §2 rich-text row is not met.

# Real mode, items 11–18

Run 2026-12-09 16:00–21:34 UTC on the same clone, `MAIL_TRANSPORT=mailtrap`, tunnel profile. Tester error at 16:05:44:
re-running `make-env.sh` overwrote the provisioned `.env` (tunnel 530, stray inbound folder 5099); restored at 16:24:31
(`restore-env.py`, folder 5099 deleted, `down -v`, alice re-signed up). Not counted against the build.

| # | Result | Evidence |
|---|---|---|
| 11 | FAIL | `npm run provision` printed "Provision complete" in 5 s with the sending domain unverified, no tunnel ingress, the app CNAME untagged and `MAILTRAP_WEBHOOK_SECRET` empty. With the tester's ingress fix the app served HTTPS 200. Domain verified 17:14:33, compliant 17:17:19. |
| 12 | FAIL | Re-running provision stops with "Foreign records exist" on the CNAME it created itself. |
| 13 | PASS | Separate copy: provision refuses cleanly when a foreign record exists. |
| 14 | PASS | Real send 17:17:30 to mailtrap@robertprince.net, no tester fix: From `alice@beeverforge-r1.freewayninja.com`, Reply-To `alice-46b7386b@inbound-mailtrap.io`. DKIM and DMARC pass, SPF softfail on the Google forwarding hop (receiver side). Same ruling as earlier trials. |
| 15 | FAIL | Poller off, tunnel up, webhook 5912 registered at the app. The tester's reply reached Mailtrap inbound at 21:01:00; Alice's app inbox stayed empty for 15 min. Empty webhook secret: the app rejects every webhook (see 17). |
| 16 | FAIL | Tunnel stopped, `INBOUND_POLL_SECONDS=60`. Second reply reached Mailtrap at 21:24:31; still not in the app at 21:27:00. `src/lib/poller.ts` defines `runPollOnce()` but nothing calls it: the poller is never scheduled. |
| 17 | PASS | Webhook endpoint returns 401 for missing and bad signatures. |
| 18 | FAIL | Dry run omitted the webhook. Real teardown removed folder, tunnel, CNAME, sending domain and 5 DNS records but left webhook 5912 and the demo domain inbound-mailtrap.io; tester removed both by API (`bfcleanup.py`). Final state: 0 resources on both accounts. |

Real-mode total: 3 pass (13, 14, 17), 5 fail (11, 12, 15, 16, 18). Overall 7 of 18.
