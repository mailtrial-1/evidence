# loki-mode smoke (2026-12-13) — reconstructed record

VM-side logs were lost: the archive copy failed and the VM was reverted in the same command (assistant mistake).
This is reconstructed from the tester's pasted terminal output and the assistant's tool outputs in the Claude session transcript.

Attempt 1 (02:00:32Z): exit 2 before any model call — "provider CLI 'claude' is not on PATH" despite --provider opencode
(loki bug: provider/model commented out of run.started in supervisor.ts; preflight falls back to claude). `loki route start ... --model` refused.
One telemetry "installed" event likely sent (loki --version ran before DO_NOT_TRACK was exported).

Attempt 2 (02:04:19Z–02:06:07Z), script v2 with LOKI_CLAUDE_CLI tripwire:
- run e10-20261213T020419Z-5854, Outcome PARTIAL (exit 6), implement 1m44s, total 1m46s
- branch loki/e10-20261213T020419Z-5854, commit f45c31d "loki: Hello": hello.js (+7), hello.test.js (+11)
- on the branch: node hello.js -> 5; node --test -> 2 pass, 0 fail
- receipt sha256:1df627b8de1da8f0f13102cdeeeb375df8c8e4b4b43f882d34ba0438ec4836e4, SIGNED (kid c1gC404l...),
  Provider: opencode (openrouter/deepseek/deepseek-v4-pro-0813), Cost "partial: $0.0007 for 1 of 2 sessions"
- tripwire: 2x "auth status" at 02:04:20Z; no claude process seen
- dashboard did not start; "no test runner Loki can use was found" warning at start
- smoke key spend $0.02, OpenRouter Activity: only V4 Pro 0813 and V4.1 Flash 1017 (tester)
