---
id: T01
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

# T01: Added DB-free reply/reply-all/forward composition helpers (src/lib/mail/reply.ts) with 36 passing unit tests covering FR-13 Reply-To routing, prefix-once subjects, RFC 5322 In-Reply-To/References, and HTML-safe quoting.

**Added DB-free reply/reply-all/forward composition helpers (src/lib/mail/reply.ts) with 36 passing unit tests covering FR-13 Reply-To routing, prefix-once subjects, RFC 5322 In-Reply-To/References, and HTML-safe quoting.**

## What Happened

Created src/lib/mail/reply.ts — a pure, DB-free module (no `prisma`, `next/*`, or `server-only` imports; sole dependency is `extractEmail` from ./transport) that mirrors transport.ts's "pure shared helpers" pattern. It exports the full surface in the task plan: escapeHtml, withReplyPrefix, buildInReplyTo, buildReferences, resolveReplyTarget, buildReplyRecipients, quoteOriginal, ReplyMode, ComposePrefillSource/ComposePrefill, and buildComposePrefill.

Key semantics implemented exactly as specified: withReplyPrefix strips ALL leading case-insensitive Re:/Fwd: prefixes (whitespace-tolerant, repeated) then prepends one "Re: "/"Fwd: " (so "Re: Re: Fwd: x"→"Re: x", "Fwd: x"+re→"Re: x", blank→"Re: "); it does NOT reuse normalizeSubject (which lowercases for grouping). buildReferences returns a unique, order-preserving chain with the parent rfcMessageId appended last and empties filtered. quoteOriginal emits a <blockquote> whose first child is an "On <date>, <from> wrote:" divider (date = (sentAt ?? receivedAt ?? now).toUTCString(), from escaped) followed by the already-sanitized html verbatim (preferred) or escapeHtml(text), else empty. buildComposePrefill combines these: forward → Fwd: subject, empty to/cc, no inReplyTo, empty references; reply/reply-all → Re: subject, recipients from buildReplyRecipients, inReplyTo (only when rfcMessageId present), and the references chain.

One deliberate correction to honor FR-13: the plan's literal buildComposePrefill formula passed only {to, cc, from} to buildReplyRecipients (dropping replyTo), so I added an optional replyTo field to buildReplyRecipients and threaded source.replyTo through. The reply target is now resolveReplyTarget(replyTo || from); in reply-all, the original sender (from) correctly stays in cc when Reply-To overrides the target. I also mapped the ComposePrefillSource field htmlSanitized → quoteOriginal's `html` param (the plan said `quoteOriginal(source, now)` but the source shape uses htmlSanitized).

## Verification

Ran `npx vitest run src/lib/mail/reply.test.ts` — 36/36 tests pass (1 file). Independent of that, `npx tsc --noEmit` produced zero diagnostics referencing reply.ts, and a grep confirmed the module's only import is `extractEmail` from `./transport` (no prisma/next/server-only), satisfying the DONE-WHEN import constraint.

## Verification Evidence

| # | Command | Exit Code | Verdict | Duration |
|---|---------|-----------|---------|----------|
| 1 | `npx vitest run src/lib/mail/reply.test.ts` | 0 | passed | 1255ms |

## Deviations

None.

## Known Issues

None.

## Files Created/Modified

None.
<!-- gsd:state-version=285:1 -->
