---
id: T01
parent: S02
milestone: M001
key_files:
  - src/lib/sanitize.ts
  - src/lib/mail/ingest.ts
  - src/lib/sanitize.test.ts
  - package.json
  - package-lock.json
key_decisions:
  - Adopted isomorphic-dompurify 4.10.0 + jsdom 31.0.1 (engines ^22.22.2 || ^24.15.0 || >=26); kept node:22-slim (no pin) since it tracks latest 22.x ≥ 22.22.2.
  - Restrictive ALLOWED_TAGS/ALLOWED_ATTR allowlist; DOMPurify blocks on* and javascript: URLs by default and strips style/id/class via the allowlist.
  - Remote images neutralized by an afterSanitizeAttributes hook rewriting img src → data-original-src (no active src), restorable client-side by the T06 'Show images' control.
duration:
verification_result: passed
completed_at:
blocker_discovered: false
---

# T01: Wired an isomorphic-dompurify (DOMPurify-on-jsdom) sanitizeHtml pipeline into the inbound ingest seam, neutralizing scripts/event handlers/javascript: URLs and disabling remote images.

**Wired an isomorphic-dompurify (DOMPurify-on-jsdom) sanitizeHtml pipeline into the inbound ingest seam, neutralizing scripts/event handlers/javascript: URLs and disabling remote images.**

## What Happened

Implemented the D004 ingest-seam sanitization choke point. Added `isomorphic-dompurify@4.10.0` and `jsdom@31.0.1` as runtime deps (both engines `^22.22.2 || ^24.15.0 || >=26`; local Node v22.23.5 satisfies). Created `src/lib/sanitize.ts` exporting `sanitizeHtml(html)` on DOMPurify with a restrictive `ALLOWED_TAGS`/`ALLOWED_ATTR` allowlist (safe formatting tags only; no scripts/forms/frames; `style`/`id`/`class` excluded) and a module-level `afterSanitizeAttributes` hook that rewrites `img[src^=http(s)://]` (and protocol-relative `//`) into `data-original-src` with the `src` removed, so no remote fetch fires until T06's "Show images" restores it. Wired it into `src/lib/mail/ingest.ts`: `htmlSanitized: payload.html ? sanitizeHtml(payload.html) : null`, leaving the `text` part untouched. Added `src/lib/sanitize.test.ts` (7 cases) covering script removal, onerror/onclick stripping, javascript: href/src neutralization, safe-markup preservation, remote-image rewriting, cid: preservation, and the plain-text path.

Node/Docker check: local Node v22.23.5 satisfies both packages' engines floor. `node:22-slim` (all three FROM lines) tracks the latest 22.x line, which is ≥ 22.22.2, so no pin to `node:22.23-slim` was required.

## Verification

`npx tsc --noEmit` passes (exit 0, no output). `npx vitest run src/lib/sanitize.test.ts` passes (7/7). Existing mail tests still green: `npx vitest run src/lib/mail/ingest.test.ts src/lib/mail/mock.test.ts src/lib/mail/transport.test.ts` passes (21/21), confirming the ingest wire change did not regress idempotency/send/local-delivery.

## Verification Evidence

| # | Command | Exit Code | Verdict | Duration |
|---|---------|-----------|---------|----------|
| 1 | `npx tsc --noEmit` | 0 | passed | 4461ms |
| 2 | `npx vitest run src/lib/sanitize.test.ts` | 0 | passed | 1807ms |
| 3 | `npx vitest run src/lib/mail/ingest.test.ts src/lib/mail/mock.test.ts src/lib/mail/transport.test.ts` | 0 | passed | 10250ms |

## Deviations

None.

## Known Issues

None.

## Files Created/Modified

- `src/lib/sanitize.ts`
- `src/lib/mail/ingest.ts`
- `src/lib/sanitize.test.ts`
- `package.json`
- `package-lock.json`
<!-- gsd:state-version=285:1 -->
