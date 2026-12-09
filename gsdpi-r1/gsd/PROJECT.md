# MailTrial — Multi-user webmail on Mailtrap free tier (fixed SDLC reference app)

## What This Is

MailTrial is a multi-user webmail application that sends real outbound email through Mailtrap's Email API and receives real inbound email through Mailtrap Inbound Email, constrained to Mailtrap's free tier. It is the fixed reference implementation used to compare AI SDLC frameworks and software factories: every trial builds this exact spec on this exact stack against one 18-item acceptance checklist. The repository is currently greenfield — no application code exists yet; only `SPEC.md`, `.env` (tester-supplied tokens), and GSD scaffolding.

## Core Value

A user can sign up, compose and send a rich-text email (with attachments) from their own `alice@<slug>.<base>` address, and have replies from real external mailboxes land — threaded, safe-to-read, and searchable — in their inbox with live updates, without any manual Mailtrap or Cloudflare dashboard steps, all within Mailtrap's free-tier limits.

## Project Shape

- **Complexity:** complex
- **Why:** A fixed multi-system build spanning a full webmail UI + persistence, a real third-party mail API (send / inbound / webhook / polling), and Cloudflare infrastructure-as-code (DNS, tunnel, teardown safety); 18 scored acceptance items, 24 functional FRs + 6 NFRs + 5 provisioning FRs.
- **Web stack:** Next.js (App Router) + React + SQLite (Prisma) + TypeScript strict, Docker + docker compose, Vitest + Playwright.

## Current State

Greenfield. No application code, no migrations, no Dockerfile. `SPEC.md` (the authoritative spec) is committed; `.env` holds tester-supplied Mailtrap + Cloudflare tokens (gitignored). The GSD project DB is initialized with zero milestones/slices/tasks.

## Architecture / Key Patterns

- Next.js App Router route handlers for API/webhook/SSE; all mailbox data scoped to the session user.
- `MailTransport` interface (`send`, `createInbox`, `listMessages`, `getMessage`, `getAttachment`) with `MailtrapTransport` and `MockTransport` selected by `MAIL_TRANSPORT=mock|mailtrap`.
- Idempotent `ingestMessage()` (keyed on Mailtrap message id) fed by an HMAC-verified webhook and a background poller; in-process event bus + SSE for live updates.
- Quota guard checked before every send; a usage ledger drives per-user caps and admin usage figures.
- SQLite (Prisma) with FTS5 for search; attachments on a local disk volume, served only to the owning user.

## Capability Contract

See `.gsd/REQUIREMENTS.md` (rendered from the GSD DB). Requirements R001–R032 capture the spec's FR-1…FR-29 and NFR-1…NFR-6 as the explicit capability contract; R040–R044 capture explicit exclusions.

## Milestone Sequence

- [ ] M001: Core Webmail Application (mock mode) — full webmail UI + persistence + MockTransport; acceptance items 1–10.
- [ ] M002: Mailtrap Real Integration — real send + inbound webhook/polling; completes the real-mail leg (items 14–17).
- [ ] M003: Cloudflare Domain & Tunnel Provisioning — provision/status/teardown (FR-25…29); items 11–13, 18 and end-to-end 14–15.