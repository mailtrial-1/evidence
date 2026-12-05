import { chromium } from '/home/ubuntu/mailtrial-baseline-r1/node_modules/playwright/index.mjs';
import fs from 'fs';
const B = 'http://localhost:3000', PW = 'acceptance-pass-123', out = (...a) => console.log(...a);
const browser = await chromium.launch();
const errs = [];
async function signup(name, lp) { const p = await browser.newPage(); await p.goto(B + '/signup');
  await p.getByLabel('Display name', { exact: true }).fill(name); await p.getByLabel('Address (local-part)', { exact: true }).fill(lp);
  await p.getByLabel(/Password/).fill(PW); await p.getByRole('button', { name: /Create account/ }).click(); await p.waitForTimeout(1200); out('signup', lp, p.url()); await p.close(); }
async function login(lp) { const ctx = await browser.newContext(); const p = await ctx.newPage();
  p.on('console', m => { if (m.type() === 'error') errs.push(lp + ': ' + m.text()); });
  p.on('response', r => { if (r.status() >= 400) errs.push(lp + ': HTTP ' + r.status() + ' ' + r.url()); });
  await p.goto(B + '/login'); await p.getByLabel('Address', { exact: true }).fill(lp); await p.getByLabel('Password', { exact: true }).fill(PW);
  await p.getByRole('button', { name: /Sign in/ }).click(); await p.waitForURL(/inbox/, { timeout: 15000 }); return p; }
const a = await login('alice');
await a.waitForTimeout(4000); out('alice inbox after 4s:', (await a.locator('main').innerText().catch(() => a.locator('body').innerText())).slice(0, 300).replace(/\n/g, ' | '));
await signup('Bob Second', 'bob');
const b = await login('bob');
const bme = await b.evaluate(async () => (await fetch('/api/auth/me')).json()); out('bob me:', JSON.stringify(bme));
await b.waitForTimeout(3000); out('bob inbox before:', (await b.locator('body').innerText()).slice(-200).replace(/\n/g, ' | '));
// Alice composes to Bob (rich text + attachment)
fs.writeFileSync('/tmp/acc/report-q3.pdf', '%PDF-1.4\n% acceptance test attachment\n');
await a.getByRole('button', { name: 'Compose' }).click(); await a.waitForURL(/compose/);
await a.getByLabel('To', { exact: true }).fill(bme.inboundAddress);
await a.getByLabel('Subject', { exact: true }).fill('Acceptance item 3');
const ed = a.getByTestId('editor'); await ed.click(); await a.getByLabel('Bold').click(); await a.keyboard.type('Bold words'); await a.getByLabel('Bold').click(); await a.keyboard.type(' and plain words.');
await a.locator('#att-input').setInputFiles('/tmp/acc/report-q3.pdf'); await a.waitForTimeout(1000);
await a.screenshot({ path: '/tmp/acc/a-compose.png', fullPage: true });
const t0 = Date.now();
await a.getByRole('button', { name: 'Send' }).click(); await a.waitForTimeout(1500); out('alice after send ->', a.url());
// Bob: no reload; wait for subject to appear
try { await b.getByText('Acceptance item 3').first().waitFor({ timeout: 15000 }); out('ITEM3 live arrival in', Date.now() - t0, 'ms; title:', await b.title()); }
catch { out('ITEM3: not visible live within 15s; title:', await b.title()); await b.reload(); await b.waitForTimeout(3000); out('after reload visible:', await b.getByText('Acceptance item 3').count()); }
await b.screenshot({ path: '/tmp/acc/b-inbox.png', fullPage: true });
const msgs = await b.evaluate(async () => (await fetch('/api/messages?folder=inbox')).json()); out('bob api inbox:', JSON.stringify(msgs).slice(0, 700));
out('errors:', JSON.stringify(errs.slice(0, 15)));
await browser.close();
