---
id: T06
parent: S05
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

# T06: Added thread-view Reply/Reply-all/Forward links, a message-level Drafts list page, and Drafts nav routing to /drafts.

**Added thread-view Reply/Reply-all/Forward links, a message-level Drafts list page, and Drafts nav routing to /drafts.**

## What Happened

Implemented the three UI surfaces for reply/forward and message-level drafts:

1. `src/app/threads/[id]/page.tsx` — added Reply / Reply-all / Forward controls to the expanded-message action row (alongside Star / Move-to-Trash / Labels), implemented as `<Link href={\`/compose?mode=reply&message=${message.id}\`}>` (and `reply-all` / `forward`) with explicit `aria-label`s ("Reply", "Reply all", "Forward"). They live inside the per-message expanded block, so they render for any expanded message in the thread.

2. New `src/app/drafts/page.tsx` (client component; `export const dynamic = "force-dynamic"`) — fetches `GET /api/drafts` (the message-level list, not the thread list), 401 → redirect `/login`. Renders a `max-w-xl`-style (max-w-3xl) list: one row per draft, a `<Link href={\`/compose?draft=${d.id}\`}>` with subject (fallback "(no subject)"), a `To:` preview (`to.join(", ")`), `snippet`, and localized `createdAt`, plus a Delete button issuing `DELETE /api/drafts/:id` that removes the row on success. Empty state "No drafts.", and a header nav to `/mailbox` and `/compose`.

3. `src/app/mailbox/page.tsx` — special-cased the Drafts entry in the FOLDERS nav: `href={f.key === "drafts" ? "/drafts" : \`/mailbox?folder=${f.key}\`}`, so Drafts no longer routes through the thread list (which is wrong for message-level drafts). Active styling is unchanged since `active = !label && folder === f.key` already evaluates to true for the drafts key.

The compose page (T05) already consumes `?mode=reply|reply-all|forward&message=<id>` and `?draft=<id>`, so these links resolve to working prefill/restore flows; no compose changes were required.

## Verification

`npx tsc --noEmit` passes (exit 0). `npx vitest run` passes 181/181 tests across 21 files (no regressions). Link targets verified by code inspection: thread-view controls resolve to `/compose?mode=reply|reply-all|forward&message=<message id>`; the Drafts folder nav resolves to `/drafts`; the drafts row links resolve to `/compose?draft=<draft id>`. The `/api/drafts` response shape (`{ drafts: DraftListItem[] }`) matches the client's `DraftsResponse` interface. Runtime proof of the Drafts list + delete flow is deferred to T07's smoke per the slice DONE-WHEN.

## Verification Evidence

| # | Command | Exit Code | Verdict | Duration |
|---|---------|-----------|---------|----------|
| 1 | `npx tsc --noEmit` | 0 | passed | 3325ms |
| 2 | `npx vitest run` | 0 | passed | 69799ms |

## Deviations

None.

## Known Issues

None.

## Files Created/Modified

None.
<!-- gsd:state-version=285:1 -->
