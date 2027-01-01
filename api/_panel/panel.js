/* Control Panel: sent by /api/admin to a logged-in browser only, then run on top of index.html (it uses the page's functions and data).
   Its pages are in panel.html, its styles stay in index.html. */
"use strict";
Object.assign(V,{admin:"admin","admin/items":"items","admin/upgrade":"cpup","admin/skills":"cpsk","admin/stats":"cpst","admin/screen":"cpsc","admin/keys":"cpdk","admin/loot":"cplt","admin/drops":"cpdr","admin/prices":"cppr","admin/divine":"cpdv","admin/atlas":"cpat"});
GROUPS.push(["admin","Control Panel",[["admin/items","Items"],["admin/upgrade","Upgrade Cost"],["admin/skills","Skill Booster"],["admin/stats","Statistics"],["admin/screen","Screen Tracker"],["admin/keys","Dungeon Keys"],["admin/loot","Loot Tracker"],["admin/drops","Drops"],["admin/prices","Prices"],["admin/divine","Divine Simulator"],["admin/atlas","Skill Atlas"]]]);
/* called by route() for every page */
function cpRoute(c,quiet){
  if(c.v==="admin")drawDb();
  if(c.v==="items")drawItems();
  if(c.v==="cpup"){cuRen=-1;loadCat(cuCat);drawCpU()}
  if(c.v==="cpsk")drawCpS();
  if(c.v==="cpst")drawStats();
  if(c.v==="cpsc"&&!quiet)drawScA();
  if(c.v==="cpdk"&&!quiet)drawDk();
  if(c.v==="cplt"&&!quiet)drawLt();
  if(c.v==="cpdr"&&!quiet)drawDrops();
  if(c.v==="cpat")drawAtlas();
  if(c.v==="cppr"&&!quiet)prLoad();
  if(c.v==="cpdv")dvLoad().then(drawCpDv,()=>{$("cdvBody").innerHTML=`<tr><td colspan="4" class="err">The bonus list could not be loaded.</td></tr>`});
}

/* ---------- Divine Simulator: switch bonus rows off (DVOFF, saved as meta 'dvOff') ---------- */
const CDV_POOLS=["Normal","6/7","Exalted","Exalted 6/7","Divine","Divine 6/7","Exalted + Divine","Exalted + Divine 6/7"];   // the pools the simulator uses
let cdvP="Exalted",cdvKs=[];   // the pool picked and the rows it shows
function drawCpDv(){
  if(!DVB)return;
  const it=$("cdvIt"),sel=it.value,q=$("cdvQ").value.trim().toLowerCase();
  if(!it.options.length)it.innerHTML='<option value="">All items</option>'+DVB.items.map((n,i)=>`<option value="${i}">${esc(n)}</option>`).join("");
  $("cdvPool").innerHTML=CDV_POOLS.map(p=>{const off=(DVB.pools[p]||[]).filter(r=>DVOFF.has(p+"|"+r[0])).length;
    return `<button data-p="${esc(p)}" aria-pressed="${p===cdvP}">${esc(p)}${off?` <small>(${off} off)</small>`:""}</button>`}).join("");
  const rows=(DVB.pools[cdvP]||[]).filter(r=>(sel===""||r[1].includes(+sel))&&(!q||r[0].toLowerCase().includes(q)));
  $("cdvCnt").textContent=`${DVOFF.size} switched off`;
  if(document.activeElement!==$("cdvCh"))$("cdvCh").value=DVCH;
  /* the picked pool: switch every attribute shown (the item / search filters count) on or off at once */
  const ks=rows.map(r=>cdvP+"|"+r[0]),on=ks.filter(k=>!DVOFF.has(k)).length,flt=sel!==""||q;
  $("cdvBar").innerHTML=`<span class="muted"><b>${esc(cdvP)}</b> · ${on} of ${ks.length} on${flt?" (filtered)":""}</span><button data-all="1"${on===ks.length?" disabled":""}>Turn ${flt?"shown":"all"} on</button><button data-all="0"${!on?" disabled":""}>Turn ${flt?"shown":"all"} off</button>`;
  cdvKs=ks;
  $("cdvBody").innerHTML=rows.map((r,i)=>{const k=cdvP+"|"+r[0],on=!DVOFF.has(k);
    return `<tr class="${on?"":"off"}" style="--i:${Math.min(i,30)}"><td><b>${esc(r[0])}</b></td><td class="it">${r[1].map(x=>esc(DVB.items[x])).join(", ")}</td><td class="tr">${r[2].map(esc).join(" / ")}</td>`+
      `<td><label><input type="checkbox" data-k="${esc(k)}"${on?" checked":""}> ${on?"On":"Off"}</label></td></tr>`}).join("")||`<tr><td colspan="4" class="muted">No attribute in this pool for these filters.</td></tr>`;
}
const cdvSave=()=>{sv("dvOff",[...DVOFF]);dbQueue("dvOff");drawCpDv()};
$("cdvPool").onclick=e=>{const b=e.target.closest("[data-p]");if(b){cdvP=b.dataset.p;drawCpDv()}};
$("cdvCh").onchange=()=>{const v=parse($("cdvCh").value);DVCH=isFinite(v)?Math.max(0,Math.min(100,v)):DVCH;$("cdvCh").value=DVCH;sv("dvChaos",DVCH);dbQueue("dvChaos")};
$("cdvIt").onchange=drawCpDv;$("cdvQ").oninput=drawCpDv;
$("cdvBody").addEventListener("change",e=>{const k=e.target.dataset.k;if(k===undefined)return;e.target.checked?DVOFF.delete(k):DVOFF.add(k);cdvSave()});
$("cdvBar").onclick=e=>{const b=e.target.closest("[data-all]");if(!b)return;for(const k of cdvKs)b.dataset.all==="1"?DVOFF.delete(k):DVOFF.add(k);cdvSave()};

/* ---------- visitors: a browser's random code, or the name given to it here; a click renames it (Loot Tracker logs and Statistics) ---------- */
const vHue=v=>{let h=0;for(const c of v)h=(h*31+c.charCodeAt(0))%360;return h};
const vTag=(id,name)=>`<button class="ltv${name?" nm":""}" data-vid="${esc(id)}" data-vn="${esc(name||"")}" style="--h:${vHue(id)}" title="${name?"Code "+esc(id.slice(0,6))+" · click to rename":"Same code = same browser · click to name it"}">${esc(name||id.slice(0,6))}</button>`;
document.addEventListener("click",e=>{
  const t=e.target.closest("button.ltv");if(!t)return;
  const id=t.dataset.vid,old=t.dataset.vn,i=document.createElement("input");
  i.className="ltvi";i.value=old;i.maxLength=40;i.placeholder="Name";i.setAttribute("aria-label","Name for visitor "+id.slice(0,6));
  t.replaceWith(i);i.focus();i.select();
  let done=false;
  const put=n=>{const w=document.createElement("template");w.innerHTML=vTag(id,n);if(i.isConnected)i.replaceWith(w.content)};
  const end=async ok=>{
    if(done)return;done=true;
    const n=i.value.trim();if(!ok||n===old)return put(old);
    i.disabled=true;
    try{
      const r=await fetch(STATS,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({id,name:n})});if(!r.ok)throw await why(r);
      put(n);if(prL)for(const l of prL)if(l.vid===id)l.who=n;
      document.querySelectorAll("button.ltv").forEach(x=>{if(x.dataset.vid===id)x.outerHTML=vTag(id,n)});   // every place that shows this visitor
      dbNote(n?`Saved: ${id.slice(0,6)} is ${n}.`:"Name removed.");
    }catch(x){put(old);dbNote("NOT saved ("+(typeof x==="string"?x:"no answer")+").",true)}
  };
  i.onkeydown=e=>{if(e.key==="Enter")end(true);else if(e.key==="Escape")end(false)};
  i.onblur=()=>end(true);
});

/* ---------- Drops: every item of the uploaded logs by how often it drops (api/_panel/drops.json, a count made once, not live) ---------- */
/* key, name, from this many drops per active hour, what that means. An item only one player ever got has no rarity: a trade or chance */
const DRR=[["c","Common",10,"10 or more an hour"],["u","Uncommon",1,"1 to 10 an hour"],["r","Rare",.1,"one in 1 to 10 hours"],["e","Epic",.01,"one in 10 to 100 hours"],["l","Legendary",0,"rarer than one in 100 hours"]],DR1=["x","One player only",0,"not rated: a trade or chance"];
let drD=null,drK="";
const drOf=(n,c,p)=>p<2||n.includes("\ufffd")?DR1:DRR.find(r=>c/drD.h>=r[2]);
const drEv=c=>{const h=drD.h/c;return h<1?`${f(Math.round(1/h*10)/10)} an hour`:`every ${f(h<10?Math.round(h*10)/10:Math.round(h))} h`};
async function drawDrops(){
  const b=$("drBody");
  if(!drD){
    b.innerHTML=`<p class="muted">Loading…</p>`;
    try{const r=await fetch(CPAPI+"?drops=1",{cache:"no-store"});if(!r.ok)throw await why(r);drD=await r.json()}
    catch(e){b.innerHTML=`<p class="err">Could not load the drops (${esc(typeof e==="string"?e:"no answer")}).</p>`;return}
    $("drSub").textContent=`${f(drD.a.length)} items from ${drD.players} players' logs, ${f(drD.h)} hours of active farming. Counted on ${new Date(drD.at).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"})}; new uploads are not added by themselves.`;
  }
  const q=$("drQ").value.trim().toLowerCase(),g={};
  for(const x of drD.a)if(!q||x[0].toLowerCase().includes(q))(g[drOf(...x)[0]]??=[]).push(x);
  const R=[...DRR,DR1],n=k=>(g[k]||[]).length;
  $("drF").innerHTML=[["","All"],...R].map(([k,l])=>`<button data-k="${k}" class="rr rr-${k}" aria-pressed="${k===drK}">${l} <small>${f(k?n(k):R.reduce((s,r)=>s+n(r[0]),0))}</small></button>`).join("");
  b.innerHTML=R.filter(([k])=>n(k)&&(!drK||k===drK)).map(([k,l,,w])=>`<section class="dlc drs"><h2><span class="rr rr-${k}">${l}</span> <small>${f(n(k))} · ${w}</small></h2><div class="ltw"><table class="ltt"><thead><tr><th>Item</th><th>Drops about</th><th>Drops</th><th>Players</th></tr></thead><tbody>`+
    g[k].map(([m,c,p])=>`<tr><td class="drn"><div><span>${img(m)}</span>${cpN(esc(m))}</div></td><td>${drEv(c)}</td><td>${f(c)}</td><td>${p} of ${drD.players}</td></tr>`).join("")+`</tbody></table></div></section>`).join("")||`<p class="muted">No item with that name.</p>`;
}
$("drQ").oninput=drawDrops;
$("drF").onclick=e=>{const b=e.target.closest("[data-k]");if(b){drK=b.dataset.k;drawDrops()}};

/* ---------- Prices: the unit prices visitors wrote (api/prices.js), one list per browser ---------- */
let prL=null,prBy="i",prO=null;   // the lists, by item / by visitor, the open row
const prDay=t=>new Date(String(t).replace(" ","T")+"Z").toLocaleString("en-GB",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});
async function prLoad(){
  const b=$("prBody");
  if(!API){b.innerHTML=`<p class="muted">The prices are collected on the website only.</p>`;return}
  if(!prL)b.innerHTML=`<p class="muted">Loading…</p>`;
  try{const r=await fetch("/api/prices",{cache:"no-store"});if(!r.ok)throw await why(r);prL=(await r.json()).lists}
  catch(e){b.innerHTML=`<p class="err">Could not load the prices (${esc(typeof e==="string"?e:"no answer")}).</p>`;return}
  prDraw();
}
function prDraw(){
  if(!prL)return;
  const q=$("prQ").value.trim().toLowerCase(),hit=n=>!q||n.toLowerCase().includes(q),it=n=>`<div class="drn"><div><span>${img(n)}</span>${cpN(esc(n))}</div></div>`;
  $("prV").querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.v===prBy)));
  const row=(k,i,tds,inner)=>`<tr data-pr="${esc(k)}" tabindex="0" aria-expanded="${k===prO}"${k===prO?' class="sel"':""} style="--i:${Math.min(i,30)}">${tds}</tr>`+(k===prO?`<tr class="prd"><td colspan="5"><div class="prl">${inner()}</div></td></tr>`:"");
  const tbl=(t,n,hd,body)=>`<section class="dlc prs"><h2>${t} <small>${f(n)}</small></h2><div class="ltw"><table class="ltt"><thead><tr>${hd.map(h=>`<th>${h}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table></div></section>`;
  let h="";
  if(prBy==="i"){
    const m=new Map();   // item in lower case -> [name, [[price, list], ...]]
    for(const l of prL)for(const [n,v] of l.p)if(hit(n)){const k=n.toLowerCase();if(!m.has(k))m.set(k,[n,[]]);m.get(k)[1].push([v,l])}
    const a=[...m].sort((x,y)=>y[1][1].length-x[1][1].length||x[1][0].localeCompare(y[1][0]));
    if(a.length)h=tbl("Items",a.length,["Item","Visitors","Lowest","Median","Highest"],a.map(([k,[n,v]],i)=>{
      v.sort((x,y)=>x[0]-y[0]);const c=v.length,md=c%2?v[c>>1][0]:(v[c/2-1][0]+v[c/2][0])/2;
      return row(k,i,`<td>${it(n)}</td><td>${c}</td><td>${fv(v[0][0])}</td><td class="y"><b>${fv(md)}</b></td><td>${fv(v[c-1][0])}</td>`,()=>v.map(([p,l])=>`<div>${vTag(l.vid,l.who)}<b>${fv(p)}</b></div>`).join(""))}).join(""));
  }else{
    const a=prL.map(l=>[l,l.p.filter(x=>hit(x[0]))]).filter(x=>x[1].length);
    if(a.length)h=tbl("Visitors",a.length,["Visitor","Prices","Last change"],a.map(([l,p],i)=>
      row(l.vid,i,`<td>${vTag(l.vid,l.who)}</td><td>${f(p.length)}</td><td>${prDay(l.updated)}</td>`,()=>p.slice().sort((x,y)=>y[1]-x[1]).map(([n,v])=>`<div>${it(n)}<b>${fv(v)}</b></div>`).join(""))).join(""));
  }
  $("prBody").innerHTML=h||`<p class="muted">${prL.length?"No price for an item with that name.":"No prices yet: they show here once visitors write some."}</p>`;
}
$("prRe").onclick=prLoad;$("prQ").oninput=prDraw;
$("prV").onclick=e=>{const b=e.target.closest("[data-v]");if(b){prBy=b.dataset.v;prO=null;prDraw()}};
const prPick=e=>{
  if(e.target.closest("button,input"))return;   // a visitor's code and an item's name have a click of their own
  const t=e.target.closest("tr[data-pr]");if(!t)return;
  if(e.type==="keydown"){if(e.key!=="Enter"&&e.key!==" ")return;e.preventDefault()}
  const k=t.dataset.pr;prO=prO===k?null:k;prDraw();
  if(e.type==="keydown")[...$("prBody").querySelectorAll("tr[data-pr]")].find(x=>x.dataset.pr===k)?.focus();
};
$("prBody").addEventListener("click",prPick);$("prBody").addEventListener("keydown",prPick);

/* ---------- Loot Tracker: the logs visitors loaded (api/logs.js) ---------- */
async function drawLt(){
  const b=$("ltBody");
  if(!LOGAPI){b.innerHTML=`<p class="muted">The logs are kept on the website only.</p>`;return}
  if(!b.children.length)b.innerHTML=`<p class="muted">Loading…</p>`;
  let L;
  try{const r=await fetch(LOGAPI,{cache:"no-store"});if(!r.ok)throw await why(r);L=(await r.json()).logs}
  catch(e){b.innerHTML=`<p class="err">Could not load the logs (${esc(typeof e==="string"?e:"no answer")}).</p>`;return}
  const day=t=>new Date(String(t).replace(" ","T")+"Z").toLocaleString("en-GB",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});
  b.innerHTML=`<section class="dlc"><h2>Loaded Logs <small>${L.length}</small>${L.length?`<button class="scax" id="ltClr">Clear all</button>`:""}</h2>`+
    (L.length?`<div class="ltw"><table class="ltt"><thead><tr><th>Loaded</th><th>File</th><th>Loot lines</th><th>Game time</th><th>Visitor</th><th></th></tr></thead><tbody>`+
      L.map((l,i)=>`<tr style="--i:${Math.min(i,30)}"><td>${day(l.created)}</td><td class="ltf" title="${esc(l.name)}">${esc(l.name||"–")}</td><td>${f(l.n)}</td>`+
        `<td>${l.from?fd(l.from)+" – "+fd(l.to):"–"}</td><td>${l.vid?vTag(l.vid,l.who):"–"}</td>`+
        `<td class="lta"><button class="primary" data-lo="${l.id}" data-nm="${esc(l.name)}">Open</button><button data-ld="${l.id}" title="Remove" aria-label="Remove ${esc(l.name)}">✕</button></td></tr>`).join("")+`</tbody></table></div>`
      :`<p class="muted">No logs yet: they show here once visitors load a log file in the Loot Tracker.</p>`)+`</section>`;
}
async function ltPost(o,ok){
  try{const r=await fetch(LOGAPI,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(o)});if(!r.ok)throw await why(r)}
  catch(e){dbNote("NOT done ("+(typeof e==="string"?e:"no answer")+").",true);return}
  dbNote(ok);drawLt();
}
/* a kept log opens in the Loot Tracker like a file loaded there (it is not kept again: this browser is an admin's) */
const LTMAX=15e7;
async function ltOpen(id,name){
  dbNote("Opening…");
  try{
    const r=await fetch(LOGAPI+"?id="+id,{cache:"no-store"});if(!r.ok)throw await why(r);
    const bin=Uint8Array.from(atob((await r.json()).data),c=>c.charCodeAt(0));
    /* anyone can send a log: one that unpacks to an absurd size is stopped before it fills the memory */
    const rd=new Blob([bin]).stream().pipeThrough(new DecompressionStream("gzip")).getReader(),pt=[];let sz=0;
    for(;;){const{done,value}=await rd.read();if(done)break;if((sz+=value.length)>LTMAX){rd.cancel().catch(()=>{});throw "too big to be a real log"}pt.push(value)}
    const txt=await new Blob(pt).text();
    history.pushState(null,"",href("tools/loot"));route();
    await loadFile(new File([txt],name||"log.txt"),false,true);
    dbNote(`Opened ${name||"the log"} in the Loot Tracker.`);
  }catch(e){dbNote("Could not open the log ("+(typeof e==="string"?e:"broken file")+").",true)}
}
$("ltRe").onclick=drawLt;
$("ltBody").addEventListener("click",e=>{
  const o=e.target.closest("[data-lo]");if(o){ltOpen(+o.dataset.lo,o.dataset.nm);return}
  const d=e.target.closest("[data-ld]");if(d){ltPost({del:[+d.dataset.ld]},"Log removed.");return}
  const c=e.target.closest("#ltClr");if(!c)return;
  if(!c.classList.contains("armed")){c.classList.add("armed");c.textContent="Click again to clear all";setTimeout(()=>{c.classList.remove("armed");c.textContent="Clear all"},4000);return}
  ltPost({clear:true},"All logs cleared.");
});

const PNAME={home:"Main Page",tools:"Tools",loot:"Loot Tracker",dloot:"Loot Tracker (Detailed)",screen:"Screen Tracker",wrapped:"Nihor Wrapped",upgrade:"Upgrade Cost",weapons:"Weapons",
  jewellery:"Jewellery",armour:"Armour",helmets:"Helmets",shields:"Shields",shoes:"Shoes",rings:"Rings",sigils:"Sigils",talismans:"Talismans",dews:"Dew Upgrade",petart:"Pet Artifact",progress:"Progress List",skills:"Skill Booster",divine:"Divine Simulator"};
const stDay=d=>new Date(d+"T12:00:00Z").toLocaleDateString("en-GB",{day:"numeric",month:"short",timeZone:"UTC"});
/* the four counters: the boxes on top, and what the chart shows (a click on a box) */
const STM=[["visits","Visits","visit"],["unique","Unique visitors","unique visitor"],["views","Page views","page view"],["uploads","Files uploaded","file"]];
let stS=null,stM="visits",stR=30,stSel=null;   // the loaded numbers, the picked counter, the days shown, the day picked for its page breakdown
const stN=(n,w)=>`${f(n)} ${w}${n===1?"":"s"}`;
const stBar=(v,max)=>`<i><em style="width:${v/max*100}%"></em></i>`;
/* top of the axis: a round number whose half is whole too */
const stTop=m=>{for(let p=1;;p*=10)for(const k of [2,4,6,8,10,12,16])if(k*p>=m)return k*p};
async function drawStats(){
  const b=$("stBody"),say=t=>{stS=null;$("stAt").textContent="";b.innerHTML=t};
  if(!STATS)return say(`<p class="muted">Statistics are collected on the website only.</p>`);
  if(!ADK)return say(`<p class="muted">Log in with the admin password on the <a href="${href("admin")}">Control Panel</a> page to see the statistics.</p>`);
  if(stS)$("stAt").textContent="Loading…";else b.innerHTML=`<p class="muted">Loading…</p>`;   // a refresh keeps the old numbers until the new ones are here
  let s;
  try{const r=await fetch(STATS,{cache:"no-store"});if(!r.ok)throw await why(r);s=await r.json()}
  catch(e){return say(`<p class="err">Could not load the statistics (${esc(typeof e==="string"?e:"no answer")}).</p>`)}
  /* the last 30 days, days without visits included */
  const by=Object.fromEntries(s.days.map(d=>[d.day,d])),days=[];
  for(let i=29;i>=0;i--){const t=new Date(s.today+"T12:00:00Z");t.setUTCDate(t.getUTCDate()-i);const k=t.toISOString().slice(0,10);days.push(by[k]||{day:k,visits:0,unique:0,views:0,uploads:0})}
  stS={days,pageDays:s.pageDays||{}};
  if(!stSel||!days.some(d=>d.day===stSel))stSel=days[29].day;   // keep the picked day if still shown, else today
  $("stAt").textContent="Updated "+new Date().toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"});
  const T=s.totals,td=days[29],yd=days[28],pt=s.pages.reduce((a,p)=>a+p.views,0),pmax=Math.max(1,...s.pages.map(p=>p.views));
  const vis=s.visitors||[],ago=d=>d===td.day?"<b>Today</b>":d===yd.day?"Yesterday":stDay(d);
  const pr=p=>`<div class="stpr"><span>${esc(PNAME[p.page]||p.page)}</span>${stBar(p.views,pmax)}<b>${f(p.views)}</b><small>${p.views/pt<.01?"<1":Math.round(p.views/pt*100)}%</small></div>`;
  const ups=[["loot","Loot Tracker","file","loot lines"],["dloot","Loot Tracker (Detailed)","file","loot lines"],["screen","Screen Tracker","picture","items read"]].map(x=>[...x,s.uploads[x[0]]||{files:0,lines:0}]),umax=Math.max(1,...ups.map(x=>x[4].files));
  b.innerHTML=
    `<div class="stg" id="stG" role="group" aria-label="Counter shown in the chart">`+STM.map(([k,l])=>
      `<button class="stt" data-m="${k}"><small>${l}</small><b>${f(T[k])}</b><span><em>${f(td[k])}</em> today</span><span><em>${f(yd[k])}</em> yesterday</span></button>`).join("")+`</div>`+
    `<section class="panel stc"><div class="sth"><h2 id="stT"></h2><div class="bseg" id="stRg" role="group" aria-label="Days shown">${[7,14,30].map(n=>`<button data-r="${n}">${n} days</button>`).join("")}</div></div>`+
      `<div class="stk" id="stK"></div><div class="stch" id="stCh"><div class="sty" id="stY"></div><div class="stbars" id="stB"></div><div class="sttip" id="stTip" hidden></div></div>`+
      `<details class="stdt"><summary>Show as table</summary><table><thead><tr><th>Day</th>${STM.map(m=>`<th>${m[1]}</th>`).join("")}</tr></thead><tbody id="stTb"></tbody></table></details></section>`+
    `<section class="panel"><div class="sth"><h2 id="stDayT"></h2><small class="muted">click a day in the chart or the table</small></div><div class="stls" id="stDayL"></div></section>`+
    `<div class="st2"><section class="panel"><h2>Most opened pages</h2>`+
      (s.pages.length?`<div class="stls">`+s.pages.slice(0,8).map(pr).join("")+`</div>`+(s.pages.length>8?`<details class="stdt"><summary>${stN(s.pages.length-8,"more page")}</summary><div class="stls">${s.pages.slice(8).map(pr).join("")}</div></details>`:""):`<p class="muted">No page views yet.</p>`)+
    `</section><section class="panel"><h2>Uploaded tracker files</h2><div class="stls">`+
      ups.map(([,l,u,w,x])=>`<div class="stu"><span>${l}</span><b>${f(x.files)}</b>${stBar(x.files,umax)}<small>${f(x.lines)} ${w}${x.files?` · about ${f(x.lines/x.files)} per ${u}`:""}</small></div>`).join("")+
    `</div></section></div>`+
    `<section class="panel stv"><h2>Visitors</h2><p class="muted">Each code is one browser. Click a code to give it a name; only the Control Panel shows it.</p>`+
      `<p class="stme">This browser (you): ${vTag(vid(),(vis.find(v=>v.id===vid())||{}).name)}</p>`+
      (vis.length?`<div class="ltw"><table class="ltt"><thead><tr><th>Visitor</th><th>Last visit</th><th>First visit</th><th>Days visited</th></tr></thead><tbody>`+
      vis.map(v=>`<tr><td>${vTag(v.id,v.name)}</td><td>${ago(v.last)}</td><td>${ago(v.first)}</td><td>${f(v.days)}</td></tr>`).join("")+`</tbody></table></div>`:`<p class="muted">No visitors yet.</p>`)+`</section>`;
  $("stG").onclick=e=>{const t=e.target.closest("[data-m]");if(t){stM=t.dataset.m;stDraw()}};
  $("stRg").onclick=e=>{const t=e.target.closest("[data-r]");if(t){stR=+t.dataset.r;stDraw()}};
  /* hover / focus tooltip for a day */
  const tip=$("stTip"),ch=$("stCh");
  const show=e=>{const el=e.target.closest(".stb");if(!el)return;const i=+el.dataset.i,d=stS.days[i];
    tip.innerHTML=`<b>${stDay(d.day)}${i===29?" · today":""}</b>`+STM.map(([k,l])=>`<span${k===stM?' class="on"':""}>${l} <em>${f(d[k])}</em></span>`).join("");
    tip.hidden=false;const r=el.getBoundingClientRect(),c=ch.getBoundingClientRect(),x=r.left-c.left,w=tip.offsetWidth;
    tip.style.left=Math.max(0,x+r.width+8+w<=c.width?x+r.width+8:x-w-8)+"px"};   // beside the bar, not over it
  ch.addEventListener("pointerover",show);ch.addEventListener("focusin",show);
  ch.addEventListener("pointerleave",()=>{tip.hidden=true});
  ch.addEventListener("focusout",()=>{tip.hidden=true});
  /* click (or Enter) on a day's bar: show that day's page breakdown below */
  const pick=e=>{const el=e.target.closest(".stb");if(!el)return;if(e.type==="keydown"){if(e.key!=="Enter"&&e.key!==" ")return;e.preventDefault()}stSel=stS.days[+el.dataset.i].day;stDraw()};
  ch.addEventListener("click",pick);ch.addEventListener("keydown",pick);
  /* the "Show as table" rows pick a day too (that is where days feel clickable) */
  const pickRow=e=>{const tr=e.target.closest("tr[data-day]");if(!tr)return;if(e.type==="keydown"){if(e.key!=="Enter"&&e.key!==" ")return;e.preventDefault()}stSel=tr.dataset.day;stDraw()};
  $("stTb").addEventListener("click",pickRow);$("stTb").addEventListener("keydown",pickRow);
  stDraw();
}
/* the picked day's page views, busiest first */
function stDayView(){
  if(!stS)return;
  const list=(stS.pageDays[stSel]||[]).slice().sort((a,b)=>b.views-a.views),tot=list.reduce((s,p)=>s+p.views,0),max=Math.max(1,...list.map(p=>p.views)),td=stS.days[29].day;
  $("stDayT").textContent="Pages on "+(stSel===td?"today":stDay(stSel))+(tot?" · "+stN(tot,"view"):"");
  $("stDayL").innerHTML=list.length
    ?list.map(p=>`<div class="stpr"><span>${esc(PNAME[p.page]||p.page)}</span>${stBar(p.views,max)}<b>${f(p.views)}</b><small>${p.views/tot<.01?"<1":Math.round(p.views/tot*100)}%</small></div>`).join("")
    :`<p class="muted">No page views that day.</p>`;
}
/* the chart, its key numbers and the table for the picked counter and days */
function stDraw(){
  const [k,l,w]=STM.find(m=>m[0]===stM),at=30-stR,d=stS.days.slice(at),sum=a=>a.reduce((t,x)=>t+x[k],0),tot=sum(d);
  const best=d.reduce((a,x)=>x[k]>=a[k]?x:a),top=stTop(best[k]),avg=t=>{const v=t/stR;return v<10?String(Math.round(v*10)/10):f(v)};
  $("stG").querySelectorAll("[data-m]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.m===k)));
  $("stRg").querySelectorAll("[data-r]").forEach(b=>b.setAttribute("aria-pressed",String(+b.dataset.r===stR)));
  $("stT").textContent=l+" per day";$("stTip").hidden=true;
  /* a visitor who comes on two days is in both days, so unique visitors have no sum here */
  $("stK").innerHTML=(k==="unique"?"":`<span><b>${f(tot)}</b> in ${stR} days</span>`)+`<span><b>${avg(tot)}</b> a day on average</span>`+
    (best[k]?`<span><b>${f(best[k])}</b> on the busiest day, ${stDay(best.day)}</span>`:"")+
    (stR<30&&k!=="unique"?`<span><b>${f(sum(stS.days.slice(at-stR,at)))}</b> in the ${stR} days before</span>`:"");
  $("stY").innerHTML=[top,top/2,0].map(v=>`<span>${f(v)}</span>`).join("");
  const step={7:innerWidth<560?2:1,14:3,30:7}[stR];
  $("stB").innerHTML=d.map((x,i)=>`<div class="stb${i===stR-1?" now":""}${x.day===stSel?" sel":""}" data-i="${at+i}" tabindex="0" role="img" aria-label="${stDay(x.day)}: ${stN(x[k],w)}"><i style="height:${x[k]/top*100}%">${x===best&&x[k]?`<b>${f(x[k])}</b>`:""}</i>${(stR-1-i)%step?"":`<small>${i===stR-1?"Today":stDay(x.day)}</small>`}</div>`).join("");
  $("stTb").innerHTML=d.slice().reverse().map(x=>`<tr data-day="${x.day}" tabindex="0"${x.day===stSel?' class="sel"':""}><td>${stDay(x.day)}</td>${STM.map(m=>`<td>${f(x[m[0]])}</td>`).join("")}</tr>`).join("");
  stDayView();
}
$("stRe").onclick=drawStats;


/* ---------- control panel: upgrade cost items (new / rename / delete, text to list, material counts) ---------- */
let cuCat=CATS[ld("cpCat","weapons")]?ld("cpCat","weapons"):"weapons",cuRen=-1;
$("cuSeg").innerHTML=Object.keys(CATS).map(c=>`<button data-c="${c}" aria-pressed="false">${CATS[c][0]}</button>`).join("");
function drawCpU(){
  if(CAT!==cuCat||!W)loadCat(cuCat);
  $("cuSeg").querySelectorAll("[data-c]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.c===cuCat)));
  $("cuCnt").textContent=`(${W.length})`;
  $("cuNew").placeholder="New "+CATS[CAT][1].toLowerCase()+" name";
  $("cuList").innerHTML=wOrd().map(([w,i],k)=>`<div class="cur${i===WS?" sel":""}" data-i="${i}" style="--i:${Math.min(k,12)}">${ico(w)}`+
    (i===cuRen?`<input class="cun" value="${esc(w.n)}" maxlength="60" aria-label="New name">`:`<button class="cunb" data-pick="${i}">${esc(w.n)}</button>`)+
    `<button class="xb" data-ren="${i}">${i===cuRen?"Save":"Rename"}</button><button class="xb" data-del="${i}"${W.length<2?" disabled":""}>Delete</button></div>`).join("");
  $("cuSelN").textContent="· "+cw().n;
  $("cuMats").innerHTML=matTable(cw(),-1,-1);
  if(cuRen>=0){const n=$("cuList").querySelector(".cun");n.focus();n.select()}
}
const cuSel=i=>{WS=i;sv(K("upgSel"),WS)};
function cuEndRen(){
  if(cuRen<0)return;
  const n=$("cuList").querySelector(".cun"),v=n?n.value.trim():"";
  if(v){W[cuRen].n=v;saveW()}
  cuRen=-1;drawCpU();
}
$("cuSeg").onclick=e=>{const b=e.target.closest("[data-c]");if(b){cuCat=b.dataset.c;sv("cpCat",cuCat);cuRen=-1;loadCat(cuCat);drawCpU()}};
$("cuList").addEventListener("click",e=>{
  const p=e.target.closest("[data-pick]"),r=e.target.closest("[data-ren]"),d=e.target.closest("[data-del]");
  if(p){cuSel(+p.dataset.pick);drawCpU();return}
  if(r){const i=+r.dataset.ren;if(cuRen===i)cuEndRen();else{cuEndRen();cuRen=i;cuSel(i);drawCpU()}return}
  if(d){
    if(!d.classList.contains("armed")){
      $("cuList").querySelectorAll(".armed").forEach(x=>{x.classList.remove("armed");x.textContent="Delete"});
      d.classList.add("armed");d.textContent="Sure?";
      clearTimeout(delTm);delTm=setTimeout(()=>{d.classList.remove("armed");d.textContent="Delete"},3000);return;
    }
    clearTimeout(delTm);const i=+d.dataset.del;
    W.splice(i,1);if(WS>=i)WS=Math.max(0,WS-1);saveW();sv(K("upgSel"),WS);cuRen=-1;drawCpU();
  }
});
$("cuList").addEventListener("keydown",e=>{
  if(!e.target.matches(".cun")||e.isComposing||e.keyCode===229)return;
  if(e.key==="Enter"){e.preventDefault();cuEndRen()}
  if(e.key==="Escape"){cuRen=-1;drawCpU()}
});
$("cuList").addEventListener("focusout",e=>{if(e.target.matches(".cun")&&!(e.relatedTarget&&e.relatedTarget.dataset.ren))cuEndRen()});
$("cuNewF").onsubmit=e=>{
  e.preventDefault();
  const n=$("cuNew").value.trim()||"New "+CATS[CAT][1]+" "+(W.length+1);
  W.push(blankW(n));cuSel(W.length-1);saveW();$("cuNew").value="";drawCpU();
};
$("cuImp").onclick=()=>{
  const r=importText($("impTx").value),o=$("impMsg");
  if(!r.steps&&!r.craft){o.textContent="No step headers like “+0 -> +1:” found.";o.className="err";return}
  saveW();drawCpU();
  o.className="";
  o.textContent=`${cw().n}: `+(r.steps?`filled ${r.steps} step${r.steps>1?"s":""}, ${r.mats} material${r.mats===1?"":"s"}.`:"")+(r.craft?" Craft block saved.":"")+(r.skip.length?` Skipped: ${r.skip.join(", ")}`:"");
};
$("cuMats").addEventListener("input",e=>matInput(e.target,cw()));
$("cuMats").addEventListener("click",e=>matClick(e,$("cuMats"),drawCpU));


/* control panel: add / remove skill books for one character group */
let csSel=ld("cpSkGrp","warrior/body");
function drawCpS(){
  $("csChar").innerHTML=CHARS.map(([k,n,gs])=>`<div class="csr">${chPic(k)}<b>${n}</b>${gs.map(([gk,gl])=>{const id=k+"/"+gk,c=(CSK[id]||[]).length;
    return `<button data-cs="${id}" aria-pressed="${id===csSel}">${gl}<small>${c}</small></button>`}).join("")}</div>`).join("");
  const [c,g]=csSel.split("/"),mine=CSK[csSel]||[];
  $("csIn").innerHTML=`<h3>${esc(chOf(c)[1])} · ${esc(gLbl(c,g))} <small>${mine.length} skill${mine.length===1?"":"s"} · ‹ › set the order</small></h3>`+
    (mine.length?`<div class="csl">${mine.map((n,i)=>`<span class="csi" title="${esc(skBase(n))}">${img(skGP(n))}<span>${esc(skBase(n))}</span><button class="xb" data-mv="${i}" data-d="-1" aria-label="Move ${esc(skBase(n))} left"${i?"":" disabled"}>‹</button><button class="xb" data-mv="${i}" data-d="1" aria-label="Move ${esc(skBase(n))} right"${i<mine.length-1?"":" disabled"}>›</button><button class="xb" data-rm="${esc(n)}" aria-label="Remove ${esc(skBase(n))}">✕</button></span>`).join("")}</div>`
      :`<p class="muted">No skills yet. Click skill books below to add them.</p>`);
  const own={};for(const id in CSK)for(const n of CSK[id])(own[n]=own[n]||[]).push(id);
  const q=$("csQ").value.trim().toLowerCase(),list=SKBOOKS.filter(n=>!q||n.toLowerCase().includes(q));
  $("csAll").innerHTML=list.map(n=>{const on=mine.includes(n),o=(own[n]||[]).filter(x=>x!==csSel).map(x=>{const [a,b]=x.split("/");return chOf(a)[1]+" "+gLbl(a,b)});
    return `<button class="csb${on?" on":""}" data-add="${esc(n)}" aria-pressed="${on}" title="${esc(skBase(n))}">${img(skGP(n))}<span>${esc(skBase(n))}</span>${o.length?`<small>${esc(o.join(", "))}</small>`:""}</button>`}).join("")
    ||`<p class="muted">No skill book matches.</p>`;
  $("csCnt").textContent=`${list.length} skill books`;
}
const csSave=()=>{sv("skChars",CSK);dbQueue("chars");drawCpS();drawCh()};
$("csChar").onclick=e=>{const b=e.target.closest("[data-cs]");if(b){csSel=b.dataset.cs;sv("cpSkGrp",csSel);drawCpS()}};
$("csAll").onclick=e=>{const b=e.target.closest("[data-add]");if(!b)return;
  const n=b.dataset.add,l=CSK[csSel]=CSK[csSel]||[],i=l.indexOf(n);if(i<0)l.push(n);else l.splice(i,1);csSave()};
$("csIn").onclick=e=>{const l=CSK[csSel]||[],r=e.target.closest("[data-rm]"),m=e.target.closest("[data-mv]");
  if(r){l.splice(l.indexOf(r.dataset.rm),1);csSave()}
  else if(m){const i=+m.dataset.mv,j=i+ +m.dataset.d;if(j>=0&&j<l.length){[l[i],l[j]]=[l[j],l[i]];csSave()}}};
$("csQ").addEventListener("input",drawCpS);
/* Parses blocks headed "M1:" (or "M1 -> M2:" / "Master 1 -> Master 2:", stored on the start
   level M1; Grandmaster = G, Perfect Master = P; a bare "P:" means P1) followed by "Name: 3 adet"
   lines (also "10k (10.000) adet") and a "Toplam Maliyet: 500.000 Yang" line. */
function skImport(src){
  const HEAD=/^([mgp])\s*(\d{0,2})\s*(?:(?:->|→|=>|-)\s*([mgp])\s*(\d{0,2}))?\s*:?\s*$/i,LINE=/^(.+?)\s*[:=]\s*([\d.,\s]+)\s*([^\d]*)$/,
    YANG=/^(toplam\s*maliyet|toplam|total(\s*cost)?|yang(\s*cost)?|maliyet)$/i;
  const toN=s=>+s.replace(/[\s.,]/g,"")||0,lv=(t,n)=>{const ti=SKT.indexOf(t.toUpperCase()),k=n===""?1:+n;return ti>=0&&k>=1&&k<=10?ti*10+k-1:-1};
  const tier=l=>l.replace(/\(.*?\)/g,"").replace(/grand\s*master/gi,"G").replace(/perfect(\s*master)?/gi,"P").replace(/master/gi,"M").trim();
  const got={},yang={},order=[],skip=[];let at=-1;
  for(const raw of src.split(/\r?\n/)){
    let l=raw.replace(/^[\s*•·•-]+(?=\S)/,"").trim();if(!l)continue;
    const h=HEAD.exec(tier(l));
    if(h){at=lv(h[1],h[2]);if(at<0)skip.push(l.replace(/:$/,""));else yang[at]??=0;continue}
    if(at<0)continue;
    l=l.replace(/\d[\d.,]*\s*k+\s*\(\s*([\d.,\s]+)\)/i,"$1");   // "10k (10.000)" -> "10.000"
    const m=LINE.exec(l);if(!m)continue;
    const u=/^(k{1,2})\b/i.exec(m[3].trim()),n=m[1].trim(),v=toN(m[2])*(u?u[1].length>1?1e6:1e3:1),k=n.toLowerCase();
    if(YANG.test(n)||/yang/i.test(m[3])){yang[at]=v;continue}
    if(!got[k]){got[k]={n,c:{}};order.push(k)}
    got[k].c[at]=(got[k].c[at]||0)+v;
  }
  const lvs=Object.keys(yang).map(Number);
  for(const s of lvs)SB.y[s]=yang[s];
  for(const m of SB.m)if(!got[m.n.trim().toLowerCase()])for(const s of lvs)m.c[s]=0;
  for(const k of order){
    let m=SB.m.find(x=>x.n.trim().toLowerCase()===k);
    if(!m){m={n:got[k].n,c:Array(SKN).fill(0)};SB.m.push(m)}
    for(const s of lvs)m.c[s]=got[k].c[s]||0;
  }
  SB.m=SB.m.filter(m=>m.c.some(c=>c>0));
  return{lvs,mats:order.length,skip};
}
$("skApply").onclick=()=>{
  const r=skImport($("skTx").value),o=$("skMsg");
  if(!r.lvs.length){o.textContent="No level headers like “M1:” found.";o.className="err";return}
  sv("skB",SB);dbQueue("skills");drawSk();
  o.className="";
  o.textContent=`Filled ${r.lvs.length} level${r.lvs.length>1?"s":""} (${r.lvs.sort((a,b)=>a-b).map(skL).join(", ")}), ${r.mats} material${r.mats===1?"":"s"}.`+(r.skip.length?` Skipped: ${r.skip.join(", ")}`:"");
};


/* a saved slot picture: the empty slot's background and the count are made see-through */
async function scClean(src){
  const im=await scImgLd(src);if(!im)return "";
  const d=new Uint8ClampedArray(scPx(im)),[,box]=scCount(d,32,32,0,0),m=scMask(d,box);
  for(let p=0;p<1024;p++)if(m[p]||Math.abs(scLum(d,p*4)-SC_FR[p])<10)d[p*4+3]=0;
  return scURL(d);
}
/* an uploaded picture, fitted into 32x32 */
const scFit=x=>new Promise(r=>{const u=URL.createObjectURL(x),im=new Image();
  im.onload=()=>{const c=document.createElement("canvas");c.width=c.height=32;const k=Math.min(32/im.width,32/im.height),w=im.width*k,h=im.height*k;
    c.getContext("2d").drawImage(im,(32-w)/2,(32-h)/2,w,h);URL.revokeObjectURL(u);r(c.toDataURL("image/png"))};
  im.onerror=()=>{URL.revokeObjectURL(u);r("")};im.src=u});
async function scaPost(body,ok){
  try{
    const r=await fetch(SCAPI,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
    if(r.status===401){ADK="";sv("admKey","");drawDb();dbNote("Not logged in any more.",true);drawScA();return}
    if(!r.ok)throw await why(r);
    dbNote(ok);scRefP=null;drawScA();
  }catch(e){dbNote("NOT saved ("+(typeof e==="string"?e:"no answer")+").",true)}
}
async function drawScA(){
  const b=$("scaBody");
  if(!SCAPI){b.innerHTML=`<p class="muted">The Screen Tracker pictures are kept on the website only.</p>`;return}
  if(!ADK){b.innerHTML=`<p class="muted">Log in with the admin password on the <a href="${href("admin")}">Control Panel</a> page to see the missing pictures.</p>`;return}
  if(!b.children.length)b.innerHTML=`<p class="muted">Loading…</p>`;
  let s;
  try{const r=await fetch(SCAPI,{cache:"no-store"});if(!r.ok)throw await why(r);s=await r.json()}
  catch(e){b.innerHTML=`<p class="err">Could not load the Screen Tracker pictures (${esc(typeof e==="string"?e:"no answer")}).</p>`;return}
  if(setPics(s.icons)&&s.missing)scRefP=null;
  if(!s.missing){ADK="";sv("admKey","");drawDb();dbNote("Not logged in any more.",true);drawScA();return}   // the key was not accepted
  scaO=await scaOpts();
  const day=t=>new Date(String(t).replace(" ","T")+"Z").toLocaleDateString("en-GB",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});
  const M=s.missing,I=s.icons;
  b.innerHTML=`<section class="dlc"><h2>Missing Images <small>${M.length}</small>${M.length?`<button class="scax" id="scaClr">Clear all</button>`:""}</h2>`+
    (M.length?`<div class="scag">`+M.map((m,i)=>`<form class="scac" data-id="${m.id}" style="--i:${Math.min(i,20)}"><div class="pix"><img src="${m.image}" alt="Slot from a screenshot"><div><b>Not recognized</b><small>Seen ${f(m.seen)}× · ${day(m.last)}</small></div></div>`+
      `<div class="scdd"><input name="n" placeholder="Search item name" aria-label="Item name" maxlength="80" autocomplete="off" required role="combobox" aria-expanded="false" aria-autocomplete="list"><ul role="listbox" hidden></ul></div>`+
      `<div class="scsg" hidden></div>`+
      `<div class="edf"><label class="fbtn" tabindex="0">Upload picture<input type="file" accept="image/*" hidden></label><button class="primary">Save</button><button type="button" data-rm="${m.id}" title="Remove" aria-label="Remove">✕</button></div></form>`).join("")+`</div>`
      :`<p class="muted">Nothing missing: every item in the uploaded screenshots was recognized.</p>`)+
    `</section><section class="dlc"><h2>Added Pictures <small>${I.length}</small></h2>`+
    (I.length?`<div class="scag">`+I.map((c,i)=>`<div class="scac ok" style="--i:${Math.min(i,20)}"><div class="pix"><img src="${c.image}" alt=""><div><b title="${esc(c.name)}">${esc(c.name)}</b><small>Recognized in screenshots</small></div><button type="button" data-ri="${c.id}" title="Remove" aria-label="Remove ${esc(c.name)}">✕</button></div></div>`).join("")+`</div>`
      :`<p class="muted">No pictures added yet.</p>`)+`</section>`;
  /* the closest pictures the site already has, one card after the other */
  const refs=await scRefs();
  for(const fm of b.querySelectorAll("form.scac")){
    await new Promise(r=>setTimeout(r,0));if(!fm.isConnected)return;
    const im=await scImgLd(fm.querySelector(".pix img").src);if(!im)continue;
    const cell=scPx(im),[,box]=scCount(cell,32,32,0,0),sg=fm.querySelector(".scsg"),s=scBest(cell,scMask(cell,box),refs).filter(x=>x[1]<90);
    if(!s.length)continue;
    sg.innerHTML=`<span>Closest in Items:</span>`+s.map(([n])=>`<button type="button" data-pick="${esc(n)}" title="Use this name">${img(n)}${esc(n)}</button>`).join("");sg.hidden=false;
  }
}
/* ---------- control panel: Dungeon Keys (a dungeon's key next to its chest) ---------- */
const DKS=[["key","Dungeon Key"],["chest","Dungeon Chest"]];
const dkRow=(p,i)=>`<div class="dkp${p.id?"":" new"}" data-id="${p.id||""}" style="--i:${Math.min(i,20)}">`+
  DKS.map(([s,lb])=>{const n=p[s]||"";return `<div class="dks" data-s="${s}"><button type="button" class="dkpic" title="Upload the ${lb.toLowerCase()} picture" aria-label="Upload the ${lb.toLowerCase()} picture">${n?img(n):"+"}</button>`+
    `<div class="dkn"><small>${lb}</small><div class="scdd"><input data-cb="items" value="${esc(n)}" placeholder="${lb} name" aria-label="${lb} name" maxlength="80" autocomplete="off" role="combobox" aria-expanded="false" aria-autocomplete="list"><ul role="listbox" hidden></ul></div></div></div>`}).join(`<span class="dkx" aria-hidden="true">⇄</span>`)+
  `<div class="dka"><button class="primary" data-dks>Save</button><button data-dkd title="Remove" aria-label="Remove this pair">✕</button></div></div>`;
async function drawDk(){
  const b=$("dkBody");$("dkAdd").hidden=!(SCAPI&&ADK);
  if(!SCAPI){b.innerHTML=`<p class="muted">The dungeon keys are kept on the website only.</p>`;return}
  if(!ADK){b.innerHTML=`<p class="muted">Log in with the admin password on the <a href="${href("admin")}">Control Panel</a> page to edit the dungeon keys.</p>`;return}
  if(!b.children.length)b.innerHTML=`<p class="muted">Loading…</p>`;
  let s;
  try{const r=await fetch(SCAPI,{cache:"no-store"});if(!r.ok)throw await why(r);s=await r.json()}
  catch(e){b.innerHTML=`<p class="err">Could not load the dungeon keys (${esc(typeof e==="string"?e:"no answer")}).</p>`;return}
  if(!s.missing){ADK="";sv("admKey","");drawDb();dbNote("Not logged in any more.",true);drawDk();return}
  setPics(s.icons||[]);ITY=s.types||{};sv("itTypes",ITY);
  const P2=s.pairs||[];
  b.innerHTML=`<div class="dkl" id="dkL">${P2.map(dkRow).join("")}</div>`+(P2.length?"":`<p class="muted" id="dkNo">No pairs yet · press <b>+ Add Pair</b>.</p>`);
  if(!scaO.length)scaO=await scaOpts();
}
async function dkPost(o){
  try{
    const r=await fetch(SCAPI,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(o)});
    if(r.status===401){ADK="";sv("admKey","");drawDb();dbNote("Not logged in any more.",true);drawDk();return false}
    if(!r.ok)throw await why(r);return true;
  }catch(x){dbNote("NOT saved ("+(typeof x==="string"?x:"no answer")+").",true);return false}
}
$("dkAdd").onclick=()=>{
  const l=$("dkL");if(!l)return;const no=$("dkNo");if(no)no.remove();
  l.insertAdjacentHTML("afterbegin",dkRow({},0));l.firstElementChild.querySelector("input").focus();
};
$("dkBody").addEventListener("change",e=>{
  const t=e.target;if(!t.dataset.cb)return;
  const n=t.value.trim(),pic=t.closest(".dks").querySelector(".dkpic");pic.innerHTML=n?img(n):"+";
});
$("dkBody").addEventListener("click",async e=>{
  const row=e.target.closest(".dkp");if(!row)return;
  const nm=s=>row.querySelector(`.dks[data-s="${s}"] input`).value.trim().replace(/\s+/g," ");
  const pic=e.target.closest(".dkpic");
  if(pic){
    const side=pic.closest(".dks"),lb=DKS.find(x=>x[0]===side.dataset.s)[1],n=nm(side.dataset.s);
    if(!n){dbNote(`Write the ${lb.toLowerCase()}'s name first.`,true);side.querySelector("input").focus();return}
    const inp=document.createElement("input");inp.type="file";inp.accept="image/*";
    inp.onchange=async()=>{
      const fl=inp.files[0];if(!fl)return;const u=await scFit(fl);if(!u){dbNote("That picture could not be opened.",true);return}
      const k=slug(n);
      if(!await dkPost({save:{name:n,image:u},type:{k,t:lb}}))return;
      PICS[k]=[n,u];sv("pics",PICS);ITY[k]=lb;sv("itTypes",ITY);scRefP=null;scaO=[];
      pic.innerHTML=`<img src="${u}" alt="">`;dbNote(`Saved the picture of ${n} · it shows in Items too.`);
    };
    inp.click();return;
  }
  if(e.target.closest("[data-dks]")){
    const key=nm("key"),chest=nm("chest");
    if(!key&&!chest){dbNote("Write the key's or the chest's name first.",true);return}
    const types=[[key,"Dungeon Key"],[chest,"Dungeon Chest"]].filter(x=>slug(x[0])).map(([n,t])=>({k:slug(n),t}));
    if(!await dkPost({pair:{id:+row.dataset.id||0,key,chest},types}))return;
    types.forEach(y=>ITY[y.k]=y.t);sv("itTypes",ITY);
    dbNote(`Saved: ${key||"–"} ⇄ ${chest||"–"}.`);drawDk();return;
  }
  if(e.target.closest("[data-dkd]")){
    if(row.dataset.id&&!await dkPost({delPair:+row.dataset.id}))return;
    row.remove();dbNote("Pair removed.");
  }
});

const scaPick=(inp,v)=>{inp.value=v;scaList(inp,false)};
$("scaRe").onclick=drawScA;
$("scaBody").addEventListener("input",e=>{if(e.target.name==="n")scaList(e.target,true)});
$("scaBody").addEventListener("focusin",e=>{if(e.target.name==="n")scaList(e.target,true)});
$("scaBody").addEventListener("focusout",e=>{if(e.target.name==="n")scaList(e.target,false)});
$("scaBody").addEventListener("mousedown",e=>{
  const li=e.target.closest(".scdd li");if(!li)return;
  e.preventDefault();if(li.dataset.v)scaPick(li.closest(".scdd").querySelector("input"),li.dataset.v);
});
$("scaBody").addEventListener("change",async e=>{
  const i=e.target;if(i.type!=="file"||!i.files[0])return;
  const u=await scFit(i.files[0]),pic=i.closest(".scac").querySelector(".pix img");i.value="";
  if(!u){dbNote("That picture could not be opened.",true);return}
  pic.src=u;pic.classList.add("up");pic.dataset.up="1";
  /* with a name already written the picture is saved right away */
  const fm=pic.closest("form");if(fm.elements.n.value.trim())fm.requestSubmit();else{fm.elements.n.focus();dbNote("Picture ready · write the item's name and press Save.")}
});
$("scaBody").addEventListener("keydown",e=>{
  const t=e.target;
  if((e.key==="Enter"||e.key===" ")&&t.matches("label.fbtn")){e.preventDefault();t.querySelector("input").click();return}
  if(t.name!=="n")return;
  const ul=t.nextElementSibling,li=[...ul.querySelectorAll("li[data-v]")],a=ul.querySelector(".act"),i=li.indexOf(a);
  if(e.key==="ArrowDown"||e.key==="ArrowUp"){
    e.preventDefault();if(ul.hidden){scaList(t,true);return}if(!li.length)return;
    a&&a.classList.remove("act");const n=li[(i+(e.key==="ArrowDown"?1:-1)+li.length)%li.length];n.classList.add("act");n.scrollIntoView({block:"nearest"});
  }else if(e.key==="Enter"&&!ul.hidden&&a){e.preventDefault();scaPick(t,a.dataset.v)}
  else if(e.key==="Escape")scaList(t,false);
});
$("scaBody").addEventListener("submit",async e=>{
  e.preventDefault();const fm=e.target,pic=fm.querySelector(".pix img"),name=fm.elements.n.value.trim();if(!name)return;
  const image=pic.dataset.up?pic.src:await scClean(pic.src);
  scaPost({save:{name,image,miss:+fm.dataset.id}},`Saved: ${name} is recognized from now on.`);
});
$("scaBody").addEventListener("click",e=>{
  const rm=e.target.closest("[data-rm]"),ri=e.target.closest("[data-ri]"),cl=e.target.closest("#scaClr"),pk=e.target.closest("[data-pick]");
  if(pk){const i=pk.closest("form").elements.n;scaPick(i,pk.dataset.pick);i.focus();scaList(i,false)}
  if(rm)scaPost({del:[+rm.dataset.rm]},"Removed.");
  if(ri)scaPost({delIcon:+ri.dataset.ri},"Picture removed.");
  if(cl){
    if(!cl.classList.contains("armed")){cl.classList.add("armed");cl.textContent="Click again to clear all";setTimeout(()=>{cl.classList.remove("armed");cl.textContent="Clear all"},4000);return}
    scaPost({clear:true},"Missing images cleared.");
  }
});


/* ---------- Items: every item the site knows and whether it has a picture ---------- */
let itF="all";
/* the kinds an item can be given in Items; ITY: item key -> kind, set by the admins (database) */
const KINDS=["Loot","Material","Weapon","Armour","Helmet","Shield","Shoes","Jewellery","Necklace","Earring","Bracelet","Skill Book","Character","Chest","Dungeon Key","Dungeon Chest","Pet","Mount","Costume","Other"];
let ITY=ld("itTypes",{});
async function itTypes(){
  if(!SCAPI)return;
  try{const r=await fetch(SCAPI,{cache:"no-store"});if(r.ok){const j=await r.json();ITY=j.types||{};sv("itTypes",ITY);setPics(j.icons||[])}}catch(e){}
}

function probe(k,t,cb){
  const a=new Image();a.onload=()=>cb("png");
  a.onerror=()=>{const b=new Image();b.onload=()=>cb("webp");b.onerror=()=>cb("");b.src=`png/${k}.webp?t=${t}`};
  a.src=`png/${k}.png?t=${t}`;
}
function itFilter(){
  const q=$("itQ").value.trim().toLowerCase(),its=[...$("itg").children];let miss=0,ok=0;
  its.forEach(e=>{if(e.classList.contains("miss"))miss++;if(e.classList.contains("ok"))ok++;
    e.hidden=(q&&!e.dataset.n.includes(q))||(itF==="miss"&&!e.classList.contains("miss"))||(itF==="ok"&&!e.classList.contains("ok"))});
  $("itCnt").textContent=`${its.length} items · ${ok} with picture · ${miss} missing`;
  $("itSeg").querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.v===itF)));
}

async function drawItems(){
  const adm=!!(SCAPI&&ADK);$("itAdd").hidden=!adm;
  await itTypes();
  const t=Date.now(),list=itemNames(),have=new Set(list.map(x=>x[0]));
  /* pictures no item on the site uses yet are listed too, under their catalog or file name */
  for(const[n,fl]of await picList()){const k=fl.replace(/\.\w+$/,"");if(!have.has(k)){have.add(k);list.push([k,n||k,"Picture only"])}}
  for(const[k,[n]]of Object.entries(PICS))if(!have.has(k)){have.add(k);list.push([k,n,"Picture only"])}
  list.forEach(x=>{if(ITY[x[0]])x[2]=ITY[x[0]]});
  list.sort((a,b)=>a[1].localeCompare(b[1]));
  if(!$("itAt").options.length)$("itAt").innerHTML=KINDS.map(k=>`<option>${k}</option>`).join("");
  $("itg").innerHTML=list.map(([k,n,g],i)=>`<div class="itm" style="--i:${Math.min(i,40)}" data-k="${k}" data-nm="${esc(n)}" data-n="${esc((n+" "+g).toLowerCase())}"><div class="itp">${esc(n[0].toUpperCase())}</div><b>${esc(n)}</b>${adm?`<button class="itg-t" title="Click to set what this item is">${esc(g)}</button>`:`<small class="itg-t">${esc(g)}</small>`}<button class="cp" title="Copy file name">${k}.png</button><small class="its">Checking…</small></div>`).join("")
    ||`<p class="muted">No items yet.</p>`;
  itFilter();
  $("itg").querySelectorAll(".itm").forEach(e=>probe(e.dataset.k,t,x=>{
    const db=!x&&PICS[e.dataset.k];
    e.classList.add(x||db?"ok":"miss");
    if(x){e.querySelector(".itp").innerHTML=`<img src="png/${e.dataset.k}.${x}?t=${t}" alt="">`;e.querySelector(".cp").textContent=`${e.dataset.k}.${x}`}
    else if(db)e.querySelector(".itp").innerHTML=`<img src="${db[1]}" alt="">`;
    const up=!x&&!db&&SCAPI&&ADK;e.classList.toggle("adm",!!up);if(up){const p=e.querySelector(".itp");p.title="Upload a picture";p.tabIndex=0;p.setAttribute("role","button")}
    e.querySelector(".its").textContent=x?"Has picture":db?"Picture from Control Panel":up?"Missing picture · click the box to upload":"Missing picture";
    itFilter();
  }));
}
$("itSeg").onclick=e=>{const b=e.target.closest("[data-v]");if(b){itF=b.dataset.v;itFilter()}};
$("itQ").addEventListener("input",itFilter);
$("itRe").onclick=drawItems;
/* a missing picture uploaded on its card: kept in the database (like Control Panel -> Screen Tracker), so every visitor sees it */
function itUpload(card){
  const inp=document.createElement("input");inp.type="file";inp.accept="image/*";
  inp.onchange=async()=>{
    const fl=inp.files[0];if(!fl)return;
    const u=await scFit(fl),n=card.dataset.nm,k=card.dataset.k;
    if(!u){dbNote("That picture could not be opened.",true);return}
    try{
      const r=await fetch(SCAPI,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({save:{name:n,image:u}})});
      if(r.status===401){ADK="";sv("admKey","");drawDb();dbNote("Not logged in any more.",true);drawItems();return}
      if(!r.ok)throw await why(r);
    }catch(x){dbNote("Picture NOT saved ("+(typeof x==="string"?x:"no answer")+").",true);return}
    PICS[k]=[n,u];sv("pics",PICS);scRefP=null;
    card.classList.remove("miss","adm");card.classList.add("ok");card.querySelector(".itp").innerHTML=`<img src="${u}" alt="">`;card.querySelector(".itp").title="";
    card.querySelector(".its").textContent="Picture from Control Panel";itFilter();
    dbNote(`Saved the picture of ${n} · every visitor sees it now.`);
  };
  inp.click();
}
$("itg").addEventListener("keydown",e=>{const p=e.target.closest(".itm.adm .itp");if(p&&(e.key==="Enter"||e.key===" ")){e.preventDefault();itUpload(p.closest(".itm"))}});
/* the kind under a picture: click it, pick one from the list; saved in the database */
async function itKind(card,t){
  const k=card.dataset.k,old=ITY[k];ITY[k]=t;sv("itTypes",ITY);
  try{
    const r=await fetch(SCAPI,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({type:{k,t}})});
    if(r.status===401){ADK="";sv("admKey","");drawDb();dbNote("Not logged in any more.",true);drawItems();return}
    if(!r.ok)throw await why(r);
  }catch(x){if(old)ITY[k]=old;else delete ITY[k];sv("itTypes",ITY);dbNote("Kind NOT saved ("+(typeof x==="string"?x:"no answer")+").",true);drawItems();return}
  dbNote(`${card.dataset.nm} is now: ${t}.`);
}
function itKindPick(b){
  const card=b.closest(".itm"),cur=b.textContent,s=document.createElement("select");s.className="itg-s";s.setAttribute("aria-label","Kind of "+card.dataset.nm);
  s.innerHTML=[...new Set([cur,...KINDS])].map(k=>`<option${k===cur?" selected":""}>${esc(k)}</option>`).join("");
  b.replaceWith(s);s.focus();try{s.showPicker()}catch(e){}
  let done=false;const end=()=>{if(done)return;done=true;const v=s.value;b.textContent=v;s.replaceWith(b);
    card.dataset.n=(card.dataset.nm+" "+v).toLowerCase();if(v!==cur)itKind(card,v);b.focus()};
  s.onchange=end;s.onblur=end;s.onkeydown=e=>{if(e.key==="Escape"){s.value=cur;end()}};
}
/* Add a picture: any name (a known item or a new one), its kind, a picture file */
let itAU="";
$("itAf").onchange=async()=>{const fl=$("itAf").files[0];$("itAf").value="";if(!fl)return;itAU=await scFit(fl)||"";
  $("itApv").innerHTML=itAU?`<img src="${itAU}" alt="">`:"";if(!itAU)dbNote("That picture could not be opened.",true)};
$("itAfL").onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();$("itAf").click()}};
$("itAn").addEventListener("change",()=>{const k=slug($("itAn").value),c=$("itg").querySelector(`.itm[data-k="${k}"] .itg-t`);if(c&&KINDS.includes(c.textContent))$("itAt").value=c.textContent});
$("itAs").onclick=async()=>{
  const n=$("itAn").value.trim().replace(/\s+/g," "),k=slug(n),t=$("itAt").value;
  if(!k){dbNote("Write the item's name first.",true);return $("itAn").focus()}
  if(!itAU){dbNote("Choose a picture first.",true);return $("itAfL").focus()}
  try{
    const r=await fetch(SCAPI,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({save:{name:n,image:itAU},type:{k,t}})});
    if(r.status===401){ADK="";sv("admKey","");drawDb();dbNote("Not logged in any more.",true);drawItems();return}
    if(!r.ok)throw await why(r);
  }catch(x){dbNote("Picture NOT saved ("+(typeof x==="string"?x:"no answer")+").",true);return}
  PICS[k]=[n,itAU];sv("pics",PICS);ITY[k]=t;sv("itTypes",ITY);scRefP=null;
  $("itAn").value="";$("itApv").innerHTML="";itAU="";
  dbNote(`Saved the picture of ${n} · every visitor sees it now.`);
  await drawItems();const c=$("itg").querySelector(`.itm[data-k="${k}"]`);if(c)c.scrollIntoView({block:"center",behavior:RM.matches?"auto":"smooth"});
};
$("itg").addEventListener("click",e=>{
  const kb=e.target.closest("button.itg-t");if(kb){itKindPick(kb);return}
  const up=e.target.closest(".itm.adm .itp");if(up){itUpload(up.closest(".itm"));return}
  const b=e.target.closest(".cp");if(!b)return;
  const s=b.textContent,done=()=>{b.textContent="Copied!";setTimeout(()=>{b.textContent=s},900)};
  try{navigator.clipboard.writeText(s).then(done,()=>{})}catch(x){}
});


/* ---------- Database box ---------- */
/* logging out ends the admin cookie (here, or in every browser); the page reloads without the Control Panel */
async function cpOut(all){
  try{await fetch(CPAPI,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(all?{logoutAll:true}:{logout:true})})}catch(e){}
  sv("admKey","");location.href=href("");
}
$("dbOut").onclick=()=>cpOut(false);
$("dbOutAll").onclick=()=>{
  const b=$("dbOutAll");
  if(!b.classList.contains("armed")){b.classList.add("armed");b.textContent="Click again: log out every browser";setTimeout(()=>{b.classList.remove("armed");b.textContent="Log out everywhere"},4000);return}
  cpOut(true);
};
$("dbRe").onclick=()=>dbLoad(true);
/* overwrites the database with this browser's lists, so it asks for a second click */
$("dbUp").onclick=()=>{
  const b=$("dbUp");
  if(!b.classList.contains("armed")){b.classList.add("armed");b.textContent="Click again to overwrite the database";setTimeout(()=>{b.classList.remove("armed");b.textContent="Upload this browser's data"},4000);return}
  b.classList.remove("armed");b.textContent="Upload this browser's data";
  const cur=CAT;for(const c of Object.keys(CATS))loadCat(c);loadCat(cur);   // every category gets its saved list (with the built-in items)
  dbPush([...Object.keys(CATS),"skills","chars","dvOff","dvChaos"]);
};

/* ---------- Skill Atlas: a planner for the 12 atlas trees (only here, kept in this browser) ----------
   Nodes: 0 the core, 1-12 the ring (one per element, clockwise from the top), then 12 per element: 1 2 the way in, 3 the gate, 4 5 6 the left side,
   7 8 9 the right side, 10 the consecration, 11 the last step, 12 the keystone; 157-168 the bridges between two neighbours.
   The links were worked out from the allocations in the character exports. */
const drawAtlas=(()=>{
  const EL=[["Physical","#c9ced8"],["Burn","#f0793a"],["Earth","#c79a5c"],["Poison","#86cf4a"],["Water","#4f97ee"],["Ice","#8fd3ea"],["Thunder","#ecca3e"],["Holy","#efe0a0"],["Soul","#3fcfa6"],["Shadow","#8d8cf0"],["Curse","#b072ee"],["Magic","#ec6ccb"]];
  const SK=[["Skills",[[76,"Dark Strike"],[77,"Flame Strike"],[78,"Flame Spirit"],[80,"Spirit Strike"],[81,"Dark Orb"]]],["Buffs",[[79,"Dark Protection"]]],["V2 Skills",[[322,"Shadow Host"],[323,"Damnation"]]],["Extra Skills",[[253,"Supernova"],[254,"Mini Supernova"],[255,"Dark Aura"],[271,"Black Flame"]]]];
  const ALL=SK.flatMap(x=>x[1]),NM=new Map(ALL),PT=40,PMAX=168;
  const id=(e,o)=>12+12*e+o,br=e=>157+e,adj=Array.from({length:169},()=>[]),ED=[],P=[[0,0]];
  const ln=(a,b)=>{adj[a].push(b);adj[b].push(a);ED.push([a,b])};
  const at=(e,x,r)=>{const t=e*Math.PI/6,c=Math.cos(t),s=Math.sin(t);return[x*c+r*s,x*s-r*c]};   // x sideways, r outwards
  const GEO=[0,[0,168],[0,219],[0,273],[-46,324],[-52,374],[-60,427],[46,324],[52,374],[60,427],[0,489],[0,540],[0,597]];
  for(let e=0;e<12;e++){
    P[1+e]=at(e,0,111);for(let o=1;o<13;o++)P[id(e,o)]=at(e,...GEO[o]);
    P[br(e)]=at(e+.5,0,390);
    ln(1+e,1+(e+1)%12);if(e%3===0)ln(0,1+e);ln(1+e,id(e,1));
    for(const [a,b] of [[1,2],[2,3],[3,4],[3,7],[4,5],[5,6],[7,8],[8,9],[6,10],[9,10],[10,11],[11,12]])ln(id(e,a),id(e,b));
    ln(id(e,8),br(e));ln(br(e),id((e+1)%12,5));
  }
  const kind=n=>n===0?{t:"Core"}:n<13?{t:"Ring",e:n-1}:n>156?{t:"Bridge",e:n-157,e2:(n-156)%12}:{e:Math.floor((n-13)/12),o:(n-13)%12+1,t:{3:"Gate",6:"Large node",9:"Large node",10:"Consecration",12:"Keystone"}[(n-13)%12+1]||"Small node"};
  const isK=n=>n>12&&n<157&&(n-12)%12===0;
  const clean=a=>{const s=new Set(Array.isArray(a)?a.filter(n=>Number.isInteger(n)&&n>0&&n<169):[]);s.add(0);return s};
  const linked=s=>{const g=new Set([0]),q=[0];while(q.length)for(const y of adj[q.pop()])if(s.has(y)&&!g.has(y)){g.add(y);q.push(y)}return g};
  /* the variants: {n: name, note, t: {skill: [nodes]}, p: {skill: points}} */
  const fresh=n=>({n,note:"",t:{},p:{}});
  let D=ld("cpAtlas",null),cur=76,tab="b",pv=null,vb=[-720,-690,1440,1380],asked=-1;
  if(!D||!Array.isArray(D.v)||!D.v.length)D={v:[fresh("Variant 1")],i:0};
  const V0=()=>D.v[D.i]||D.v[D.i=0],save=()=>{if(!sv("cpAtlas",D))say("Could not save: this browser's storage is full.",1)};
  const say=(t,err)=>{$("atMsg").textContent=t;$("atMsg").className=err?"err":"muted"};
  const tree=k=>clean(V0().t[k]),pts=k=>V0().p[k]??PT;
  /* node effects and texts (api/_panel/atlas.json) and the formula (api/_panel/atlas.js); v.c = the numbers of the loaded character */
  let A=null,run=null;
  const ST=["bleeding","burning","stagger","poison","wet","chill","shock","judged","mark","blind","curse","arcane seal"],LV=["I","II","III","IV"];
  const big=v=>v>=1e9?(v/1e9).toFixed(2)+" B":v>=1e6?(v/1e6).toFixed(1)+" M":v>=1e3?(v/1e3).toFixed(1)+" K":String(Math.round(v));
  const pc=x=>(x>=0?"+":"−")+Math.abs(x*100).toFixed(Math.abs(x)<.0995?2:1)+" %";
  const planOf=v=>{const q={};for(const [k] of ALL)q[k]=[...clean(v.t[k])];return q};
  const sum=(v,w)=>{let t=0;for(const k in v.c.K)for(const x in v.c.K[k])if(!(v.x&&v.x[x]))t+=w[x];return t};
  const calc=(v,q)=>A&&v.c?AtlasEng.evalPlan(A.T,q||planOf(v),v.c):null;
  const text=(k,n)=>{
    const d=kind(n),b=k===79,x=A&&A.X[k]&&A.X[k][n],e=d.e===undefined?"":EL[d.e][0],s=d.e===undefined?"":ST[d.e];
    if(n===0)return["The skill itself","Always taken.",""];
    if(x)return x;
    if(d.t==="Bridge")return[`Fusion ${e} × ${EL[d.e2][0]}`,`+${b?2:5} % ${b?"buff power":"skill damage"} while the ${e} and ${EL[d.e2][0]} shares are both active`,""];
    return{1:[e+" share",b?`While the buff runs, 6 % of every hit additionally as ${e}`:`15 % of the skill damage additionally as ${e}`,""],2:["More "+e,`+4 % on the ${e} share`,""],4:["More "+e,`+4 % on the ${e} share`,""],5:["More "+e,`+4 % on the ${e} share`,""],11:["Depth",`+6 % on the ${e} share`,""],
      7:b?["Endurance","+4 % buff duration",""]:[s+": chance",`+15 % chance of ${s}`,""],8:b?["Potency","+3 % buff power",""]:[s+": duration",`+15 % duration of ${s}`,""],10:[e+" consecration",`The ${e} share counts twice. 3 element points instead of 1.`,""]}[d.o]||["","",""];
  };
  const put=s=>{V0().t[cur]=[...s].sort((a,b)=>a-b);save()};
  /* the shortest way from the taken nodes to n */
  function way(s,n){
    const from=new Map([...s].map(x=>[x,-1])),q=[...s];
    for(let i=0;i<q.length;i++){const x=q[i];if(x===n){const w=[];for(let y=n;!s.has(y);y=from.get(y))w.push(y);return w}
      for(const y of adj[x])if(!from.has(y)&&(!isK(y)||y===n)){from.set(y,x);q.push(y)}}
    return[];
  }
  /* what a click on n does: {add} or {rm}, no: why not */
  function plan(n){
    const s=tree(cur);
    if(n===0)return{};
    if(s.has(n)){const t=new Set(s);t.delete(n);const g=linked(t);return{rm:[...s].filter(x=>!g.has(x))}}
    const add=way(s,n),left=pts(cur)-(s.size-1);
    return{add,no:isK(n)&&[...s].some(isK)?"Only one keystone per tree: give the other one back first.":add.length>left?`Needs ${add.length} point${add.length===1?"":"s"}, ${Math.max(0,left)} left.`:""};
  }
  const R=n=>{const k=kind(n).t;return n===0?24:k==="Keystone"?17:k==="Consecration"?16:k==="Gate"||k==="Large node"?13:k==="Ring"?(n%3===1?13:8):8};
  const shape=n=>{
    const [x,y]=P[n],r=R(n),k=kind(n),c=k.e===undefined?"#f3ead2":EL[k.e][1],a=`class="nd" data-n="${n}" style="--e:${c}"`,poly=(m,o)=>Array.from({length:m},(_,i)=>{const t=o+i*2*Math.PI/m;return(x+r*Math.cos(t)).toFixed(1)+","+(y+r*Math.sin(t)).toFixed(1)}).join(" ");
    return k.t==="Keystone"?`<polygon ${a} points="${poly(4,0)}"/>`:k.t==="Consecration"?`<polygon ${a} points="${poly(6,Math.PI/2)}"/>`:`<circle ${a} cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}"/>`;
  };
  function build(){
    $("atSvg").innerHTML=ED.map(([a,b])=>`<line class="ed" data-a="${a}" data-b="${b}" x1="${P[a][0].toFixed(1)}" y1="${P[a][1].toFixed(1)}" x2="${P[b][0].toFixed(1)}" y2="${P[b][1].toFixed(1)}"/>`).join("")+
      EL.map(([n,c],e)=>{const [x,y]=at(e,0,645+26*Math.abs(Math.sin(e*Math.PI/6)));return`<text class="el" style="--e:${c}" x="${x.toFixed(1)}" y="${y.toFixed(1)}">${n.toUpperCase()}</text>`}).join("")+P.map((_,n)=>shape(n)).join("");
  }
  function view(){$("atSvg").setAttribute("viewBox",vb.map(x=>x.toFixed(1)).join(" "))}
  function paint(){
    const s=tree(cur),w=new Set(pv&&!pv.no?pv.add||[]:[]),x=new Set(pv?pv.rm||[]:[]);
    $("atSvg").querySelectorAll(".nd").forEach(e=>{const n=+e.dataset.n;e.classList.toggle("on",s.has(n));e.classList.toggle("pv",w.has(n));e.classList.toggle("rm",x.has(n))});
    $("atSvg").querySelectorAll(".ed").forEach(e=>{const a=+e.dataset.a,b=+e.dataset.b,on=s.has(a)&&s.has(b);e.classList.toggle("on",on);e.classList.toggle("pv",!on&&(w.has(a)||w.has(b))&&(w.has(a)||s.has(a))&&(w.has(b)||s.has(b)))});
    $("atPts").innerHTML=`${s.size-1} / ${pts(cur)}<small>${esc(NM.get(cur))}</small>`;
  }
  /* element points of all trees together and what the levels give */
  function resoHtml(){
    if(!A)return'<p class="sub" style="margin-top:12px">Loading…</p>';
    const v=V0(),R=AtlasEng.resonance(A.T,planOf(v),v.c?v.c.refs:5),e=calc(v);
    return`<p class="sub" style="margin-top:12px">Element points of all trees together (Dark Protection does not count); levels at ${R.th.join(", ")}. ${R.tier.filter(t=>t).length} elements have a level: +${R.poly} % to every element. ${R.stars} of 3 crown stars from keystones${e&&e.lead?`. Lead skill (most points): ${esc(NM.get(e.lead))}`:""}.</p><div class="atr">`+
      R.sum.map((n,e)=>[n,e]).sort((a,b)=>b[0]-a[0]).map(([n,e])=>{const t=R.tier[e],nx=R.th[t];return`<div style="--e:${EL[e][1]};--p:${Math.min(100,n/R.th[3]*100)}%"><b>${EL[e][0]}</b><span>${n}</span><i></i><small class="muted">${t?"Level "+LV[t-1]:"No level"}${nx?` · ${nx-n} to ${LV[t]}`:""} · ${EL[e][0]} damage +${+R.pct[e].toFixed(1)} %</small></div>`}).join("")+`</div>`;
  }
  /* the damage of every skill: as exported, with these trees */
  function dmgHtml(){
    const v=V0(),e=calc(v);if(!e)return'<p class="sub" style="margin-top:12px">Load a character export to see the damage of its skills.</p>';
    const b=calc(v,v.c.plan),rows=[];for(const k in v.c.K)for(const x in v.c.K[k])rows.push([x,v.c.K[k][x].n||NM.get(+k),b.w[x],e.w[x]]);rows.sort((p,q)=>q[3]-p[3]);
    return`<p class="sub" style="margin-top:12px">Damage of one hit on a boss, one target. It is not damage per second: how often you cast a skill is only counted where a node changes its cooldown. Untick a skill and it no longer counts for the total and for the search.</p><div style="overflow-x:auto"><table class="atd"><tr><th></th><th>Skill</th><th>As exported</th><th>These trees</th><th>Change</th></tr>`+
      rows.map(([x,n,p,q])=>`<tr${v.x&&v.x[x]?' class="off"':""}><td><input type="checkbox" data-x="${x}" aria-label="Count ${esc(n)}"${v.x&&v.x[x]?"":" checked"}></td><td>${esc(n)}</td><td>${big(p)}</td><td>${big(q)}</td><td class="${q>=p?"up":"dn"}">${pc(q/p-1)}</td></tr>`).join("")+`</table></div><p class="sub">The own damage of Supernova, Mini Supernova, Dark Aura and Black Flame is not in this table: their trees count here through states and resonance, and the search gives their own damage nodes only a small weight.</p>`;
  }
  function bar(){
    const v=V0(),e=calc(v),el=$("atBar");
    if(!v.c){el.innerHTML='<span class="muted">Load a character export to see damage values and to search for its best trees.</span>';return}
    if(!e){el.innerHTML='<span class="muted">Loading the node effects…</span>';return}
    const now=sum(v,e.w),was=sum(v,calc(v,v.c.plan).w),c=now/was-1;
    el.innerHTML=`<div><b>${big(now)}</b><small>all skills, one hit each</small></div><div><b class="${c>=0?"up":"dn"}">${pc(c)}</b><small>against the export (${big(was)})</small></div>`+
      (run?`<button data-b="stop">Stop and keep it</button><span class="muted">Searching… <span id="atPr">0 %</span>${queue.length?` · ${queue.length} more to go`:""}</span>`:`<button class="go" data-b="best">${tab==="b"&&/ · best$/.test(v.n)?"Search again":"Find the best trees"}</button>`+(tab==="s"?`<label class="muted"><input type="checkbox" id="atKeep"${v.l&&v.l[cur]?" checked":""}> Do not change ${esc(NM.get(cur))}</label>`:""));
  }
  /* Best DPS: the found trees of the character, one card per skill; "Keep mine" puts the tree of the export back and the search leaves it alone */
  const ownOf=(v,q,k)=>AtlasEng.evalPlan(A.T,q,{...v.c,K:{[k]:{[k]:{v:1,c:5,g:Array(12).fill(0)}}}}).w[k];   // an extra skill's own damage, as a factor
  function bestHtml(){
    const v=V0(),e=calc(v);
    if(!v.c)return'<div class="ate"><b>Load a character export</b><p class="muted">The search for the trees with the most damage starts by itself. It takes about half a minute for each character.</p></div>';
    if(!e)return'<p class="sub" style="margin-top:12px">Loading…</p>';
    const q=planOf(v),b=calc(v,v.c.plan),keep=v.l||{};
    return`<div class="atc">`+ALL.filter(([k])=>v.c.plan[k]).map(([k,n])=>{
      const a=new Set(v.c.plan[k]),t=new Set(q[k]),add=[...t].filter(x=>!a.has(x)).length,key=[...t].find(isK),K=v.c.K[k];
      let g="",c=0;
      if(K){let x=0,y=0;for(const i in K){x+=b.w[i];y+=e.w[i]}c=y/x-1;g=`${pc(c)}<small>${big(x)} → ${big(y)}</small>`}
      else if(k!==79){c=ownOf(v,q,k)/ownOf(v,v.c.plan,k)-1;g=`${pc(c)}<small>own damage, not in the total</small>`}
      else g="<small>buff for all skills</small>";
      return`<div class="atk"${key?` style="--e:${EL[kind(key).e][1]}"`:""}><h3>${esc(n)}</h3><div class="${g[0]==="<"?"":c>=0?"up":"dn"}">${g}</div><p>${key?`<i></i>${esc(text(k,key)[0])} (${EL[kind(key).e][0]})`:"No keystone"}<br><span class="muted">${t.size-1} points · ${add?add+" new nodes":"same as now"}</span></p><button data-open="${k}">Show tree</button><label><input type="checkbox" data-keep="${k}"${keep[k]?" checked":""}${run?" disabled":""}> Keep mine</label></div>`}).join("")+
      `</div><p class="sub">The total is one hit of every skill on one boss, as in Path of Jinteia; it does not know how often you cast. Skills that are unticked under Damage do not count. Tick "Keep mine" for a tree you do not want changed, then search again. The next exports you load keep the same choices.</p>`;
  }
  /* the search works in short steps on the page; its result becomes a new variant */
  let queue=[];   // loaded characters still to be searched
  const next=()=>{const v=queue.shift();if(!v)return;const i=D.v.indexOf(v);if(i<0)return next();D.i=i;find()};
  function find(){
    const v=V0(),p={};for(const [k] of ALL)p[k]=pts(k);
    const was=sum(v,calc(v).w),s=AtlasEng.best(A.T,adj,planOf(v),p,v.c,{lock:v.l||{},skip:v.x||{}});
    const me=run={stop:false};say("");draw();
    const end=q=>{run=null;const n=JSON.parse(JSON.stringify(v));for(const k in q)n.t[k]=q[k].slice().sort((a,b)=>a-b);
      const now=sum(n,calc(n).w);if(now<=was*1.0001){say("No better trees found this time.");draw();next();return}
      n.n=(v.n.replace(/ · best$/,"").slice(0,33)+" · best");if(/ · best$/.test(v.n)&&D.v.includes(v))D.v[D.v.indexOf(v)]=n;else D.v.push(n);D.i=D.v.indexOf(n);save();pv=null;draw();say(`${pc(now/was-1)} found. Search again to go on from here.`);next()};
    (function go(){const r=s.step(35);if(r.done||me.stop)return end(r.plan);const t=$("atPr");if(t)t.textContent=Math.floor(r.p*100)+" %";setTimeout(go,0)})();
  }
  function draw(){
    if(!$("atSvg").childElementCount){build();view()}
    $("atVar").innerHTML=D.v.map((v,i)=>`<button data-i="${i}" aria-pressed="${i===D.i}">${esc(v.n)}</button>`).join("")+`<button data-a="new">+ Variant</button><button data-a="copy">Copy</button><input id="atName" value="${esc(V0().n)}" maxlength="40" aria-label="Name of this variant"><button data-a="del">${asked===D.i?"Click again to delete":"Delete"}</button>`;
    $("atTab").querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.t===tab)));
    $("atSk").hidden=tab!=="s";$("atRes").hidden=tab==="s";
    if(!A&&!load.on){load.on=true;load()}
    bar();
    $("atList").innerHTML=SK.map(([g,l])=>`<h2>${g}</h2>`+l.map(([k,n])=>{const u=tree(k).size-1,p=pts(k);return`<button data-k="${k}" aria-pressed="${k===cur}">${esc(n)}<small>${u}/${p}</small><i style="--p:${p?Math.min(100,u/p*100):0}%"></i></button>`}).join("")).join("");
    if(tab!=="s")$("atRes").innerHTML=tab==="b"?bestHtml():tab==="r"?resoHtml():dmgHtml();
    if(document.activeElement!==$("atNote"))$("atNote").value=V0().note||"";
    paint();
  }
  async function load(){
    try{const r=await fetch(CPAPI+"?atlas=1",{cache:"no-store"});if(!r.ok)throw 0;A=await r.json();draw()}catch(e){load.on=false;say("Could not load the node effects. Open the page again.",1)}
  }
  const tipOff=()=>{$("atTip").hidden=true;if(pv){pv=null;paint()}};
  function tip(n,ev){
    const d=kind(n),p=plan(n),t=$("atTip"),m=$("atMap").getBoundingClientRect();pv=p;paint();
    t.style.setProperty("--e",d.e===undefined?"#f3ead2":EL[d.e][1]);
    t.innerHTML=`<b>${n===0?esc(NM.get(cur)):d.t==="Bridge"?EL[d.e][0]+" – "+EL[d.e2][0]+" bridge":d.t==="Ring"?EL[d.e][0]+" ring":EL[d.e][0]+" · "+d.t}</b><br>`+(()=>{const [a,f,c]=text(cur,n);return(a?`<strong>${esc(a)}</strong><br>`:"")+(f?esc(f)+"<br>":"")+(c?`<em>${esc(c)}</em><br>`:"")})()+gain(p)+(n===0?"":p.no?esc(p.no):p.rm?`Taken. A click gives back ${p.rm.length} point${p.rm.length===1?"":"s"}.`:`A click takes ${p.add.length} node${p.add.length===1?"":"s"}.`);
    t.hidden=false;
    const x=ev.clientX-m.left,y=ev.clientY-m.top;t.style.left=Math.max(6,Math.min(x+16,m.width-t.offsetWidth-6))+"px";t.style.top=Math.max(6,y+18+t.offsetHeight>m.height?y-t.offsetHeight-14:y+18)+"px";
  }
  /* what a click would change in the total damage */
  function gain(p){
    const v=V0();if(!A||!v.c||p.no||!(p.add||p.rm))return"";
    const q=planOf(v),s=new Set(q[cur]);(p.add||[]).forEach(x=>s.add(x));(p.rm||[]).forEach(x=>s.delete(x));
    const a=sum(v,calc(v,q).w);q[cur]=[...s];const c=sum(v,calc(v,q).w)/a-1;
    return`<span class="${c>=0?"up":"dn"}">${pc(c)} total damage</span><br>`;
  }
  function click(n){
    if(run)return;
    const p=plan(n),s=tree(cur);if(p.no){say(p.no,1);return}
    (p.add||[]).forEach(x=>s.add(x));(p.rm||[]).forEach(x=>s.delete(x));
    if(p.add||p.rm){put(s);say("");pv=null;draw()}
  }
  const zoom=(k,cx=vb[0]+vb[2]/2,cy=vb[1]+vb[3]/2)=>{const w=Math.min(1800,Math.max(260,vb[2]*k));k=w/vb[2];vb=[cx-(cx-vb[0])*k,cy-(cy-vb[1])*k,w,vb[3]*k];view()};
  const pos=ev=>{const g=$("atSvg").getScreenCTM().inverse(),q=new DOMPoint(ev.clientX,ev.clientY).matrixTransform(g);return[q.x,q.y]};
  let dr=null;   // the pointer held down: {x, y, moved}
  const sg=$("atSvg");
  sg.addEventListener("wheel",e=>{e.preventDefault();zoom(e.deltaY>0?1.15:1/1.15,...pos(e))},{passive:false});
  sg.addEventListener("pointerdown",e=>{if(e.button)return;dr={x:e.clientX,y:e.clientY,n:e.target.dataset.n,moved:false};sg.setPointerCapture(e.pointerId)});
  sg.addEventListener("pointermove",e=>{
    if(dr){
      const dx=e.clientX-dr.x,dy=e.clientY-dr.y;if(!dr.moved&&Math.hypot(dx,dy)<5)return;
      const k=1/sg.getScreenCTM().a;dr.moved=true;tipOff();sg.classList.add("drag");vb[0]-=dx*k;vb[1]-=dy*k;dr.x=e.clientX;dr.y=e.clientY;view();return;
    }
    const n=e.target.dataset.n;if(n===undefined)tipOff();else tip(+n,e);
  });
  sg.addEventListener("pointerup",e=>{const d=dr;dr=null;sg.classList.remove("drag");if(d&&!d.moved&&d.n!==undefined){click(+d.n);if(e.pointerType==="mouse")tip(+d.n,e)}});
  sg.addEventListener("pointercancel",()=>{dr=null;sg.classList.remove("drag")});
  sg.addEventListener("pointerleave",()=>{if(!dr)tipOff()});
  document.querySelector("#v-cpat .atz").onclick=e=>{const z=e.target.dataset.z;if(z==="in")zoom(1/1.3);else if(z==="out")zoom(1.3);else if(z==="fit"){vb=[-720,-690,1440,1380];view()}else if(z==="clr"&&!run){put(new Set([0]));draw()}};
  $("atList").onclick=e=>{const b=e.target.closest("[data-k]");if(b){cur=+b.dataset.k;tipOff();say("");draw()}};
  $("atTab").onclick=e=>{const b=e.target.closest("[data-t]");if(b){tab=b.dataset.t;draw()}};
  $("atVar").onclick=e=>{
    const b=e.target.closest("button");if(!b||run)return;const a=b.dataset.a;
    if(a==="del"&&asked!==D.i){asked=D.i;draw();return}
    asked=-1;
    if(b.dataset.i!==undefined)D.i=+b.dataset.i;
    else if(a==="new"){D.v.push(fresh("Variant "+(D.v.length+1)));D.i=D.v.length-1}
    else if(a==="copy"){const c=JSON.parse(JSON.stringify(V0()));c.n=(c.n+" copy").slice(0,40);D.v.push(c);D.i=D.v.length-1}
    else if(a==="del"){D.v.splice(D.i,1);if(!D.v.length)D.v.push(fresh("Variant 1"));D.i=Math.max(0,D.i-1)}
    save();draw();
  };
  $("atVar").addEventListener("change",e=>{if(e.target.id==="atName"){V0().n=e.target.value.trim()||"Variant";save();draw()}});
  $("atBar").onclick=e=>{const b=e.target.dataset.b;if(b==="best"&&!run)find();else if(b==="stop"&&run){queue=[];run.stop=true}};
  $("atBar").onchange=e=>{if(e.target.id==="atKeep"&&!run){(V0().l??={})[cur]=e.target.checked;save()}};
  $("atRes").onclick=e=>{const k=e.target.dataset.open;if(k){cur=+k;tab="s";draw()}};
  $("atRes").onchange=e=>{
    const k=e.target.dataset.keep;
    if(k&&!run){const v=V0(),on=e.target.checked;(v.l??={})[k]=on;if(on){v.t[k]=[...linked(clean(v.c.plan[k]))].sort((a,b)=>a-b);say(`Your ${NM.get(+k)} tree is back. Search again to fit the others to it.`)}save();draw();return}
    const x=e.target.dataset.x;if(x&&!run){(V0().x??={})[x]=!e.target.checked;save();draw()}};
  $("atNote").oninput=()=>{V0().note=$("atNote").value;save()};
  /* character exports of the game: the atlas of each becomes a new variant, with the few numbers the formula needs; nothing is sent */
  $("atFile").onchange=async()=>{
    const fs=[...$("atFile").files];$("atFile").value="";if(!fs.length||run)return;
    let ok=0,bad=[];const got=[],old=[V0(),...D.v.slice().reverse()].find(v=>v.c);if(!A)await load();
    for(const fl of fs){
      let a,j;try{j=JSON.parse(await fl.text());a=j.build.skill_atlas}catch(e){}
      if(!Array.isArray(a)||!a.length){bad.push(fl.name+": no skill atlas in it");continue}
      const m=/(\d{4})(\d\d)(\d\d)_(\d\d)(\d\d)/.exec(fl.name),v=fresh("Character "+(m?`${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}`:String(j.exported_at||"").slice(0,10)));let n=0;
      for(const t of a){
        if(!NM.has(t.owner))continue;
        const g=linked(clean(t.nodes));n++;
        v.t[t.owner]=[...g].sort((x,y)=>x-y);v.p[t.owner]=Math.max(g.size-1,Math.min(PMAX,Math.round(+t.points)||PT));
      }
      if(!n){bad.push(fl.name+": only the Black Magic Sura is in the atlas yet");continue}
      if(A)try{j.build.skill_atlas=a.filter(t=>NM.has(t.owner));const c=AtlasEng.setup(A.T,j);if(Object.keys(c.K).length){v.c=c;if(old){v.l={...old.l};v.x={...old.x}}got.push(v)}}catch(e){}
      D.v.push(v);D.i=D.v.length-1;ok++;
    }
    if(ok)save();pv=null;draw();say((ok?`${ok} character${ok===1?"":"s"} loaded.`:"")+(bad.length?" "+bad.join(" · "):""),!ok);
    if(got.length){tab="b";queue=got;next()}
  };
  return draw;
})();
