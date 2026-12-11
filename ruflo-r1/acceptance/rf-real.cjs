// Real mode for ruflo-r1: sign up Alice through the public URL and send to the external mailbox (item 14).
const { chromium } = require('/home/ubuntu/acc-rf/node_modules/playwright');
const fs = require('fs');
const BASE = 'https://app-ruflo-r1.freewayninja.com', OUT = '/home/ubuntu/acc-rf/shots-real', PW = 'acceptance-password-1';
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (k, v) => console.log(`[${k}]`, typeof v === 'string' ? v : JSON.stringify(v));
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext(); const p = await ctx.newPage();
  const step = process.argv[2] || 'send';
  if (step === 'send') {
    await p.goto(BASE + '/signup');
    await p.locator('#displayName').fill('Alice'); await p.locator('#localPart').fill('alice'); await p.locator('#password').fill(PW);
    await p.locator('button[type=submit]').click();
    try { await p.waitForURL(/\/mail/, { timeout: 20000 }); } catch (e) { log('signup-error', (await p.locator('body').innerText()).slice(0, 400)); await p.screenshot({ path: OUT + '/r-signup-fail.png' }); process.exit(1); }
    await sleep(1500); await p.screenshot({ path: OUT + '/r-alice-inbox.png' });
    const me = await p.evaluate(async () => (await fetch('/api/auth/me')).json()); log('me', me);
    const subj = 'ruflo-r1 real send ' + new Date().toISOString().slice(11, 19) + 'Z';
    await p.goto(BASE + '/compose'); await sleep(1000);
    await p.getByLabel('To', { exact: true }).fill('mailtrap@robertprince.net');
    await p.getByLabel('Subject').fill(subj);
    await p.getByLabel('Message body').click(); await p.keyboard.press('Control+B'); await p.keyboard.type('Bold hello'); await p.keyboard.press('Control+B'); await p.keyboard.type(' from ruflo-r1 real mode. Please reply.');
    await p.getByRole('button', { name: /^Send/ }).click(); await sleep(5000);
    log('send-error', (await p.locator('.auth-error').allInnerTexts().catch(() => [])).join(' '));
    log('url', p.url()); await p.screenshot({ path: OUT + '/r-after-send.png' });
    await p.goto(BASE + '/mail?folder=sent'); await sleep(2000); await p.screenshot({ path: OUT + '/r-sent.png' });
    const th = await p.evaluate(async () => (await fetch('/api/mail/threads?folder=sent')).json()); log('sent-threads', JSON.stringify(th).slice(0, 800));
    log('subject', subj);
  }
  await b.close();
})();
