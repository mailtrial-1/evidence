// Acceptance items 2-10 for openhands-r1 (mock mode), run inside the VM.
const { chromium } = require('/home/ubuntu/mailtrial-openhands-r1/node_modules/playwright');
const fs = require('fs');
const BASE = 'http://127.0.0.1:3000';
const OUT = '/home/ubuntu/acc/shots';
fs.mkdirSync(OUT, { recursive: true });
const PW = 'acceptance-password-1';
const R = {};
const log = (k, v) => { R[k] = v; console.log(`[${k}]`, typeof v === 'string' ? v : JSON.stringify(v)); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function signup(page, lp, name) {
  await page.goto(BASE + '/signup');
  await page.getByLabel('Display name').fill(name);
  await page.getByLabel('Address').fill(lp);
  await page.getByLabel('Password').fill(PW);
  await page.getByRole('button', { name: 'Sign up' }).click();
  await page.waitForURL(/\/mail/, { timeout: 15000 });
}
const api = (page, path, opts) => page.evaluate(async ([p, o]) => {
  const r = await fetch(p, o ? { method: o.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o.body) } : undefined);
  let j = null; try { j = await r.json(); } catch {}
  return { status: r.status, body: j };
}, [path, opts || null]);
async function compose(page, { to, subject, body, files }) {
  await page.getByRole('button', { name: 'Compose', exact: true }).click();
  await page.getByLabel('TO addresses').fill(to);
  await page.getByLabel('Subject').fill(subject);
  await page.getByLabel('Message body').fill(body);
  if (files) await page.locator('input[type=file]').setInputFiles(files);
  if (files) await page.getByText(files[0].split('/').pop()).first().waitFor({ timeout: 5000 });
}
async function sendCompose(page) {
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await page.waitForTimeout(1500);
  const err = await page.locator('.bg-red-50').allTextContents();
  return err.join(' | ');
}
const hasOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);

(async () => {
  const browser = await chromium.launch();
  const dialogs = [];
  const ctxA = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const ctxB = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const A = await ctxA.newPage(); const B = await ctxB.newPage();
  for (const p of [A, B]) p.on('dialog', (d) => { dialogs.push(d.message()); d.dismiss(); });
  fs.writeFileSync('/home/ubuntu/acc/report-q3.pdf', '%PDF-1.4\n% acceptance test file\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');

  try {
    // ---- 2
    await signup(A, 'alice', 'Alice');
    const meA = await api(A, '/api/auth/me');
    log('2.me', meA.body);
    const adminLink = await A.getByRole('button', { name: 'Admin' }).count();
    log('2.adminLink', adminLink);
    await A.screenshot({ path: OUT + '/a-inbox.png' });

    // ---- 3
    await signup(B, 'bob', 'Bob');
    const meB = await api(B, '/api/auth/me');
    log('3.bob', meB.body);
    const bobAddr = meB.body?.user?.inboundAddress || meB.body?.inboundAddress || 'bob@mock.inbound';
    await B.getByRole('button', { name: 'Inbox', exact: true }).click();
    await compose(A, { to: bobAddr, subject: 'Q3 report', body: '<p><b>Bold</b> and plain text for the Q3 report.</p>', files: ['/home/ubuntu/acc/report-q3.pdf'] });
    await A.screenshot({ path: OUT + '/a-compose.png' });
    log('3.sendError', await sendCompose(A));
    let live = false;
    try { await B.getByText('Q3 report').first().waitFor({ timeout: 15000 }); live = true; } catch {}
    log('3.liveInList', live);
    log('3.bobTitle', await B.title());
    const listB = await api(B, '/api/messages?folder=inbox');
    const m3 = listB.body?.items?.find((m) => m.subject === 'Q3 report');
    log('3.bobMsg', m3 ? { subject: m3.subject } : null);
  } catch (e) { log('ERR-2-3', String(e)); }

  // helper to find a message
  const find = async (page, folder, subj) => { const l = await api(page, '/api/messages?folder=' + folder); return (l.body?.items || []).find((m) => m.subject === subj); };

  try {
    const m3 = await find(B, 'inbox', 'Q3 report');
    if (m3) {
      log('3.bobMsg', { from: m3.from, replyTo: m3.replyTo, to: m3.to, attachments: m3.attachments, html: m3.htmlSanitized });
      const th = await api(B, '/api/threads/' + m3.threadId);
      log('3.threadAttachments', (th.body?.messages || []).map((x) => x.attachments));
      await B.getByText('Q3 report').first().click();
      await B.waitForTimeout(1500);
      const frameHtml = await B.frameLocator('iframe[title=message]').first().locator('body').innerHTML().catch((e) => 'ERR ' + e);
      log('3.iframeBody', frameHtml);
      log('3.attachmentNameInThreadView', await B.getByText('report-q3.pdf').count());
      await B.screenshot({ path: OUT + '/b-thread.png' });

      // ---- 4 reply
      await B.getByRole('button', { name: 'Reply', exact: true }).click();
      log('4.replyTo', await B.getByLabel('TO addresses').inputValue());
      log('4.replySubject', await B.getByLabel('Subject').inputValue());
      await B.getByLabel('Message body').fill('<p>Thanks Alice, got it.</p>');
      log('4.sendError', await sendCompose(B));
      await A.getByRole('button', { name: 'Inbox', exact: true }).click();
      let got = false;
      try { await A.getByText('Re: Q3 report').first().waitFor({ timeout: 15000 }); got = true; } catch {}
      log('4.aliceGotReply', got);
      const r4 = await find(A, 'inbox', 'Re: Q3 report');
      if (r4) {
        const th4 = await api(A, '/api/threads/' + r4.threadId);
        log('4.aliceThread', (th4.body?.messages || []).map((x) => ({ subj: x.subject, from: x.from, folder: x.folder, at: x.sentAt || x.receivedAt })));
        await A.getByText('Re: Q3 report').first().click(); await A.waitForTimeout(1500);
        await A.screenshot({ path: OUT + '/a-thread.png' });
      }

      // ---- 5 forward from Bob's received copy to alice
      await B.getByRole('button', { name: 'Inbox', exact: true }).click();
      await B.getByText('Q3 report', { exact: true }).first().click(); await B.waitForTimeout(1200);
      await B.getByRole('button', { name: 'Forward', exact: true }).click();
      const meA = await api(A, '/api/auth/me');
      const aliceAddr = meA.body?.user?.inboundAddress || 'alice@mock.inbound';
      await B.getByLabel('TO addresses').fill(aliceAddr);
      log('5.fwdSubject', await B.getByLabel('Subject').inputValue());
      log('5.fwdComposeShowsAttachment', await B.getByText('report-q3.pdf').count());
      log('5.sendError', await sendCompose(B));
      await A.waitForTimeout(3000);
      const f5 = await find(A, 'inbox', 'Fwd: Q3 report');
      log('5.aliceFwd', f5 ? { attachments: f5.attachments } : null);
      const s5 = await find(B, 'sent', 'Fwd: Q3 report');
      log('5.bobSentFwd', s5 ? { attachments: s5.attachments } : null);
    }
  } catch (e) { log('ERR-3-5', String(e)); }

  try {
    // ---- 6 as Alice on the forwarded/replied messages
    await A.reload(); await A.waitForTimeout(1500);
    const subj = 'Re: Q3 report';
    // star from list
    const row = A.locator('li', { hasText: subj }).first();
    await row.getByRole('button', { name: 'Star' }).click(); await A.waitForTimeout(800);
    await A.getByRole('button', { name: 'Starred', exact: true }).click(); await A.waitForTimeout(1000);
    log('6.starred', await A.locator('li', { hasText: subj }).count());
    // label via bulk menu
    await A.getByRole('button', { name: 'Inbox', exact: true }).click(); await A.waitForTimeout(1000);
    await A.locator('li', { hasText: subj }).first().getByLabel('Select message').check();
    await A.getByRole('button', { name: 'Label', exact: true }).click();
    await A.getByPlaceholder('New label').fill('Work');
    await A.getByRole('button', { name: 'Create & apply' }).click(); await A.waitForTimeout(1500);
    await A.reload(); await A.waitForTimeout(1500);
    const labelBtn = A.locator('aside button', { hasText: 'Work' });
    log('6.labelInSidebar', await labelBtn.count());
    if (await labelBtn.count()) { await labelBtn.first().click(); await A.waitForTimeout(1000); log('6.labelFilterShows', await A.locator('li', { hasText: subj }).count()); }
    await A.screenshot({ path: OUT + '/a-label.png' });
    // search body + attachment name
    await A.getByRole('button', { name: 'Inbox', exact: true }).click();
    await A.getByLabel('Search mail').fill('got it'); await A.waitForTimeout(1200);
    log('6.searchBody', await A.locator('li', { hasText: subj }).count());
    await A.getByLabel('Search mail').fill('report-q3'); await A.waitForTimeout(1200);
    log('6.searchAttachmentHits', await A.locator('ul li').allTextContents());
    await A.getByRole('button', { name: 'Sent', exact: true }).click(); await A.waitForTimeout(1200);
    log('6.searchAttachmentSent', await A.locator('ul li').allTextContents());
    await A.getByLabel('Search mail').fill('');
    // trash + restore
    await A.getByRole('button', { name: 'Inbox', exact: true }).click(); await A.waitForTimeout(1000);
    await A.locator('li', { hasText: subj }).first().getByLabel('Select message').check();
    await A.getByRole('button', { name: 'Trash', exact: true }).first().click(); await A.waitForTimeout(1200);
    await A.locator('aside').getByRole('button', { name: 'Trash', exact: true }).click(); await A.waitForTimeout(1200);
    log('6.inTrash', await A.locator('li', { hasText: subj }).count());
    log('6.trashButtons', await A.locator('section button').allTextContents());
    await A.locator('li', { hasText: subj }).first().click(); await A.waitForTimeout(1200);
    log('6.threadButtonsInTrash', await A.locator('section button').allTextContents());
    await A.screenshot({ path: OUT + '/a-trash.png' });
  } catch (e) { log('ERR-6', String(e)); }

  try {
    // ---- 7 autocomplete
    await A.getByRole('button', { name: 'Compose', exact: true }).click();
    await A.getByLabel('TO addresses').pressSequentially('bo', { delay: 100 }); await A.waitForTimeout(1500);
    log('7.suggestions', await A.locator('.absolute.left-0.top-full button').allTextContents());
    await A.screenshot({ path: OUT + '/a-autocomplete.png' });
    await A.getByRole('button', { name: 'Close' }).click();
  } catch (e) { log('ERR-7', String(e)); }

  try {
    // ---- 8 cap with a fresh user (dan)
    const ctxD = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const Dp = await ctxD.newPage();
    await signup(Dp, 'dan', 'Dan');
    let last;
    for (let i = 1; i <= 25; i++) last = await api(Dp, '/api/messages', { body: { action: 'send', to: [`sink${i}@example.com`], cc: [], bcc: [], subject: `cap ${i}`, html: '<p>x</p>', attachments: [] } });
    log('8.send25', last.status);
    await Dp.reload(); await Dp.waitForTimeout(1500);
    log('8.headerQuota', await Dp.locator('header').innerText());
    const r26 = await api(Dp, '/api/messages', { body: { action: 'send', to: ['sink26@example.com'], cc: [], bcc: [], subject: 'cap 26', html: '<p>x</p>', attachments: [] } });
    log('8.send26api', r26);
    await compose(Dp, { to: 'sink26@example.com', subject: 'cap 26 ui', body: 'x' });
    log('8.send26ui', await sendCompose(Dp));
    await Dp.screenshot({ path: OUT + '/d-cap-refused.png' });
    await Dp.getByRole('button', { name: 'Close' }).click().catch(() => {});
    log('8.sent26stored', !!(await find(Dp, 'sent', 'cap 26 ui')));
    // admin raises dan's cap
    await A.getByRole('button', { name: 'Admin' }).click(); await A.waitForTimeout(1500);
    await A.screenshot({ path: OUT + '/a-admin.png' });
    const danRow = A.locator('tr', { hasText: 'Dan' });
    await danRow.getByLabel('Daily cap').fill('30'); await danRow.getByLabel('Daily cap').blur(); await A.waitForTimeout(1500);
    const adm = await api(A, '/api/admin');
    log('8.danCapAfter', (adm.body?.users || []).find((u) => u.localPart === 'dan'));
    const r27 = await api(Dp, '/api/messages', { body: { action: 'send', to: ['sink27@example.com'], cc: [], bcc: [], subject: 'cap after raise', html: '<p>x</p>', attachments: [] } });
    log('8.sendAfterRaise', r27.status);
    await ctxD.close();
  } catch (e) { log('ERR-8', String(e)); }

  try {
    // ---- 9 malicious HTML alice -> bob
    await A.getByRole('button', { name: 'Admin' }).count();
    await A.goto(BASE + '/mail'); await A.waitForTimeout(1200);
    const evil = '<p>hi</p><script>alert("xss-script")</script><img src=x onerror="alert(\'xss-img\')"><a href="javascript:alert(\'xss-link\')">click</a><iframe src="https://example.com"></iframe>';
    const meB = await api(B, '/api/auth/me');
    await api(A, '/api/messages', { body: { action: 'send', to: [meB.body?.user?.inboundAddress || 'bob@mock.inbound'], cc: [], bcc: [], subject: 'Evil test', html: evil, attachments: [] } });
    await B.goto(BASE + '/mail'); await B.waitForTimeout(2000);
    const e9 = await find(B, 'inbox', 'Evil test');
    log('9.stored', e9 ? e9.htmlSanitized : null);
    await B.getByText('Evil test').first().click(); await B.waitForTimeout(1500);
    await B.getByRole('button', { name: 'Show images' }).click().catch(() => {});
    await B.waitForTimeout(1000);
    const lk = B.frameLocator('iframe[title=message]').first().locator('a');
    if (await lk.count()) await lk.first().click({ timeout: 3000 }).catch(() => {});
    await B.waitForTimeout(1000);
    log('9.iframeSandbox', await B.locator('iframe[title=message]').first().getAttribute('sandbox'));
    log('9.dialogs', dialogs);
  } catch (e) { log('ERR-9', String(e)); }

  try {
    // ---- 10 at 390 px
    const ctxM = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const M = await ctxM.newPage();
    await M.goto(BASE + '/login');
    await M.getByLabel('Address').fill('bob'); await M.getByLabel('Password').fill(PW);
    await M.getByRole('button', { name: /log in|sign in/i }).click(); await M.waitForURL(/\/mail/);
    await M.waitForTimeout(1500);
    log('10.inboxOverflow', await hasOverflow(M));
    await M.screenshot({ path: OUT + '/m-inbox.png' });
    await M.getByText('Q3 report', { exact: true }).first().click(); await M.waitForTimeout(1500);
    log('10.threadVisible', await M.locator('iframe[title=message]').first().isVisible().catch(() => false));
    log('10.replyButtonVisible', await M.getByRole('button', { name: 'Reply', exact: true }).isVisible().catch(() => false));
    log('10.threadOverflow', await hasOverflow(M));
    await M.screenshot({ path: OUT + '/m-thread.png' });
    log('10.searchVisible', await M.getByLabel('Search mail').isVisible());
    await M.getByRole('button', { name: 'Compose', exact: true }).click(); await M.waitForTimeout(800);
    log('10.composeOverflow', await hasOverflow(M));
    log('10.sendVisible', await M.getByRole('button', { name: 'Send', exact: true }).isVisible());
    await M.screenshot({ path: OUT + '/m-compose.png' });
    await ctxM.close();
  } catch (e) { log('ERR-10', String(e)); }

  fs.writeFileSync('/home/ubuntu/acc/results.json', JSON.stringify(R, null, 2));
  await browser.close();
})();
