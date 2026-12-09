---
id: T06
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

# T06: Built the Tiptap rich-text compose surface (editor + toolbar + attachments + live "N of N sends left" banner) with navigation links, verified end-to-end in the browser.

**Built the Tiptap rich-text compose surface (editor + toolbar + attachments + live "N of N sends left" banner) with navigation links, verified end-to-end in the browser.**

## What Happened

Installed Tiptap v2 pinned to @tiptap/react@^2.27.3 (starter-kit, extension-underline, extension-link, pm) — the first 2.x line whose @tiptap/react peer deps accept React 19 (^17||^18||^19), and the one exposing useEditor's immediatelyRender option for SSR safety. Created src/app/compose/page.tsx ("use client") with: a useEditor({immediatelyRender:false}) wired to StarterKit + Underline + Link(openOnClick:false) with editorProps.attributes["aria-label"]="Message body" so the contenteditable is targetable by Playwright getByLabel/getByRole; a formatting toolbar (bold/italic/underline/link/bullet/numbered/quote) guarded while editor is null; To/Cc/Bcc/Subject inputs; a multiple-file picker with a live selected-file list + per-file remove; a quota banner that fetches GET /api/compose/quota and renders `${remaining} of ${cap} sends left`; and a Send handler that posts FormData (to/cc/bcc/subject + editor.getHTML() as html + files) to POST /api/messages/send, mapping 429 → used/remaining/reset refusal block, non-2xx → server error, and success → confirmation + form clear + banner refresh. The page also opens an EventSource on /api/events and re-fetches the banner on quota.updated (cross-tab refresh), and a 401 from the quota fetch bounces to /login. Added ProseMirror list/quote/anchor styles to globals.css (Tailwind v4 preflight strips them) and Compose links to the mailbox header and home signed-in section.

## Verification

`npx tsc --noEmit` exits 0. A manual browser smoke test against a fresh migrated SQLite DB confirmed the full loop: sign up Alice+Bob, log in Alice, open /compose (banner "25 of 25 sends left", editor + toolbar + file picker present), fill To=bob@mock.local + subject, type rich text into the labeled editor (produced `<p>This is a rich text body.</p>`), attach a 17-byte file, send → success "Message sent." + banner decremented to "24 of 25 sends left". Logging in Bob showed the message in his inbox ("Inbox (1 unread)", 📎 attachment indicator, subject/body) and the thread view listed the attachment filename/size. Direct DB inspection confirmed 1 sent copy + 1 inbox copy and exactly 1 send + 1 receive usage event.

## Verification Evidence

| # | Command | Exit Code | Verdict | Duration |
|---|---------|-----------|---------|----------|
| 1 | `npx tsc --noEmit` | 0 | pass | 5865ms |
| 2 | `sqlite3 /tmp/mailtrial-smoke.ZYQVBh/smoke.db "SELECT (SELECT count(*) FROM messages WHERE folder='sent') AS sent_copies, (SELECT count(*) FROM messages WHERE folder='inbox') AS inbox_copies, (SELECT count(*) FROM usage_events WHERE kind='send') AS send_events, (SELECT count(*) FROM usage_events WHERE kind='receive') AS receive_events;"` | 0 | pass | 48ms |

## Deviations

None.

## Known Issues

None.

## Files Created/Modified

None.
<!-- gsd:state-version=285:1 -->
