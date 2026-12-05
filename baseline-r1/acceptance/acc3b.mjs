import { chromium } from '/home/ubuntu/mailtrial-baseline-r1/node_modules/playwright/index.mjs';
const B = 'http://localhost:3000', PW = 'acceptance-pass-123', out = (...a) => console.log(...a);
const browser = await chromium.launch();
async function login(lp) { const ctx = await browser.newContext(); const p = await ctx.newPage();
  await p.goto(B + '/login'); await p.getByLabel('Address', { exact: true }).fill(lp); await p.getByLabel('Password', { exact: true }).fill(PW);
  await p.getByRole('button', { name: /Sign in/ }).click(); await p.waitForURL(/inbox/, { timeout: 15000 }); return p; }
const api = (p, path) => p.evaluate(async (u) => (await fetch(u)).json(), path);
const b = await login('bob');
for (const f of ['sent', 'drafts']) { const r = await api(b, '/api/messages?folder=' + f); out('bob', f, JSON.stringify(r.items?.map(m => ({ s: m.subject, st: m.status, err: m.error, to: m.to, thread: m.threadId.slice(-5) })))); }
await browser.close();
