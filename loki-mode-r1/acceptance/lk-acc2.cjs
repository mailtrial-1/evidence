// loki-mode-r1 acceptance, part 2: API-level checks behind the unreachable thread view (items 3-6, 9) and the 390 px pass (item 10).
const { chromium } = require('/home/ubuntu/acc-lk/node_modules/playwright');
const fs = require('fs'); const BASE = 'http://127.0.0.1:3000', OUT = '/home/ubuntu/acc-lk/shots', PW = 'acceptance-password-1';
const R = {}; const log = (k, v) => { R[k] = v; console.log(`[${k}]`, JSON.stringify(v)); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const api = (page, path, method, body) => page.evaluate(async ([p, m, b]) => { const r = await fetch(p, m ? { method: m, headers: { 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined } : undefined);
  let j = null; try { j = await r.json(); } catch {} return { status: r.status, body: j }; }, [path, method || null, body || null]);
async function login(p, lp) { await p.goto(BASE + '/'); await sleep(600); await p.locator('#localPart').fill(lp); await p.locator('#password').fill(PW);
  await p.getByRole('button', { name: 'Log in', exact: true }).click(); await p.locator('.app-shell').waitFor({ timeout: 15000 }); await sleep(800); }
const items = async (p, f, q) => (await api(p, `/api/messages?folder=${f}${q ? '&q=' + encodeURIComponent(q) : ''}`)).body?.items || [];
(async () => {
  const br = await chromium.launch(); const ctx = () => br.newContext({ viewport: { width: 1280, height: 900 } });
  const A = await (await ctx()).newPage(), B = await (await ctx()).newPage(), C = await (await ctx()).newPage();
  await login(A, 'alice'); await login(B, 'bob'); await login(C, 'carol');
  const a = (await api(A, '/api/auth/me')).body.user, c = (await api(C, '/api/auth/me')).body.user;
  try { // 3: Bob's copies
    const bi = await items(B, 'inbox'); const q3 = bi.find((m) => m.subject === 'Q3 report'), q3a = bi.find((m) => m.subject === 'Q3 report (attachment)');
    const t = await api(B, `/api/threads/${q3.id}`), ta = await api(B, `/api/threads/${q3a.id}`);
    log('3-api', { q3Html: t.body.messages[0].htmlSanitized, q3Text: t.body.messages[0].text, attMsgHasAttachment: q3a.hasAttachment, attMsgAttachments: ta.body.messages[0].attachments.map((x) => x.filename),
      aliceSentCopyAttachments: (await api(A, `/api/threads/${(await items(A, 'sent')).find((m) => m.subject === 'Q3 report (attachment)').id}`)).body.messages[0].attachments.map((x) => x.filename) });
  } catch (e) { log('3-api-error', e.message.split('\n')[0]); }
  try { // 4: reply via API, as the unreachable Reply button would
    const q3 = (await items(B, 'inbox')).find((m) => m.subject === 'Q3 report');
    const pre = (await api(B, '/api/mail/reply', 'POST', { id: q3.id, kind: 'reply' })).body;
    const s = await api(B, '/api/mail/send', 'POST', { to: pre.to, subject: pre.subject, html: '<p>Thanks Alice, got it.</p>' + (pre.quote || ''), inReplyTo: pre.inReplyTo, references: pre.references });
    await sleep(2000); const ai = await items(A, 'inbox'); const re = ai.find((m) => /^Re: Q3 report$/.test(m.subject));
    const th = re ? (await api(A, `/api/threads/${re.id}`)).body : null;
    log('4-api', { prefill: { to: pre.to, subject: pre.subject, quoteStart: (pre.quote || '').slice(0, 80), keys: Object.keys(pre) }, send: s.status,
      aliceInboxSubjects: ai.map((m) => m.subject).filter((x) => /Q3/.test(x)), threadMessages: th ? th.messages.map((m) => `${m.direction} ${m.subject}`) : null });
  } catch (e) { log('4-api-error', e.message.split('\n')[0]); }
  try { // 5: forward via API
    const src = (await items(A, 'sent')).find((m) => m.subject === 'Q3 report (attachment)');
    const pre = (await api(A, '/api/mail/reply', 'POST', { id: src.id, kind: 'forward' })).body;
    const s = await api(A, '/api/mail/send', 'POST', { to: [c.inboundAddress], subject: pre.subject, html: pre.quote || '' });
    await sleep(2000); const ci = await items(C, 'inbox'); const f = ci.find((m) => /^Fwd:/.test(m.subject));
    log('5-api', { prefill: { subject: pre.subject, keys: Object.keys(pre), attachments: pre.attachments ?? null }, send: s.status, carol: f ? { subject: f.subject, hasAttachment: f.hasAttachment } : null });
  } catch (e) { log('5-api-error', e.message.split('\n')[0]); }
  try { // 6: star (list UI), search (UI), trash/restore/labels availability
    await A.goto(BASE + '/'); await sleep(1200);
    const ui = { rowCheckboxes: await A.locator('.message-row input[type=checkbox]').count(), labelCreate: await A.getByText(/new label|create label|add label/i).count(), restoreBtns: await A.getByRole('button', { name: /restore/i }).count() };
    await A.locator('.message-row', { hasText: 'Re: Q3 report' }).first().locator('.star').click(); await sleep(1200);
    await A.getByRole('button', { name: 'Starred', exact: true }).click(); await sleep(1200); const starred = await A.locator('.message-row').allInnerTexts();
    await A.getByRole('button', { name: 'Inbox', exact: true }).click(); await sleep(800);
    await A.getByLabel('Search mail').fill('Thanks Alice'); await sleep(1500); const sBody = await A.locator('.message-row').allInnerTexts();
    await A.getByLabel('Search mail').fill('report-q3'); await sleep(1500); const sAtt = await A.locator('.message-row').allInnerTexts();
    await A.screenshot({ path: `${OUT}/6-search-attachment.png` }); await A.getByLabel('Search mail').fill(''); await sleep(800);
    const re = (await items(A, 'inbox')).find((m) => m.subject === 'Re: Q3 report');
    const tr = await api(A, '/api/messages/actions', 'POST', { action: 'trash', ids: [re.id] }); const afterTrash = (await items(A, 'trash')).map((m) => m.subject);
    const rs = await api(A, '/api/messages/actions', 'POST', { action: 'restore', ids: [re.id] }); const afterRestore = (await items(A, 'inbox')).some((m) => m.id === re.id);
    const L = await api(A, '/api/labels', 'POST', { name: 'Finance' }); const lab = await api(A, '/api/messages/actions', 'POST', { action: 'label', ids: [re.id], labelId: L.body?.label?.id });
    await A.goto(BASE + '/'); await sleep(1200); await A.getByRole('button', { name: 'Finance', exact: true }).click().catch(() => {}); await sleep(1200);
    const labelView = await A.locator('.message-row').count(); await A.screenshot({ path: `${OUT}/6-label-click.png` });
    log('6', { ui, starred, searchBodyRows: sBody.map((x) => x.replace(/\s+/g, ' ').slice(0, 60)), searchAttRows: sAtt.map((x) => x.replace(/\s+/g, ' ').slice(0, 60)),
      apiTrash: tr.status, trashList: afterTrash, apiRestore: rs.status, restoredToInbox: afterRestore, apiLabel: [L.status, lab.status], labelNavShowsRows: labelView, inboxRows: (await items(A, 'inbox')).length });
  } catch (e) { log('6-error', e.message.split('\n')[0]); }
  try { // 9 stored html
    const h = (await items(B, 'inbox')).find((m) => m.subject === 'hostile');
    log('9-api', h ? { stored: (await api(B, `/api/threads/${h.id}`)).body.messages[0].htmlSanitized, snippet: h.snippet } : 'no hostile message (inject not reached)');
  } catch (e) { log('9-error', e.message.split('\n')[0]); }
  try { // 10
    const M = await (await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage(); await login(M, 'alice');
    const sw = () => M.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth }));
    const inbox = await sw(); await M.screenshot({ path: `${OUT}/10-inbox.png` });
    const box = async (s) => M.locator(s).first().boundingBox().catch(() => null);
    const rowB = { row: await box('.message-row'), from: await box('.message-row .from'), subject: await box('.message-row .subject'), sidebar: await box('.sidebar') };
    await M.getByRole('button', { name: 'Compose', exact: true }).click(); await sleep(1000); const comp = await sw(); await M.screenshot({ path: `${OUT}/10-compose.png` });
    const sendBox = await M.locator('.compose-card').getByRole('button', { name: 'Send', exact: true }).boundingBox().catch(() => null);
    await M.goto(BASE + '/admin'); await sleep(1500); const adm = await sw(); await M.screenshot({ path: `${OUT}/10-admin.png`, fullPage: true });
    const capBox = await M.locator('tr', { hasText: 'dan' }).locator('input[type=number]').boundingBox().catch(() => null);
    log('10', { inbox, rowBoxes: rowB, compose: comp, sendBox, admin: adm, capBox });
  } catch (e) { log('10-error', e.message.split('\n')[0]); }
  fs.writeFileSync('/home/ubuntu/acc-lk/results2.json', JSON.stringify(R, null, 1)); await br.close();
})();
