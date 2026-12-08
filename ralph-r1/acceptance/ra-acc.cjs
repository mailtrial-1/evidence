// Acceptance items 2-10 for ralph-r1 (mock mode), run inside the VM against ~/accept-ralph-r1 (tag trial/ralph-r1).
const { chromium } = require('/home/ubuntu/mailtrial-ralph-r1/node_modules/playwright');
const fs = require('fs');
const BASE = 'http://127.0.0.1:3000';
const OUT = '/home/ubuntu/acc-ralph/shots';
fs.mkdirSync(OUT, { recursive: true });
const PW = 'acceptance-password-1';
const R = {};
const log = (k, v) => { R[k] = v; console.log(`[${k}]`, typeof v === 'string' ? v : JSON.stringify(v)); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const api = (page, path, opts) => page.evaluate(async ([p, o]) => {
  const r = await fetch(p, o ? { method: o.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o.body) } : undefined);
  let j = null; try { j = await r.json(); } catch {}
  return { status: r.status, body: j };
}, [path, opts || null]);
async function signup(page, lp, name) {
  await page.goto(BASE + '/signup');
  await page.getByLabel('Display name').fill(name);
  await page.getByLabel('Email local-part').fill(lp);
  await page.getByLabel(/^Password/).fill(PW);
  await page.getByRole('button', { name: 'Sign up' }).click();
  await page.getByRole('button', { name: 'Compose', exact: true }).waitFor({ timeout: 15000 });
}
async function login(page, lp) {
  await page.goto(BASE + '/login');
  await page.getByLabel('Email local-part').fill(lp);
  await page.getByLabel('Password').fill(PW);
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.getByRole('button', { name: 'Compose', exact: true }).waitFor({ timeout: 15000 });
}
const folder = (page, name) => page.locator('aside button', { hasText: new RegExp('^' + name) }).first();
const row = (page, subj) => page.locator('li', { has: page.locator('span', { hasText: new RegExp('^' + subj.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$') }) }).first();
async function openMsg(page, subj) { await row(page, subj).click(); await page.waitForTimeout(1500); }
async function sendFromCompose(page) {
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await page.waitForTimeout(2000);
  const err = await page.locator('p[style*="color: rgb(187, 0, 0)"]').allTextContents().catch(() => []);
  return { url: page.url(), error: err.join(' | ') };
}
const hasOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
const list = async (page, f) => (await api(page, '/api/mail/messages?folder=' + f)).body;

(async () => {
  const browser = await chromium.launch();
  const dialogs = [];
  const mk = async (vp) => { const c = await browser.newContext({ viewport: vp || { width: 1280, height: 900 } }); const p = await c.newPage(); p.on('dialog', (d) => { dialogs.push(d.message()); d.dismiss(); }); return [c, p]; };
  const [, A] = await mk(); const [, B] = await mk();
  fs.writeFileSync('/home/ubuntu/acc-ralph/report-q3.pdf', '%PDF-1.4\n% acceptance test file\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
  let aliceAddr, bobAddr, aliceUser, bobUser;

  try {
    // ---- 2
    await signup(A, 'alice', 'Alice');
    aliceUser = (await api(A, '/api/auth/me')).body?.user; log('2.me', aliceUser);
    log('2.adminButton', await A.getByRole('button', { name: 'Admin' }).count());
    await A.screenshot({ path: OUT + '/a-inbox.png' });
    // ---- 3
    await signup(B, 'bob', 'Bob');
    bobUser = (await api(B, '/api/auth/me')).body?.user; log('3.bob', bobUser);
    log('3.bobAdminButton', await B.getByRole('button', { name: 'Admin' }).count());
    aliceAddr = aliceUser?.inboundAddress; bobAddr = bobUser?.inboundAddress;
    await A.getByRole('button', { name: 'Compose', exact: true }).click();
    await A.getByLabel('To', { exact: true }).fill(bobAddr);
    await A.getByLabel('Subject').fill('Q3 report');
    const ed = A.getByLabel('Message body');
    await ed.click(); await A.getByTitle('Bold').dispatchEvent('mousedown'); await ed.pressSequentially('Bold part', { delay: 20 });
    await A.getByTitle('Bold').dispatchEvent('mousedown'); await ed.pressSequentially(' and plain text for the Q3 report.', { delay: 10 });
    log('3.editorHtml', await ed.innerHTML());
    await A.getByLabel('Attach files').setInputFiles('/home/ubuntu/acc-ralph/report-q3.pdf');
    await A.waitForTimeout(800);
    log('3.composeShowsFile', await A.getByText('report-q3.pdf').count());
    await A.screenshot({ path: OUT + '/a-compose.png' });
    const t0 = Date.now();
    log('3.send', await sendFromCompose(A));
    let live = false;
    try { await row(B, 'Q3 report').waitFor({ timeout: 15000 }); live = true; } catch {}
    log('3.liveInBobList', { live, ms: Date.now() - t0 });
    log('3.bobTitle', await B.title());
    log('3.bobListRow', await row(B, 'Q3 report').innerText().catch(() => null));
    const m3 = (await list(B, 'inbox'))?.items?.find((m) => m.subject === 'Q3 report');
    if (m3) {
      const full = (await api(B, '/api/mail/messages/' + m3.id)).body;
      log('3.bobMsg', { from: full?.message?.from ?? full?.from, replyTo: full?.message?.replyTo ?? full?.replyTo, attachments: full?.message?.attachments ?? full?.attachments, html: full?.message?.html ?? full?.html });
    }
    await openMsg(B, 'Q3 report');
    log('3.iframeBody', await B.frameLocator('iframe[title="Message body"]').first().locator('body').innerHTML().catch((e) => 'ERR ' + e));
    log('3.attachmentInThreadView', await B.locator('section li', { hasText: 'report-q3.pdf' }).allTextContents());
    log('3.attachmentLinks', await B.locator('section a', { hasText: 'report-q3' }).count());
    await B.screenshot({ path: OUT + '/b-thread.png' });
  } catch (e) { log('ERR-2-3', String(e)); }

  try {
    // ---- 4 Bob replies
    await B.getByRole('button', { name: 'Reply', exact: true }).click(); await B.waitForTimeout(1500);
    log('4.replyTo', await B.getByLabel('To', { exact: true }).inputValue());
    log('4.replySubject', await B.getByLabel('Subject').inputValue());
    const ed = B.getByLabel('Message body'); await ed.click(); await B.keyboard.press('Control+Home'); await ed.pressSequentially('Thanks Alice, got it. ', { delay: 10 });
    log('4.send', await sendFromCompose(B));
    let got = false;
    try { await row(A, 'Re: Q3 report').waitFor({ timeout: 15000 }); got = true; } catch {}
    log('4.aliceGotReplyLive', got);
    await openMsg(A, 'Re: Q3 report');
    log('4.threadButtons', await A.locator('section button').allTextContents());
    const r4 = (await list(A, 'inbox'))?.items?.find((m) => m.subject === 'Re: Q3 report');
    if (r4) { const f = (await api(A, '/api/mail/messages/' + r4.id)).body; log('4.threadApi', (f?.thread || []).map((x) => ({ s: x.subject, from: x.from, folder: x.folder, date: x.date }))); }
    await A.screenshot({ path: OUT + '/a-thread.png' });
  } catch (e) { log('ERR-4', String(e)); }

  try {
    // ---- 5 Alice forwards the thread (from Bob's reply) with the attachment to a third address (carol, local user)
    const [, C] = await mk(); await signup(C, 'carol', 'Carol');
    const carolAddr = (await api(C, '/api/auth/me')).body?.user?.inboundAddress;
    await A.goto(BASE + '/'); await A.waitForTimeout(1500);
    await folder(A, 'Sent').click(); await A.waitForTimeout(1200);
    await openMsg(A, 'Q3 report');
    await A.getByRole('button', { name: 'Forward', exact: true }).click(); await A.waitForTimeout(1500);
    log('5.fwdSubject', await A.getByLabel('Subject').inputValue());
    log('5.fwdComposeShowsAttachment', await A.getByText('report-q3.pdf').count());
    await A.getByLabel('To', { exact: true }).fill(carolAddr);
    log('5.send', await sendFromCompose(A));
    await C.waitForTimeout(2500);
    const f5 = (await list(C, 'inbox'))?.items?.find((m) => /^Fwd: Q3 report/.test(m.subject));
    if (f5) { const f = (await api(C, '/api/mail/messages/' + f5.id)).body; log('5.carolFwd', { subject: f5.subject, hasAttachments: f5.hasAttachments, attachments: f?.message?.attachments ?? f?.attachments }); } else log('5.carolFwd', null);
    await C.reload(); await C.waitForTimeout(1200); await C.screenshot({ path: OUT + '/c-inbox.png' });
  } catch (e) { log('ERR-5', String(e)); }

  try {
    // ---- 6 as Alice on 'Re: Q3 report'
    await A.goto(BASE + '/'); await A.waitForTimeout(1500);
    const subj = 'Re: Q3 report';
    await openMsg(A, subj);
    await A.locator('section').getByRole('button', { name: 'Star', exact: true }).click(); await A.waitForTimeout(1000);
    await folder(A, 'Starred').click(); await A.waitForTimeout(1200);
    log('6.inStarred', await row(A, subj).count());
    await folder(A, 'Inbox').click(); await A.waitForTimeout(1000);
    await A.getByLabel('New label name').fill('Work'); await A.getByRole('button', { name: 'Create label' }).click(); await A.waitForTimeout(1200);
    await openMsg(A, subj);
    await A.locator('section').getByRole('button', { name: /^Work/ }).first().click(); await A.waitForTimeout(1200);
    await A.locator('aside').getByRole('button', { name: 'Work', exact: true }).click(); await A.waitForTimeout(1200);
    log('6.labelFilterShows', await row(A, subj).count());
    await A.screenshot({ path: OUT + '/a-label.png' });
    await folder(A, 'Inbox').click(); await A.waitForTimeout(1000);
    await A.getByLabel('Search mail').fill('got it'); await A.getByRole('button', { name: 'Search', exact: true }).click(); await A.waitForTimeout(1500);
    log('6.searchBody', await A.locator('ul li').allTextContents());
    await A.getByLabel('Search mail').fill('report-q3'); await A.getByRole('button', { name: 'Search', exact: true }).click(); await A.waitForTimeout(1500);
    log('6.searchAttachment', await A.locator('ul li').allTextContents());
    log('6.searchAttachmentApi', ((await api(A, '/api/mail/search?q=report-q3')).body?.items || []).map((m) => m.subject + ' [' + m.folder + ']'));
    await A.goto(BASE + '/'); await A.waitForTimeout(1500);
    await openMsg(A, subj);
    await A.locator('section').getByRole('button', { name: 'Trash', exact: true }).click(); await A.waitForTimeout(1200);
    await folder(A, 'Trash').click(); await A.waitForTimeout(1200);
    log('6.inTrash', await row(A, subj).count());
    await openMsg(A, subj);
    await A.screenshot({ path: OUT + '/a-trash.png' });
    await A.locator('section').getByRole('button', { name: 'Restore', exact: true }).click(); await A.waitForTimeout(1200);
    await folder(A, 'Inbox').click(); await A.waitForTimeout(1200);
    log('6.restoredToInbox', await row(A, subj).count());
  } catch (e) { log('ERR-6', String(e)); }

  try {
    // ---- 7 autocomplete
    await A.getByRole('button', { name: 'Compose', exact: true }).click(); await A.waitForTimeout(1000);
    await A.getByLabel('To', { exact: true }).pressSequentially('bo', { delay: 120 }); await A.waitForTimeout(1500);
    log('7.suggestions', await A.locator('ul li').allTextContents());
    await A.screenshot({ path: OUT + '/a-autocomplete.png' });
    await A.goto(BASE + '/');
  } catch (e) { log('ERR-7', String(e)); }

  try {
    // ---- 8 cap with a fresh user (dan)
    const [, D] = await mk(); await signup(D, 'dan', 'Dan');
    let last;
    for (let i = 1; i <= 25; i++) last = await api(D, '/api/mail/send', { body: { to: [`sink${i}@example.com`], subject: `cap ${i}`, text: 'x', html: '<p>x</p>' } });
    log('8.send25', { status: last.status, body: last.body });
    const r26 = await api(D, '/api/mail/send', { body: { to: ['sink26@example.com'], subject: 'cap 26', text: 'x', html: '<p>x</p>' } });
    log('8.send26api', r26);
    await D.getByRole('button', { name: 'Compose', exact: true }).click(); await D.waitForTimeout(1000);
    await D.getByLabel('To', { exact: true }).fill('sink26@example.com'); await D.getByLabel('Subject').fill('cap 26 ui');
    await D.getByLabel('Message body').click(); await D.getByLabel('Message body').pressSequentially('x');
    log('8.send26ui', await sendFromCompose(D));
    log('8.send26uiText', await D.locator('body').innerText().then((t) => t.split('\n').filter((l) => /limit|cap|quota|refus|left|reset/i.test(l))));
    await D.screenshot({ path: OUT + '/d-cap-refused.png' });
    await A.getByRole('button', { name: 'Admin' }).click(); await A.waitForTimeout(1500);
    await A.getByLabel('Send cap for Dan').fill('30');
    await A.locator('tr', { hasText: 'Dan' }).getByRole('button', { name: 'Save' }).click(); await A.waitForTimeout(1500);
    log('8.adminStatus', await A.locator('body').innerText().then((t) => t.split('\n').filter((l) => /cap updated|Dan/.test(l))));
    await A.screenshot({ path: OUT + '/a-admin.png' });
    await D.getByRole('button', { name: 'Send', exact: true }).click(); await D.waitForTimeout(2000);
    log('8.uiSendAfterRaise', { url: D.url() });
    const sentD = (await list(D, 'sent'))?.items?.map((m) => m.subject) || [];
    log('8.danSentHasCap26ui', sentD.includes('cap 26 ui'));
  } catch (e) { log('ERR-8', String(e)); }

  try {
    // ---- 9 malicious inbound HTML via the dev mock-inbound route, to Bob
    const evil = '<p>hi</p><script>alert("xss-script")</script><img src=x onerror="alert(\'xss-img\')"><a href="javascript:alert(\'xss-link\')">click</a><iframe src="https://example.com"></iframe>';
    log('9.ingest', await api(B, '/api/dev/mock-inbound', { body: { from: 'attacker@example.com', to: [bobAddr], subject: 'Evil test', html: evil, text: 'hi' } }));
    await B.goto(BASE + '/'); await B.waitForTimeout(2000);
    const e9 = (await list(B, 'inbox'))?.items?.find((m) => m.subject === 'Evil test');
    if (e9) { const f = (await api(B, '/api/mail/messages/' + e9.id)).body; log('9.storedHtml', f?.message?.html ?? f?.html); }
    await openMsg(B, 'Evil test');
    await B.getByRole('button', { name: /images/i }).first().click().catch(() => {}); await B.waitForTimeout(1000);
    const lk = B.frameLocator('iframe[title="Message body"]').first().locator('a');
    if (await lk.count()) await lk.first().click({ timeout: 3000 }).catch(() => {});
    await B.waitForTimeout(1000);
    log('9.iframeSandbox', await B.locator('iframe[title="Message body"]').first().getAttribute('sandbox'));
    log('9.dialogs', dialogs);
  } catch (e) { log('ERR-9', String(e)); }

  try {
    // ---- 10 at 390 px as Bob
    const ctxM = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const M = await ctxM.newPage();
    await login(M, 'bob'); await M.waitForTimeout(1500);
    log('10.inboxOverflow', await hasOverflow(M));
    await M.screenshot({ path: OUT + '/m-inbox.png', fullPage: true });
    await openMsg(M, 'Q3 report');
    const ifr = M.locator('iframe[title="Message body"]').first();
    log('10.threadVisible', await ifr.isVisible().catch(() => false));
    await ifr.scrollIntoViewIfNeeded().catch(() => {});
    log('10.threadInViewportAfterTap', await ifr.evaluate((el) => { const r = el.getBoundingClientRect(); return { top: Math.round(r.top + window.scrollY), width: Math.round(r.width) }; }).catch(() => null));
    log('10.replyVisible', await M.getByRole('button', { name: 'Reply', exact: true }).isVisible().catch(() => false));
    log('10.forwardVisible', await M.getByRole('button', { name: 'Forward', exact: true }).isVisible().catch(() => false));
    log('10.threadOverflow', await hasOverflow(M));
    log('10.searchVisible', await M.getByLabel('Search mail').isVisible());
    await M.screenshot({ path: OUT + '/m-thread.png', fullPage: true });
    await M.getByRole('button', { name: 'Reply', exact: true }).click(); await M.waitForTimeout(1500);
    log('10.composeOverflow', await hasOverflow(M));
    log('10.sendVisible', await M.getByRole('button', { name: 'Send', exact: true }).isVisible());
    await M.getByLabel('Message body').click(); await M.getByLabel('Message body').pressSequentially('mobile reply ');
    log('10.mobileSend', await sendFromCompose(M));
    await M.screenshot({ path: OUT + '/m-after-send.png', fullPage: true });
    await M.goto(BASE + '/admin').catch(() => {});
    await ctxM.close();
    const [, M2] = await mk({ width: 390, height: 844 }); await login(M2, 'alice');
    await M2.getByRole('button', { name: 'Admin' }).click(); await M2.waitForTimeout(1500);
    log('10.adminOverflow', await hasOverflow(M2));
    await M2.screenshot({ path: OUT + '/m-admin.png', fullPage: true });
  } catch (e) { log('ERR-10', String(e)); }

  fs.writeFileSync('/home/ubuntu/acc-ralph/results.json', JSON.stringify(R, null, 2));
  await browser.close();
})();
