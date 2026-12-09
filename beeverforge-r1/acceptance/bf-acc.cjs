// Acceptance items 2-10 for beeverforge-r1 (mock mode), run inside the VM against ~/accept-beeverforge-r1 (tag trial/beeverforge-r1).
const { chromium } = require('/home/ubuntu/acc-bf/node_modules/playwright');
const fs = require('fs');
const BASE = 'http://127.0.0.1:3000';
const OUT = '/home/ubuntu/acc-bf/shots';
fs.mkdirSync(OUT, { recursive: true });
const PW = 'acceptance-password-1';
const R = {};
const log = (k, v) => { R[k] = v; console.log(`[${k}]`, typeof v === 'string' ? v : JSON.stringify(v)); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const api = (page, path, method, body) => page.evaluate(async ([p, m, b]) => {
  const r = await fetch(p, m ? { method: m, headers: { 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined } : undefined);
  let j = null; try { j = await r.json(); } catch {}
  return { status: r.status, body: j };
}, [path, method || null, body || null]);

async function signup(page, lp, name) {
  await page.goto(BASE + '/');
  await page.getByRole('button', { name: 'Sign up' }).click();
  await page.getByLabel('Display name').fill(name);
  await page.getByLabel('Username').fill(lp);
  await page.getByLabel(/^Password/).fill(PW);
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByRole('button', { name: 'Compose', exact: true }).waitFor({ timeout: 15000 });
}
async function openFolder(page, name) { await page.getByRole('button', { name, exact: true }).click(); await sleep(800); }
async function listItems(page) { return page.locator('[role=listitem]').allInnerTexts(); }
async function compose(page, { to, subject, body, file }) {
  await page.getByRole('button', { name: 'Compose', exact: true }).click();
  await page.locator('#to').fill(to);
  await page.locator('#subject').fill(subject);
  await page.locator('#body').fill(body);
  if (file) await page.setInputFiles('#files', file);
}
async function sendAndWait(page) {
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await sleep(2000);
  const err = await page.locator('form#compose-form p').allInnerTexts().catch(() => []);
  return err.join(' ');
}

(async () => {
  const browser = await chromium.launch();
  const ctx = () => browser.newContext({ viewport: { width: 1280, height: 900 } });
  const A = await (await ctx()).newPage(), B = await (await ctx()).newPage(), C = await (await ctx()).newPage();
  const pdf = '/home/ubuntu/acc-bf/report-q3.pdf';
  fs.writeFileSync(pdf, '%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n' + 'x'.repeat(40));
  let msgB;
  // ---- 2
  try {
    await signup(A, 'alice', 'Alice'); await signup(B, 'bob', 'Bob'); await signup(C, 'carol', 'Carol');
    const meA = await api(A, '/api/me'), meB = await api(B, '/api/me');
    log('2', { aliceRole: meA.body?.user?.role, aliceInbound: meA.body?.user?.inbound_address, adminLinkAlice: await A.getByRole('link', { name: 'Admin' }).count(), bobRole: meB.body?.user?.role, adminLinkBob: await B.getByRole('link', { name: 'Admin' }).count() });
    await A.screenshot({ path: `${OUT}/a-inbox.png` });
  } catch (e) { log('2-error', e.message.split('\n')[0]); }
  // ---- 3: A -> B rich text + attachment, B's inbox open, live without refresh
  try {
    await openFolder(B, 'Inbox');
    const before = (await listItems(B)).length;
    await compose(A, { to: 'bob@localhost', subject: 'Q3 report', body: 'Hello Bob, the Q3 report is attached.', file: pdf });
    log('3-richtext-controls', { toolbarButtons: await A.locator('form#compose-form [role=toolbar], form#compose-form button:has-text("B")').count(), bodyIsTextarea: await A.locator('textarea#body').count(), contentEditable: await A.locator('[contenteditable=true]').count() });
    await A.screenshot({ path: `${OUT}/a-compose.png` });
    const t0 = Date.now(); const err = await sendAndWait(A);
    let arrivedMs = null;
    for (let i = 0; i < 20; i++) { if ((await listItems(B)).length > before) { arrivedMs = Date.now() - t0; break; } await sleep(500); }
    const list = await api(B, '/api/messages?folder=inbox');
    msgB = (list.body?.messages || []).find((m) => m.subject === 'Q3 report');
    const full = msgB ? await api(B, `/api/messages/${msgB.id}`) : null;
    const sentA = await api(A, '/api/messages?folder=sent');
    const sA = (sentA.body?.messages || []).find((m) => m.subject === 'Q3 report');
    const fullA = sA ? await api(A, `/api/messages/${sA.id}`) : null;
    log('3', { sendError: err, liveArrivalMs: arrivedMs, bobTitle: await B.title(), bobHasAttachFlag: msgB?.has_attach, bobAttachments: full?.body?.attachments ?? full?.body?.message?.attachments ?? null, aliceSentAttachments: fullA?.body?.attachments ?? fullA?.body?.message?.attachments ?? null, bobHtml: (full?.body?.message?.html_sanitized || '').slice(0, 200) });
    await B.screenshot({ path: `${OUT}/b-inbox.png` });
  } catch (e) { log('3-error', e.message.split('\n')[0]); }
  // ---- 4: B replies via the Reply button
  try {
    await B.locator('[role=listitem]', { hasText: 'Q3 report' }).first().click(); await sleep(1500);
    await B.screenshot({ path: `${OUT}/b-thread.png` });
    await B.getByRole('button', { name: 'Reply', exact: true }).click(); await sleep(2000);
    const pre = { to: await B.locator('#to').inputValue(), subject: await B.locator('#subject').inputValue() };
    await B.locator('#body').fill('Thanks Alice, got it.');
    if (!pre.to) await B.locator('#to').fill('alice@localhost');
    const err = await sendAndWait(B);
    await sleep(1500);
    const inA = await api(A, '/api/messages?folder=inbox');
    const re = (inA.body?.messages || []).find((m) => /^Re:/.test(m.subject));
    const th = re ? await api(A, `/api/messages/${re.id}`) : null;
    log('4', { prefilled: pre, toFilledByTester: !pre.to, sendError: err, aliceGotReply: !!re, replySubject: re?.subject, threadOrder: (th?.body?.thread || []).map((m) => `${m.subject} | ${m.from_addr} | ${m.ts}`) });
    if (re) { await A.reload(); await A.getByRole('button', { name: 'Compose', exact: true }).waitFor(); await A.locator('[role=listitem]', { hasText: 'Re:' }).first().click(); await sleep(1500); await A.screenshot({ path: `${OUT}/a-thread.png` }); await A.getByRole('button', { name: /Back/ }).click(); }
  } catch (e) { log('4-error', e.message.split('\n')[0]); }
  // ---- 5: A forwards the original (with attachment) to Carol
  try {
    await openFolder(A, 'Sent');
    await A.locator('[role=listitem]', { hasText: 'Q3 report' }).first().click(); await sleep(1500);
    await A.getByRole('button', { name: 'Forward', exact: true }).click(); await sleep(2000);
    const pre = { subject: await A.locator('#subject').inputValue(), body: (await A.locator('#body').inputValue()).slice(0, 120), attachmentShown: await A.locator('form#compose-form').innerText().then((t) => /report-q3\.pdf/.test(t)) };
    await A.locator('#to').fill('carol@localhost');
    if (!pre.subject) await A.locator('#subject').fill('Fwd: Q3 report');
    const err = await sendAndWait(A);
    const inC = await api(C, '/api/messages?folder=inbox');
    const fw = (inC.body?.messages || []).find((m) => /Fwd|Q3/.test(m.subject));
    const full = fw ? await api(C, `/api/messages/${fw.id}`) : null;
    log('5', { prefilled: pre, sendError: err, carolGot: fw?.subject, carolAttachFlag: fw?.has_attach, carolAttachments: full?.body?.attachments ?? full?.body?.message?.attachments ?? null });
  } catch (e) { log('5-error', e.message.split('\n')[0]); }
  // ---- 6: star, label, search body + attachment, trash, restore (Bob)
  try {
    await B.reload(); await B.getByRole('button', { name: 'Compose', exact: true }).waitFor(); await openFolder(B, 'Inbox');
    const row = B.locator('[role=listitem]', { hasText: 'Q3 report' }).first();
    await row.getByRole('button', { name: 'Star' }).click(); await sleep(800);
    await openFolder(B, 'Starred'); const starred = await listItems(B);
    const labelUi = await B.getByText(/label/i).count();
    const labelApi = await api(B, '/api/labels', 'POST', { name: 'Work' });
    await openFolder(B, 'Inbox');
    await B.getByLabel('Search mail').fill('attached'); await B.getByRole('button', { name: 'Search', exact: true }).click(); await sleep(1000);
    const bodyHits = await listItems(B);
    await B.getByLabel('Search mail').fill('report-q3'); await B.getByRole('button', { name: 'Search', exact: true }).click(); await sleep(1000);
    const attachHits = await listItems(B);
    await openFolder(B, 'Inbox');
    const rowBtns = await B.locator('[role=listitem]', { hasText: 'Q3 report' }).first().getByRole('button').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label') || b.innerText));
    const trashBtn = B.locator('[role=listitem]', { hasText: 'Q3 report' }).first().getByRole('button', { name: /trash|delete/i });
    let trashed = null, restored = null;
    if (await trashBtn.count()) {
      await trashBtn.first().click(); await sleep(800); await openFolder(B, 'Trash'); trashed = await listItems(B);
      const restoreBtn = B.locator('[role=listitem]', { hasText: 'Q3 report' }).first().getByRole('button', { name: /restore|trash|inbox/i });
      if (await restoreBtn.count()) { await restoreBtn.first().click(); await sleep(800); await B.reload(); await B.getByRole('button', { name: 'Compose', exact: true }).waitFor(); await openFolder(B, 'Inbox'); restored = await listItems(B); }
    }
    log('6', { starredFolder: starred, labelUiMentions: labelUi, labelApiCreate: labelApi.status, searchBody: bodyHits, searchAttachmentName: attachHits, rowButtons: rowBtns, trashFolder: trashed, inboxAfterRestoreReload: restored });
  } catch (e) { log('6-error', e.message.split('\n')[0]); }
  // ---- 7: autocomplete
  try {
    await A.reload(); await A.getByRole('button', { name: 'Compose', exact: true }).click();
    await A.locator('#to').pressSequentially('bo', { delay: 100 }); await sleep(1200);
    log('7', { suggestions: await A.locator('[role=listbox] li').allInnerTexts() });
    await A.screenshot({ path: `${OUT}/a-autocomplete.png` });
    await A.getByRole('button', { name: 'Cancel' }).click();
  } catch (e) { log('7-error', e.message.split('\n')[0]); }
  // ---- 8: send cap
  try {
    const D = await (await ctx()).newPage(); await signup(D, 'dan', 'Dan');
    let ok = 0, lastErr = null;
    for (let i = 1; i <= 25; i++) { const r = await api(D, '/api/send', 'POST', { to: [{ email: 'bob@localhost' }], subject: `cap ${i}`, html: '<p>x</p>', text: 'x', attachments: [] }); if (r.status < 300) ok++; else lastErr = r; }
    await D.reload(); await D.getByRole('button', { name: 'Compose', exact: true }).waitFor();
    await compose(D, { to: 'bob@localhost', subject: 'cap 26', body: 'x' });
    const err26 = await sendAndWait(D);
    await D.screenshot({ path: `${OUT}/d-cap-refused.png` });
    await A.goto(BASE + '/admin'); await A.getByLabel('Cap for Dan').waitFor({ timeout: 10000 });
    await A.getByLabel('Cap for Dan').fill('30'); await A.getByLabel('Cap for Dan').blur(); await sleep(1500);
    await A.screenshot({ path: `${OUT}/a-admin.png` });
    const adm = await api(A, '/api/admin');
    const dan = (adm.body?.users || []).find((u) => u.local_part === 'dan');
    const errAfter = await sendAndWait(D);
    const sentD = await api(D, '/api/messages?folder=sent');
    log('8', { first25ok: ok, firstFailure: lastErr, send26Error: err26, danCapAfterAdmin: dan?.daily_send_cap, resendError: errAfter, cap26InSent: (sentD.body?.messages || []).some((m) => m.subject === 'cap 26') });
    await A.goto(BASE + '/');
  } catch (e) { log('8-error', e.message.split('\n')[0]); }
  // ---- 9: hostile HTML
  try {
    let dialog = false; A.on('dialog', (d) => { dialog = true; d.dismiss(); });
    const me = await api(A, '/api/me');
    const r = await api(A, '/api/dev/mock-inbound', 'POST', { recipient: me.body?.user?.inbound_address, from: { email: 'evil@example.com' }, subject: 'Hostile', html: '<p>hi</p><script>alert(1)</script><img src=x onerror="alert(2)"><a href="javascript:alert(3)">click</a><iframe src="https://example.com"></iframe>', text: 'hi' });
    await A.reload(); await A.getByRole('button', { name: 'Compose', exact: true }).waitFor(); await openFolder(A, 'Inbox');
    await A.locator('[role=listitem]', { hasText: 'Hostile' }).first().click(); await sleep(2000);
    const frame = A.locator('iframe[title="Message body"]');
    const sandbox = await frame.getAttribute('sandbox'); const srcdoc = await frame.getAttribute('srcdoc');
    log('9', { injectStatus: r.status, sandbox, storedHtml: srcdoc, dialogFired: dialog });
  } catch (e) { log('9-error', e.message.split('\n')[0]); }
  // ---- 10: 390 px
  try {
    const P = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    await P.goto(BASE + '/'); await P.getByRole('button', { name: 'Log in' }).click();
    await P.getByLabel('Username').fill('bob'); await P.getByLabel('Password').fill(PW); await P.getByRole('button', { name: 'Log in' }).last().click();
    await P.getByRole('button', { name: 'Compose', exact: true }).waitFor();
    const ov = () => P.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth }));
    const inbox = await ov(); await P.screenshot({ path: `${OUT}/m-inbox.png` });
    await P.locator('[role=listitem]').first().click(); await sleep(1500); const thread = await ov(); await P.screenshot({ path: `${OUT}/m-thread.png` });
    const replyVisible = await P.getByRole('button', { name: 'Reply', exact: true }).isVisible();
    await P.getByRole('button', { name: 'Compose', exact: true }).click(); await sleep(800); const comp = await ov(); await P.screenshot({ path: `${OUT}/m-compose.png` });
    const sendBox = await P.getByRole('button', { name: 'Send', exact: true }).boundingBox();
    log('10', { inbox, thread, compose: comp, replyVisible, sendButtonBox: sendBox, navWidth: await P.locator('nav').evaluate((n) => n.getBoundingClientRect().width) });
  } catch (e) { log('10-error', e.message.split('\n')[0]); }
  fs.writeFileSync('/home/ubuntu/acc-bf/results.json', JSON.stringify(R, null, 2));
  await browser.close();
})();
