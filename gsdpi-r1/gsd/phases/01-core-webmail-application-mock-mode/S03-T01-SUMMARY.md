---
id: T01
parent: S03
milestone: M001
key_files:
  - package.json
  - package-lock.json
  - src/lib/sanitize.ts
  - src/lib/sanitize.test.ts
  - src/types/server-only.d.ts
  - test/server-only.ts
  - vitest.config.ts
key_decisions:
  - Pinned html-to-text@^9 (ESM) and used the `convert()` entry; added @types/html-to-text@9 because v9 ships no bundled types.
  - Kept htmlToText in src/lib/sanitize.ts (the shared normalize choke point, D004) rather than a new module.
  - Marked the module server-only, with a vitest no-op alias + ambient .d.ts so the real client-bundle guard survives while tests import safely.
duration:
verification_result: passed
completed_at:
blocker_discovered: false
---

# T01: Added html-to-text (v9 ESM) and a server-only htmlToText() that derives readable plain text from HTML, with unit coverage.

**Added html-to-text (v9 ESM) and a server-only htmlToText() that derives readable plain text from HTML, with unit coverage.**

## What Happened

Installed html-to-text@9.0.5 and server-only@0.0.1 as runtime deps plus @types/html-to-text@9.0.4 as a dev dep (html-to-text v9 ships no bundled types). Added `import "server-only"` to src/lib/sanitize.ts and implemented `htmlToText(html)` on top of html-to-text's ESM `convert()` entry point with `wordwrap: false` and an anchor selector that hides identical link hrefs; the result collapses horizontal whitespace, collapses 3+ blank lines to a single blank line, and is trimmed. It stays pure (string in/out, no DOM/DB) and lives in the shared `src/lib/sanitize.ts` normalize module (D004) so inbound (S02) and outbound (S03) derive identical plain text. Extended src/lib/sanitize.test.ts with a new `htmlToText` describe block (4 cases). Two integration fences were required for the `server-only` marker: it ships no type declarations (added ambient `declare module "server-only"`), and its real entry throws outside Next's `react-server` condition (aliased `server-only` → test/server-only.ts no-op in vitest.config.ts), which preserves the real client-bundle guard for the Next build.

## Verification

`npx vitest run src/lib/sanitize.test.ts` → 11/11 passed (7 pre-existing sanitizeHtml + 4 new htmlToText). `npx tsc --noEmit` → clean (no output, exit 0). Output shape confirmed directly: rich HTML flattens to uppercase headings, `* `-prefixed list items, `> ` blockquotes, and `link [href]` anchors; script/style content is dropped; empty and plain strings pass through; whitespace collapses.

## Verification Evidence

| # | Command | Exit Code | Verdict | Duration |
|---|---------|-----------|---------|----------|
| 1 | `npx vitest run src/lib/sanitize.test.ts` | 0 | passed | 1895ms |
| 2 | `npx tsc --noEmit` | 0 | passed | 4837ms |

## Deviations

None.

## Known Issues

None.

## Files Created/Modified

- `package.json`
- `package-lock.json`
- `src/lib/sanitize.ts`
- `src/lib/sanitize.test.ts`
- `src/types/server-only.d.ts`
- `test/server-only.ts`
- `vitest.config.ts`
<!-- gsd:state-version=285:1 -->
