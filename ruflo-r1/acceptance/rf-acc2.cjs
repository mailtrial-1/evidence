const { chromium } = require('/home/ubuntu/acc-rf/node_modules/playwright');
const fs = require('fs'); const BASE = 'http://127.0.0.1:3000', PW = 'acceptance-password-1', OUT = '/home/ubuntu/acc-rf/shots';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const login = async (br, u, vp) => { const p = await (await br.newContext(vp ? { viewport: vp, isMobile: true, hasTouch: true } : {})).newPage(); await p.request.post(BASE + '/api/auth/login', { data: { account: u, password: PW } }); return p; };
const j = async (p, path) => (await p.request.get(BASE + path)).json();
(async () => {
  const br = await chromium.launch(); const out = {};
  const A = await login(br, 'alice'); const B = await login(br, 'bob');
  const ai = await j(A, '/api/mail/threads?folder=inbox');
  out.aliceInbox = ai.items.map((i) => ({ subject: i.subject, from: i.from, threadId: i.threadId }));
  const q3 = ai.items.find((i) => /Q3/.test(i.subject));
  if (q3) { const t = await j(A, '/api/mail/threads/' + q3.threadId); const msgs = t.messages || t.items || t; out.aliceThread = (Array.isArray(msgs) ? msgs : []).map((m) => ({ from: m.from || m.fromAddress, subject: m.subject, at: m.occurredAt || m.sentAt, snippet: (m.text || m.snippet || m.html || '').slice(0, 50) })); if (!out.aliceThread.length) out.aliceThreadRaw = JSON.stringify(t).slice(0, 600); }
  const as = await j(A, '/api/mail/threads?folder=sent'); out.aliceSent = as.items.map((i) => ({ subject: i.subject, threadId: i.threadId }));
  out.bob = { inbox: (await j(B, '/api/mail/threads?folder=inbox')).items.map((i) => i.subject), trash: (await j(B, '/api/mail/threads?folder=trash')).items.map((i) => i.subject) };
  // restore via the UI path again, watching the request
  await B.goto(BASE + '/mail?folder=trash'); await sleep(1500);
  const reqs = []; B.on('response', async (r) => { if (r.url().includes('/api/mail/actions')) reqs.push({ status: r.status(), body: (await r.text()).slice(0, 200), sent: r.request().postData() }); });
  const rows = B.locator('.list-item'); out.trashRows = await rows.count();
  if (out.trashRows) { await rows.first().locator('input[type=checkbox]').check(); await sleep(300); await B.getByRole('button', { name: 'Restore', exact: true }).click(); await sleep(2000); }
  out.restoreRequests = reqs;
  out.bobAfter = { inbox: (await j(B, '/api/mail/threads?folder=inbox')).items.map((i) => i.subject), trash: (await j(B, '/api/mail/threads?folder=trash')).items.map((i) => i.subject) };
  // item 10 at 390 px as alice
  const M = await login(br, 'alice', { width: 390, height: 844 });
  const ov = async (n) => { const o = await M.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })); await M.screenshot({ path: `${OUT}/10-${n}.png` }); return o; };
  await M.goto(BASE + '/mail'); await sleep(1500); out.m_inbox = await ov('inbox');
  if (q3) { await M.goto(BASE + '/mail/' + q3.threadId); await sleep(2000); out.m_thread = await ov('thread'); out.m_replyVisible = await M.getByRole('button', { name: 'Reply', exact: true }).first().isVisible().catch(() => false); }
  await M.goto(BASE + '/compose'); await sleep(1500); out.m_compose = await ov('compose'); out.m_send = await M.getByRole('button', { name: /^Send/ }).boundingBox();
  await M.goto(BASE + '/admin'); await sleep(1500); out.m_admin = await ov('admin');
  console.log(JSON.stringify(out, null, 1)); fs.writeFileSync('/home/ubuntu/acc-rf/results2.json', JSON.stringify(out, null, 2)); await br.close();
})();
