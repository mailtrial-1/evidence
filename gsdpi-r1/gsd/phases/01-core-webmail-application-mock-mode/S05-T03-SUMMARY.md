---
id: T03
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

# T03: Added GET /api/messages/:id/compose returning reply/reply-all/forward prefill from a Prisma owner-scoped read of the raw Message row

**Added GET /api/messages/:id/compose returning reply/reply-all/forward prefill from a Prisma owner-scoped read of the raw Message row**

## What Happened

Implemented the compose-prefill endpoint at `src/app/api/messages/[id]/compose/route.ts` as a `force-dynamic` GET route handler. Auth runs first via `getSessionUser()` (401 when null). The handler awaits the Next 16 async `params`, then reads the raw Message row with `prisma.message.findFirst({ where: { id, userId: user.id }, include: { attachments: true } })` — the `userId` scoping is the security boundary, so foreign and absent ids both return 404 (indistinguishable, avoiding any cross-user leak). It recovers the JSON-implemented columns that the S02 `ThreadMessage` read surface deliberately omits (`to`/`cc`/`references` via a local `parseJsonArray`, plus raw `inReplyTo`/`replyTo`/`from`/`rfcMessageId`), and assembles a `ComposePrefillSource` (with `sentAt`/`receivedAt` Date and `htmlSanitized`/`text`). The sender's own address is derived the same way S03/S05-T02 resolve identity: `${user.localPart.toLowerCase()}@${env.MOCK_INBOUND_DOMAIN}`. `mode` is parsed from `?mode=` (reply-all|forward, else reply), then `buildComposePrefill` from `@/lib/mail/reply` produces subject/recipients/quoted HTML/threading headers. The response is 200 JSON with `subject`, `to`, `cc`, `quotedHtml`, `inReplyTo`, `references`, and `forwardAttachments` (attachment id/filename/contentType only for forward) — `inReplyTo` is omitted by JSON.stringify when undefined so the client treats absent as "not a reply". This is a safe GET method, so no `assertCsrfSafe` is applied.

## Verification

Ran `npx tsc --noEmit` over the full project; it exited 0 with no errors, confirming the route compiles under strict mode with Next 16 async params (`params: Promise<{ id: string }>`) and that the `env`/`buildComposePrefill`/`ComposePrefillSource` imports resolve. End-to-end reachability (200 found vs 404 foreign) is covered by T07 smoke per the slice plan; no dedicated route test file is required because the quoting/threading/recipient logic lives in the T01-tested pure module `src/lib/mail/reply.ts` (36 passing tests).

## Verification Evidence

| # | Command | Exit Code | Verdict | Duration |
|---|---------|-----------|---------|----------|
| 1 | `npx tsc --noEmit` | 0 | passed | 3818ms |

## Deviations

None.

## Known Issues

None.

## Files Created/Modified

None.
<!-- gsd:state-version=285:1 -->
