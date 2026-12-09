---
id: T05
parent: S02
milestone: M001
key_files:
  - src/lib/sse.ts
  - src/app/api/events/route.ts
  - src/lib/sse.test.ts
key_decisions:
  - SSE stream construction lives in a pure `src/lib/sse.ts` `createEventStream` (no `next/headers`), keeping the streaming logic unit-testable via the `ReadableStream` reader while session resolution stays in the thin route (S01 pattern).
  - Heartbeat uses a `: ping` SSE comment frame, default 15s, configurable via `heartbeatMs` for fast tests.
  - `enqueue` failures (closed/disconnected stream) trigger `teardown()` (unsubscribe + clearInterval) rather than surfacing an uncaught throw.
duration:
verification_result: passed
completed_at:
blocker_discovered: false
---

# T05: Added a testable SSE stream helper (createEventStream) that serializes bus events into SSE frames with a configurable heartbeat and clean teardown, plus a thin GET /api/events route streaming to the session user.

**Added a testable SSE stream helper (createEventStream) that serializes bus events into SSE frames with a configurable heartbeat and clean teardown, plus a thin GET /api/events route streaming to the session user.**

## What Happened

Built T05 in three files. `src/lib/sse.ts` exports `createEventStream(userId, opts?)` returning a `ReadableStream<Uint8Array>`: on `start()` it subscribes via `subscribeToUser(userId, cb)` (from the T03 event bus) and writes each event as `event: <type>\ndata: <JSON>\n\n`; a `: ping\n\n` heartbeat fires on a `setInterval` (default 15s, overridable via `heartbeatMs`); `cancel()` runs a single `teardown()` that clears the interval and unsubscribes. Both `enqueue` sites are wrapped in try/catch so a mid-flight disconnect (stream closed → `enqueue` throws) triggers teardown instead of an uncaught error. The helper is deliberately free of `next/headers` so it is unit-testable by driving the reader directly.

`src/app/api/events/route.ts` is a thin `GET` with `export const dynamic = "force-dynamic"`: `getSessionUser()` → 401 if null, else `new Response(createEventStream(user.id), {...})` with `text/event-stream`, `no-store`, `keep-alive`, and `X-Accel-Buffering: no`.

`src/lib/sse.test.ts` drives the reader to assert: (1) a `message.new` for the matching user serializes to the exact SSE frame; (2) a different user's event is not delivered; (3) a `: ping` heartbeat appears on a short interval; (4) `cancel()` closes the stream (next `read()` resolves `done:true` with no value). No Next `next/headers` context is exercised in the helper (session resolution stays in the route, matching S01's "test the lib directly" pattern).

## Verification

`npx tsc --noEmit` exits 0 (clean type-check, no errors). `npx vitest run src/lib/sse.test.ts` passes 4/4 tests (frame serialization, cross-user isolation, heartbeat, cancel closure). The plan's Done-condition command set is satisfied.

## Verification Evidence

| # | Command | Exit Code | Verdict | Duration |
|---|---------|-----------|---------|----------|
| 1 | `npx tsc --noEmit` | 0 | passed | 2862ms |
| 2 | `npx vitest run src/lib/sse.test.ts` | 0 | passed | 1495ms |

## Deviations

None.

## Known Issues

None.

## Files Created/Modified

- `src/lib/sse.ts`
- `src/app/api/events/route.ts`
- `src/lib/sse.test.ts`
<!-- gsd:state-version=285:1 -->
