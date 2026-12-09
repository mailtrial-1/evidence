# Requirements

This file is the explicit capability and coverage contract for the project.

## Active

### R001 — Accounts & authentication — sign-up with display name, unique local-part, 12+ char password; login/logout; HTTP-only session with 7-day idle expiry; login rate-limited to 5 failures/15 min/account; first user is admin; sign-up can be disabled (FR-1, FR-3, FR-4).
- Class: core-capability
- Status: active
- Description: Accounts & authentication — sign-up with display name, unique local-part, 12+ char password; login/logout; HTTP-only session with 7-day idle expiry; login rate-limited to 5 failures/15 min/account; first user is admin; sign-up can be disabled (FR-1, FR-3, FR-4).
- Why it matters: Establishes identity, admin bootstrap, and the HTTP-only session boundary every mailbox query depends on.
- Source: spec
- Primary owning slice: M001/S01
- Supporting slices: M001/S06
- Validation: mapped
- Notes: Password hashing: Argon2id or bcrypt.

### R002 — Per-user inbound mailbox — on sign-up create a Mailtrap inbound inbox for the user and store its address; roll back sign-up with a clear error if creation fails (FR-2).
- Class: integration
- Status: active
- Description: Per-user inbound mailbox — on sign-up create a Mailtrap inbound inbox for the user and store its address; roll back sign-up with a clear error if creation fails (FR-2).
- Why it matters: Gives every user a real receiving address plus safe signup rollback semantics.
- Source: spec
- Primary owning slice: M001/S01
- Supporting slices: M002
- Validation: mapped
- Notes: M001: MockTransport.createInbox returns a deterministic mock address; real Mailtrap inbox creation lands in M002.

### R003 — Mailbox organization — Inbox/Drafts/Sent/Starred (virtual)/Trash plus user-created labels; apply/remove labels; star/unstar; move to Trash, restore, Empty Trash; bulk actions on selected messages (FR-5, FR-9).
- Class: core-capability
- Status: active
- Description: Mailbox organization — Inbox/Drafts/Sent/Starred (virtual)/Trash plus user-created labels; apply/remove labels; star/unstar; move to Trash, restore, Empty Trash; bulk actions on selected messages (FR-5, FR-9).
- Why it matters: Core mailbox UX and the object model every other feature acts on.
- Source: spec
- Primary owning slice: M001/S04
- Validation: mapped

### R004 — Message list — sender, subject, snippet, date, unread/star/attachment indicators; 50 per page, newest first (FR-6).
- Class: primary-user-loop
- Status: active
- Description: Message list — sender, subject, snippet, date, unread/star/attachment indicators; 50 per page, newest first (FR-6).
- Why it matters: Primary reading entry point.
- Source: spec
- Primary owning slice: M001/S02
- Validation: mapped

### R005 — Threading — group messages by Message-ID / In-Reply-To / References (Mailtrap thread id used when present); latest expanded, earlier collapsed (FR-7).
- Class: primary-user-loop
- Status: active
- Description: Threading — group messages by Message-ID / In-Reply-To / References (Mailtrap thread id used when present); latest expanded, earlier collapsed (FR-7).
- Why it matters: Correct conversation grouping required by acceptance item 4.
- Source: spec
- Primary owning slice: M001/S02
- Validation: mapped

### R006 — Safe HTML rendering — sanitized HTML rendered in a sandboxed iframe; remote images blocked until "Show images"; plain-text fallback always available (FR-8).
- Class: compliance/security
- Status: active
- Description: Safe HTML rendering — sanitized HTML rendered in a sandboxed iframe; remote images blocked until "Show images"; plain-text fallback always available (FR-8).
- Why it matters: XSS is the top security risk for a webmail app rendering arbitrary inbound mail.
- Source: spec
- Primary owning slice: M001/S02
- Validation: mapped

### R007 — Search — across subject, from/to, body text, and attachment filenames within own mail; filters for folder/label, has-attachment, unread, date range (FTS5) (FR-10).
- Class: core-capability
- Status: active
- Description: Search — across subject, from/to, body text, and attachment filenames within own mail; filters for folder/label, has-attachment, unread, date range (FTS5) (FR-10).
- Why it matters: Finding mail is a core user need; FTS5 sub-500ms target per NFR-5.
- Source: spec
- Primary owning slice: M001/S04
- Validation: mapped

### R008 — Compose & send — To/Cc/Bcc (address autocomplete), subject, rich-text body (bold/italic/underline/links/lists/quote), attachments; From="Display Name <alice@domain>", Reply-To=inbound address; multipart HTML + plain text; store in Sent with Mailtrap message id and delivery status (queued/sent/failed) + Retry on failure (FR-11, FR-12, FR-15).
- Class: primary-user-loop
- Status: active
- Description: Compose & send — To/Cc/Bcc (address autocomplete), subject, rich-text body (bold/italic/underline/links/lists/quote), attachments; From="Display Name <alice@domain>", Reply-To=inbound address; multipart HTML + plain text; store in Sent with Mailtrap message id and delivery status (queued/sent/failed) + Retry on failure (FR-11, FR-12, FR-15).
- Why it matters: The core send loop; multipart correctness and delivery status are acceptance-critical.
- Source: spec
- Primary owning slice: M001/S03
- Supporting slices: M002
- Validation: mapped

### R009 — Reply/Reply-all/Forward — quote the original; set In-Reply-To/References; prefix Re:/Fwd: once; forward carries original attachments; reply routes to the original's Reply-To if present, else From (FR-13).
- Class: primary-user-loop
- Status: active
- Description: Reply/Reply-all/Forward — quote the original; set In-Reply-To/References; prefix Re:/Fwd: once; forward carries original attachments; reply routes to the original's Reply-To if present, else From (FR-13).
- Why it matters: Drives the threaded conversation acceptance items (4, 5).
- Source: spec
- Primary owning slice: M001/S05
- Validation: mapped

### R010 — Drafts — auto-save every 10 seconds and appear in a Drafts folder (FR-14).
- Class: continuity
- Status: active
- Description: Drafts — auto-save every 10 seconds and appear in a Drafts folder (FR-14).
- Why it matters: Prevents data loss mid-compose.
- Source: spec
- Primary owning slice: M001/S05
- Validation: mapped

### R011 — Attachments — up to 10 files, 2 MB total per message; blocked executable types (.exe/.bat/.cmd/.js/.msi/.scr); local disk volume; served only to the owning user; inline images via content_id (FR-16).
- Class: core-capability
- Status: active
- Description: Attachments — up to 10 files, 2 MB total per message; blocked executable types (.exe/.bat/.cmd/.js/.msi/.scr); local disk volume; served only to the owning user; inline images via content_id (FR-16).
- Why it matters: Attachment upload/download under free-tier size limits and owner-scoped serving.
- Source: spec
- Primary owning slice: M001/S03
- Supporting slices: M001/S02
- Validation: mapped

### R012 — Contacts & autocomplete — add/edit/delete name+email; addresses sent-to or received-from auto-added as "recent"; autocomplete matches name/email prefix, saved contacts first (FR-17, FR-18).
- Class: core-capability
- Status: active
- Description: Contacts & autocomplete — add/edit/delete name+email; addresses sent-to or received-from auto-added as "recent"; autocomplete matches name/email prefix, saved contacts first (FR-17, FR-18).
- Why it matters: Address book and compose autocomplete (acceptance item 7).
- Source: spec
- Primary owning slice: M001/S06
- Validation: mapped

### R013 — Live inbox updates — new inbound mail appears in an open view within 5 s of ingestion via SSE; unread count in tab title; SSE reconnects automatically (FR-19).
- Class: continuity
- Status: active
- Description: Live inbox updates — new inbound mail appears in an open view within 5 s of ingestion via SSE; unread count in tab title; SSE reconnects automatically (FR-19).
- Why it matters: The "without refresh" live-update acceptance (item 3).
- Source: spec
- Primary owning slice: M001/S02
- Validation: mapped

### R014 — Minimal admin — list users (name, address, created, sends today/month, status); disable/enable a user; override that user's daily send cap; account-wide usage for today/month vs Mailtrap limits (FR-20, FR-21).
- Class: admin/support
- Status: active
- Description: Minimal admin — list users (name, address, created, sends today/month, status); disable/enable a user; override that user's daily send cap; account-wide usage for today/month vs Mailtrap limits (FR-20, FR-21).
- Why it matters: Admin control and usage visibility (acceptance item 8 cap raise).
- Source: spec
- Primary owning slice: M001/S06
- Validation: mapped

### R015 — Quota controls — per-user daily send cap (default 25 via DEFAULT_DAILY_SEND_CAP, admin-overridable); each To/Cc/Bcc recipient counts as one email; 00:00 UTC reset; refuse-before-send with used/remaining + reset; compose shows "N of 25"; mock mode is the default (FR-22, FR-23, FR-24).
- Class: constraint
- Status: active
- Description: Quota controls — per-user daily send cap (default 25 via DEFAULT_DAILY_SEND_CAP, admin-overridable); each To/Cc/Bcc recipient counts as one email; 00:00 UTC reset; refuse-before-send with used/remaining + reset; compose shows "N of 25"; mock mode is the default (FR-22, FR-23, FR-24).
- Why it matters: Protects the 4,000/month and 150/day free-tier budget; acceptance item 8.
- Source: spec
- Primary owning slice: M001/S03
- Validation: mapped

### R016 — MailTransport abstraction — send/createInbox/listMessages/getMessage/getAttachment behind one interface; MailtrapTransport + MockTransport selected by MAIL_TRANSPORT; MockTransport stores sent mail, delivers local-user mail via ingestMessage, and exposes POST /api/dev/mock-inbound (mock only) (§2 component 3, §4 mock).
- Class: integration
- Status: active
- Description: MailTransport abstraction — send/createInbox/listMessages/getMessage/getAttachment behind one interface; MailtrapTransport + MockTransport selected by MAIL_TRANSPORT; MockTransport stores sent mail, delivers local-user mail via ingestMessage, and exposes POST /api/dev/mock-inbound (mock only) (§2 component 3, §4 mock).
- Why it matters: Keeps the app Mailtrap-agnostic so dev/CI/tests never touch real quota.
- Source: spec
- Primary owning slice: M001/S01
- Supporting slices: M002
- Validation: mapped

### R017 — Idempotent inbound ingestion — ingestMessage() idempotent on Mailtrap message id; webhook and poller both call it; duplicate deliveries are harmless (§4).
- Class: failure-visibility
- Status: active
- Description: Idempotent inbound ingestion — ingestMessage() idempotent on Mailtrap message id; webhook and poller both call it; duplicate deliveries are harmless (§4).
- Why it matters: Guarantees no duplicate mail across webhook + polling overlap.
- Source: spec
- Primary owning slice: M002
- Validation: mapped

### R018 — Real Mailtrap send + retry — Email API transactional send (send.api.mailtrap.io/api/send); store returned message id; 429/5xx retried 3 times with exponential backoff; 4xx permanent failure (§4).
- Class: integration
- Status: active
- Description: Real Mailtrap send + retry — Email API transactional send (send.api.mailtrap.io/api/send); store returned message id; 429/5xx retried 3 times with exponential backoff; 4xx permanent failure (§4).
- Why it matters: Real outbound email path with resilient delivery semantics.
- Source: spec
- Primary owning slice: M002
- Validation: mapped

### R019 — Inbound webhook — POST /api/webhooks/mailtrap HMAC-verified (Mailtrap-Signature, lowercase-hex HMAC-SHA256 of raw body, constant-time compare); reject 401 on mismatch; respond 2xx quickly, enqueue then process (§4).
- Class: compliance/security
- Status: active
- Description: Inbound webhook — POST /api/webhooks/mailtrap HMAC-verified (Mailtrap-Signature, lowercase-hex HMAC-SHA256 of raw body, constant-time compare); reject 401 on mismatch; respond 2xx quickly, enqueue then process (§4).
- Why it matters: Trusts inbound mail only from Mailtrap; acceptance item 17 (bad signature → 401).
- Source: spec
- Primary owning slice: M002
- Validation: mapped

### R020 — Inbound polling fallback — every INBOUND_POLL_SECONDS (default 60, 0 disables), list messages per inbox newer than last cursor and ingest unseen; runs even when webhook configured (§4).
- Class: continuity
- Status: active
- Description: Inbound polling fallback — every INBOUND_POLL_SECONDS (default 60, 0 disables), list messages per inbox newer than last cursor and ingest unseen; runs even when webhook configured (§4).
- Why it matters: Recovers missed webhook deliveries within one interval (acceptance item 16).
- Source: spec
- Primary owning slice: M002
- Validation: mapped

### R021 — Provision — `npm run provision` runs ordered preflight + Mailtrap sending domain + Cloudflare DNS records + tunnel + inbound folder/webhook + `.env` derived values + manifest (FR-25).
- Class: integration
- Status: active
- Description: Provision — `npm run provision` runs ordered preflight + Mailtrap sending domain + Cloudflare DNS records + tunnel + inbound folder/webhook + `.env` derived values + manifest (FR-25).
- Why it matters: Zero-manual-step infrastructure setup; acceptance items 11, 13.
- Source: spec
- Primary owning slice: M003
- Validation: mapped

### R022 — Idempotent & resumable provision — re-running converges on the same state, reuses existing resources, and continues after a partial failure (FR-26).
- Class: operability
- Status: active
- Description: Idempotent & resumable provision — re-running converges on the same state, reuses existing resources, and continues after a partial failure (FR-26).
- Why it matters: Acceptance item 12 (zero changes, zero duplicates on re-run).
- Source: spec
- Primary owning slice: M003
- Validation: mapped

### R023 — Teardown — `npm run teardown` deletes, in reverse order, only resources in the manifest or tagged mailtrial:<slug>; `--dry-run` lists them without deleting; unrelated zone records never touched (FR-27).
- Class: operability
- Status: active
- Description: Teardown — `npm run teardown` deletes, in reverse order, only resources in the manifest or tagged mailtrial:<slug>; `--dry-run` lists them without deleting; unrelated zone records never touched (FR-27).
- Why it matters: Safe cleanup that leaves the zone and shared Mailtrap account intact (acceptance item 18).
- Source: spec
- Primary owning slice: M003
- Validation: mapped

### R024 — Provision status — `npm run provision:status` prints each resource, whether it exists, and its verification state (FR-28).
- Class: failure-visibility
- Status: active
- Description: Provision status — `npm run provision:status` prints each resource, whether it exists, and its verification state (FR-28).
- Why it matters: Observability into provisioning state during long DNS verification.
- Source: spec
- Primary owning slice: M003
- Validation: mapped

### R025 — Secrets handling — tokens never logged or committed; `.env` gitignored (`.env.example` committed); manifest holds resource ids only, no secrets (FR-29).
- Class: compliance/security
- Status: active
- Description: Secrets handling — tokens never logged or committed; `.env` gitignored (`.env.example` committed); manifest holds resource ids only, no secrets (FR-29).
- Why it matters: Prevents credential leakage and satisfies least-privilege scoring.
- Source: spec
- Primary owning slice: M003
- Validation: mapped

### R026 — One-step run — `cp .env.example .env && docker compose up` starts the app on http://localhost:3000 with migrations applied, in mock mode, no other steps (NFR-1).
- Class: launchability
- Status: active
- Description: One-step run — `cp .env.example .env && docker compose up` starts the app on http://localhost:3000 with migrations applied, in mock mode, no other steps (NFR-1).
- Why it matters: Acceptance item 1; proves the build/run loop as a foundational risk.
- Source: spec
- Primary owning slice: M001/S01
- Validation: mapped

### R027 — Responsive — usable at 360 px (phone), 768 px (tablet), 1280 px+ (desktop); phone list and thread are separate screens; compose is full-screen (NFR-2).
- Class: quality-attribute
- Status: active
- Description: Responsive — usable at 360 px (phone), 768 px (tablet), 1280 px+ (desktop); phone list and thread are separate screens; compose is full-screen (NFR-2).
- Why it matters: Acceptance item 10 and cross-device usability.
- Source: spec
- Primary owning slice: M001/S06
- Validation: mapped

### R028 — Accessibility — keyboard-navigable, labelled form controls, visible focus; aim for WCAG 2.1 AA on the main flows (NFR-3).
- Class: quality-attribute
- Status: active
- Description: Accessibility — keyboard-navigable, labelled form controls, visible focus; aim for WCAG 2.1 AA on the main flows (NFR-3).
- Why it matters: Usable by assistive-tech users and matches the spec's stated bar.
- Source: spec
- Primary owning slice: M001/S06
- Validation: mapped

### R029 — Security isolation — user data isolation on every query; CSRF protection on mutating routes; sanitized HTML (no scripts/event handlers/javascript: URLs); secrets only from env; webhook signature required (NFR-4).
- Class: compliance/security
- Status: active
- Description: Security isolation — user data isolation on every query; CSRF protection on mutating routes; sanitized HTML (no scripts/event handlers/javascript: URLs); secrets only from env; webhook signature required (NFR-4).
- Why it matters: Prevents cross-user and code-injection exposure across the app.
- Source: spec
- Primary owning slice: M001/S02
- Supporting slices: M002
- Validation: mapped

### R030 — Performance — mailbox list of 5,000 messages loads in <1 s locally; search returns in <500 ms (NFR-5).
- Class: quality-attribute
- Status: active
- Description: Performance — mailbox list of 5,000 messages loads in <1 s locally; search returns in <500 ms (NFR-5).
- Why it matters: Keeps large mailboxes usable; implies correct indexes and pagination.
- Source: spec
- Primary owning slice: M001/S04
- Validation: mapped

### R031 — Documentation — README covers setup, Mailtrap domain verification, Cloudflare provisioning, status and teardown, env vars, and how to run tests (NFR-6).
- Class: operability
- Status: active
- Description: Documentation — README covers setup, Mailtrap domain verification, Cloudflare provisioning, status and teardown, env vars, and how to run tests (NFR-6).
- Why it matters: The tester follows these steps with zero dashboard clicks; completeness is scored.
- Source: spec
- Primary owning slice: M003
- Validation: mapped

### R032 — Automated test suite — Vitest unit (HTML sanitizer, threading, quota guard, webhook signature check, Reply/Fwd header building) + integration (send→Sent, webhook ingest valid/invalid/duplicate, poller ingest, mock delivery between two users) + Playwright E2E (happy path, desktop + 390 px); `npm test` and `npm run test:e2e` pass from a clean checkout.
- Class: quality-attribute
- Status: active
- Description: Automated test suite — Vitest unit (HTML sanitizer, threading, quota guard, webhook signature check, Reply/Fwd header building) + integration (send→Sent, webhook ingest valid/invalid/duplicate, poller ingest, mock delivery between two users) + Playwright E2E (happy path, desktop + 390 px); `npm test` and `npm run test:e2e` pass from a clean checkout.
- Why it matters: The required verification evidence for all 18 acceptance items, split across milestones.
- Source: spec
- Primary owning slice: M001/S06
- Supporting slices: M001/S02,M001/S03,M001/S05
- Validation: mapped

## Validated

## Deferred

## Out of Scope

### R033 — Out of scope: OAuth/SSO and IMAP/POP/SMTP access for external email clients (§1).
- Class: constraint
- Status: out-of-scope
- Description: Out of scope: OAuth/SSO and IMAP/POP/SMTP access for external email clients (§1).
- Why it matters: Explicit exclusion prevents scope creep.
- Source: spec
- Validation: n/a

### R034 — Out of scope: calendar, scheduled send, and spam filtering beyond what Mailtrap provides (§1).
- Class: anti-feature
- Status: out-of-scope
- Description: Out of scope: calendar, scheduled send, and spam filtering beyond what Mailtrap provides (§1).
- Why it matters: Explicit exclusion prevents scope creep.
- Source: spec
- Validation: n/a

### R035 — Out of scope: Mailtrap Email Sandbox and Email Marketing (§1).
- Class: anti-feature
- Status: out-of-scope
- Description: Out of scope: Mailtrap Email Sandbox and Email Marketing (§1).
- Why it matters: Explicit exclusion prevents scope confusion with the Email API/Inbound Email used in scope.
- Source: spec
- Validation: n/a

### R036 — Out of scope: production hosting — the app runs locally in Docker, with a Cloudflare Tunnel providing a public URL for webhooks (§1).
- Class: constraint
- Status: out-of-scope
- Description: Out of scope: production hosting — the app runs locally in Docker, with a Cloudflare Tunnel providing a public URL for webhooks (§1).
- Why it matters: Fixes the operational model for this reference build.
- Source: spec
- Validation: n/a

### R037 — Out of scope: deleting users — disabling a user keeps their Mailtrap inbox (§4).
- Class: constraint
- Status: out-of-scope
- Description: Out of scope: deleting users — disabling a user keeps their Mailtrap inbox (§4).
- Why it matters: Defines the admin boundary: disable, never delete.
- Source: spec
- Validation: n/a

## Traceability

| ID | Class | Status | Primary owner | Supporting | Proof |
| --- | --- | --- | --- | --- | --- |
| R001 | core-capability | active | M001/S01 | M001/S06 | mapped |
| R002 | integration | active | M001/S01 | M002 | mapped |
| R003 | core-capability | active | M001/S04 | none | mapped |
| R004 | primary-user-loop | active | M001/S02 | none | mapped |
| R005 | primary-user-loop | active | M001/S02 | none | mapped |
| R006 | compliance/security | active | M001/S02 | none | mapped |
| R007 | core-capability | active | M001/S04 | none | mapped |
| R008 | primary-user-loop | active | M001/S03 | M002 | mapped |
| R009 | primary-user-loop | active | M001/S05 | none | mapped |
| R010 | continuity | active | M001/S05 | none | mapped |
| R011 | core-capability | active | M001/S03 | M001/S02 | mapped |
| R012 | core-capability | active | M001/S06 | none | mapped |
| R013 | continuity | active | M001/S02 | none | mapped |
| R014 | admin/support | active | M001/S06 | none | mapped |
| R015 | constraint | active | M001/S03 | none | mapped |
| R016 | integration | active | M001/S01 | M002 | mapped |
| R017 | failure-visibility | active | M002 | none | mapped |
| R018 | integration | active | M002 | none | mapped |
| R019 | compliance/security | active | M002 | none | mapped |
| R020 | continuity | active | M002 | none | mapped |
| R021 | integration | active | M003 | none | mapped |
| R022 | operability | active | M003 | none | mapped |
| R023 | operability | active | M003 | none | mapped |
| R024 | failure-visibility | active | M003 | none | mapped |
| R025 | compliance/security | active | M003 | none | mapped |
| R026 | launchability | active | M001/S01 | none | mapped |
| R027 | quality-attribute | active | M001/S06 | none | mapped |
| R028 | quality-attribute | active | M001/S06 | none | mapped |
| R029 | compliance/security | active | M001/S02 | M002 | mapped |
| R030 | quality-attribute | active | M001/S04 | none | mapped |
| R031 | operability | active | M003 | none | mapped |
| R032 | quality-attribute | active | M001/S06 | M001/S02,M001/S03,M001/S05 | mapped |
| R033 | constraint | out-of-scope | none | none | n/a |
| R034 | anti-feature | out-of-scope | none | none | n/a |
| R035 | anti-feature | out-of-scope | none | none | n/a |
| R036 | constraint | out-of-scope | none | none | n/a |
| R037 | constraint | out-of-scope | none | none | n/a |

## Coverage Summary

- Active requirements: 32
- Mapped to slices: 22
- Validated: 0
- Unmapped active requirements: 0
