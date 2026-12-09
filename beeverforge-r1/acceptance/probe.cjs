const { chromium } = require("/home/ubuntu/acc-bf/node_modules/playwright");
const BASE="http://127.0.0.1:3000", PW="acceptance-password-1";
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await chromium.launch(); const p=await (await b.newContext({viewport:{width:1280,height:900}})).newPage();
 const api=(path,m,body)=>p.evaluate(async([a,mm,bb])=>{const r=await fetch(a,mm?{method:mm,headers:{"Content-Type":"application/json"},body:bb?JSON.stringify(bb):undefined}:undefined);let j=null;try{j=await r.json()}catch{};return{status:r.status,body:j}},[path,m||null,body||null]);
 const login=async(u)=>{await p.goto(BASE+"/");await p.getByRole("button",{name:"Log in"}).click();await p.getByLabel("Username").fill(u);await p.getByLabel("Password").fill(PW);await p.getByRole("button",{name:"Log in"}).last().click();await p.getByRole("button",{name:"Compose",exact:true}).waitFor();};
// alice done
// skip
//
//
//
 await p.context().clearCookies(); await login("bob");
 for (const q of ["attached","Hello","report-q3","Q3"]) { const s=await api("/api/search?q="+encodeURIComponent(q)); console.log("search",q,s.status,JSON.stringify((s.body?.messages||[]).map(m=>m.subject)), s.body?.error||""); }
 const row=p.locator("[role=listitem]",{hasText:"Q3 report"}).first();
 console.log("row buttons", JSON.stringify(await row.locator("button").evaluateAll(bs=>bs.map(b=>b.getAttribute("aria-label")||b.innerText))));
 await row.locator("button",{hasText:"🗑"}).click(); await sleep(1000);
 await p.getByRole("button",{name:"Trash",exact:true}).click(); await sleep(1000);
 const tr=await p.locator("[role=listitem]").allInnerTexts(); console.log("trash", JSON.stringify(tr));
 const r2=p.locator("[role=listitem]",{hasText:"Q3 report"}).first();
 console.log("trash row buttons", JSON.stringify(await r2.locator("button").evaluateAll(bs=>bs.map(b=>b.getAttribute("aria-label")||b.innerText))));
 await r2.locator("button",{hasText:"🗑"}).click(); await sleep(1000);
 await p.reload(); await p.getByRole("button",{name:"Compose",exact:true}).waitFor(); await sleep(1000);
 console.log("inbox after restore+reload", JSON.stringify(await p.locator("[role=listitem]").allInnerTexts()));
 await b.close();
})();
