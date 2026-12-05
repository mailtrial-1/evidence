import { chromium } from '/home/ubuntu/mailtrial-baseline-r1/node_modules/playwright/index.mjs';
const B = 'http://localhost:3000', PW = 'acceptance-pass-123', out = (...a) => console.log(...a);
const browser = await chromium.launch();
async function login(lp) { const ctx = await browser.newContext(); const p = await ctx.newPage();
  await p.goto(B + '/login'); await p.getByLabel('Address', { exact: true }).fill(lp); await p.getByLabel('Password', { exact: true }).fill(PW);
  await p.getByRole('button', { name: /Sign in/ }).click(); await p.waitForURL(/inbox/, { timeout: 15000 }); await p.waitForTimeout(1500); return p; }
const get = (p, u) => p.evaluate(async (u) => (await fetch(u)).json(), u);
const a = await login('alice'), b = await login('bob');
const s = (await get(a, '/api/messages?folder=sent')).items; for (const m of s) { const f = await get(a, '/api/messages/' + m.id); out(m.subject, 'keys:', Object.keys(f).join(','), '| attachments:', JSON.stringify(f.attachments ?? f.message?.attachments ?? f.thread?.messages?.map(x => x.attachments)).slice(0, 200)); }
const bm = (await get(b, '/api/messages?folder=inbox')).items[0];
await b.goto(B + '/thread/' + bm.threadId); await b.waitForTimeout(2000);
out('thread buttons:', JSON.stringify(await b.locator('button').evaluateAll(bs => bs.map(x => (x.innerText || x.getAttribute('aria-label') || x.title || '').trim()).filter(Boolean))));
await b.goto(B + '/inbox'); await b.waitForTimeout(2000);
out('inbox buttons:', JSON.stringify(await b.locator('button').evaluateAll(bs => bs.map(x => (x.innerText || x.getAttribute('aria-label') || x.title || '').trim()).filter(Boolean))));
await browser.close();
