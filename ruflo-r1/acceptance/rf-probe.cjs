const { chromium } = require('/home/ubuntu/acc-rf/node_modules/playwright');
const BASE = 'http://127.0.0.1:3000', PW = 'acceptance-password-1';
(async () => {
  const br = await chromium.launch();
  for (const u of ['alice', 'bob', 'carol', 'dan']) {
    const p = await (await br.newContext()).newPage();
    const r = await p.request.post(BASE + '/api/auth/login', { data: { account: u, password: PW } });
    const f = {};
    for (const fo of ['inbox', 'sent', 'trash']) { const t = await p.request.get(BASE + '/api/mail/threads?folder=' + fo); const j = await t.json().catch(() => null); f[fo] = t.status() + ' ' + JSON.stringify(j).slice(0, 260); }
    console.log(u, 'login', r.status(), JSON.stringify(f));
  }
  await br.close();
})();
