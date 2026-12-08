// Items 4-6, 9, 10 continued for ralph-r1: reply/forward reached by full page load (the Reply/Forward buttons' client-side navigation opens a blank Compose).
const { chromium } = require('/home/ubuntu/mailtrial-ralph-r1/node_modules/playwright');
const fs=require('fs'); const BASE='http://127.0.0.1:3000', PW='acceptance-password-1', OUT='/home/ubuntu/acc-ralph/shots';
const R=JSON.parse(fs.readFileSync('/home/ubuntu/acc-ralph/results.json')); const log=(k,v)=>{R[k]=v;console.log(`[${k}]`,typeof v==='string'?v:JSON.stringify(v))};
const api=(p,path,o)=>p.evaluate(async([a,b])=>{const r=await fetch(a,b?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}:undefined);let j=null;try{j=await r.json()}catch{};return{status:r.status,body:j}},[path,o||null]);
const list=async(p,f)=>(await api(p,'/api/mail/messages?folder='+f)).body?.items||[];
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const row=(p,s)=>p.locator('li',{has:p.locator('span',{hasText:new RegExp('^'+esc(s)+'$')})}).first();
const folder=(p,n)=>p.locator('aside button',{hasText:new RegExp('^'+n)}).first();
const openMsg=async(p,s)=>{await row(p,s).click();await p.waitForTimeout(1500)};
const send=async(p)=>{await p.getByRole('button',{name:'Send',exact:true}).click();await p.waitForTimeout(2000);return{url:p.url(),error:(await p.locator('p[style*="color: rgb(187, 0, 0)"]').allTextContents()).join(' | ')}};
const overflow=p=>p.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1);
async function login(p,lp){await p.goto(BASE+'/login');await p.getByLabel('Email local-part').fill(lp);await p.getByLabel('Password').fill(PW);await p.getByRole('button',{name:'Log in'}).click();await p.getByRole('button',{name:'Compose',exact:true}).waitFor({timeout:15000});}
(async()=>{
 const b=await chromium.launch(); const ctx=()=>b.newContext({viewport:{width:1280,height:900}});
 const A=await (await ctx()).newPage(), B=await (await ctx()).newPage(), C=await (await ctx()).newPage();
 await login(A,'alice'); await login(B,'bob'); await login(C,'carol');
 try{ // 4
  const m=(await list(B,'inbox')).find(x=>x.subject==='Q3 report');
  await B.goto(BASE+'/compose?mode=reply&id='+m.id); await B.waitForTimeout(3000);
  log('4b.prefill',{to:await B.getByLabel('To',{exact:true}).inputValue(),subject:await B.getByLabel('Subject').inputValue()});
  const ed=B.getByLabel('Message body'); await ed.click(); await B.keyboard.press('Control+Home'); await ed.pressSequentially('Thanks Alice, got it. ',{delay:10});
  const t0=Date.now(); log('4b.send',await send(B));
  let got=false; try{await row(A,'Re: Q3 report').waitFor({timeout:15000});got=true}catch{} log('4b.aliceGotReplyLive',{got,ms:Date.now()-t0});
  const r=(await list(A,'inbox')).find(x=>x.subject==='Re: Q3 report');
  if(r){const f=(await api(A,'/api/mail/messages/'+r.id)).body; log('4b.threadApi',(f.thread||[]).map(x=>({id:x.id,s:x.subject,from:x.from,folder:x.folder,date:x.date})));}
  await openMsg(A,'Re: Q3 report'); log('4b.threadUiButtons',await A.locator('section button').allTextContents()); await A.screenshot({path:OUT+'/a-thread.png'});
 }catch(e){log('ERR-4b',String(e))}
 try{ // 5 forward Alice's thread (her Sent original carries the attachment) to carol, by full page load
  const s=(await list(A,'sent')).find(x=>x.subject==='Q3 report');
  await A.goto(BASE+'/compose?mode=forward&id='+s.id); await A.waitForTimeout(3000);
  log('5b.prefill',{subject:await A.getByLabel('Subject').inputValue(),attachmentShown:await A.getByText('report-q3.pdf').count()});
  const carol=(await api(C,'/api/auth/me')).body.user.inboundAddress; await A.getByLabel('To',{exact:true}).fill(carol);
  log('5b.send',await send(A)); await C.waitForTimeout(2500);
  const f=(await list(C,'inbox')).find(x=>/^Fwd:/.test(x.subject));
  if(f){const ff=(await api(C,'/api/mail/messages/'+f.id)).body; log('5b.carolFwd',{subject:f.subject,hasAttachments:f.hasAttachments,attachments:ff.message.attachments});} else log('5b.carolFwd',null);
  const af=(await list(A,'sent')).find(x=>/^Fwd:/.test(x.subject)); if(af){const ff=(await api(A,'/api/mail/messages/'+af.id)).body; log('5b.aliceSentFwd',{hasAttachments:af.hasAttachments,attachments:ff.message.attachments});}
  // also forward from Alice's received reply (the thread as she sees it in Inbox)
  const rr=(await list(A,'inbox')).find(x=>x.subject==='Re: Q3 report');
  if(rr){await A.goto(BASE+'/compose?mode=forward&id='+rr.id); await A.waitForTimeout(3000); log('5b.fwdFromReplyShowsAttachment',await A.getByText('report-q3.pdf').count());}
 }catch(e){log('ERR-5b',String(e))}
 try{ // 6 on 'Re: Q3 report'
  await A.goto(BASE+'/'); await A.waitForTimeout(1500); const subj='Re: Q3 report';
  await openMsg(A,subj); await A.locator('section').getByRole('button',{name:'Star',exact:true}).click(); await A.waitForTimeout(1000);
  await folder(A,'Starred').click(); await A.waitForTimeout(1200); log('6.inStarred',await row(A,subj).count());
  await folder(A,'Inbox').click(); await A.waitForTimeout(1000);
  await A.getByLabel('New label name').fill('Work'); await A.getByRole('button',{name:'Create label'}).click(); await A.waitForTimeout(1200);
  await openMsg(A,subj); await A.locator('section').getByRole('button',{name:/^Work/}).first().click(); await A.waitForTimeout(1200);
  await A.locator('aside').getByRole('button',{name:'Work',exact:true}).click(); await A.waitForTimeout(1200);
  log('6.labelFilterShows',await row(A,subj).count()); await A.screenshot({path:OUT+'/a-label.png'});
  await folder(A,'Inbox').click(); await A.waitForTimeout(1000);
  await A.getByLabel('Search mail').fill('got it'); await A.getByRole('button',{name:'Search',exact:true}).click(); await A.waitForTimeout(1500);
  log('6.searchBody',await A.locator('ul li').allTextContents());
  await A.getByLabel('Search mail').fill('report-q3'); await A.getByRole('button',{name:'Search',exact:true}).click(); await A.waitForTimeout(1500);
  log('6.searchAttachment',await A.locator('ul li').allTextContents());
  log('6.searchAttachmentBob',((await api(B,'/api/mail/search?q=report-q3')).body?.items||[]).map(m=>m.subject));
  await A.goto(BASE+'/'); await A.waitForTimeout(1500); await openMsg(A,subj);
  await A.locator('section').getByRole('button',{name:'Trash',exact:true}).click(); await A.waitForTimeout(1200);
  await folder(A,'Trash').click(); await A.waitForTimeout(1200); log('6.inTrash',await row(A,subj).count());
  await openMsg(A,subj); await A.screenshot({path:OUT+'/a-trash.png'});
  await A.locator('section').getByRole('button',{name:'Restore',exact:true}).click(); await A.waitForTimeout(1200);
  await folder(A,'Inbox').click(); await A.waitForTimeout(1200); log('6.restoredToInbox',await row(A,subj).count());
 }catch(e){log('ERR-6',String(e))}
 try{ // 9 stored html
  const ev=(await list(B,'inbox')).find(x=>x.subject==='Evil test'); const f=(await api(B,'/api/mail/messages/'+ev.id)).body; log('9.storedHtml',f.message.htmlSanitized);
  await B.goto(BASE+'/'); await B.waitForTimeout(1500); await openMsg(B,'Evil test'); log('9.iframeSandboxAttr',await B.locator('iframe[title="Message body"]').first().evaluate(e=>e.hasAttribute('sandbox')?JSON.stringify(e.getAttribute('sandbox')):'none'));
 }catch(e){log('ERR-9b',String(e))}
 try{ // 10 mobile: reply by tapping Reply, and by full load; forward; admin
  const M=await (await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true})).newPage(); await login(M,'bob');
  await openMsg(M,'Q3 report'); await M.getByRole('button',{name:'Reply',exact:true}).click(); await M.waitForTimeout(3000);
  log('10b.tapReplyPrefill',{heading:await M.locator('h1,h2').allTextContents(),to:await M.getByLabel('To',{exact:true}).inputValue()});
  const m=(await list(M,'inbox')).find(x=>x.subject==='Q3 report'); await M.goto(BASE+'/compose?mode=reply&id='+m.id); await M.waitForTimeout(3000);
  log('10b.loadReplyOverflow',await overflow(M)); await M.getByLabel('Message body').click(); await M.keyboard.press('Control+Home'); await M.getByLabel('Message body').pressSequentially('mobile reply ');
  log('10b.mobileReplySend',await send(M)); await M.screenshot({path:OUT+'/m-compose.png',fullPage:true});
  await M.goto(BASE+'/admin').catch(()=>{}); 
 }catch(e){log('ERR-10b',String(e))}
 fs.writeFileSync('/home/ubuntu/acc-ralph/results.json',JSON.stringify(R,null,2)); await b.close();})();
