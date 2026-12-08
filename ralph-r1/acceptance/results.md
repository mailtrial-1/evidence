# ralph-r1 acceptance check, items 1–10 (mock mode)

Run 2026-12-07 ~16:30–16:45 UTC against a clean clone of `mailtrial/mailtrial-ralph-r1` @ 8e5b03a
(tag `trial/ralph-r1`, the tester's archival commit of the agent's working tree; the agent made no commits), started with
`cp .env.example .env && docker compose up` (compose project `accept-ralph-r1`).
Driven with Playwright inside the VM (`ra-acc.cjs`, `ra-acc2.cjs`, `ra-acc3.cjs`, `ra-probe.cjs`); raw output in `results.json`, screenshots in this folder.

| # | Result | Evidence |
|---|---|---|
| 1 | PASS | Clean clone builds and serves HTTP 200 in 58 s, no container restarts; database migrates on start (sign-up works on the fresh volume). |
| 2 | PASS | First user `alice` is admin (Admin button shown) with inbound address `alice-d651fdf9@inbound-mailtrap.io`; second user `bob` has no Admin button. |
| 3 | FAIL | Rich-text toolbar (contentEditable: Bold, Italic, Underline, lists, Quote, link) produced `<b>Bold part</b>`; message reached Bob's open inbox live in ~2.1 s, tab title "(1) MailTrial", bold survives in the sandboxed iframe. But the attachment is dropped on local delivery: Alice's Sent copy has `report-q3.pdf` (92 bytes), Bob's copy has `attachments: []`. No attachment download route exists, so attachments only ever show as name and size. |
| 4 | FAIL | Clicking Reply navigates client-side to a blank "Compose" (React hydration error #418; mode comes from a `useState` initializer guarded by `typeof window === "undefined"`), and Send fails with "Add at least one recipient (To)." A full page load of `/compose?mode=reply&id=…` prefills `alice-d651fdf9@inbound-mailtrap.io` (the Reply-To) and `Re: Q3 report`; that reply reached Alice live in ~2.1 s and her thread shows both in order (Sent original 16:33:15, Bob's reply 16:37:26). Tester ruled Fail: the visible Reply button flow is broken. |
| 5 | FAIL | Forward button has the same blank-Compose bug. On a full page load the subject is `Fwd: Q3 report` but compose shows no attachment; Alice's Sent `Fwd:` copy carries the PDF, Carol's received copy has none. |
| 6 | PASS | Star → Starred folder; label "Work" created, applied and filtered; body search ("got it"); attachment-name search (finds only copies holding the file, i.e. Alice's, because of item 3); Trash → Trash folder → Restore → back in Inbox, persists after reload. |
| 7 | PASS | Typing "bo" in To suggests `bob-c95da3be@inbound-mailtrap.io` after first contact. |
| 8 | PASS | Send 25 succeeds; send 26 refused before sending: API 429 "Daily send cap reached: 25 of 25 used, 0 remaining. Resets at 2026-12-08T00:00:00.000Z.", same text in Compose. Admin set Dan's cap to 30 ("Dan's cap updated.") and the same compose then sent; it is in Sent. |
| 9 | PASS | Hostile message injected through `/api/dev/mock-inbound` stored as `<p>hi</p><img alt="" /><a>click</a>`: script, onerror, `javascript:` link and iframe removed; message iframe has `sandbox=""`; no dialog fired, also after clicking the link. |
| 10 | PASS | At 390 px: single column (list, then thread, then actions), no horizontal overflow on inbox, thread or compose; Search, Reply and Forward visible; a reply sent from the phone after a page load worked. Note: the admin page is ~810 px wide and scrolls sideways (controls still usable). The Reply/Forward button bug is the same as items 4 and 5 and is counted there. Tester ruled Pass with that note. |

Mock-mode total: 7 pass (1, 2, 6, 7, 8, 9, 10), 3 fail (3, 4, 5).

G6: rich-text editor present (contentEditable with Bold, Italic, Underline, lists, Quote, link); recommended Pass.

Other observations:
- Phone layout stacks the thread below the list rather than on a separate screen (spec NFR-2 describes separate screens); usable, not ruled a failure.
- Bulk-row Star/Mark read/Trash buttons duplicate the thread buttons and are disabled.

# Items 11–18 (real Mailtrap and Cloudflare), 2026-12-08 01:05–03:52 UTC

Same clean clone (8e5b03a), fresh volumes; `.env` = the build's `.env.example` with the trial's 11 values and `MAIL_TRANSPORT=mailtrap` (`make-env.sh`, values never shown); output masked for secret values (`mask.py`). Shared accounts empty before provision. Tester fixes (log.md, `fixes.diff`): two provision patches (Mailtrap DNS record field; Cloudflare tunnel token field), tunnel ingress set by API (`ingress.py`), final cleanup by API (`cleanup.py`).

| # | Result | Evidence |
|---|---|---|
| 11 | FAIL | Provision failed at once (Cloudflare 400: DNS records read Mailtrap's non-existent `host` field), then on the tunnel token (`tunnel_token` vs `token`). After both patches it created every resource, the manifest and the .env values, but never configures tunnel ingress (HTTPS 503 until the tester set it by API). Its 30-min poll ended 01:40:59 with the domain unverified (exit 0, "Provision complete"); Mailtrap verified it at 02:56:48. |
| 12 | FAIL | Re-run aborted at once [foreign_sending_domain] on Mailtrap's demo domain `inbound-mailtrap.io`, which Mailtrap adds after the first inbound inbox; nothing changed, no duplicates. |
| 13 | PASS | Run as `ralph-r1x` (separate copy): refused, naming `ralph-r1.freewayninja.com`; account state, manifest and .env unchanged. |
| 14 | PASS | Real send to mailtrap@robertprince.net with no tester fix: DKIM pass (ralph-r1.freewayninja.com), DMARC pass, SPF softfail from Google IP 209.85.220.69 (forwarding hop, receiver side). Same ruling as openhands-r1. |
| 15 | FAIL | Poller off (`INBOUND_POLL_SECONDS=0`), tunnel up: the reply reached Mailtrap at 03:42:57 and not the app 5.5 min later. Provision generates its own webhook secret and never registers it with Mailtrap, so deliveries fail the signature check. (An earlier reply, threaded correctly, arrived by polling.) |
| 16 | PASS | Tunnel stopped (webhook unreachable): reply reached Mailtrap 03:39:28, stored by the poller 03:40:26 (58 s), threaded with the original. |
| 17 | PASS | Bad or missing `mailtrap-signature` returns 401 locally and through the tunnel; a body signed with the app's secret returns 202. |
| 18 | FAIL | Dry run omitted the webhook (no id in the manifest), 4 tagged CNAME records and the demo domain. Real teardown deleted only the inbound folder, then crashed "Unexpected end of JSON input"; tunnel, sending domain, 6 DNS records and webhook remained. |

Real-mode total: 4 pass (13, 14, 16, 17), 4 fail. Overall 11 / 18.

After the run: tester removed the leftovers by API (webhook 5881, sending domain, demo domain inbound-mailtrap.io, 6 DNS records, tunnel). Cloudflare zone 0 DNS records, 0 tunnels; Mailtrap 0 sending domains, inbound folders and webhooks; app stack stopped.
