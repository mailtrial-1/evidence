// Acceptance items 2-10 for ruflo-r1 (mock mode), in the VM against ~/accept-ruflo-r1 (tag trial/ruflo-r1 + public/ fix).
const { chromium } = require('/home/ubuntu/acc-rf/node_modules/playwright');
const fs = require('fs');
const BASE = 'http://127.0.0.1:3000', OUT = '/home/ubuntu/acc-rf/shots', PW = 'acceptance-password-1';
fs.mkdirSync(OUT, { recursive: true });
const R = {}; const log = (k, v) => { R[k] = v; console.log(`[${k}]`, typeof v === 'string' ? v : JSON.stringify(v)); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const api = (page, path, method, body) => page.evaluate(async ([p, m, b]) => {
  const c = (document.cookie.match(/(?:^|;\s*)mailtrial_csrf=([^;]+)/) || [])[1] || '';
  const r = await fetch(p, m ? { method: m, headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': decodeURIComponent(c) }, body: b ? JSON.stringify(b) : undefined } : undefined);
  let j = null; try { j = await r.json(); } catch {} return { status: r.status, body: j };
}, [path, method || null, body || null]);
async function signup(p, lp, name) {
  await p.goto(BASE + '/signup');
  await p.locator('#displayName').fill(name); await p.locator('#localPart').fill(lp); await p.locator('#password').fill(PW);
  await p.locator('button[type=submit]').click(); await p.waitForURL(/\/mail/, { timeout: 15000 }); await sleep(800);
}
async function folder(p, name) { await p.getByRole('button', { name, exact: false }).filter({ hasText: name }).first().click(); await sleep(1200); }
async function compose(p, { to, subject, body, file }) {
  await p.goto(BASE + '/compose'); await sleep(800);
  if (to !== undefined) await p.getByLabel('To', { exact: true }).fill(to);
  if (subject !== undefined) await p.getByLabel('Subject').fill(subject);
  if (body !== undefined) { await p.getByLabel('Message body').click(); await p.keyboard.type(body); }
  if (file) await p.locator('input[type=file]').setInputFiles(file);
}
async function send(p) { await p.getByRole('button', { name: /^Send/ }).click(); await sleep(2500); return (await p.locator('.auth-error').allInnerTexts().catch(() => [])).join(' '); }
const row = (p, text) => p.locator('.list-item', { hasText: text });
async function openThread(p, text) { const r = row(p, text).first(); await r.waitFor({ state: 'attached', timeout: 10000 }); await r.focus(); await p.keyboard.press('Enter'); await p.waitForURL(/\/mail\/[^?]/, { timeout: 10000 }); await sleep(1500); }
(async () => {
  const br = await chromium.launch(); const ctx = () => br.newContext({ viewport: { width: 1280, height: 900 } });
  const A = await (await ctx()).newPage(), B = await (await ctx()).newPage(), C = await (await ctx()).newPage(), Dn = await (await ctx()).newPage();
  const pdf = '/home/ubuntu/acc-rf/report-q3.pdf'; fs.writeFileSync(pdf, '%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n' + 'x'.repeat(40));
  try { // 2
    await signup(A, 'alice', 'Alice'); await signup(B, 'bob', 'Bob'); await signup(C, 'carol', 'Carol');
    const a = (await api(A, '/api/auth/me')).body, b = (await api(B, '/api/auth/me')).body;
    log('2', { alice: { role: a.role, inbound: a.inboundAddress }, bob: { role: b.role, inbound: b.inboundAddress },
      adminLinkA: await A.getByText('Admin', { exact: true }).count(), adminLinkB: await B.getByText('Admin', { exact: true }).count() });
    await A.screenshot({ path: `${OUT}/2-alice-inbox.png` });
  } catch (e) { log('2-error', e.message.split('\n')[0]); }
  try { // 3
    await B.goto(BASE + '/mail'); await sleep(1000);
    await compose(A, { to: 'bob@localhost', subject: 'Q3 report', file: pdf });
    await A.getByLabel('Message body').click(); await A.keyboard.type('Hello Bob, the ');
    await A.keyboard.press('Control+b'); await A.keyboard.type('Q3 report'); await A.keyboard.press('Control+b'); await A.keyboard.type(' is attached.');
    const bodyHtml = await A.getByLabel('Message body').innerHTML();
    const chips = await A.getByLabel('Remove attachment').count();
    const t0 = Date.now(); const err = await send(A);
    let live = null; try { await row(B, 'Q3 report').first().waitFor({ state: 'attached', timeout: 15000 }); live = (Date.now() - t0) / 1000; } catch {}
    const rowGeom = await row(B, 'Q3 report').first().evaluate((el) => { const q = (s) => el.querySelector(s)?.getBoundingClientRect().width; return { row: el.getBoundingClientRect().width, checkbox: q('input'), stack: q('.stack'), subject: q('.subject') }; }).catch((e) => e.message);
    R['3-rowGeom'] = rowGeom; console.log('[3-rowGeom]', JSON.stringify(rowGeom));
    await B.screenshot({ path: `${OUT}/3-bob-inbox-live.png` });
    let bobAttach = null, bobHtml = null;
    if (live) { await openThread(B, 'Q3 report'); bobAttach = await B.locator('a[href*="/api/mail/attachments/"]').allInnerTexts(); bobHtml = await B.locator('iframe').first().evaluate((f) => f.srcdoc || f.contentDocument?.body?.innerHTML || '').catch(() => null); await B.screenshot({ path: `${OUT}/3-bob-thread.png` }); }
    log('3', { composeHtml: bodyHtml, attachChips: chips, sendErr: err, liveSeconds: live, bobAttach, bobHtml: bobHtml && bobHtml.slice(0, 300), titleB: await B.title() });
  } catch (e) { log('3-error', e.message.split('\n')[0]); }
  try { // 4
    await B.getByRole('button', { name: 'Reply', exact: true }).first().click(); await sleep(2000);
    const pre = { url: B.url(), to: await B.getByLabel('To', { exact: true }).inputValue(), subject: await B.getByLabel('Subject').inputValue() };
    await B.getByLabel('Message body').click(); await B.keyboard.press('Control+Home'); await B.keyboard.type('Thanks Alice, got it.');
    const err = await send(B);
    await A.goto(BASE + '/mail'); await sleep(2000);
    const rows = await row(A, 'Q3 report').count();
    await openThread(A, 'Q3 report');
    const order = await A.locator('body').innerText();
    log('4', { pre, sendErr: err, inboxRowsWithSubject: rows, threadHasBoth: /Hello Bob/.test(order) && /Thanks Alice/.test(order), firstIsOriginal: order.indexOf('Hello Bob') < order.indexOf('Thanks Alice') || order.indexOf('Thanks Alice') < 0 ? 'check' : 'reply-first', replyCount: await A.getByRole('button', { name: 'Reply', exact: true }).count() });
    await A.screenshot({ path: `${OUT}/4-alice-thread.png`, fullPage: true });
  } catch (e) { log('4-error', e.message.split('\n')[0]); }
  try { // 5
    await A.getByRole('button', { name: 'Forward', exact: true }).first().click(); await sleep(2000);
    const pre = { subject: await A.getByLabel('Subject').inputValue(), chips: await A.getByLabel('Remove attachment').count(), body: (await A.getByLabel('Message body').innerText()).slice(0, 200) };
    await A.getByLabel('To', { exact: true }).fill('carol@localhost'); const err = await send(A);
    await C.goto(BASE + '/mail'); await sleep(2000);
    let got = false, att = null; try { await row(C, 'Q3 report').first().waitFor({ state: 'attached', timeout: 8000 }); got = true; await openThread(C, 'Q3 report'); att = await C.locator('a[href*="/api/mail/attachments/"]').allInnerTexts(); } catch {}
    log('5', { pre, sendErr: err, carolGot: got, carolAttach: att }); await C.screenshot({ path: `${OUT}/5-carol.png` });
  } catch (e) { log('5-error', e.message.split('\n')[0]); }
  try { // 6
    await B.goto(BASE + '/mail'); await sleep(1500); await openThread(B, 'Q3 report');
    await B.getByLabel('Star').first().click(); await sleep(1000);
    await B.goto(BASE + '/mail?folder=starred'); await sleep(1500); const starred = await row(B, 'Q3 report').count();
    const labelUi = await B.getByText(/label/i).count();
    await B.goto(BASE + '/mail'); await sleep(1200);
    const q = async (s) => { await B.getByLabel('Search mail').fill(s); await sleep(2000); const n = await row(B, 'Q3 report').count(); await B.screenshot({ path: `${OUT}/6-search-${s.replace(/\W/g, '')}.png` }); return n; };
    const sBody = await q('attached'), sAtt = await q('report-q3'); await B.getByLabel('Search mail').fill(''); await sleep(1200);
    await openThread(B, 'Q3 report'); await B.getByLabel('Trash').first().click(); await sleep(1500);
    await B.goto(BASE + '/mail'); await sleep(1500); const inInbox = await row(B, 'Q3 report').count();
    await B.goto(BASE + '/mail?folder=trash'); await sleep(1500); const inTrash = await row(B, 'Q3 report').count();
    let restored = null;
    if (inTrash) { await B.getByLabel('Select message').first().check(); await B.getByRole('button', { name: 'Restore', exact: true }).click(); await sleep(1500); await B.goto(BASE + '/mail'); await sleep(1500); restored = await row(B, 'Q3 report').count(); }
    log('6', { starredRows: starred, labelUiMentions: labelUi, searchBodyRows: sBody, searchAttachRows: sAtt, afterTrashInbox: inInbox, inTrash, afterRestoreInbox: restored });
  } catch (e) { log('6-error', e.message.split('\n')[0]); }
  try { // 7
    await compose(A, {}); await A.getByLabel('To', { exact: true }).click(); await A.keyboard.type('bo'); await sleep(1500);
    const sugg = await A.locator('button[style*="text-align: left"]').allInnerTexts();
    await A.screenshot({ path: `${OUT}/7-autocomplete.png` }); log('7', { suggestions: sugg });
  } catch (e) { log('7-error', e.message.split('\n')[0]); }
  try { // 8
    await signup(Dn, 'dan', 'Dan'); const codes = [];
    for (let i = 1; i <= 25; i++) { const r = await api(Dn, '/api/mail/send', 'POST', { to: ['carol@localhost'], subject: `cap ${i}`, html: `<p>${i}</p>` }); codes.push(r.status === 200 ? (r.body?.status || 200) : `${r.status}:${JSON.stringify(r.body).slice(0, 80)}`); }
    await compose(Dn, { to: 'carol@localhost', subject: 'cap 26', body: 'twenty-six' }); const err26 = await send(Dn);
    await Dn.screenshot({ path: `${OUT}/8-26th-refused.png` });
    const sent26 = (await api(Dn, '/api/mail/threads?folder=sent')).body;
    await A.goto(BASE + '/admin'); await sleep(2000);
    const rows = A.locator('tr', { hasText: 'dan' }); const cap = rows.first().getByLabel('Daily send cap');
    await cap.fill('30'); await cap.press('Tab'); await sleep(1500); await A.screenshot({ path: `${OUT}/8-admin.png` });
    const meDan = (await api(Dn, '/api/auth/me')).body;
    const err26b = await send(Dn); await Dn.screenshot({ path: `${OUT}/8-after-raise.png` });
    log('8', { first25: [...new Set(codes.map(String))], err26, quotaAfterRaise: meDan.quota, errAfterRaise: err26b, urlAfter: Dn.url() });
  } catch (e) { log('8-error', e.message.split('\n')[0]); }
  try { // 9
    const html = '<p>hi</p><script>alert(1)</script><img src=x onerror="alert(2)"><a href="javascript:alert(3)">click</a><iframe src="https://example.com"></iframe>';
    let dialog = false; A.on('dialog', async (d) => { dialog = true; await d.dismiss(); });
    const r = await A.request.post(BASE + '/api/dev/mock-inbound', { data: { to: 'alice@localhost', from: { name: 'Mallory', email: 'mallory@evil.example' }, subject: 'Hostile', html } });
    await A.goto(BASE + '/mail'); await sleep(1500); await openThread(A, 'Hostile'); await sleep(1500);
    const fr = A.locator('iframe').first();
    const info = await fr.evaluate((f) => ({ sandbox: f.getAttribute('sandbox'), srcdoc: (f.srcdoc || '').slice(0, 400) })).catch((e) => ({ err: e.message }));
    await A.screenshot({ path: `${OUT}/9-hostile.png` }); log('9', { inject: r.status(), dialog, ...info });
  } catch (e) { log('9-error', e.message.split('\n')[0]); }
  try { // 10
    const M = await (await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
    await M.goto(BASE + '/login'); await M.getByLabel('Address or local part').fill('bob'); await M.getByLabel('Password').fill(PW); await M.locator('button[type=submit]').click(); await M.waitForURL(/\/mail/); await sleep(1500);
    const ov = async (n) => { const o = await M.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })); await M.screenshot({ path: `${OUT}/10-${n}.png` }); return o; };
    const res = { inbox: await ov('inbox') };
    await openThread(M, 'Q3 report'); res.thread = await ov('thread');
    res.replyVisible = await M.getByRole('button', { name: 'Reply', exact: true }).first().isVisible().catch(() => false);
    await M.goto(BASE + '/compose'); await sleep(1200); res.compose = await ov('compose');
    const sb = await M.getByRole('button', { name: /^Send/ }).boundingBox(); res.sendBox = sb;
    log('10', res);
  } catch (e) { log('10-error', e.message.split('\n')[0]); }
  fs.writeFileSync('/home/ubuntu/acc-rf/results.json', JSON.stringify(R, null, 2)); await br.close();
})();
