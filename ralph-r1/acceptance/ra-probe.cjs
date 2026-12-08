const { chromium } = require('/home/ubuntu/mailtrial-ralph-r1/node_modules/playwright');
const BASE='http://127.0.0.1:3000', PW='acceptance-password-1';
const api=(p,path,o)=>p.evaluate(async([a,b])=>{const r=await fetch(a,b?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}:undefined);let j=null;try{j=await r.json()}catch{};return{status:r.status,body:j}},[path,o||null]);
(async()=>{
 const b=await chromium.launch(); const p=await (await b.newContext()).newPage();
 const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,200))}); p.on('pageerror',e=>errs.push('PAGEERR '+String(e).slice(0,200)));
 await p.goto(BASE+'/login'); await p.getByLabel('Email local-part').fill('bob'); await p.getByLabel('Password').fill(PW); await p.getByRole('button',{name:'Log in'}).click();
 await p.getByRole('button',{name:'Compose',exact:true}).waitFor();
 const inbox=(await api(p,'/api/mail/messages?folder=inbox')).body; const m=inbox.items.find(x=>x.subject==='Q3 report');
 console.log('bob inbox ids', inbox.items.map(x=>x.id+':'+x.subject));
 const full=(await api(p,'/api/mail/messages/'+m.id)).body; console.log('msg keys', Object.keys(full), 'message keys', full.message&&Object.keys(full.message)); console.log('attachments', JSON.stringify(full.message?.attachments)); 
 // hard load
 await p.goto(BASE+'/compose?mode=reply&id='+m.id); await p.waitForTimeout(4000);
 console.log('hard-load heading', await p.locator('h1,h2').allTextContents(), 'to=',await p.getByLabel('To',{exact:true}).inputValue(), 'subj=',await p.getByLabel('Subject').inputValue());
 // client nav via Reply button
 await p.goto(BASE+'/'); await p.waitForTimeout(1500); await p.locator('li',{hasText:'Q3 report'}).first().click(); await p.waitForTimeout(1500);
 await p.getByRole('button',{name:'Reply',exact:true}).click(); await p.waitForTimeout(4000);
 console.log('client-nav heading', await p.locator('h1,h2').allTextContents(), 'to=',await p.getByLabel('To',{exact:true}).inputValue(), 'subj=',await p.getByLabel('Subject').inputValue());
 console.log('errors', errs.slice(0,6));
 // alice sent copy attachments
 const p2=await (await b.newContext()).newPage(); await p2.goto(BASE+'/login'); await p2.getByLabel('Email local-part').fill('alice'); await p2.getByLabel('Password').fill(PW); await p2.getByRole('button',{name:'Log in'}).click(); await p2.getByRole('button',{name:'Compose',exact:true}).waitFor();
 const sent=(await api(p2,'/api/mail/messages?folder=sent')).body; const s=sent.items.find(x=>x.subject==='Q3 report'); const sf=(await api(p2,'/api/mail/messages/'+s.id)).body;
 console.log('alice sent hasAttachments', s.hasAttachments, 'attachments', JSON.stringify(sf.message?.attachments));
 const ev=(await api(p,'/api/mail/messages?folder=inbox')).body.items.find(x=>x.subject==='Evil test'); const ef=(await api(p,'/api/mail/messages/'+ev.id)).body; console.log('evil html', ef.message?.html);
 await b.close();})();
