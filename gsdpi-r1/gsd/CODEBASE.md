# Codebase Map

Generated: 2026-12-09T00:14:52Z | Files: 107 | Described: 0/107
<!-- gsd:codebase-meta {"generatedAt":"2026-12-09T00:14:52Z","fingerprint":"5681ec935ff546e25c390964dc64911fc41836ac","fileCount":107,"truncated":false} -->

### (root)/
- `.dockerignore`
- `.env.example`
- `.gitignore`
- `AGENTS.md`
- `docker-compose.yml`
- `docker-entrypoint.sh`
- `Dockerfile`
- `next-env.d.ts`
- `next.config.ts`
- `package-lock.json`
- `package.json`
- `playwright.config.ts`
- `postcss.config.mjs`
- `SPEC.md`
- `tsconfig.json`
- `vitest.config.ts`

### e2e/
- `e2e/auth.spec.ts`
- `e2e/mailbox.spec.ts`
- `e2e/organize.spec.ts`
- `e2e/reply-forward-drafts.spec.ts`
- `e2e/send.spec.ts`

### prisma/
- `prisma/schema.prisma`
- `prisma/seed.ts`

### prisma/migrations/
- `prisma/migrations/migration_lock.toml`

### prisma/migrations/20261208060635_init/
- `prisma/migrations/20261208060635_init/migration.sql`

### prisma/migrations/20261208120000_add_fts5/
- `prisma/migrations/20261208120000_add_fts5/migration.sql`

### public/
- `public/robots.txt`

### src/app/
- `src/app/globals.css`
- `src/app/layout.tsx`
- `src/app/page.tsx`

### src/app/(auth)/login/
- `src/app/(auth)/login/page.tsx`

### src/app/(auth)/signup/
- `src/app/(auth)/signup/page.tsx`

### src/app/api/attachments/[attachmentId]/
- `src/app/api/attachments/[attachmentId]/route.ts`

### src/app/api/auth/login/
- `src/app/api/auth/login/route.ts`

### src/app/api/auth/logout/
- `src/app/api/auth/logout/route.ts`

### src/app/api/auth/me/
- `src/app/api/auth/me/route.ts`

### src/app/api/auth/signup/
- `src/app/api/auth/signup/route.ts`

### src/app/api/compose/quota/
- `src/app/api/compose/quota/route.ts`

### src/app/api/dev/mock-inbound/
- `src/app/api/dev/mock-inbound/route.ts`

### src/app/api/drafts/
- `src/app/api/drafts/route.ts`

### src/app/api/drafts/[id]/
- `src/app/api/drafts/[id]/route.ts`

### src/app/api/events/
- `src/app/api/events/route.ts`

### src/app/api/labels/
- `src/app/api/labels/route.ts`

### src/app/api/labels/[id]/
- `src/app/api/labels/[id]/route.ts`

### src/app/api/mailbox/
- `src/app/api/mailbox/route.ts`

### src/app/api/messages/[id]/compose/
- `src/app/api/messages/[id]/compose/route.ts`

### src/app/api/messages/[id]/label/
- `src/app/api/messages/[id]/label/route.ts`

### src/app/api/messages/[id]/read/
- `src/app/api/messages/[id]/read/route.ts`

### src/app/api/messages/[id]/restore/
- `src/app/api/messages/[id]/restore/route.ts`

### src/app/api/messages/[id]/star/
- `src/app/api/messages/[id]/star/route.ts`

### src/app/api/messages/[id]/trash/
- `src/app/api/messages/[id]/trash/route.ts`

### src/app/api/messages/bulk/
- `src/app/api/messages/bulk/route.ts`

### src/app/api/messages/empty-trash/
- `src/app/api/messages/empty-trash/route.ts`

### src/app/api/messages/send/
- `src/app/api/messages/send/route.ts`

### src/app/api/threads/[id]/
- `src/app/api/threads/[id]/route.ts`

### src/app/api/threads/[id]/read/
- `src/app/api/threads/[id]/read/route.ts`

### src/app/compose/
- `src/app/compose/page.tsx`

### src/app/drafts/
- `src/app/drafts/page.tsx`

### src/app/mailbox/
- `src/app/mailbox/page.tsx`

### src/app/threads/[id]/
- `src/app/threads/[id]/page.tsx`

### src/components/mail/
- `src/components/mail/MessageHtml.tsx`

### src/lib/
- *(25 files: 25 .ts)*

### src/lib/mail/
- `src/lib/mail/fts.test.ts`
- `src/lib/mail/index.ts`
- `src/lib/mail/ingest.test.ts`
- `src/lib/mail/ingest.ts`
- `src/lib/mail/mock.test.ts`
- `src/lib/mail/mock.ts`
- `src/lib/mail/organize.test.ts`
- `src/lib/mail/organize.ts`
- `src/lib/mail/perf.test.ts`
- `src/lib/mail/query.test.ts`
- `src/lib/mail/query.ts`
- `src/lib/mail/reply.test.ts`
- `src/lib/mail/reply.ts`
- `src/lib/mail/search.test.ts`
- `src/lib/mail/search.ts`
- `src/lib/mail/threading.test.ts`
- `src/lib/mail/transport.test.ts`
- `src/lib/mail/transport.ts`

### src/types/
- `src/types/server-only.d.ts`

### test/
- `test/db.ts`
- `test/server-only.ts`
