import { chromium } from '/home/ubuntu/mailtrial-baseline-r1/node_modules/playwright/index.mjs';
const B = 'http://localhost:3000', PW = 'acceptance-pass-123', out = (...a) => console.log(...a);
const browser = await chromium.launch(); const a = await (await browser.newContext()).newPage();
await a.goto(B + '/login'); await a.getByLabel('Address', { exact: true }).fill('alice'); await a.getByLabel('Password', { exact: true }).fill(PW);
await a.getByRole('button', { name: /Sign in/ }).click(); await a.waitForURL(/inbox/);
const call = (method, url, body) => a.evaluate(async ([m, u, b]) => { const c = (await (await fetch('/api/csrf')).json()).csrf;
  const r = await fetch(u, { method: m, headers: { 'Content-Type': 'application/json', 'x-csrf-token': c }, body: b ? JSON.stringify(b) : undefined }); let j = null; try { j = await r.json(); } catch {} return { status: r.status, body: j }; }, [method, url, body]);
const me = (await call('GET', '/api/auth/me')).body;
for (const action of ['cap', 'setCap', 'dailyCap']) { const r = await call('POST', '/api/admin', { action, id: me.id, cap: 30 }); out('raise cap action=' + action + ':', r.status, JSON.stringify(r.body)); if (r.status < 400) break; }
const s = await call('POST', '/api/send', { to: ['carol.external@example.org'], subject: 'after raise', html: '<p>ok</p>' }); out('send after raise:', s.status, JSON.stringify(s.body).slice(0, 150));
await browser.close();
