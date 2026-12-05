import { chromium } from '/home/ubuntu/mailtrial-baseline-r1/node_modules/playwright/index.mjs';
const B = 'http://localhost:3000', PW = 'acceptance-pass-123', out = (...a) => console.log(...a);
const browser = await chromium.launch();
async function login(lp) { const ctx = await browser.newContext(); const p = await ctx.newPage();
  await p.goto(B + '/login'); await p.getByLabel('Address', { exact: true }).fill(lp); await p.getByLabel('Password', { exact: true }).fill(PW);
  await p.getByRole('button', { name: /Sign in/ }).click(); await p.waitForURL(/inbox/, { timeout: 15000 }); await p.waitForTimeout(1500); return p; }
const call = (p, method, url, body) => p.evaluate(async ([m, u, b]) => { const c = (await (await fetch('/api/csrf')).json()).csrf;
  const r = await fetch(u, { method: m, headers: { 'Content-Type': 'application/json', 'x-csrf-token': c }, body: b ? JSON.stringify(b) : undefined }); let j = null; try { j = await r.json(); } catch {} return { status: r.status, body: j }; }, [method, url, body]);
const a = await login('alice'), b = await login('bob');
out('alice contacts q=bo:', JSON.stringify((await call(a, 'GET', '/api/contacts?q=bo&savedFirst=true')).body).slice(0, 300));
out('alice all contacts:', JSON.stringify((await call(a, 'GET', '/api/contacts')).body).slice(0, 400));
const bm = (await call(b, 'GET', '/api/messages?folder=inbox')).body.items[0]; const labs = (await call(b, 'GET', '/api/labels')).body; const lid = (labs.items || labs)[0]?.id;
const r = await call(b, 'POST', '/api/messages/actions?action=label', { ids: [bm.id], labelId: lid }); out('apply label via ?action=label:', r.status, JSON.stringify(r.body));
out('bob msg labels now:', JSON.stringify((await call(b, 'GET', '/api/messages/' + bm.id)).body.labels));
await browser.close();
