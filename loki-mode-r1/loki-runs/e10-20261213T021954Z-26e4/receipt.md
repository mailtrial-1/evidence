## Loki receipt: FAILED

- Run: e10-20261213T021954Z-26e4
- Verified by: none; ran: 6 targeted test file(s), full suite: vitest, full suite: npm, 1 static check(s)
- Base: 0f5683eef6c9f9c04125762449d86349868883d3  Head: 097d93193c9c404414f862ba7b89ad867a1b6eb3
- receipt_sha256: bfdc38216410f48880ac52750c0296dde6e6a18fb9687129feeb06913af83edd
- Signature: SIGNED (kid iziDWhECKDWH-dWjJwRwn4IAhXutuFKUSUIVOkkbg8Y)
- Provider: opencode (openrouter/deepseek/deepseek-v4-pro-0813)  Cost: partial: $0.0506 for 4 of 5 sessions  Wall: 2964.548s (stages)  Total to seal: 2971.298s

### Agent-independent checks
- fail: full suite: vitest (`npx vitest run`, 3.955s)
- fail: full suite: npm (`npm test --silent`, 3.751s)
- fail: security scan (`secret-scan.sh + secure-scan.py`, 2.255s)

### Agent-authored / advisory checks
- fail: vitest:e2e/happy-path.spec.ts (`npx --no-install vitest run e2e/happy-path.spec.ts`, 2.777s)
- pass: vitest:tests/html.test.ts (`npx --no-install vitest run tests/html.test.ts`, 0.6596666666666667s)
- pass: vitest:tests/integration.test.ts (`npx --no-install vitest run tests/integration.test.ts`, 0.6596666666666667s)
- pass: vitest:tests/quota.test.ts (`npx --no-install vitest run tests/quota.test.ts`, 0.6596666666666667s)
- pass: vitest:tests/threading.test.ts (`npx --no-install vitest run tests/threading.test.ts`, 0.6596666666666667s)
- pass: vitest:tests/webhook.test.ts (`npx --no-install vitest run tests/webhook.test.ts`, 0.6596666666666667s)

### NOT PROVEN
- one reviewer
- conflict claimed by the session and not measured by Loki, so it labels nothing: making the named 'vitest'/'npm test' checks pass persists only if 'vitest.config.ts'/'playwright.config.ts' survive, but they are test-runner config the fence deletes from this run (previous run's 'config_fence.restored' for 'vitest.config.ts'); and failure 1 ('npx --no-install vitest run e2e/happy-path.spec.ts') mis-runs a Playwright spec through Vitest (e2e/happy-path.spec.ts:3), which no code c
- conflict claimed by the session; these failing checks label the run FAILED, as they would with no claim: vitest:e2e/happy-path.spec.ts, full suite: vitest, full suite: npm, security scan
- test configuration changed: package.json
- test configuration changed: .next/standalone/package.json
- ignore rules changed while the run was in progress: .gitignore was added or edited, so git may hide files the run created
- ignored file created during the run, hidden from the diff and the receipt: .next/BUILD_ID, .next/app-build-manifest.json, .next/app-path-routes-manifest.json, .next/build-manifest.json, .next/cache/.previewinfo, .next/cache/.rscinfo, .next/cache/.tsbuildinfo, .next/cache/next-devtools-config.json, .next/cache/webpack/client-development/0.pack.gz, .next/cache/webpack/client-development/1.pack.gz, .next/cache/webpack/client-development/2.pack.gz, .next/cache/webpack/client-development/3.pack.gz, ....
- full suite: vitest ('npx vitest run') not measured on base (its dependency directories link into this checkout, a dependency manifest changed, or the environment changed since intake), so its failures cannot be compared
- full suite: npm ('npm test --silent') not measured on base (its dependency directories link into this checkout, a dependency manifest changed, or the environment changed since intake), so its failures cannot be compared
- runner config changed: package.json (the run could mock the code under test)
- Config fence restored changes to test, build, lint or type config or a lockfile the task did not ask for: playwright.config.ts, tsconfig.json, vitest.config.ts
- scope not determined; all edits committed
- not excused: full suite: vitest ('npx vitest run'): the baseline did not run this command
- not excused: full suite: npm ('npm test --silent'): the baseline did not run this command
- no passing check references a changed symbol and no Wall file ran: AdminUser, AdminData, AdminPage, load, update, Stat, GET, updateSchema, POST, loginSchema, signupSchema, contactSchema, DELETE, inboundSchema, handler, BusEvent, dynamic, start, cancel, labelSchema, draftSchema, schema_, sendSchema, actionSchema, verifySignature, queue, processing, enqueueIngest, drain, processPayload, fetchInboundMessage, toInboundMessage, metadata, RootLayout, User, MsgRow, Home, AuthFlow, submit, MailApp, open...
- kill blocking not enforced
- not pushed: the security scan matched a secret at .env.example (file name looks like a secret file); review it, then push by hand: git push -u origin loki/e10-20261213T021954Z-26e4
- playwright e2e video and trace skipped: the run failed or timed out

### N/A (not applicable, or not selected by risk tier)
- not selected by risk tier: app boot
