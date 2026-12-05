import { chromium } from '/home/ubuntu/mailtrial-baseline-r1/node_modules/playwright/index.mjs';
const B = 'http://localhost:3000', PW = 'acceptance-pass-123', out = (...a) => console.log(...a);
const browser = await chromium.launch();
async function login(lp) { const ctx = await browser.newContext(); const p = await ctx.newPage();
  await p.goto(B + '/login'); await p.getByLabel('Address', { exact: true }).fill(lp); await p.getByLabel('Password', { exact: true }).fill(PW);
  await p.getByRole('button', { name: /Sign in/ }).click(); await p.waitForURL(/inbox/, { timeout: 15000 }); await p.waitForTimeout(2000); return p; }
const api = (p, path) => p.evaluate(async (u) => (await fetch(u)).json(), path);
const b = await login('bob');
await b.getByText('Acceptance item 3').first().click(); await b.waitForURL(/thread/); await b.waitForTimeout(1500);
const tb = await b.locator('body').innerText(); out('bob thread view (attachment shown?):', /report-q3\.pdf/.test(tb), '| html bold rendered in iframe?', await b.locator('iframe').count());
await b.getByRole('button', { name: 'Reply', exact: true }).first().click(); await b.waitForTimeout(1500); out('reply ->', b.url());
const to = await b.getByLabel('To', { exact: true }).inputValue().catch(() => '?'); const subj = await b.getByLabel('Subject', { exact: true }).inputValue().catch(() => '?');
out('ITEM4 reply prefilled To:', to, '| Subject:', subj);
const ed = b.getByTestId('editor'); await ed.click(); await b.keyboard.press('Control+Home'); await b.keyboard.type('Bob replying. ');
await b.getByRole('button', { name: 'Send' }).click(); await b.waitForTimeout(2000);
const a = await login('alice');
const ain = await api(a, '/api/messages?folder=inbox'); out('alice inbox items:', ain.items?.map(m => `${m.subject} [thread ${m.threadId.slice(-5)}]`));
const asent = await api(a, '/api/messages?folder=sent'); out('alice sent items:', asent.items?.map(m => `${m.subject} [thread ${m.threadId.slice(-5)}]`));
const bin = await api(b, '/api/messages?folder=inbox'); out('bob inbox items:', bin.items?.map(m => `${m.subject} from ${m.from}`));
if (ain.items?.length) { await a.getByText(/Re: Acceptance item 3|Acceptance item 3/).first().click(); await a.waitForURL(/thread/); await a.waitForTimeout(1500);
  out('alice thread view:\n' + (await a.locator('main').innerText().catch(() => '')).slice(0, 800)); await a.screenshot({ path: '/tmp/acc/a-thread.png', fullPage: true }); }
await browser.close();
