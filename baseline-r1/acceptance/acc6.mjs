import { chromium } from '/home/ubuntu/mailtrial-baseline-r1/node_modules/playwright/index.mjs';
const B = 'http://localhost:3000', PW = 'acceptance-pass-123', out = (...a) => console.log(...a);
const browser = await chromium.launch();
async function login(lp) { const ctx = await browser.newContext(); const p = await ctx.newPage();
  await p.goto(B + '/login'); await p.getByLabel('Address', { exact: true }).fill(lp); await p.getByLabel('Password', { exact: true }).fill(PW);
  await p.getByRole('button', { name: /Sign in/ }).click(); await p.waitForURL(/inbox/, { timeout: 15000 }); await p.waitForTimeout(1500); return p; }
const call = (p, method, url, body) => p.evaluate(async ([m, u, b]) => { const c = (await (await fetch('/api/csrf')).json()).csrf;
  const r = await fetch(u, { method: m, headers: { 'Content-Type': 'application/json', 'x-csrf-token': c }, body: b ? JSON.stringify(b) : undefined }); let j = null; try { j = await r.json(); } catch {} return { status: r.status, body: j }; }, [method, url, body]);
const a = await login('alice'), b = await login('bob');
// item 7 UI
await a.goto(B + '/compose'); await a.waitForTimeout(1500); await a.getByLabel('To', { exact: true }).pressSequentially('bo', { delay: 120 }); await a.waitForTimeout(2000);
out('ITEM7 UI shows bob suggestion:', await a.getByText('bob@mock.inbound-mailtrap.io').count() > 0); await a.screenshot({ path: '/tmp/acc/a-autocomplete.png' });
// item 6 label via applyLabel
const bm = (await call(b, 'GET', '/api/messages?folder=inbox')).body.items[0]; const labs = (await call(b, 'GET', '/api/labels')).body; const lid = (labs.items || labs)[0]?.id;
const r = await call(b, 'POST', '/api/messages/actions?action=applyLabel', { ids: [bm.id], labelId: lid }); out('ITEM6 label via API applyLabel:', r.status, '| labels:', JSON.stringify((await call(b, 'GET', '/api/messages/' + bm.id)).body.labels?.map(x => x.label?.name)));
// item 8: Alice has used some sends today; send single-recipient mails until refused (cap 25)
let q = (await call(a, 'GET', '/api/quota')).body; out('ITEM8 quota start:', JSON.stringify(q));
let n = 0, refused = null;
for (let i = 0; i < 30; i++) { const s = await call(a, 'POST', '/api/send', { to: ['carol.external@example.org'], subject: 'cap test ' + i, html: '<p>cap</p>' }); if (s.status >= 400) { refused = s; break; } n++; }
out('  sends accepted before refusal:', n, '| refusal:', refused?.status, JSON.stringify(refused?.body));
q = (await call(a, 'GET', '/api/quota')).body; out('  quota now:', JSON.stringify(q));
// UI message on compose
await a.goto(B + '/compose'); await a.waitForTimeout(1500); out('  compose shows remaining:', ((await a.locator('body').innerText()).match(/\d+ of \d+[^\n]*/) || ['none'])[0]);
await a.getByLabel('To', { exact: true }).fill('carol.external@example.org'); await a.getByLabel('Subject', { exact: true }).fill('26th via UI'); await a.getByTestId('editor').fill('over cap');
await a.getByRole('button', { name: 'Send' }).click(); await a.waitForTimeout(1500); out('  UI refusal text:', ((await a.locator('body').innerText()).match(/[^\n]*(cap|limit|remaining|reset)[^\n]*/i) || ['none'])[0]);
// admin raises Alice's cap
await a.goto(B + '/admin'); await a.waitForTimeout(2500); out('  admin page:\n' + (await a.locator('main').innerText().catch(() => a.locator('body').innerText())).slice(0, 700));
await a.screenshot({ path: '/tmp/acc/a-admin.png', fullPage: true });
await browser.close();
