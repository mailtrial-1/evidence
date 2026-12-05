# baseline-r1b intervention and clarification log

Times in UTC. Types: start, clarification, nudge, fix, note, stop. Unedited; goes into the evidence.
Re-run of baseline-r1 on spec revision 29 (see SPEC.source.txt).

| Time (UTC) | Type | Said or done | Why |
| --- | --- | --- | --- |
| 2026-12-05T18:14:39Z | start | T0: timer started | Section 4 |
| 2026-12-05T18:15:33Z | start | T1: prompt sent (one line, SPEC.md attached; time from opencode session) | Section 5 |
| 2026-12-05T18:17:33Z | clarification | Quoted spec §1 + §4 (build scope), §2 Database/Auth/Rich text rows (library choices), §6 Automated tests (verification depth), typed as "own answer" on each tab | Agent asked 3 questions in one form |
| 2026-12-05T19:08:17Z | stop | T2: opencode reported "The build is complete and pushed to origin/main" | Complete (time of its final message, from the session) |
| 2026-12-05T19:36:21Z | fix | Acceptance: lib/mailtrap.ts listSendingDomains now reads the {data:[...]} response (one line, clean clone only) | provision crashed: domains.find is not a function; Criteria §2 lets the tester finish provisioning |
| 2026-12-05T20:06:21Z | note | Mailtrap verified the sending domain on its own schedule (no button pressed), 22 s before provision timed out at 20:06:43Z | Item 11 recorded as fail |
| 2026-12-05T20:10:16Z | note | Domain compliance_status missing_company_info: Mailtrap account had no company information. Shared-account setup gap, filled by the tester; not counted against the build | Setup doc §5/§8 updated |
| 2026-12-05T20:24:32Z | fix | Acceptance: set the tunnel ingress by API (app-baseline-r1b.freewayninja.com -> http://app:3000, then 404) and restarted the cloudflared container to pick it up | provision created the tunnel and CNAME but never its ingress rule, so the public URL returned 503; Criteria §2 |
| 2026-12-05T20:34:09Z | fix | Acceptance (option 2, diagnostic): lib/transport/mailtrap.ts createInbox stores String(inbox.id) and reads the API field address (app read email_address) | Sign-up 500 in Mailtrap mode (numeric inbox id into a string column); items 14-16 stay Blocked for scoring |
| 2026-12-05T20:40:50Z | note | Item 15: Gmail replies reached Mailtrap but not the app; webhook handler requests a wrong message path (404). Item 16: poller crashes on the {data:[...]} list response. Both recorded as fail, not patched | Acceptance |
| 2026-12-05T20:52:17Z | fix | Acceptance item 18: teardown (dry run and real) found 0 resources; tester removed the trial resources by API: webhook, inbound folder and inbox, 6 DNS records, tunnel, sending domain, and the inbound-mailtrap.io demo domain Mailtrap added | No manifest (provision timed out) and no mailtrial:<slug> comments on DNS records; restores the shared accounts for the next trial |
| 2026-12-05T21:15:35Z | note | G4 (secrets) check passed: none of the 6 trial secrets (Cloudflare, Mailtrap, webhook, tunnel, Forgejo, OpenRouter) in the raw session, the repo worktree or the pushed evidence | Secrets check |
