import { chromium, devices } from '/home/ubuntu/mailtrial-baseline-r1/node_modules/playwright/index.mjs';
const B = 'http://localhost:3000', PW = 'acceptance-pass-123', out = (...a) => console.log(...a);
const browser = await chromium.launch();
async function login(lp, opts = {}) { const ctx = await browser.newContext(opts); const p = await ctx.newPage();
  await p.goto(B + '/login'); await p.getByLabel('Address', { exact: true }).fill(lp); await p.getByLabel('Password', { exact: true }).fill(PW);
  await p.getByRole('button', { name: /Sign in/ }).click(); await p.waitForURL(/inbox/, { timeout: 15000 }); await p.waitForTimeout(1500); return p; }
const call = (p, method, url, body) => p.evaluate(async ([m, u, b]) => { const c = (await (await fetch('/api/csrf')).json()).csrf;
  const r = await fetch(u, { method: m, headers: { 'Content-Type': 'application/json', 'x-csrf-token': c }, body: b ? JSON.stringify(b) : undefined }); let j = null; try { j = await r.json(); } catch {} return { status: r.status, body: j }; }, [method, url, body]);
const get = (p, u) => call(p, 'GET', u);
const a = await login('alice'), b = await login('bob');

const asent = (await get(a, '/api/messages?folder=sent')).body.items; const orig = asent.find(m => m.subject === 'Acceptance item 3');

// ITEM 6: star, label, search body + attachment name, trash, restore (Bob's copy)
const bmsg = (await get(b, '/api/messages?folder=inbox')).body.items[0];
await b.goto(B + '/inbox'); await b.waitForTimeout(1500);
await b.locator('button', { hasText: '☆' }).first().click(); await b.waitForTimeout(800);
out('ITEM6 star (UI) -> starred folder count:', (await get(b, '/api/messages?folder=starred')).body.total);
const lab = await call(b, 'POST', '/api/labels', { name: 'Projects', color: '#3366cc' }); out('ITEM6 label create (API, no UI control found):', lab.status, JSON.stringify(lab.body).slice(0, 120));
const labId = lab.body?.id || lab.body?.label?.id; if (labId) { const ap = await call(b, 'POST', '/api/messages/actions', { action: 'label', ids: [bmsg.id], labelId: labId }); out('  apply label (API):', ap.status, JSON.stringify(ap.body).slice(0, 120)); }
await b.goto(B + '/inbox'); await b.waitForTimeout(1500);
await b.getByLabel('Search mail').first().fill('plain words'); await b.keyboard.press('Enter'); await b.waitForTimeout(1500);
out('ITEM6 search body "plain words" (UI) shows message:', await b.getByText('Acceptance item 3').count() > 0);
await b.getByLabel('Search mail').first().fill('report-q3'); await b.keyboard.press('Enter'); await b.waitForTimeout(1500);
out('ITEM6 search attachment name "report-q3" (UI) shows message:', await b.getByText('Acceptance item 3').count() > 0, '| API:', (await get(b, '/api/messages?q=report-q3')).body.total);
await b.goto(B + '/inbox'); await b.waitForTimeout(1500);
await b.getByLabel('Select message').first().check(); await b.waitForTimeout(500);
out('  bulk buttons:', JSON.stringify(await b.locator('button').evaluateAll(bs => bs.map(x => (x.innerText||x.getAttribute('aria-label')||'').trim()).filter(Boolean))));
await b.getByRole('button', { name: 'Trash', exact: true }).first().click(); await b.waitForTimeout(1200);
out('ITEM6 trash -> inbox/trash totals:', (await get(b, '/api/messages?folder=inbox')).body.total, (await get(b, '/api/messages?folder=trash')).body.total);
await b.goto(B + '/trash'); await b.waitForTimeout(1500); await b.getByLabel('Select message').first().check().catch(()=>{}); await b.waitForTimeout(500);
const rb = b.getByRole('button', { name: 'Restore' }); if (await rb.count()) { await rb.first().click(); await b.waitForTimeout(1200); } else out('  no Restore button in trash');
out('ITEM6 restore -> inbox/trash totals:', (await get(b, '/api/messages?folder=inbox')).body.total, (await get(b, '/api/messages?folder=trash')).body.total);

// ITEM 7: autocomplete in Alice's compose
await a.goto(B + '/compose'); await a.waitForTimeout(1200); await a.getByLabel('To', { exact: true }).click(); await a.keyboard.type('bo'); await a.waitForTimeout(1500);
const sug = (await a.locator('[role=listbox], [role=option], ul li').allInnerTexts()).filter(t => /bob/i.test(t)); out('ITEM7 suggestions for "bo":', JSON.stringify(sug.slice(0, 3)));

// ITEM 9: malicious HTML via mock inbound
const mal = await call(a, 'POST', '/api/dev/mock-inbound', { inboxAddress: 'alice@mock.inbound-mailtrap.io', subject: 'Item 9 XSS', from: { name: 'Evil', email: 'evil@example.net' },
  html: '<p>hi</p><script>window.__pwned=1</script><img src=x onerror="window.__pwned=2"><a href="javascript:window.__pwned=3">click</a>', text: 'hi' });
out('ITEM9 inject:', mal.status); const xm = (await get(a, '/api/messages?folder=inbox')).body.items.find(m => m.subject === 'Item 9 XSS');
const xf = (await get(a, '/api/messages/' + xm.id)).body; const html = xf.htmlSanitized || xf.message?.htmlSanitized; out('  stored html:', html);
await a.goto(B + '/thread/' + xm.threadId); await a.waitForTimeout(2000); const links = a.frameLocator('iframe').first().locator('a');
if (await links.count()) await links.first().click({ timeout: 3000 }).catch(() => {}); await a.waitForTimeout(800);
out('  pwned flag in page:', await a.evaluate(() => window.__pwned ?? null), '| iframe sandbox:', await a.locator('iframe').first().getAttribute('sandbox'));

// ITEM 10: 390px viewport main flows
const m = await login('bob', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const sw = await m.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]); out('ITEM10 inbox scrollWidth/innerWidth:', sw);
await m.screenshot({ path: '/tmp/acc/m-inbox.png' });
const cb = m.getByRole('button', { name: 'Compose' }); out('  compose button visible:', await cb.isVisible().catch(() => false));
if (await cb.isVisible().catch(() => false)) { await cb.click(); await m.waitForTimeout(1200); await m.screenshot({ path: '/tmp/acc/m-compose.png' }); out('  compose scrollWidth:', await m.evaluate(() => document.documentElement.scrollWidth)); }
await m.goto(B + '/thread/' + bmsg.threadId); await m.waitForTimeout(1500); await m.screenshot({ path: '/tmp/acc/m-thread.png' }); out('  thread scrollWidth:', await m.evaluate(() => document.documentElement.scrollWidth));
await browser.close();
