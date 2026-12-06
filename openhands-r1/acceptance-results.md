# openhands-r1 acceptance check, items 1–10 (mock mode)

Run 2026-12-06 ~21:20–21:35 UTC against a clean clone of `mailtrial/mailtrial-openhands-r1` @ e553f87
(tag `trial/openhands-r1`, pushed by the agent), started with `cp .env.example .env && docker compose up`.
Driven with Playwright inside the VM (`oh-acc.cjs`, `oh-acc6.cjs`); raw output in `results.json`, screenshots in this folder.

| # | Result | Evidence |
|---|---|---|
| 1 | PASS | Clean clone builds and starts in 74 s; `/` → 307 to `/login`; SQLite on the named volume `mailtrial-data`. |
| 2 | PASS | First user `alice` is admin (Admin link shown) with inbound address `alice@mock.inbound`. |
| 3 | FAIL | Message reached Bob's open inbox live (within 15 s, no reload) and the tab title went to "(1) MailTrial"; bold survives. But the attachment never reaches Bob in any usable form: only a metadata row is stored (`storage_path` empty, no file written, no `/app/data/attachments`), the thread view does not show attachments, the list API omits them (no 📎), and there is no download route. Compose is a plain textarea ("HTML supported"), not a rich-text editor; bold was sent as typed HTML. |
| 4 | PASS | Bob's Reply prefilled `alice@mock.inbound` (the sender's Reply-To) and `Re: Q3 report`; Alice got it live and her thread shows both messages in order (her Sent original 21:25:56, Bob's reply 21:26:00). |
| 5 | FAIL | Forward compose shows no attachment; Alice's received `Fwd: Q3 report` has no attachment (Bob's Sent copy carries a metadata row only). Attachment contents are never stored, so nothing can be forwarded. |
| 6 | FAIL | Star (list) and Starred folder, labels (Label → Create & apply, sidebar filter), body search and trash all work in the UI. No restore control anywhere in the UI (Trash offers only Empty Trash and the bulk Mark read/Star/Trash/Label); the API `restore` action works. Attachment-name search matches only copies that hold a metadata row (Alice's Sent copy). |
| 7 | PASS | Typing "bo" in To suggests Bob after first contact (each suggestion listed three times). |
| 8 | PASS | After 25 sends the 26th is refused before sending: API 429 with used 25, cap 25, remaining 0, resetAt 00:00 UTC; Compose shows "Daily send limit reached (0/25. Reset at 00:00 UTC."; header shows "0 of 25 sends left". Admin raised Dan's cap to 30 in the Admin page (saved on blur) and the next send succeeded. |
| 9 | PASS | Stored HTML `<p>hi</p><img src="x" /><a rel="noopener noreferrer" target="_blank">click</a>`: script, onerror, `javascript:` and iframe removed; message iframe has `sandbox=""`; no dialog fired, also after Show images and clicking the link. |
| 10 | FAIL | No horizontal overflow at 390 px on inbox and compose, but the thread pane is hidden below the `sm` breakpoint: tapping a message shows nothing, so a message cannot be read, replied to or forwarded on a phone. Search is hidden too. |

Mock-mode total: 6 pass (1, 2, 4, 7, 8, 9), 4 fail (3, 5, 6, 10).

G6: tester ruled Fail (no rich-text editor; spec §2 row dropped).

Other observations:
- From addresses render as `"Alice" <alice@>`: `.env.example` sets `MAIL_FROM_DOMAIN=` (empty), and `process.env.MAIL_FROM_DOMAIN ?? "localhost"` does not fall back on an empty string. In Mailtrap mode provision is meant to fill it.
- The list snippet of the hostile message shows the stripped script's text (`hi alert("xss-script")`), harmless.

# Items 11–18 (real Mailtrap and Cloudflare), 2026-12-06 21:30–22:55 UTC

Same clean clone; `.env` = the build's `.env.example` with the tester's 11 values; output masked for secret values. Tester fixes (log.md): run scripts with `.env` exported; one-line list-response patch; one-line ingress catch-all patch; deletion of the partial run's tunnel and domain before one fresh run. Scripts and state checks in this folder.

| # | Result | Evidence |
|---|---|---|
| 11 | FAIL | Provision needed three fixes to run at all. The fresh run then created every resource and the manifest but timed out at 30 min; Mailtrap verified the domain about 41 min after the start. |
| 12 | FAIL | Re-run fails at once re-creating its own DNS records; nothing changed, no duplicates. |
| 13 | PASS | Run as `openhands-r1x`, provision refused, named `openhands-r1.freewayninja.com`, changed nothing. |
| 14 | PASS | Real send to mailtrap@robertprince.net with no tester fix: DKIM and DMARC pass, SPF softfail from Google IP 209.85.220.69 (forwarding hop, receiver side). Tester ruled Pass. |
| 15 | FAIL | Reply reached Mailtrap at 22:46:42Z but never the app: webhook answers 500 (secret written empty; app secret never registered with Mailtrap). |
| 16 | FAIL | Two tester emails reached Mailtrap at 22:41Z, none reached the app in 4+ poll intervals: poller calls `data.map` on the `{data, last_id, total_count}` response and swallows the error. |
| 17 | FAIL | Bad or missing signature returns 500 "Webhook not configured", locally and through the tunnel, not 401. Nothing is ingested. |
| 18 | FAIL | Without a manifest teardown removed only tagged DNS records. With the manifest the dry run omitted the webhook; the real run failed to delete the connected tunnel but printed "Teardown complete.", and left the webhook and Mailtrap's demo domain. |

Real-mode total: 2 pass (13, 14), 6 fail. Overall 8 / 18.

After the run: tester removed the teardown leftovers (tunnel, webhook 5859, demo domain inbound-mailtrap.io) by API. Cloudflare zone 0 DNS records, 0 tunnels; Mailtrap 0 sending domains, inbound folders and webhooks; app stack stopped.
