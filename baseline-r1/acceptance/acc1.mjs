import { chromium } from '/home/ubuntu/mailtrial-baseline-r1/node_modules/playwright/index.mjs';
const B = 'http://localhost:3000', PW = 'acceptance-pass-123';
const out = (...a) => console.log(...a);
const browser = await chromium.launch();
async function signup(name, lp) {
  const p = await browser.newPage(); await p.goto(B + '/signup');
  await p.getByLabel('Display name', { exact: true }).fill(name);
  await p.getByLabel('Address (local-part)', { exact: true }).fill(lp);
  await p.getByLabel(/Password/).fill(PW);
  await p.getByRole('button', { name: /Create account/ }).click();
  await p.waitForTimeout(1500); out('after signup', lp, '->', p.url());
  const err = await p.locator('[role=alert], .error').allInnerTexts().catch(() => []); if (err.length) out('  msg:', err);
  await p.close();
}
async function login(lp) {
  const ctx = await browser.newContext(); const p = await ctx.newPage();
  await p.goto(B + '/login');
  await p.getByLabel('Address', { exact: true }).fill(lp);
  await p.getByLabel('Password', { exact: true }).fill(PW);
  await p.getByRole('button', { name: /Sign in/ }).click();
  await p.waitForURL(/inbox/, { timeout: 15000 }); return p;
}
await signup('Alice Admin', 'alice');
const a = await login('alice');
await a.screenshot({ path: '/tmp/acc/a-inbox.png', fullPage: true });
out('--- alice inbox text ---\n' + (await a.locator('body').innerText()).slice(0, 1500));
const me = await a.evaluate(async () => (await fetch('/api/auth/me')).json()); out('me:', JSON.stringify(me));
await a.goto(B + '/admin'); await a.waitForTimeout(1000);
out('--- admin page ---\n' + (await a.locator('body').innerText()).slice(0, 1200));
await browser.close();
