// loki-mode-r1 item 8 retest without page reloads (the SSE listener defect breaks sends after a reload).
const { chromium } = require('/home/ubuntu/acc-lk/node_modules/playwright');
const fs = require('fs'); const BASE = 'http://127.0.0.1:3000', OUT = '/home/ubuntu/acc-lk/shots', PW = 'acceptance-password-1'; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const api = (page, path, method, body) => page.evaluate(async ([p, m, b]) => { const r = await fetch(p, m ? { method: m, headers: { 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined } : undefined);
  let j = null; try { j = await r.json(); } catch {} return { status: r.status, body: j }; }, [path, method || null, body || null]);
(async () => {
  const br = await chromium.launch(); const D = await (await br.newContext({ viewport: { width: 1280, height: 900 } })).newPage(); const A = await (await br.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  await D.goto(BASE + '/'); await sleep(600); await D.getByRole('button', { name: 'Need an account? Sign up' }).click();
  await D.locator('#displayName').fill('Dan'); await D.locator('#localPart').fill('dan'); await D.locator('#password').fill(PW); await D.getByRole('button', { name: 'Sign up', exact: true }).click(); await D.locator('.app-shell').waitFor(); await sleep(800);
  const bob = (await A.goto(BASE + '/'), await A.locator('#localPart').fill('alice'), await A.locator('#password').fill(PW), await A.getByRole('button', { name: 'Log in', exact: true }).click(), await A.locator('.app-shell').waitFor(), await sleep(800), 'mailtrial-bob@x');
  const to = (await api(A, '/api/admin')).body.users.find((u) => u.localPart === 'bob').inboundAddress; const st = [];
  for (let i = 1; i <= 25; i++) st.push((await api(D, '/api/mail/send', 'POST', { to: [to], subject: `cap ${i}`, html: `<p>${i}</p>` })).status);
  await D.getByRole('button', { name: 'Compose', exact: true }).click(); await D.locator('#field-to').fill(to); await D.locator('#subject').fill('cap 26'); await D.locator('#body').fill('26th');
  await D.locator('.compose-card').getByRole('button', { name: 'Send', exact: true }).click(); await sleep(2000);
  const err26 = await D.locator('.compose-card .error-banner').innerText().catch(() => ''); await D.screenshot({ path: `${OUT}/8-26th-refused.png` });
  await A.goto(BASE + '/admin'); await sleep(1500); const cap = A.locator('tr', { hasText: 'dan' }).locator('input[type=number]'); await cap.fill('30'); await cap.blur(); await sleep(1500);
  await A.screenshot({ path: `${OUT}/8-admin.png`, fullPage: true }); const capNow = (await api(A, '/api/admin')).body.users.find((u) => u.localPart === 'dan').dailySendCap;
  await D.locator('.compose-card').getByRole('button', { name: 'Send', exact: true }).click(); await sleep(2500);
  const open = await D.locator('.compose-card').count(); const err2 = await D.locator('.compose-card .error-banner').innerText().catch(() => '');
  const sent = (await api(D, '/api/messages?folder=sent')).body.items.filter((m) => m.subject === 'cap 26').map((m) => m.status);
  await D.screenshot({ path: `${OUT}/8-after-raise.png` });
  const r = { first25: [...new Set(st)], refusal: err26, capAfterAdmin: capNow, composeOpenAfterResend: open, errorAfterResend: err2, cap26SentStatuses: sent, quotaLine: await D.locator('.toolbar span').first().innerText() };
  console.log('[8]', JSON.stringify(r)); fs.writeFileSync('/home/ubuntu/acc-lk/results4.json', JSON.stringify(r, null, 1)); await br.close();
})();
