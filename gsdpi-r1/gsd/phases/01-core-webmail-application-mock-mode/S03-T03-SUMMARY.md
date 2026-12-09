---
id: T03
parent: S03
milestone: M001
key_files:
  - (none)
key_decisions:
  - (none)
duration:
verification_result: passed
completed_at:
blocker_discovered: false
---

# T03: Added the local-disk attachment store (validateAttachments + path-traversal-safe storeAttachment/readAttachment) and wired ATTACHMENTS_PATH through env/.env.example/Docker, with 11 unit tests.

**Added the local-disk attachment store (validateAttachments + path-traversal-safe storeAttachment/readAttachment) and wired ATTACHMENTS_PATH through env/.env.example/Docker, with 11 unit tests.**

## What Happened

Implemented the S03 attachment validation + storage layer. `src/lib/env.ts` now validates `ATTACHMENTS_PATH` (default `./data/attachments`), documented in `.env.example`, and `docker-compose.yml` maps it to `/data/attachments` on the existing `sqlite-data:/data` named volume so bytes survive container recreation.

`src/lib/attachments.ts` (server-only) adds:
- `validateAttachments(files)` — pure guard enforcing ≤10 files, ≤2 MB total, and blocked executable extensions (`.exe/.bat/.cmd/.js/.msi/.scr`, case-insensitive).
- `storeAttachment(file)` — writes bytes under `env.ATTACHMENTS_PATH` as `<uuid>-<sanitized-filename>` plus a `<basename>.meta.json` sidecar, returning `{filename, contentType, sizeBytes, storagePath, contentId?}` where `storagePath` is a plain basename.
- `readAttachment(storagePath)` — path-traversal-safe resolver (`resolveWithinBase` rejects any path escaping the root) returning `{filename, contentType, content}`, recovering filename/contentType from the sidecar.

Both `storeAttachment`/`readAttachment` accept an optional `baseDir` (default `env.ATTACHMENTS_PATH`); callers use the default, so T04's `send.ts` and T05's download route operate on the real volume, while the test injects a temp dir.

## Verification

`npx tsc --noEmit` — clean (no output). `npx vitest run src/lib/attachments.test.ts` — 11/11 pass (count/size/type rejection, traversal refusal, byte round-trip, contentId preservation). `npx vitest run` (full suite) — 105/105 across 14 files, no regression.

## Verification Evidence

| # | Command | Exit Code | Verdict | Duration |
|---|---------|-----------|---------|----------|
| 1 | `npx tsc --noEmit` | 0 | passed | 4235ms |
| 2 | `npx vitest run src/lib/attachments.test.ts` | 0 | passed | 1553ms |
| 3 | `npx vitest run` | 0 | passed | 28317ms |

## Deviations

None.

## Known Issues

None.

## Files Created/Modified

None.
<!-- gsd:state-version=285:1 -->
