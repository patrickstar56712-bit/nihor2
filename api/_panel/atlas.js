/* Skill Atlas: the damage of every skill for a set of trees (one boss, per hit), read from the node effects and the resonance.
   Checked against the Path of Jinteia program: 380 random plans, at most 0.2 % off. Sent with panel.js by /api/admin. */
(function(G){
const EN=['phys','burn','earth','poison','water','ice','thunder','holy','soul','shadow','curse','magic'],ST=['bleed','burn','stagger','poison','wet','chill','shock','judged','mark','blind','curse','arcane'];
const BASE=[.94,.94,.94,.94,.9,.9,.9,.94,.94,.94,.9,.9],RES=[.48,.48,.48,.5175,.48,.48,.48,.48,.46,.46,.4822,.4843];
const MEM={76:[192],77:[214],78:[194],80:[196],81:[190]},IVL={77:2.052,76:1.197,80:2.052,81:4.104,78:1,79:.5};
const COND={boss:1,nonboss:0,not_aggro:0,charged:.25,main_target:1,stealth:0};
const C=(a,b,c)=>Math.max(b,Math.min(c,a));
function cond(s,up){return s.split('+').reduce((p,x)=>{let n=x[0]==='!';if(n)x=x.slice(1);const a=x.split(':');let v;
 switch(a[0]){case'state':v=up[a[1]]||0;break;case'hp_below':v=a[1]/100;break;case'hp_above':v=1-a[1]/100;break;case'nth':case'nth_cast':v=1/a[1];break;case'dist_lt':v=+a[1]>3?1:0;break;case'dist_gt':case'hits_ge':v=0;break;default:v=COND[a[0]]||0}
 return p*(n?1-v:v)},1)}
const PC={};function parse(r){if(PC[r])return PC[r];const i=r.indexOf(':'),o={k:i<0?r:r.slice(0,i)};if(i>0)for(const q of r.slice(i+1).split(',')){const j=q.indexOf('=');o[q.slice(0,j)]=isNaN(q.slice(j+1))?q.slice(j+1):+q.slice(j+1)}return PC[r]=o}
function shares(nodes,buff){const S=new Set(nodes),w=[],u=buff?6:15,cap=12;let t=0;for(let e=0;e<12;e++){const b=12+12*e;w[e]=(S.has(b+1)?1:0)+(S.has(b+10)?1:0);t+=w[e]*u}return w.map(x=>t>cap?Math.round(x*u*cap/t):x*u)}
const roleOf=(T,o)=>T[o]&&T[o].r;
function resonance(T,plan,refs){const sum=Array(12).fill(0);let stars=0;const tr={};let ref=refs||0;
 for(const o in plan){if(+o===79)continue;const c=Array(12).fill(0);let k=-1;for(const n of plan[o]){if(n>156){if(n<167){c[n-157]++;c[n-156]++}}else if(n>12){const e=(n-13)/12|0,f=(n-13)%12;c[e]+=f===9?3:1;if(f===11){c[e]+=5;k=e}}}
  for(let e=0;e<12;e++){sum[e]+=c[e]}tr[o]={c,k}}
 const f=(ref||5)/4,th=[20,40,60,85].map(x=>Math.floor(x*f)),tier=sum.map(x=>th.filter(t=>x>=t).length),pc=tier.filter(t=>t>0).length,poly=pc>=5?6:pc>=4?5:pc>=3?3:0;
 for(const o in tr)if(tr[o].k>=0&&tier[tr[o].k]>0)stars++;stars=Math.min(3,stars);
 const all=pc>=4?10:0;
 return{sum,th,tier,poly,stars,tr,pct:sum.map((x,e)=>Math.min(12,poly+(tier[e]?4:0)+Math.max(0,Math.min(x,Math.floor(120*f))-th[3])*.1)),pow:tier.map(t=>t>=2?1.15:1),dur:tier.map(t=>1+(t>=2?.15:0)+all/100)}}
function evalPlan(T,plan,ch){
 const R=resonance(T,plan,ch.refs),up={},src={},dbl={},Z=()=>Array(12).fill(0),pre={};
 // states
 for(const o in plan){const S=new Set(plan[o]),t=T[o];if(!t)continue;const ef=[];for(const n of plan[o])for(const r of t.f[n]||[])ef.push([n,parse(r)]);pre[o]={S,ef};
  for(const[n,p]of ef)if(p.k==='ailment'||p.k==='imbue'||(p.k==='zone'&&p.state)){const i=ST.indexOf(p.state),b=12+12*i,ch_=(p.chance||100)*(i>=0&&S.has(b+7)?1.15:1);
   let d=p.dur;let du=(i>=0?R.dur[i]-1:R.pow&&0)+(i>=0&&S.has(b+8)?.15:0);for(const[,q]of ef)if(q.k==='ail_dur'&&q.state===p.state)du+=q.pct/100;if(p.state==='poison')d=Math.max(d,16);d*=1+du;
   const iv=p.k==='imbue'?p.icd:(IVL[o]||1),x=Math.min(1,ch_/100),m=d/iv,fl=Math.floor(m),fr=m-fl;let u=x>=1?Math.min(1,m):1-Math.pow(1-x,fl)*(1-fr*x);if(p.if)u*=cond(p.if,{});
   (src[p.state]=src[p.state]||[]).push({p,u,pw:(i>=0?R.pow[i]:1)*(p.boss_pct?p.boss_pct/100:1)*(1+ef.reduce((a,[,q])=>a+(q.k==='ail_power'&&q.state===p.state?q.pct/100:0),0))})}}
 for(const s in src)up[s]=s==='chill'||s==='stagger'||s==='slow'||s==='stun'?0:1-src[s].reduce((a,x)=>a*(1-x.u),1);
 const mx=(s,k)=>src[s]?up[s]*src[s].reduce((a,x)=>Math.max(a,(x.p[k]||0)*x.pw),0):0;
 const shock=C(mx('shock','taken'),0,15),curse=C(mx('curse','taken_skill'),0,15),weak=mx('weaken','def'),et=Z();
 for(const s of['wet','arcane'])for(let e=0;e<12;e++){let m=0;for(const x of src[s]||[]){const els=x.p.els?x.p.els.split('+'):s==='arcane'?['magic']:[];if(els.includes(EN[e]))m=Math.max(m,(x.p.taken||0)*x.pw)}et[e]+=Math.min(15,m*(up[s]||0))}
 const shred=Z();for(const x of src.shred||[]){const e=EN.indexOf(x.p.el);if(e>=0)shred[e]=Math.max(shred[e],x.p.resist*x.pw*up.shred)}
 // buff tree
 let B=null;if(plan[79]&&plan[79].length>1){const sh=shares(plan[79],1),{S,ef}=pre[79],el=Z();for(let e=0;e<12;e++){const b=12+12*e;el[e]=(S.has(b+2)?4:0)+(S.has(b+4)?4:0)+(S.has(b+5)?4:0)+(S.has(b+11)?6:0)}let ri=0;for(const[,p]of ef)if(p.k==='buff_eld')el[EN.indexOf(p.el)]+=p.pct;for(const n of plan[79])if(n>12&&n<157&&!(n%12))ri=25;B={sh,el,ri};
  // extra buff shares
  const ex=Z();for(const[,p]of ef)if(p.k==='buff_share')ex[EN.indexOf(p.el)]+=p.pct;if(ex.some(x=>x)){const raw=Z();for(let e=0;e<12;e++){const b=12+12*e;raw[e]=(S.has(b+1)?6:0)+(S.has(b+10)?6:0)+ex[e]}const t=raw.reduce((a,x)=>a+x,0);B.sh=raw.map(x=>t>12?Math.round(x*12/t):x)}}
 const out={},info={};let lead=0,lu=1;for(const o of[322,323,77,78,76,80,81].filter(o=>ch.K[o]))if(plan[o]&&plan[o].length>lu){lu=plan[o].length;lead=+o}
 for(const o in ch.K){const main=+o,t=pre[o]||{S:new Set,ef:[]},S=t.S,act=S.size>1;let dmg=0,cd=0,cr=0,df=0,pf=0,pa=0,ud=0,cdw=0;const el=Z(),ri=Z();let key=0;
  const sh=act?shares(plan[o],0):Z();
  for(const[,p]of t.ef){const c=p.if?cond(p.if,up):1;if(!c)continue;
   switch(p.k){case'dmg':dmg+=p.pct*c;if(!p.if)ud+=p.pct;break;case'critdmg':cd+=p.pct*c;break;case'crit':cr+=p.pct*c;break;case'def_ignore':df+=p.pct*c;break;case'eld':el[EN.indexOf(p.el)]+=p.pct*c;break;case'resist_ignore':ri[EN.indexOf(p.el)]+=p.pct*c;break;case'cd':cdw+=p.pct;break;case'ramp':dmg+=Math.min(15,p.pct*p.max);break;
    case'echo':case'burst':case'nova':pf+=p.pct/100*c;break;case'zone':pf+=p.pct/100*Math.max(1,Math.floor((p.dur||1)/(p.tick||1)))*c;break;case'ailment':if(p.pct&&p.r)pa+=Math.min(.3,p.pct/100*R.pow[11])*c;break}}
  for(let e=0;e<12;e++){const b=12+12*e;el[e]+=(S.has(b+2)?4:0)+(S.has(b+4)?4:0)+(S.has(b+5)?4:0)+(S.has(b+11)?6:0);if(S.has(b+12))key=25;if(S.has(157+e)&&sh[e]&&sh[(e+1)%12]){dmg+=5;ud+=5}}
  const L=+o===lead,rk=30;let pm=rk+(act&&L?ch.lpm||125:0);
  pf=pf*(1+ud/100)+pa;dmg=Math.min(60,dmg);cd=C(cd,0,40);df=Math.min(30,df)+key+weak;
  const ria=L?3*R.stars:0;
  const fm=(1+dmg/100+(ch.base||0)+pm/1000)*(1+shock/100)*(1+curse/100);
  // conversion of resonance tier 3+ for the lead skill
  let s=0;const q=(e,r)=>{const a=BASE[e]+((ch.pts[e]||0)+10*R.pct[e])/1000;return a<=1?a:1+(a-1)*(1-RES[e]*(1-Math.min(100,r)/100))};
  let cv=0,cvs=0;const cmax=2;for(let e=0;e<12&&cv<cmax;e++)if(R.tier[e]>=3&&!sh[e]){cv++;cvs+=.06*(q(e,Math.min(35,key+ri[e])+ria+shred[e])*(1+et[e]/100)-1)}
  s+=cvs;
  for(let e=0;e<12;e++){if(sh[e])s+=sh[e]/100*(1+el[e]/100)*q(e,Math.min(35,key+ri[e])+ria+shred[e])*(1+et[e]/100);if(B&&B.sh[e])s+=B.sh[e]/100*(1+B.el[e]/100)*q(e,B.ri+ria+shred[e])*(1+et[e]/100)}
  info[o]={cvs,fm,pf,cd,df,s,sh,el,dmg,et,ri};
  for(const v in ch.K[o]){const k=ch.K[o][v];let nat=1;for(let e=0;e<12;e++)if(k.g[e]){const d=(R.pct[e]-ch.pct0[e])*10;nat+=k.g[e][0]*d+k.g[e][1]*d*d}nat=Math.max(.05,nat);
   out[v]=k.v*(fm*(1+s)+pf)*(1+cd/100/k.c)*(1+.0058568*df)*nat/(+v===main?1+cdw/100:1)}}
 return{w:out,R,up,info,buf:B,lead,total:Object.values(out).reduce((a,x)=>a+x,0),pre}}

/* everything the formula needs, read from a character export */
const GK=['physical_damage','burn_damage','earth_damage','poison_damage','water_damage','ice_damage','thunder_damage','light_damage','soul_damage','shadow_damage','curse_damage','magic_power'],PI=[685,532,681,372,680,679,491,684,683,682,417,508];
function setup(T,x){const P=Array(12).fill(0);for(const p of x.build.points||[]){const i=PI.indexOf(p.point);if(i>=0)P[i]=p.value}
 const plan={};for(const t of x.build.skill_atlas||[])plan[t.owner]=t.nodes.slice();
 const ch={K:{},pts:P,pct0:Array(12).fill(0),refs:0,plan,pv:{}};
 const sh={},gw={};for(const s of x.skill_sheets||[])sh[s.skill_vnum]=s;for(const s of(x.stat_weights||{}).skills||[])gw[s.skill_vnum]=s;
 for(const o in plan){if(+o===79)continue;const vs=[+o,...(MEM[o]||[])].filter(v=>sh[v]&&sh[v].kind==='damage'&&sh[v].value_max>0);if(!vs.length||T[o].r==='extra')continue;ch.K[o]={};
  for(const v of vs){const g=gw[v]&&gw[v].value>0?gw[v]:null;ch.K[o][v]={v:1,n:sh[v].skill_name,c:((sh[v].situational||[]).find(q=>q.step==='critical')||{factor:1}).factor,g:GK.map(k=>{const q=g&&g.gains[k];if(!q||q.length<2)return 0;const a=q[0]/10/g.value,b=q[1]/100/g.value,B=(b-a)/90;return[a-10*B,B]})}}}
 ch.refs=Math.max(4,Object.keys(plan).filter(o=>T[o]&&T[o].r==='base').length);
 ch.pct0=resonance(T,plan,ch.refs).pct;const w=evalPlan(T,plan,ch).w;
 for(const o in ch.K)for(const v in ch.K[o])ch.K[o][v].v=sh[v].value_max/w[v];
 return ch}

/* search: random path + leaf moves with slowly falling tolerance; T trees, L links, pts points per tree, skip = skills that do not count */
const isK=n=>n>12&&n<157&&n%12===0;
function search(T,L,plan,pts,ch,o){o=o||{};const P={};for(const k in plan)P[k]=new Set(plan[k]);const keys=Object.keys(P).filter(k=>T[k]&&(pts[k]||0)>0&&!(o.lock&&o.lock[k]));let sd=o.seed||1;const rnd=()=>{sd=(sd*1103515245+12345)%2147483648;return sd/2147483648};
 const arr=()=>{const q={};for(const k in P)q[k]=[...P[k]];return q};
 const ext=Object.keys(P).filter(k=>T[k]&&(T[k].r==='extra')),XK={};for(const k of ext)XK[k]={[k]:{v:1,c:5,g:Array(12).fill(0)}};const c2=Object.assign({},ch,{K:Object.assign({},ch.K,XK)});
 const score=q=>{const e=evalPlan(T,q,c2);let t=0,x=0;for(const k in ch.K)for(const v in ch.K[k])if(!(o.skip&&o.skip[v]))t+=e.w[v];for(const k of ext)x+=e.w[k];return t*(1+.02*x)};
 const conn=(S,x)=>{if(S.size<3)return true;const seen=new Set([0]),st=[0];while(st.length)for(const y of L[st.pop()])if(y!==x&&S.has(y)&&!seen.has(y)){seen.add(y);st.push(y)}return seen.size===S.size-1};
 const grow=(S,t,lim)=>{const pr=new Map();let fr=[t];pr.set(t,-1);while(fr.length){const nx=[];for(const a of fr)for(const b of L[a]){if(S.has(b)){let p=a,k=0;const path=[];while(p!==-1){path.push(p);p=pr.get(p);k++}if(k>lim)return null;return path}if(!pr.has(b)&&!isK(b)){pr.set(b,a);nx.push(b)}}fr=nx}return null};
 let cur=score(arr()),best=cur,bp=arr();const N=o.n||40000;let i=0;
 return{step(ms){const t0=Date.now();while(i<N&&Date.now()-t0<ms){for(let z=0;z<20&&i<N;z++,i++){
   const bl=o.b||1500,k=rnd()<.9?keys[(i/bl|0)%keys.length]:keys[rnd()*keys.length|0],S0=P[k],S=new Set(S0);let t;const el=rnd()*12|0;t=rnd()<.75?13+12*el+(rnd()*12|0):rnd()<.7?1+(rnd()*12|0):157+(rnd()*12|0);if(S.has(t))continue;
   if(isK(t))for(const n of S)if(isK(n))S.delete(n);
   const path=grow(S,t,8);if(!path)continue;const P0=new Set(path);for(const n of path)S.add(n);
   let bad=false;while(S.size-1>pts[k]){const a=[...S].filter(n=>n&&!P0.has(n));let done=false;for(let w=0;w<24&&a.length;w++){const n=a[rnd()*a.length|0];if(conn(S,n)){S.delete(n);done=true;break}}if(!done){bad=true;break}}
   if(bad)continue;P[k]=S;const q=score(arr()),T_=(o.t||.005)*(1-i/N)*(1-i%bl/bl);if(q>=cur||rnd()<Math.exp((q/cur-1)/Math.max(1e-6,T_))){cur=q;if(q>best){best=q;bp=arr()}}else P[k]=S0;
   if(i%bl>=bl-20&&cur<best){for(const k in P)P[k]=new Set(bp[k]);cur=best}}}
  return{i,n:N,done:i>=N,best,plan:bp}}}}

/* four searches from different starts, then a longer one from the best of them */
function best(T,L,plan,pts,ch,o){o=o||{};const sd=o.seed||Date.now()%1e6,n=o.n||40000,A=6*n;let k=0,cur=search(T,L,plan,pts,ch,{...o,seed:sd+1,n}),top=null,did=0;
 return{step(ms){const r=cur.step(ms),d=()=>({p:Math.min(1,(did+r.i)/A),done:false,plan:top?top.plan:r.plan});if(!r.done)return d();
  did+=r.n;if(!top||r.best>top.best)top=r;k++;if(k<4)cur=search(T,L,plan,pts,ch,{...o,seed:sd+1+k*7919,n});else if(k===4)cur=search(T,L,top.plan,pts,ch,{...o,seed:sd+5,n:2*n,t:.003});else return{p:1,done:true,plan:top.plan};
  return{p:did/A,done:false,plan:top.plan}}}}
G.AtlasEng={setup,best,search,evalPlan,resonance,cond,parse,shares,EN,ST}})(typeof window!=='undefined'?window:globalThis);
