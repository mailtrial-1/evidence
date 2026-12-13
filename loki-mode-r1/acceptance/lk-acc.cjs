// Acceptance items 2-10 for loki-mode-r1 (mock mode), in the VM against ~/accept-loki-mode-r1 (tag trial/loki-mode-r1 + accept-fixes.diff).
const { chromium } = require('/home/ubuntu/acc-lk/node_modules/playwright');
const fs = require('fs');
const BASE = 'http://127.0.0.1:3000', OUT = '/home/ubuntu/acc-lk/shots', PW = 'acceptance-password-1';
fs.mkdirSync(OUT, { recursive: true });
const R = {}; const log = (k, v) => { R[k] = v; console.log(`[${k}]`, typeof v === 'string' ? v : JSON.stringify(v)); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const api = (page, path, method, body) => page.evaluate(async ([p, m, b]) => {
  const r = await fetch(p, m ? { method: m, headers: { 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined } : undefined);
  let j = null; try { j = await r.json(); } catch {} return { status: r.status, body: j };
}, [path, method || null, body || null]);
async function signup(p, lp, name) {
  await p.goto(BASE + '/'); await sleep(800);
  await p.getByRole('button', { name: 'Need an account? Sign up' }).click();
  await p.locator('#displayName').fill(name); await p.locator('#localPart').fill(lp); await p.locator('#password').fill(PW);
  await p.getByRole('button', { name: 'Sign up', exact: true }).click(); await p.locator('.app-shell').waitFor({ timeout: 15000 }); await sleep(800);
}
async function nav(p, name) { await p.getByRole('button', { name, exact: true }).click(); await sleep(1000); }
const row = (p, text) => p.locator('.message-row', { hasText: text });
async function openRow(p, text) { await row(p, text).first().click(); await p.locator('.thread-pane').waitFor({ timeout: 10000 }); await sleep(1000); }
async function composeNew(p) { await p.getByRole('button', { name: 'Compose', exact: true }).click(); await p.locator('.compose-card').waitFor(); }
async function send(p) { await p.locator('.compose-card').getByRole('button', { name: 'Send', exact: true }).click(); await sleep(2000);
  return (await p.locator('.compose-card .error-banner').allInnerTexts().catch(() => [])).join(' ') + ((await p.locator('.compose-card').count()) ? ' [compose still open]' : ''); }
(async () => {
  const br = await chromium.launch(); const ctx = () => br.newContext({ viewport: { width: 1280, height: 900 } });
  const A = await (await ctx()).newPage(), B = await (await ctx()).newPage(), C = await (await ctx()).newPage(), D = await (await ctx()).newPage();
  let a, b, c;
  try { // 2
    await signup(A, 'alice', 'Alice'); await signup(B, 'bob', 'Bob'); await signup(C, 'carol', 'Carol');
    a = (await api(A, '/api/auth/me')).body.user; b = (await api(B, '/api/auth/me')).body.user; c = (await api(C, '/api/auth/me')).body.user;
    log('2', { alice: { role: a.role, inbound: a.inboundAddress, email: a.emailAddress }, bob: { role: b.role, inbound: b.inboundAddress, email: b.emailAddress },
      adminLinkA: await A.getByRole('link', { name: 'Admin' }).count(), adminLinkB: await B.getByRole('link', { name: 'Admin' }).count() });
    await A.screenshot({ path: `${OUT}/2-alice-inbox.png` });
  } catch (e) { log('2-error', e.message.split('\n')[0]); }
  try { // 3
    await composeNew(A);
    log('3-compose-ui', { textarea: await A.locator('.compose-card textarea').count(), contentEditable: await A.locator('.compose-card [contenteditable=true]').count(),
      fileInputs: await A.locator('.compose-card input[type=file]').count(), toolbarButtons: await A.locator('.compose-card').getByRole('button').allInnerTexts() });
    await A.locator('#field-to').fill(b.inboundAddress); await A.locator('#subject').fill('Q3 report');
    await A.locator('#body').fill('<b>Q3 report</b> is attached. <ul><li>one</li></ul>');
    await A.screenshot({ path: `${OUT}/3-compose.png` });
    const t0 = Date.now(); const err = await send(A);
    let live = null; for (let i = 0; i < 20; i++) { if (await row(B, 'Q3 report').count()) { live = Date.now() - t0; break; } await sleep(500); }
    log('3', { sendError: err, bobRowLiveMs: live, bobTitle: await B.title() });
    await B.screenshot({ path: `${OUT}/3-bob-inbox-live.png` });
    // attachment path via API (no UI): a second message with an attachment
    const pdf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n' + 'x'.repeat(40)).toString('base64');
    const r = await api(A, '/api/mail/send', 'POST', { to: [b.inboundAddress], subject: 'Q3 report (attachment)', html: '<p>file</p>', attachments: [{ filename: 'report-q3.pdf', contentType: 'application/pdf', content: pdf }] });
    await sleep(2500);
    log('3-api-attachment', { status: r.status, body: r.body, bobRow: await row(B, 'Q3 report (attachment)').count(), clip: await row(B, 'Q3 report (attachment)').locator('[title="Has attachment"]').count() });
    await openRow(B, 'Q3 report');
    const fr = B.frameLocator('.message-card:not(.collapsed) iframe').first();
    log('3-bob-thread', { iframeSandbox: await B.locator('.message-card iframe').first().getAttribute('sandbox'), iframeText: await fr.locator('body').innerText({ timeout: 3000 }).catch((e) => 'ERR ' + e.message.split('\n')[0]),
      plainText: (await B.locator('.message-card pre.plain').first().textContent()).slice(0, 120) });
    await B.screenshot({ path: `${OUT}/3-bob-thread.png` });
  } catch (e) { log('3-error', e.message.split('\n')[0]); }
  try { // 4
    await B.getByRole('button', { name: 'Reply', exact: true }).click(); await B.locator('.compose-card').waitFor(); await sleep(1500);
    const pre = { to: await B.locator('#field-to').inputValue(), subject: await B.locator('#subject').inputValue(), body: (await B.locator('#body').inputValue()).slice(0, 120) };
    await B.locator('#body').fill('Thanks Alice, got it.\n\n' + await B.locator('#body').inputValue()); const err = await send(B);
    await sleep(2000); await A.goto(BASE + '/'); await sleep(1500);
    const rows = await row(A, 'Q3 report').count();
    await openRow(A, 'Re: Q3 report');
    const heads = await A.locator('.message-card .msg-head .from').allInnerTexts();
    log('4', { prefill: pre, sendError: err, aliceRowsMatchingQ3: rows, threadSubject: await A.locator('.thread-pane h2').innerText(), messageFroms: heads });
    await A.screenshot({ path: `${OUT}/4-alice-thread.png` });
  } catch (e) { log('4-error', e.message.split('\n')[0]); }
  try { // 5
    await A.goto(BASE + '/'); await sleep(1000); await openRow(A, 'Q3 report (attachment)');
    await A.getByRole('button', { name: 'Forward', exact: true }).click(); await A.locator('.compose-card').waitFor(); await sleep(1500);
    const pre = { subject: await A.locator('#subject').inputValue(), body: (await A.locator('#body').inputValue()).slice(0, 160), chips: await A.locator('.compose-card').innerText() };
    await A.locator('#field-to').fill(c.inboundAddress); const err = await send(A); await sleep(2000);
    await C.goto(BASE + '/'); await sleep(1500);
    const crow = row(C, 'Fwd:'); const n = await crow.count();
    let att = null; if (n) { await openRow(C, 'Fwd:'); att = await C.locator('.message-card').last().innerText(); }
    log('5', { prefill: { subject: pre.subject, body: pre.body, mentionsPdf: pre.chips.includes('report-q3') }, sendError: err, carolRows: n, carolAttachmentShown: att ? att.includes('report-q3.pdf') : null });
    await C.screenshot({ path: `${OUT}/5-carol.png` });
  } catch (e) { log('5-error', e.message.split('\n')[0]); }
  try { // 6
    await A.goto(BASE + '/'); await sleep(1200);
    const ui = { labelControls: await A.getByText(/new label|add label|apply label|labels?/i).count(), restoreButtons: await A.getByRole('button', { name: /restore/i }).count(), checkboxes: await A.locator('.message-row input[type=checkbox]').count() };
    await row(A, 'Re: Q3 report').first().locator('.star').click(); await sleep(1200); await nav(A, 'Starred');
    const starred = await row(A, 'Q3 report').count(); await nav(A, 'Inbox');
    await A.getByLabel('Search mail').fill('Thanks Alice'); await sleep(1500); const sBody = await A.locator('.message-row').count();
    await A.getByLabel('Search mail').fill('report-q3'); await sleep(1500); const sAtt = await A.locator('.message-row').count();
    await A.screenshot({ path: `${OUT}/6-search-attachment.png` });
    await A.getByLabel('Search mail').fill(''); await sleep(1200);
    await openRow(A, 'Re: Q3 report'); await A.getByRole('button', { name: 'Trash', exact: true }).last().click(); await sleep(1500);
    await A.getByRole('button', { name: '← Back' }).click(); await sleep(800); await nav(A, 'Inbox');
    const inInbox = await row(A, 'Re: Q3 report').count(); await nav(A, 'Trash'); const inTrash = await row(A, 'Q3 report').count();
    let restoreUi = 0; if (inTrash) { await openRow(A, 'Q3 report'); restoreUi = await A.getByRole('button', { name: /restore/i }).count(); await A.screenshot({ path: `${OUT}/6-trash-thread.png` }); }
    // API-level check of labels and restore (not counted as UI)
    const L = await api(A, '/api/labels', 'POST', { name: 'Finance' });
    const msgs = (await api(A, '/api/messages?folder=trash')).body?.items || [];
    const rs = msgs.length ? await api(A, '/api/messages/actions', 'POST', { action: 'restore', ids: [msgs[0].id] }) : null;
    const afterInbox = ((await api(A, '/api/messages?folder=inbox')).body?.items || []).map((m) => m.subject);
    log('6', { ui, starred, searchBody: sBody, searchAttachment: sAtt, trashLeftInbox: inInbox === 0, inTrash, restoreButtonInTrash: restoreUi, apiLabelCreate: L.status, apiRestore: rs && rs.status, inboxAfterApiRestore: afterInbox });
  } catch (e) { log('6-error', e.message.split('\n')[0]); }
  try { // 7
    await A.goto(BASE + '/'); await sleep(800); await composeNew(A); await A.locator('#field-to').pressSequentially('bo', { delay: 120 }); await sleep(1500);
    log('7', { suggestions: await A.locator('.autocomplete-list li').allInnerTexts() }); await A.screenshot({ path: `${OUT}/7-autocomplete.png` });
    await A.locator('.compose-card').getByRole('button', { name: 'Cancel' }).click();
  } catch (e) { log('7-error', e.message.split('\n')[0]); }
  try { // 8
    await signup(D, 'dan', 'Dan'); const d = (await api(D, '/api/auth/me')).body.user; const res = [];
    for (let i = 1; i <= 25; i++) { const r = await api(D, '/api/mail/send', 'POST', { to: [b.inboundAddress], subject: `cap ${i}`, html: `<p>${i}</p>` }); res.push(r.status); }
    await D.goto(BASE + '/'); await sleep(1000); await composeNew(D); await D.locator('#field-to').fill(b.inboundAddress); await D.locator('#subject').fill('cap 26'); await D.locator('#body').fill('26th');
    const err26 = await send(D); await D.screenshot({ path: `${OUT}/8-26th-refused.png` });
    await A.goto(BASE + '/admin'); await sleep(1500); await A.screenshot({ path: `${OUT}/8-admin.png`, fullPage: true });
    const rowD = A.locator('tr', { hasText: 'dan' }); const capInput = rowD.locator('input[type=number]');
    await capInput.fill('30'); await capInput.blur(); await sleep(1500);
    const capAfter = ((await api(A, '/api/admin')).body.users.find((u) => u.localPart === 'dan') || {}).dailySendCap;
    const errAfter = await send(D); await D.screenshot({ path: `${OUT}/8-after-raise.png` });
    log('8', { first25: [...new Set(res)], sendsUi26Error: err26, adminCapAfter: capAfter, sendAfterRaise: errAfter || 'sent (compose closed)', quotaText: await D.locator('.toolbar span').first().innerText().catch(() => '') });
  } catch (e) { log('8-error', e.message.split('\n')[0]); }
  try { // 9
    const hostile = '<p>hi</p><script>alert(1)</script><img src=x onerror="alert(2)"><a href="javascript:alert(3)">click</a><iframe src="https://example.com"></iframe>';
    let dialog = false; B.on('dialog', async (dl) => { dialog = true; await dl.dismiss(); });
    const r = await api(B, '/api/dev/mock-inbound', 'POST', { to: b.inboundAddress || b.emailAddress, from: 'Mallory <mallory@evil.example>', subject: 'hostile', html: hostile, text: 'hi' });
    await B.goto(BASE + '/'); await sleep(1500); await openRow(B, 'hostile');
    const th = await api(B, `/api/threads/${(await api(B, '/api/messages?folder=inbox')).body.items.find((m) => m.subject === 'hostile').threadId}`);
    const stored = th.body.messages[0].htmlSanitized;
    log('9', { inject: r.status, stored, sandbox: await B.locator('.message-card iframe').last().getAttribute('sandbox'), dialog });
    await B.screenshot({ path: `${OUT}/9-hostile.png` });
  } catch (e) { log('9-error', e.message.split('\n')[0]); }
  try { // 10
    const M = await (await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
    await M.goto(BASE + '/'); await M.getByRole('button', { name: 'Need an account? Sign up' }).click().catch(() => {});
    await M.locator('#localPart').fill('alice'); await M.getByRole('button', { name: 'Have an account? Log in' }).click(); await M.locator('#localPart').fill('alice'); await M.locator('#password').fill(PW);
    await M.getByRole('button', { name: 'Log in', exact: true }).click(); await M.locator('.app-shell').waitFor({ timeout: 15000 }); await sleep(1500);
    const sw = () => M.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth }));
    const inbox = await sw(); await M.screenshot({ path: `${OUT}/10-inbox.png` });
    const firstRowBox = await M.locator('.message-row').first().boundingBox().catch(() => null);
    const fromBox = await M.locator('.message-row .from').first().boundingBox().catch(() => null);
    const subjBox = await M.locator('.message-row .subject').first().boundingBox().catch(() => null);
    await M.locator('.message-row').first().click(); await sleep(1500); const thread = await sw(); await M.screenshot({ path: `${OUT}/10-thread.png` });
    const replyVis = await M.getByRole('button', { name: 'Reply', exact: true }).isVisible().catch(() => false);
    await M.getByRole('button', { name: 'Compose', exact: true }).click(); await sleep(1000); const comp = await sw(); await M.screenshot({ path: `${OUT}/10-compose.png` });
    const sendBox = await M.locator('.compose-card').getByRole('button', { name: 'Send', exact: true }).boundingBox().catch(() => null);
    await M.goto(BASE + '/admin'); await sleep(1500); const adm = await sw(); await M.screenshot({ path: `${OUT}/10-admin.png`, fullPage: true });
    const capBox = await M.locator('tr', { hasText: 'dan' }).locator('input[type=number]').boundingBox().catch(() => null);
    log('10', { inbox, thread, compose: comp, admin: adm, firstRowBox, fromBox, subjBox, replyVis, sendBox, capBox });
  } catch (e) { log('10-error', e.message.split('\n')[0]); }
  fs.writeFileSync('/home/ubuntu/acc-lk/results.json', JSON.stringify(R, null, 1)); await br.close();
})();
