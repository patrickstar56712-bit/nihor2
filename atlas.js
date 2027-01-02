"use strict";
/* Skill Atlas: the damage of every skill for a set of trees (one boss, per hit), read from the node effects and the resonance.
   Checked against the Path of Jinteia program with random plans: Black Magic Sura 380, at most 0.2 % off; Archery Ninja 170, at most 1 % off.
   The other classes use the same rules, not compared yet. */
(function(G){
const EN=['phys','burn','earth','poison','water','ice','thunder','holy','soul','shadow','curse','magic'],ST=['bleed','burn','stagger','poison','wet','chill','shock','judged','mark','blind','curse','arcane'];
const BASE=[.94,.94,.94,.94,.9,.9,.9,.94,.94,.94,.9,.9],RES=[.48,.48,.48,.5175,.48,.48,.48,.48,.46,.46,.4822,.4843];
/* T[owner] = {r: base|buff|extra|v2, f: {node: effects}, i: cooldown in seconds, m: the emblem skills that share the tree} */
const buffs=(T,o)=>!!T[o]&&T[o].r==='buff',ivl=(T,o,f)=>buffs(T,o)?.5:T[o].i?T[o].i*(f||.171):1;   // seconds between two hits; f: how much the casting speed shortens the cooldown
const COND={boss:1,nonboss:0,not_aggro:0,main_target:1,stealth:0,single:1,in_zone:1,weapon:1,buff:1,part:.5};
let EM={},MANY={},HI=1,CHG=.25;   // the emblems the character wears, the hits of a volley, how often a skill is charged (by each of the other base skills); MANY: how far a state stacks up, when a skill gives two or more at once
const C=(a,b,c)=>Math.max(b,Math.min(c,a));
function cond(s,up){return s.split('+').reduce((p,x)=>{let n=x[0]==='!';if(n)x=x.slice(1);const a=x.split(':');let v;
 switch(a[0]){case'state':v=up[a[1]]||0;break;case'hp_below':v=a[1]/100;break;case'hp_above':v=1-a[1]/100;break;case'nth':case'nth_cast':case'nth_tick':v=1/a[1];break;case'hit_index':v=1/Math.max(a[1],HI);break;case'charged':v=CHG;break;case'stacks_max':v=up[a[1]]||0;break;case'stacks':v=(MANY[a[1]]||0)>=a[2]?up[a[1]]||0:0;break;case'emblem':v=EM[a[1]]?1:0;break;case'dist_lt':v=+a[1]>3?1:0;break;case'dist_gt':case'hits_ge':v=0;break;default:v=COND[a[0]]||0}
 return p*(n?1-v:v)},1)}
const still=p=>!p.if||/^!?emblem:[^+]*$/.test(p.if);   // no condition that changes in the fight
/* hits of a volley: the highest hit that the taken nodes name */
const volley=ef=>ef.reduce((a,[,p])=>Math.max(a,+((/hit_index:(\d+)/.exec(p.if||'')||[])[1]||1)),1);
const PC={};function parse(r){if(PC[r])return PC[r];const i=r.indexOf(':'),o={k:i<0?r:r.slice(0,i)};if(i>0)for(const q of r.slice(i+1).split(',')){const j=q.indexOf('=');o[q.slice(0,j)]=isNaN(q.slice(j+1))?q.slice(j+1):+q.slice(j+1)}return PC[r]=o}
function shares(nodes,buff){const S=new Set(nodes),w=[],u=buff?6:15,cap=12;let t=0;for(let e=0;e<12;e++){const b=12+12*e;w[e]=(S.has(b+1)?1:0)+(S.has(b+10)?1:0);t+=w[e]*u}return w.map(x=>t>cap?Math.round(x*u*cap/t):x*u)}
const roleOf=(T,o)=>T[o]&&T[o].r;
function resonance(T,plan,refs){const sum=Array(12).fill(0);let stars=0;const tr={};let ref=refs||0;
 for(const o in plan){if(buffs(T,o))continue;const c=Array(12).fill(0);let k=-1;for(const n of plan[o]){if(n>156){if(n<167){c[n-157]++;c[n-156]++}}else if(n>12){const e=(n-13)/12|0,f=(n-13)%12;c[e]+=f===9?3:1;if(f===11){c[e]+=5;k=e}}}
  for(let e=0;e<12;e++){sum[e]+=c[e]}tr[o]={c,k}}
 const f=(ref||5)/4,th=[20,40,60,85].map(x=>Math.floor(x*f)),tier=sum.map(x=>th.filter(t=>x>=t).length),pc=tier.filter(t=>t>0).length,poly=pc>=5?6:pc>=4?5:pc>=3?3:0;
 for(const o in tr)if(tr[o].k>=0&&tier[tr[o].k]>0)stars++;stars=Math.min(3,stars);
 const all=pc>=4?10:0;
 return{sum,th,tier,poly,stars,tr,all,pct:sum.map((x,e)=>Math.min(12,poly+(tier[e]?4:0)+Math.max(0,Math.min(x,Math.floor(120*f))-th[3])*.1)),pow:tier.map(t=>t>=2?1.15:1),dur:tier.map(t=>1+(t>=2?.15:0)+all/100)}}
function evalPlan(T,plan,ch){
 EM=ch.em||{};MANY={};CHG=1/Math.max(1,(ch.refs||5)-1);const R=resonance(T,plan,ch.refs),up={},src={},dbl={},Z=()=>Array(12).fill(0),pre={};
 // states: first those that need no other state, then those that do
 const upd=()=>{for(const s in src)up[s]=s==='chill'||s==='stagger'||s==='slow'||s==='stun'?0:1-src[s].reduce((a,x)=>a*(1-x.u),1)},dep=p=>/stat|stacks/.test(p.if||'');
 for(const late of[false,true]){for(const o in plan){const t=T[o];if(!t)continue;if(!late){const ef=[];for(const n of plan[o])for(const r of t.f[n]||[])ef.push([n,parse(r)]);pre[o]={S:new Set(plan[o]),ef}}const{S,ef}=pre[o];HI=volley(ef);const cdu=ef.reduce((a,[,q])=>a+(q.k==='cd'&&still(q)?q.pct*(q.if?cond(q.if,{}):1):0),0);
  for(const[n,p]of ef)if((p.k==='ailment'||p.k==='imbue'||(p.k==='zone'&&p.state))&&dep(p)===late){const i=ST.indexOf(p.state),b=12+12*i,own=i>=0&&!buffs(T,o),ch_=(p.chance||100)*(own&&S.has(b+7)?1.15:1);   // in a buff tree these two nodes are buff duration and strength
   let d=p.dur||3;let du=(i>=0?R.dur[i]-1:R.all/100)+(own&&S.has(b+8)?.15:0);for(const[,q]of ef)if(q.k==='ail_dur'&&q.state===p.state)du+=q.pct/100;if(p.state==='poison')d=Math.max(d,20);d*=1+du;
   const iv=p.k==='imbue'?p.icd+.25:ivl(T,o,ch.f)*(1+cdu/100),x=Math.min(1,ch_/100),m=d/iv,fl=Math.floor(m),fr=m-fl;let u=x>=1?(p.state==='poison'&&!(p.stacks>1)&&m>1?d/((fl+1)*iv):Math.min(1,m)):1-Math.pow(1-x,fl)*(1-fr*x);if(p.if)u*=cond(p.if,up);
   (src[p.state]=src[p.state]||[]).push({p,u,pw:((i>=0?R.pow[i]:1)+ef.reduce((a,[,q])=>a+(q.k==='ail_power'&&q.state===p.state?q.pct/100:0),0))*(p.boss_pct?p.boss_pct/100:1)});if(p.stacks>1&&u&&p.k!=='imbue')MANY[p.state]=Math.max(MANY[p.state]||5,...ef.filter(([,q])=>q.k==='stack'&&q.state===p.state).map(([,q])=>q.max))}}
 upd()}
 /* the strongest source counts, for the time that any source with this effect is on */
 const mx=(s,k,ok)=>{let m=0,no=1;for(const x of src[s]||[])if(x.u&&x.p[k]&&(!ok||ok(x))){m=Math.max(m,x.p[k]*x.pw);no*=1-x.u}return m*(1-no)};
 const shock=C(mx('shock','taken'),0,15),curse=C(mx('curse','taken_skill'),0,15),weak=mx('weaken','def'),et=Z();
 for(const s in src)if(s!=='shock'&&s!=='curse')for(let e=0;e<12;e++)et[e]+=Math.min(15,mx(s,'taken',x=>(x.p.els?x.p.els.split('+'):[EN[ST.indexOf(s)]]).includes(EN[e])));
 const shred=Z();for(const x of src.shred||[]){const e=EN.indexOf(x.p.el);if(e>=0)shred[e]=Math.max(shred[e],x.p.resist*x.pw*up.shred)}
 // buff trees: what they add to every hit, at most 12 % together
 const B=[];for(const o in plan)if(pre[o]&&buffs(T,o)&&plan[o].length>1){let sh=shares(plan[o],1);const{S,ef}=pre[o],el=Z();for(let e=0;e<12;e++){const b=12+12*e;el[e]=(S.has(b+2)?4:0)+(S.has(b+4)?4:0)+(S.has(b+5)?4:0)+(S.has(b+11)?6:0)}let ri=0;for(const[,p]of ef)if(p.k==='buff_eld')el[EN.indexOf(p.el)]+=p.pct;for(const n of plan[o])if(n>12&&n<157&&!(n%12))ri=25;
  // extra buff shares
  const ex=Z();for(const[,p]of ef)if(p.k==='buff_share')ex[EN.indexOf(p.el)]+=p.pct;if(ex.some(x=>x)){const raw=Z();for(let e=0;e<12;e++){const b=12+12*e;raw[e]=(S.has(b+1)?6:0)+(S.has(b+10)?6:0)+ex[e]}const t=raw.reduce((a,x)=>a+x,0);sh=raw.map(x=>t>12?Math.round(x*12/t):x)}
  B.push({sh,el,ri})}
 if(B.length>1){const t=B.reduce((a,b)=>a+b.sh.reduce((x,y)=>x+y,0),0);if(t>12)for(const b of B)b.sh=b.sh.map(x=>x*12/t)}
 /* Feather Walk also gives a bonus against monsters (about 14 % at a full level): its nodes make that larger */
 let mon=0;if(pre[49]&&plan[49].length>1){const{S,ef}=pre[49],w=shares(plan[49],1);for(const[,p]of ef)if(p.k==='buff_power'||p.k==='buff_power_point'&&p.point==='ATTBONUS_MONSTER')mon+=p.pct;for(let e=0;e<12;e++)mon+=(S.has(20+12*e)?3:0)+(S.has(157+e)&&w[e]&&w[(e+1)%12]?2:0)}
 const out={},info={};let lead=0,lu=1;
 /* lead skill: most points, then V2 before base, then the higher grade; the grades of the other base skills make it stronger */
 const gr=o=>ch.gr?ch.gr[o]||3:+o===77||+o===78?4:3,ks=Object.keys(ch.K),bs=ks.filter(o=>T[o].r==='base');
 for(const o of[...ks.filter(o=>T[o].r==='v2'),...bs.slice().sort((a,b)=>gr(b)-gr(a))])if(plan[o]&&plan[o].length>lu){lu=plan[o].length;lead=+o}
 /* crown stars: keystones of the other skills */
 R.stars=Math.min(3,Object.keys(R.tr).filter(o=>+o!==lead&&R.tr[o].k>=0&&R.tier[R.tr[o].k]>0).length);
 const lpm=10*Math.min(12.5,bs.reduce((a,o)=>a+(+o===lead?0:gr(o)),0)),rk=bs.filter(o=>gr(o)>3).length>1?30:0;
 for(const o in ch.K){const main=+o,t=pre[o]||{S:new Set,ef:[]},S=t.S,act=S.size>1;HI=volley(t.ef);let dmg=0,cd=0,cr=0,df=0,pf=0,pa=0,ud=0,cdw=0,cv0=-1;const el=Z(),ri=Z();let key=0;
  const sh=act?shares(plan[o],0):Z();
  for(const[,p]of t.ef){const c=p.if?cond(p.if,up):1;if(!c)continue;
   switch(p.k){case'dmg':{const x=still(p)?p.pct:C(p.pct,-30,30);dmg+=x*c;if(still(p))ud+=x*c;break}case'critdmg':cd+=p.pct*c;break;case'crit':cr+=p.pct*c;break;case'def_ignore':df+=p.pct*c;break;case'eld':el[EN.indexOf(p.el)]+=p.pct*c;break;case'resist_ignore':ri[EN.indexOf(p.el)]+=p.pct*c;break;case'cd':cdw+=p.pct*c;break;case'convert':cv0=EN.indexOf(p.el);break;case'share':sh[EN.indexOf(p.el)]+=p.pct*c;break;case'ramp':dmg+=Math.min(15,p.pct*p.max);break;
    case'echo':case'burst':case'nova':pf+=p.pct/100*c*(HI>1&&!/hit_index/.test(p.if||'')?1/HI:1);break;case'zone':pf+=p.pct/100*Math.max(1,Math.floor((p.dur||1)/(p.tick||1)))*c;break;case'ailment':if(p.pct&&p.r)pa+=Math.min(.3,p.pct/100*R.pow[11])*c;break}}
  for(let e=0;e<12;e++){const b=12+12*e;el[e]+=(S.has(b+2)?4:0)+(S.has(b+4)?4:0)+(S.has(b+5)?4:0)+(S.has(b+11)?6:0);if(S.has(b+12))key=25;if(S.has(157+e)&&sh[e]&&sh[(e+1)%12]){dmg+=5;ud+=5}}
  const L=+o===lead;let pm=rk+(act&&L?lpm:0);
  pf=pf*(1+ud/100)+pa;dmg=Math.min(60,dmg);cd=C(cd,0,40);df=Math.min(30,df)+key+weak;
  const ria=L?3*R.stars:0;
  const fm=(1+dmg/100+(ch.base||0)+pm/1000)*(1+shock/100)*(1+curse/100);
  // conversion of resonance tier 3+ for the lead skill
  let s=0;const q=(e,r)=>{const a=BASE[e]+((ch.pts[e]||0)+10*R.pct[e])/1000;return a<=1?a:1+(a-1)*(1-RES[e]*(1-Math.min(100,r)/100))};
  let cv=0,cvs=0;const cmax=2;for(let e=0;e<12&&cv<cmax;e++)if(R.tier[e]>=3&&!sh[e]){cv++;cvs+=.06*(q(e,Math.min(35,key+ri[e])+ria+shred[e])*(1+et[e]/100)-1)}
  s+=cvs;
  for(let e=0;e<12;e++){if(sh[e])s+=sh[e]/100*(1+el[e]/100)*q(e,Math.min(35,key+ri[e])+ria+shred[e])*(1+et[e]/100);for(const b of B)if(b.sh[e])s+=b.sh[e]/100*(1+b.el[e]/100)*q(e,b.ri+ria+shred[e])*(1+et[e]/100)}
  if(cv0>=0)s+=(1+el[cv0]/100)*q(cv0,Math.min(35,key+ri[cv0])+ria+shred[cv0])*(1+et[cv0]/100)/q(0,0)-1;   // the hit itself counts as another element
  info[o]={cvs,fm,pf,cd,df,s,sh,el,dmg,et,ri};
  for(const v in ch.K[o]){const k=ch.K[o][v];let nat=1;for(let e=0;e<12;e++)if(k.g[e]){const d=(R.pct[e]-ch.pct0[e])*10;nat+=k.g[e][0]*d+k.g[e][1]*d*d}nat=Math.max(.05,cv0>=0?1:nat)*(1+.14*mon*(k.m||0));
   out[v]=k.v*(fm*(1+s)+pf)*(1+cd/100/k.c)*(1+.0058568*df)*nat/(+v===main?1+cdw/100:1)}}
 return{w:out,R,up,info,lead,total:Object.values(out).reduce((a,x)=>a+x,0),pre}}

/* everything the formula needs, read from a character export */
const GK=['physical_damage','burn_damage','earth_damage','poison_damage','water_damage','ice_damage','thunder_damage','light_damage','soul_damage','shadow_damage','curse_damage','magic_power'],PI=[685,532,681,372,680,679,491,684,683,682,417,508];
function setup(T,x){const P=Array(12).fill(0);for(const p of x.build.points||[]){const i=PI.indexOf(p.point);if(i>=0)P[i]=p.value}
 const plan={};for(const t of x.build.skill_atlas||[])plan[t.owner]=t.nodes.slice();
 const ch={K:{},pts:P,pct0:Array(12).fill(0),refs:0,plan,pv:{},gr:{},em:{}};for(const t of x.build.skill_atlas||[])ch.gr[t.owner]=Math.max(1,Math.floor((+t.points||30)/10));
 /* worn emblems: the names in the effects (ARCHER_CHAIN_EMBLEM_MASTER_OF_CHAINS) against the item names, by the first letters of each word */
 const worn=(x.build.equipment||[]).filter(e=>e.item_type==='EMBLEM').map(e=>String(e.item_name||'').toLowerCase().split(/[^a-z0-9]+/).filter(w=>w)),low=(a,n)=>a.map(w=>w.slice(0,n)).join(' ');
 for(const o in T)for(const n in T[o].f)for(const r of T[o].f[n])for(const m of r.matchAll(/emblem:([A-Z0-9_]+)/g)){const w=m[1].split('_EMBLEM_').pop().toLowerCase().split('_');if(worn.some(k=>w.length>1?low(k,3)===low(w,3):k[k.length-1]===w[0]))ch.em[m[1]]=1}
 const sh={},gw={};for(const s of x.skill_sheets||[])sh[s.skill_vnum]=s;for(const s of(x.stat_weights||{}).skills||[])gw[s.skill_vnum]=s;
 for(const o in plan){if(!T[o]||buffs(T,o))continue;const vs=[+o,...(T[o].m||[])].filter(v=>sh[v]&&sh[v].kind==='damage'&&sh[v].value_max>0);if(!vs.length||T[o].r==='extra')continue;ch.K[o]={};
  for(const v of vs){const g=gw[v]&&gw[v].value>0?gw[v]:null;ch.K[o][v]={v:1,n:sh[v].skill_name,c:((sh[v].situational||[]).find(q=>q.step==='critical')||{factor:1}).factor,m:((sh[v].scales||[]).find(q=>q.stat==='att_bonus')||{gain:0}).gain/10/sh[v].value_max,g:GK.map(k=>{const q=g&&g.gains[k];if(!q||q.length<2)return 0;const a=q[0]/10/g.value,b=q[1]/100/g.value,B=(b-a)/90;return[a-10*B,B]})}}}
 /* the Black Magic Sura keeps the value of its comparison with the program */
 const cs=(x.build.points||[]).find(p=>p.point===21);if(cs&&!T[77])ch.f=.95*Math.floor(1e4/Math.max(100,cs.value))/100;
 ch.refs=Math.max(4,Object.keys(plan).filter(o=>T[o]&&T[o].r==='base').length);
 ch.pct0=resonance(T,plan,ch.refs).pct;const w=evalPlan(T,plan,ch).w;
 for(const o in ch.K)for(const v in ch.K[o])ch.K[o][v].v=sh[v].value_max/w[v];
 return ch}

/* search: random path + leaf moves with slowly falling tolerance; T trees, L links, pts points per tree, skip = skills that do not count,
   key = {tree: keystone it must have} */
const isK=n=>n>12&&n<157&&n%12===0;
function search(T,L,plan,pts,ch,o){o=o||{};const P={};for(const k in plan)P[k]=new Set(plan[k]);const keys=Object.keys(P).filter(k=>T[k]&&(pts[k]||0)>0&&!(o.lock&&o.lock[k]));let sd=o.seed||1;const rnd=()=>{sd=(sd*1103515245+12345)%2147483648;return sd/2147483648};
 const arr=()=>{const q={};for(const k in P)q[k]=[...P[k]];return q};
 const ext=Object.keys(P).filter(k=>T[k]&&(T[k].r==='extra')),XK={};for(const k of ext)XK[k]={[k]:{v:1,c:5,g:Array(12).fill(0)}};const c2=Object.assign({},ch,{K:Object.assign({},ch.K,XK)});
 const score=q=>{const e=evalPlan(T,q,c2);let t=0,x=0;for(const k in ch.K)for(const v in ch.K[k])if(!(o.skip&&o.skip[v]))t+=e.w[v];for(const k of ext)x+=e.w[k];return t*(1+.02*x)};
 const conn=(S,x)=>{if(S.size<3)return true;const seen=new Set([0]),st=[0];while(st.length)for(const y of L[st.pop()])if(y!==x&&S.has(y)&&!seen.has(y)){seen.add(y);st.push(y)}return seen.size===S.size-1};
 const grow=(S,t,lim)=>{const pr=new Map();let fr=[t];pr.set(t,-1);while(fr.length){const nx=[];for(const a of fr)for(const b of L[a]){if(S.has(b)){let p=a,k=0;const path=[];while(p!==-1){path.push(p);p=pr.get(p);k++}if(k>lim)return null;return path}if(!pr.has(b)&&!isK(b)){pr.set(b,a);nx.push(b)}}fr=nx}return null};
 /* the wanted keystones first: each tree takes the way to its keystone and gives other nodes back; a tree with too few points stays as it is */
 const key={};for(const k of keys){const t=o.key&&+o.key[k];if(!t)continue;const fit=S=>{for(const n of S)if(isK(n)&&n!==t)S.delete(n);if(S.has(t))return S;const path=grow(S,t,30);if(!path)return null;for(const n of path)S.add(n);const P0=new Set(path);
  while(S.size-1>pts[k]){const a=[...S].filter(n=>n&&!P0.has(n)&&conn(S,n));if(!a.length)return null;S.delete(a[rnd()*a.length|0])}return S};
  const S=fit(new Set(P[k]))||fit(new Set([0]));if(S){P[k]=S;key[k]=t}}
 let cur=score(arr()),best=cur,bp=arr();const N=o.n||40000;let i=0;
 return{step(ms){const t0=Date.now();while(i<N&&Date.now()-t0<ms){for(let z=0;z<20&&i<N;z++,i++){
   const bl=o.b||1500,k=rnd()<.9?keys[(i/bl|0)%keys.length]:keys[rnd()*keys.length|0],S0=P[k],S=new Set(S0);let t;const el=rnd()*12|0;t=rnd()<.75?13+12*el+(rnd()*12|0):rnd()<.7?1+(rnd()*12|0):157+(rnd()*12|0);if(S.has(t)||key[k]&&isK(t))continue;
   if(isK(t))for(const n of S)if(isK(n))S.delete(n);
   const path=grow(S,t,8);if(!path)continue;const P0=new Set(path);for(const n of path)S.add(n);
   let bad=false;while(S.size-1>pts[k]){const a=[...S].filter(n=>n&&n!==key[k]&&!P0.has(n));let done=false;for(let w=0;w<24&&a.length;w++){const n=a[rnd()*a.length|0];if(conn(S,n)){S.delete(n);done=true;break}}if(!done){bad=true;break}}
   if(bad)continue;P[k]=S;const q=score(arr()),T_=(o.t||.005)*(1-i/N)*(1-i%bl/bl);if(q>=cur||rnd()<Math.exp((q/cur-1)/Math.max(1e-6,T_))){cur=q;if(q>best){best=q;bp=arr()}}else P[k]=S0;
   if(i%bl>=bl-20&&cur<best){for(const k in P)P[k]=new Set(bp[k]);cur=best}}}
  return{i,n:N,done:i>=N,best,plan:bp}}}}

/* four searches from different starts, then a longer one from the best of them */
function best(T,L,plan,pts,ch,o){o=o||{};const sd=o.seed||Date.now()%1e6,n=o.n||40000,A=6*n;let k=0,cur=search(T,L,plan,pts,ch,{...o,seed:sd+1,n}),top=null,did=0;
 return{step(ms){const r=cur.step(ms),d=()=>({p:Math.min(1,(did+r.i)/A),done:false,plan:top?top.plan:r.plan});if(!r.done)return d();
  did+=r.n;if(!top||r.best>top.best)top=r;k++;if(k<4)cur=search(T,L,plan,pts,ch,{...o,seed:sd+1+k*7919,n});else if(k===4)cur=search(T,L,top.plan,pts,ch,{...o,seed:sd+5,n:2*n,t:.003});else return{p:1,done:true,plan:top.plan};
  return{p:did/A,done:false,plan:top.plan}}}}
G.AtlasEng={setup,best,search,evalPlan,resonance,cond,parse,shares,EN,ST}})(typeof window!=='undefined'?window:globalThis);

/* ---------- Skill Atlas: a planner for the atlas trees of every class (Tools > Skill Atlas; loaded by atlasPage() in index.html, uses its helpers) ----------
   Nodes: 0 the core, 1-12 the ring (one per element, clockwise from the top), then 12 per element: 1 2 the way in, 3 the gate, 4 5 6 the left side,
   7 8 9 the right side, 10 the consecration, 11 the last step, 12 the keystone; 157-168 the bridges between two neighbours.
   The links were worked out from the allocations in the character exports. */
const drawAtlas=(()=>{
  const EL=[["Physical","#c9ced8"],["Burn","#f0793a"],["Earth","#c79a5c"],["Poison","#86cf4a"],["Water","#4f97ee"],["Ice","#8fd3ea"],["Thunder","#ecca3e"],["Holy","#efe0a0"],["Soul","#3fcfa6"],["Shadow","#8d8cf0"],["Curse","#b072ee"],["Magic","#ec6ccb"]];
  /* the classes: [name, base skills, buffs, V2 skills, extra skills]; the effects of their nodes are in atlas/<class>.json */
  const GR={
    warrior1:["Body Warrior",{1:"Three-Way Cut",2:"Sword Spin",5:"Dash"},{3:"Berserk",4:"Aura of the Sword"},{320:"Earth Breaker",321:"World Breaker",334:"Tidal Palm",335:"Tsunami"},{}],
    warrior2:["Mental Warrior",{16:"Spirit Slash",17:"Bash",18:"Stump",20:"Sword Strike"},{19:"Strong Body"},{305:"Heaven Sword",306:"Heaven Blade",316:"Thunder Spear",317:"Thunder Judgement"},{243:"Thorns"}],
    sura1:["Weaponry Sura",{61:"Finger Strike",62:"Dragon Swirl",66:"Dispel"},{63:"Enchanted Blade",64:"Fear",65:"Enchanted Armour"},{311:"Soul Harvest",312:"Soul Rupture",313:"Soul Scythe",324:"Void Rift",325:"Shattered Space"},{250:"Dark Curse"}],
    sura2:["Black Magic Sura",{76:"Dark Strike",77:"Flame Strike",78:"Flame Spirit",80:"Spirit Strike",81:"Dark Orb"},{79:"Dark Protection"},{322:"Shadow Host",323:"Damnation"},{253:"Supernova",254:"Mini Supernova",255:"Dark Aura",271:"Black Flame"}],
    ninja1:["Blade Ninja",{31:"Ambush",32:"Fast Attack",33:"Rolling Dagger",35:"Poisonous Cloud"},{34:"Stealth"},{307:"Shadow Cut",308:"Shadow Execution",314:"Shuriken Storm",315:"Thousand Blades"},{247:"Poison",270:"Bleeding",300:"Poison Dart"}],
    ninja2:["Archery Ninja",{46:"Repetitive Shot",47:"Arrow Shower",48:"Fire Arrow",50:"Poison Arrow"},{49:"Feather Walk"},{318:"Lightning Arrow",319:"Zeus Arrow",332:"Poison Fog",333:"Rot Gas Ignition"},{245:"Burn",248:"Rain of Arrows",249:"Poison Explosion"}],
    shaman1:["Dragon Shaman",{91:"Flying Talisman",92:"Shooting Dragon",93:"Dragon's Roar"},{94:"Blessing",95:"Reflect",96:"Dragon's Aid"},{309:"Sky Dragon",310:"Dragon's Wrath",326:"Fire Lotus",327:"Nirvana"},{246:"Burning Crater",252:"Starfall"}],
    shaman2:["Healing Shaman",{106:"Lightning Throw",107:"Summon Lightning",108:"Lightning Claw"},{109:"Cure",110:"Swiftness",111:"Attack Up"},{302:"Ball Lightning Spark",303:"Ball Lightning Chain",304:"Ball Lightning Arc",328:"Frost Bloom",329:"Ice Tomb"},{244:"Thunder Curse"}]};
  const SK={};for(const g in GR)SK[g]=["Skills","Buffs","V2 Skills","Extra Skills"].map((n,i)=>[n,Object.entries(GR[g][i+1]).map(([k,x])=>[+k,x])]).filter(x=>x[1].length);
  const gOf=v=>GR[v.g]?v.g:"sura2",all=v=>SK[gOf(v)].flatMap(x=>x[1]),NM=new Map(Object.values(SK).flat().flatMap(x=>x[1])),buff=k=>Object.values(GR).some(x=>x[2][k]);
  /* the picture of a skill: its skill book; three have a book with another name */
  const BK={254:"supernova",271:"darkflame",252:"meteorshower"},pic=k=>{const g=Object.values(GR).find(x=>x.slice(1).some(y=>y[k])),b=g[1][k]||g[2][k];return`<img class="atI" src="png/${BK[k]||NM.get(+k).toLowerCase().replace(/[^a-z0-9]/g,"")+(b?"skillbook":"")}gp.webp" alt="" width="28" height="28" onerror="this.remove()">`};
  /* the class of an export: by its job and skill group, else by the skills it has damage for */
  const clsOf=j=>{const g=["warrior","ninja","sura","shaman"][j.build.job]+j.build.skill_group,n=x=>(j.skill_sheets||[]).filter(s=>NM.has(s.skill_vnum)&&all({g:x}).some(([k])=>k===s.skill_vnum)).length;return GR[g]?g:Object.keys(GR).sort((a,b)=>n(b)-n(a))[0]};
  const PT=40,PMAX=168;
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
  /* the characters: {n: name, g: class, t: {skill: [nodes]}, p: {skill: points}, c: numbers of the export, l: trees to keep, x: skills that do not count, q: wanted keystones, b: 1 = trees of the search} */
  const fresh=n=>({n,t:{},p:{}}),own=()=>fresh(T_("Own plan")),used=v=>Object.values(v.t||{}).some(a=>a.length>1);
  let D=ld("cpAtlas",null),cur=76,tab="b",pv=null,vb=[-720,-690,1440,1380],cfgO=false;
  if(!D||!Array.isArray(D.v)||!D.v.length)D={v:[own()],i:0};
  /* saved by the first version, with a second entry for the found trees: one entry for each character now */
  if(!D.one){
    const cu=D.v[D.i],base=v=>v.n.replace(/ · (best|en iyi)$/,""),raw=v=>v.c&&Object.keys(v.c.plan).every(k=>String([...clean(v.t[k])].sort((a,b)=>a-b))===String([...linked(clean(v.c.plan[k]))].sort((a,b)=>a-b)));
    const best=new Set(D.v.filter(v=>base(v)!==v.n).map(base));
    D.v=D.v.filter(v=>v===cu&&used(v)||used(v)&&!(best.has(v.n)&&raw(v)));
    for(const v of D.v)if(base(v)!==v.n){v.n=base(v);v.b=1}
    if(!D.v.length)D.v=[own()];D.i=Math.max(0,D.v.indexOf(cu));D.one=1;
  }
  const V0=()=>D.v[D.i]||D.v[D.i=0],save=()=>{if(!sv("cpAtlas",D))say("Could not save: this browser's storage is full.",1)};
  const say=(t,err)=>{$("atMsg").textContent=t;$("atMsg").className=err?"err":"muted"};
  const tree=k=>clean(V0().t[k]),pts=k=>V0().p[k]??PT;
  /* node effects and texts of the class shown (atlas/<class>.json) and the formula (above); v.c = the numbers of the loaded character */
  const AS={},LD={};let A=null,run=null;
  const use=()=>A=AS[gOf(V0())]||null;
  const ST=["bleeding","burning","stagger","poison","wet","chill","shock","judged","mark","blind","curse","arcane seal"],LV=["I","II","III","IV"];
  const big=v=>v>=1e9?(v/1e9).toFixed(2)+" B":v>=1e6?(v/1e6).toFixed(1)+" M":v>=1e3?(v/1e3).toFixed(1)+" K":String(Math.round(v));
  const pc=x=>(x>=0?"+":"−")+Math.abs(x*100).toFixed(Math.abs(x)<.0995?2:1)+" %";
  const planOf=v=>{const q={};for(const [k] of all(v))q[k]=[...clean(v.t[k])];return q};
  const sum=(v,w)=>{let t=0;for(const k in v.c.K)for(const x in v.c.K[k])if(!(v.x&&v.x[x]))t+=w[x];return t};
  const calc=(v,q)=>AS[gOf(v)]&&v.c?AtlasEng.evalPlan(AS[gOf(v)].T,q||planOf(v),v.c):null;
  const text=(k,n)=>{
    const d=kind(n),b=buff(k),x=A&&A.X[k]&&A.X[k][n],e=d.e===undefined?"":EL[d.e][0],s=d.e===undefined?"":ST[d.e];
    if(n===0)return["The skill itself","Always taken.",""];
    if(x)return x;
    if(d.t==="Bridge")return[`Fusion ${e} × ${EL[d.e2][0]}`,`+${b?2:5} % ${b?"buff power":"skill damage"} while the ${e} and ${EL[d.e2][0]} shares are both active`,""];
    return{1:[e+" share",b?`While the buff runs, 6 % of every hit additionally as ${e}`:`15 % of the skill damage additionally as ${e}`,""],2:["More "+e,`+4 % on the ${e} share`,""],4:["More "+e,`+4 % on the ${e} share`,""],5:["More "+e,`+4 % on the ${e} share`,""],11:["Depth",`+6 % on the ${e} share`,""],
      7:b?["Endurance","+4 % buff duration",""]:[s+": chance",`+15 % chance of ${s}`,""],8:b?["Potency","+3 % buff power",""]:[s+": duration",`+15 % duration of ${s}`,""],10:[e+" consecration",`The ${e} share counts twice. 3 element points instead of 1.`,""]}[d.o]||["","",""];
  };
  const put=s=>{delete V0().b;V0().t[cur]=[...s].sort((a,b)=>a-b);save()};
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
    const v=V0(),R=AtlasEng.resonance(A.T,planOf(v),v.c?v.c.refs:Math.max(4,Object.keys(GR[gOf(v)][1]).length)),e=calc(v);
    return`<p class="sub" style="margin-top:12px">Element points of all trees together (buffs do not count); levels at ${R.th.join(", ")}.</p><p class="sub">${R.tier.filter(t=>t).length} elements have a level: +${R.poly} % to every element. ${R.stars} of 3 crown stars from keystones.${e&&e.lead?` <span>Lead skill (most points): ${esc(NM.get(e.lead))}.</span>`:""}</p><div class="atr">`+
      R.sum.map((n,e)=>[n,e]).sort((a,b)=>b[0]-a[0]).map(([n,e])=>{const t=R.tier[e],nx=R.th[t];return`<div style="--e:${EL[e][1]};--p:${Math.min(100,n/R.th[3]*100)}%"><b>${EL[e][0]}</b><span>${n}</span><i></i><small class="muted">${t?"Level "+LV[t-1]:"No level"}${nx?` · ${nx-n} to ${LV[t]}`:""} · ${EL[e][0]} damage +${+R.pct[e].toFixed(1)} %</small></div>`}).join("")+`</div>`;
  }
  const rough=v=>["sura2","ninja2"].includes(gOf(v))?"":'<p class="sub">The formula was compared with a damage program for the Black Magic Sura and the Archery Ninja only. For this class the numbers are an estimate by the same rules.</p>';
  /* the damage of every skill: as exported, with these trees */
  function dmgHtml(){
    const v=V0(),e=calc(v);if(!e)return'<p class="sub" style="margin-top:12px">Load a character export to see the damage of its skills.</p>';
    const b=calc(v,v.c.plan),ex=Object.values(GR[gOf(v)][4]),rows=[];for(const k in v.c.K)for(const x in v.c.K[k])rows.push([x,v.c.K[k][x].n||NM.get(+k),b.w[x],e.w[x],k]);rows.sort((p,q)=>q[3]-p[3]);
    return`<p class="sub" style="margin-top:12px">Damage of one hit on a boss, one target. It is not damage per second: how often you cast a skill is only counted where a node changes its cooldown. Untick a skill and it no longer counts for the total and for the search.</p><div style="overflow-x:auto"><table class="atd"><tr><th></th><th>Skill</th><th>As exported</th><th>These trees</th><th>Change</th></tr>`+
      rows.map(([x,n,p,q,k])=>`<tr${v.x&&v.x[x]?' class="off"':""}><td><input type="checkbox" data-x="${x}" aria-label="Count ${esc(n)}"${v.x&&v.x[x]?"":" checked"}></td><td>${pic(k)}<span>${esc(n)}</span></td><td>${big(p)}</td><td>${big(q)}</td><td class="${q>=p?"up":"dn"}">${pc(q/p-1)}</td></tr>`).join("")+`</table></div>${ex.length?`<p class="sub">Not in this table: the own damage of ${ex.map(esc).join(", ")}. These trees count here through states and resonance, and the search gives their own damage nodes only a small weight.</p>`:""}${rough(v)}`;
  }
  const mineT=(v,k)=>[...linked(clean(v.c.plan[k]))].sort((a,b)=>a-b);   // a tree as it is in the export
  function bar(){
    const v=V0(),e=calc(v),el=$("atBar"),has=!run&&cfgLines(v).length,cfg=has?`<button data-b="cfg" aria-expanded="${cfgO}">Game preset (.cfg)</button>`:"";
    $("atCfg").hidden=!has||!cfgO;
    $("atWhoB").innerHTML=D.v.length>1?`<select id="atWho" class="atn" aria-label="Character"${run?" disabled":""}>${D.v.map((x,i)=>`<option value="${i}"${i===D.i?" selected":""}>${esc(x.n)} · ${esc(T_(GR[gOf(x)][0]))}</option>`).join("")}</select><button data-b="del" title="Remove this character" aria-label="Remove this character"${run?" disabled":""}>×</button>`:"";
    if(!v.c||!e){el.innerHTML=`<span class="muted">${v.c?"Loading the node effects…":"Load a character export to see damage values and to search for its best trees."}</span><div class="ata">${v.c?"":`<select id="atCls" aria-label="Class">${Object.keys(GR).map(g=>`<option value="${g}"${g===gOf(v)?" selected":""}>${GR[g][0]}</option>`).join("")}</select>`}${cfg}</div>`;return}
    const now=sum(v,e.w),was=sum(v,calc(v,v.c.plan).w),c=now/was-1,same=Object.keys(v.c.plan).every(k=>String([...clean(v.t[k])].sort((a,b)=>a-b))===String(mineT(v,k)));
    el.innerHTML=`<div><b>${big(now)}</b><small>all skills, one hit each</small></div><div><b>${GR[gOf(v)][0]}</b><small>class</small></div><div><b class="${c>=0?"up":"dn"}">${pc(c)}</b><small>against the export (${big(was)})</small></div>`+
      (tab==="s"&&!run?`<label class="muted"><input type="checkbox" id="atKeep"${v.l&&v.l[cur]?" checked":""}> <span>Do not change ${esc(NM.get(cur))}</span></label>`:"")+`<div class="ata">`+
      (run?`<span class="muted"><span>Searching…</span> <span id="atPr">0 %</span>${queue.length?`<span> · ${queue.length} more to go</span>`:""}</span><button data-b="stop">Stop and keep it</button>`:`<button class="go" data-b="best">${v.b?"Search again":"Find the best trees"}</button>${same?"":`<button data-b="mine">Back to my trees</button>`}`)+`${cfg}</div>`;
  }
  /* Best DPS: the found trees of the character, one card per skill; "Keep mine" puts the tree of the export back and the search leaves it alone;
     a keystone picked there (v.q) is fixed: the search starts again and fits the trees to it */
  const keyNo=(k,n)=>way(new Set([0]),n).length>pts(k);   // too few points to reach it
  const ownOf=(v,q,k)=>AtlasEng.evalPlan(A.T,q,{...v.c,K:{[k]:{[k]:{v:1,c:5,g:Array(12).fill(0)}}}}).w[k];   // an extra skill's own damage, as a factor
  function bestHtml(){
    const v=V0(),e=calc(v);
    if(!v.c)return'<div class="ate"><b>Load a character export</b><p class="muted">The search for the trees with the most damage starts by itself. It takes about half a minute for each character.</p><p class="muted">Every class works. The export is a file like character_2027….json in the "exports" folder of the game.</p></div>';
    if(!e)return'<p class="sub" style="margin-top:12px">Loading…</p>';
    const q=planOf(v),b=calc(v,v.c.plan),keep=v.l||{},want=v.q||{};
    return`<div class="atc">`+all(v).filter(([k])=>v.c.plan[k]).map(([k,n])=>{
      const a=new Set(v.c.plan[k]),t=new Set(q[k]),add=[...t].filter(x=>!a.has(x)).length,key=[...t].find(isK),K=v.c.K[k];
      let g="",c=0;
      if(K){let x=0,y=0;for(const i in K){x+=b.w[i];y+=e.w[i]}c=y/x-1;g=`${pc(c)}<small>${big(x)} → ${big(y)}</small>`}
      else if(!buff(k)){c=ownOf(v,q,k)/ownOf(v,v.c.plan,k)-1;g=`${pc(c)}<small>own damage, not in the total</small>`}
      else g="<small>buff for all skills</small>";
      return`<div class="atk"${key?` style="--e:${EL[kind(key).e][1]}"`:""}><h3>${pic(k)}<span>${esc(n)}</span></h3><div class="${g[0]==="<"?"":c>=0?"up":"dn"}">${g}</div><p>${key?`<i></i>${esc(text(k,key)[0])} (${EL[kind(key).e][0]})`:"No keystone"}<br><span class="muted">${t.size-1} points · ${add?add+" new node"+(add===1?"":"s"):"same as now"}</span>${key?`<small class="atn">${esc(text(k,key)[1])}${text(k,key)[2]?` · <em>${esc(text(k,key)[2])}</em>`:""}</small>`:""}</p><select data-ks="${k}" aria-label="Keystone of ${esc(n)}"><option value="">Keystone: the best one</option>${EL.map(([m],i)=>{const x=id(i,12);return`<option value="${x}"${want[k]===x?" selected":""}${keyNo(k,x)?" disabled":""}>${esc(text(k,x)[0])} (${m})</option>`}).join("")}</select><button data-open="${k}">Show tree</button><label><input type="checkbox" data-keep="${k}"${keep[k]?" checked":""}${run?" disabled":""}> Keep mine</label></div>`}).join("")+
      `</div><p class="sub">The total is one hit of every skill on one boss; it does not know how often you cast. Skills that are unticked under Damage do not count. Tick "Keep mine" for a tree you do not want changed, then search again. Pick a keystone and the trees are fitted to it. The next exports you load keep the same choices.</p>${rough(v)}`;
  }
  /* the preset file of the game, configs/skill_atlas_presets.cfg: "skill TAB preset name TAB taken nodes" on each line, the core not listed.
     A file of the player is read and written byte by byte, so names in any encoding stay as they are. */
  const cfgName=v=>v.b?"BEST":"PLAN";
  const cfgLines=v=>all(v).map(([k])=>[k,[...linked(clean(v.t[k]))].filter(n=>n).sort((a,b)=>a-b)]).filter(x=>x[1].length).map(([k,a])=>`${k}\t${cfgName(v)}\t${a.join(",")}`);
  function cfgSave(old){
    const v=V0(),mine=cfgLines(v),has=new Set(mine.map(l=>l.slice(0,l.lastIndexOf("\t")))),l=[...old.filter(x=>!has.has(x.slice(0,x.lastIndexOf("\t")))),...mine];
    const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([Uint8Array.from(l.join("\r\n")+"\r\n",c=>c.charCodeAt(0))],{type:"application/octet-stream"}));a.download="skill_atlas_presets.cfg";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1e3);
    say(old.length?`Your presets and ${mine.length} ${cfgName(v)} trees are in the new file.`:`${mine.length} trees saved as preset ${cfgName(v)}.`);
  }
  $("atCfgD").onclick=()=>cfgSave([]);
  $("atCfgF").onchange=async()=>{
    const fl=$("atCfgF").files[0];$("atCfgF").value="";if(!fl)return;
    if(fl.size>1e6){say("This is not a skill_atlas_presets.cfg of the game.",1);return}
    const l=Array.from(new Uint8Array(await fl.arrayBuffer()),c=>String.fromCharCode(c)).join("").split(/\r?\n/).filter(x=>x.trim());
    if(!l.length||!l.every(x=>/^\d+\t[^\t]*\t[\d,]*$/.test(x))){say("This is not a skill_atlas_presets.cfg of the game.",1);return}
    cfgSave(l);
  };
  /* the search works in short steps on the page; its result replaces the trees of the character (those of the export stay in v.c.plan) */
  let queue=[];   // loaded characters still to be searched
  const next=()=>{const v=queue.shift();if(!v)return;const i=D.v.indexOf(v);if(i<0)return next();D.i=i;find()};
  function find(){
    const v=V0(),p={};use();for(const [k] of all(v))p[k]=pts(k);
    const was=sum(v,calc(v).w),s=AtlasEng.best(A.T,adj,planOf(v),p,v.c,{lock:v.l||{},skip:v.x||{},key:v.q||{}});
    const fix=Object.entries(v.q||{}).some(([k,n])=>n&&v.t[k]&&!v.t[k].includes(n)&&!keyNo(+k,n));   // a wanted keystone is not there yet: the new trees count even with less damage
    const me=run={stop:false};say("");draw();
    const end=q=>{run=null;const n={...v,t:{...v.t}};for(const k in q)n.t[k]=q[k].slice().sort((a,b)=>a-b);
      const now=sum(n,calc(n).w);if(!fix&&now<=was*1.0001){say("No better trees found this time.");draw();next();return}
      v.t=n.t;v.b=1;save();pv=null;draw();say(fix?`Trees fitted to your keystones: ${pc(now/was-1)}. Search again to go on from here.`:`${pc(now/was-1)} found. Search again to go on from here.`);next()};
    (function go(){if(me.drop)return;const r=s.step(35);if(r.done||me.stop)return end(r.plan);const t=$("atPr");if(t)t.textContent=Math.floor(r.p*100)+" %";setTimeout(go,0)})();
  }
  function draw(){
    if(!$("atSvg").childElementCount){build();view()}
    $("atTab").querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.t===tab)));
    $("atSk").hidden=$("atHow").hidden=tab!=="s";$("atRes").hidden=tab==="s";
    const g=gOf(V0());use();if(!all(V0()).some(x=>x[0]===cur))cur=all(V0())[0][0];if(!A&&!LD[g])load(g).then(ok=>ok&&draw());
    bar();
    $("atList").innerHTML=SK[g].map(([g,l])=>`<h2>${g}</h2>`+l.map(([k,n])=>{const u=tree(k).size-1,p=pts(k);return`<button data-k="${k}" aria-pressed="${k===cur}">${pic(k)}<span>${esc(n)}</span><small>${u}/${p}</small><i style="--p:${p?Math.min(100,u/p*100):0}%"></i></button>`}).join("")).join("");
    if(tab!=="s")$("atRes").innerHTML=tab==="b"?bestHtml():tab==="r"?resoHtml():dmgHtml();
    paint();
  }
  /* the effects of a class, loaded once; false when that did not work */
  const load=g=>LD[g]??=fetch((HIST?"/":"")+"atlas/"+g+".json").then(r=>{if(!r.ok)throw 0;return r.json()}).then(d=>{AS[g]=d;return true}).catch(()=>{delete LD[g];say("Could not load the node effects. Open the page again.",1);return false});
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
  document.querySelector("#v-atlas .atz").onclick=e=>{const z=e.target.dataset.z;if(z==="in")zoom(1/1.3);else if(z==="out")zoom(1.3);else if(z==="fit"){vb=[-720,-690,1440,1380];view()}else if(z==="clr"&&!run){put(new Set([0]));draw()}};
  $("atList").onclick=e=>{const b=e.target.closest("[data-k]");if(b){cur=+b.dataset.k;tipOff();say("");draw()}};
  $("atTab").onclick=e=>{const b=e.target.closest("[data-t]");if(b){tab=b.dataset.t;draw()}};
  $("atBar").onclick=$("atWhoB").onclick=e=>{const b=e.target.dataset.b;if(b==="best"&&!run)find();else if(b==="stop"&&run){queue=[];run.stop=true}
    else if(b==="cfg"){cfgO=!cfgO;bar()}
    else if(b==="mine"&&!run){const v=V0();for(const k in v.c.plan)v.t[k]=mineT(v,k);delete v.b;delete v.q;save();pv=null;say("These are the trees of your export.");draw()}
    else if(b==="del"&&!run){D.v.splice(D.i,1);D.i=Math.max(0,D.i-1);save();pv=null;say("");draw()}};
  $("atBar").onchange=$("atWhoB").onchange=e=>{if(e.target.id==="atCls"&&!run){V0().g=e.target.value;save();pv=null;say("");draw();return}
    if(e.target.id==="atWho"&&!run){D.i=+e.target.value;save();pv=null;say("");draw();return}
    if(e.target.id==="atKeep"&&!run){(V0().l??={})[cur]=e.target.checked;save()}};
  /* back to the empty page: every character, tree and choice is gone */
  $("atReset").onclick=()=>{
    if((D.v.length>1||D.v[0].c||used(D.v[0]))&&!confirm(T_("Reset the Skill Atlas? All loaded characters, trees and choices are removed.")))return;
    if(run)run.drop=true;run=null;queue=[];try{localStorage.removeItem("cpAtlas")}catch(e){}
    D={v:[own()],i:0,one:1};cur=76;tab="b";pv=null;cfgO=false;vb=[-720,-690,1440,1380];view();tipOff();say("The Skill Atlas was reset.");draw();
  };
  $("atRes").onclick=e=>{const k=e.target.dataset.open;if(k){cur=+k;tab="s";draw()}};
  $("atRes").onchange=e=>{
    const k=e.target.dataset.keep;
    if(k&&!run){const v=V0(),on=e.target.checked;(v.l??={})[k]=on;if(on){if(v.q)delete v.q[k];v.t[k]=mineT(v,k);say(`Your ${NM.get(+k)} tree is back. Search again to fit the others to it.`)}save();draw();return}
    const ks=e.target.dataset.ks;
    if(ks){const v=V0(),n=+e.target.value;if(n)(v.q??={})[ks]=n;else if(v.q)delete v.q[ks];if(n&&v.l)delete v.l[ks];save();if(run)run.drop=true;find();const f=$("atRes").querySelector(`[data-ks="${ks}"]`);if(f)f.focus({preventScroll:true});return}
    const x=e.target.dataset.x;if(x&&!run){(V0().x??={})[x]=!e.target.checked;save();draw()}};
  /* character exports of the game: the atlas of each becomes a character here, with the few numbers the formula needs; nothing is sent */
  $("atFile").onchange=async()=>{
    const fs=[...$("atFile").files];$("atFile").value="";if(!fs.length||run)return;
    let ok=0,bad=[];const got=[],old=[V0(),...D.v.slice().reverse()].find(v=>v.c);
    for(const fl of fs){
      let a,j;try{j=JSON.parse(await fl.text());a=j.build.skill_atlas}catch(e){}
      if(!Array.isArray(a)||!a.length){bad.push(fl.name+": "+T_("no skill atlas in it"));continue}
      const m=/(\d{4})(\d\d)(\d\d)_(\d\d)(\d\d)/.exec(fl.name),v=fresh(T_("Character")+" "+(m?`${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}`:String(j.exported_at||"").slice(0,10)));let n=0;
      const g=v.g=clsOf(j),ks=new Set(all(v).map(x=>x[0]));
      for(const t of a){
        if(!ks.has(t.owner))continue;
        const w=linked(clean(t.nodes));n++;
        v.t[t.owner]=[...w].sort((x,y)=>x-y);v.p[t.owner]=Math.max(w.size-1,Math.min(PMAX,Math.round(+t.points)||PT));
      }
      if(!n){bad.push(fl.name+": "+T_("no skill atlas in it"));continue}
      if(await load(g))try{j.build.skill_atlas=a.filter(t=>ks.has(t.owner));const c=AtlasEng.setup(AS[g].T,j);if(Object.keys(c.K).length){v.c=c;if(old){v.l={...old.l};v.x={...old.x};v.q={...old.q}}got.push(v)}}catch(e){}
      const i=D.v.findIndex(x=>x.n===v.n||!x.c&&!used(x));   // the same export again, or the empty first plan: replaced
      if(i<0)D.v.push(v);else D.v[i]=v;D.i=D.v.indexOf(v);ok++;
    }
    if(ok)save();pv=null;draw();say((ok?T_(`${ok} character${ok===1?"":"s"} loaded.`):"")+(bad.length?" "+bad.join(" · "):""),!ok);
    if(got.length){tab="b";queue=got;next()}
  };
  return draw;
})();
