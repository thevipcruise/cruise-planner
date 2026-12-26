/* 공통 계산 — 고객 화면(app.js)과 상담사 도구가 같이 씀 */
const R = Object.fromEntries(ROUTES.map(r => [r.id, r]));
Object.values(REGION_PORTS).forEach(P => R[P.base.id] = P.base); // 직접 짜기 바탕
/* 손님이 기항지를 고쳤으면 고친 일정으로, 아니면 대표 일정 그대로 */
function rt(s){
  const b=R[s.r]; if(!s.days || !s.days.length) return b;
  const ab=c=>c!=="-" && PORTS[c].c!=="한국";
  return {...b, days:s.days, t: b.my? b.t : b.t+" (고친 일정)", edited:true, fly: ab(s.days[0])||ab(s.days[s.days.length-1])};
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function man(n){ n=Math.round(n); if(n>=10000){ const e=Math.floor(n/10000), r=n%10000; return e+"억"+(r? " "+r.toLocaleString()+"만":"")+"원"; } return n.toLocaleString()+"만원"; }
function rng(a,b){ return man(a)+" ~ "+man(b); }
function nights(r){ return r.days.length-1; }
function portName(c){ return c==="-" ? "해상일" : PORTS[c].n.replace(/ \(.*\)$/,""); }
function monthLabel(k){ if(!k) return "시기 미정"; const [y,m]=k.split("-"); return y+"년 "+(+m)+"월"; }
function isTourDay(r,i){ const c=r.days[i]; return i>0 && i<r.days.length-1 && c!=="-" && !PORTS[c].cruising; }
function encode(s){ return btoa(unescape(encodeURIComponent(JSON.stringify(s)))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,""); }
/* 링크로 들어온 값은 믿지 않고 정해진 모양만 남긴다 */
const _num=(v,lo,hi,d)=>{ v=Math.round(+v); return Number.isFinite(v)? Math.min(hi,Math.max(lo,v)) : d; };
const _str=(v,n)=> typeof v==="string"? v.slice(0,n) : "";
const _hm=v=> /^([01]\d|2[0-3]):[0-5]\d$/.test(v)? v : "";
const _ymd=v=> /^20\d\d-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/.test(v) && !isNaN(Date.parse(v))? v : "";
const _own=(o,k)=> Object.prototype.hasOwnProperty.call(o,k);
function _flight(f){ f=f||{}; return { no:_str(f.no,12), d:_ymd(f.d), t:_hm(f.t), a:_hm(f.a), x:f.x?1:0 }; }
function clean(s){
  if(!s || typeof s!=="object" || !_own(R,s.r)) return null;
  const o={ v:2, r:s.r, w:_own(WHO,s.w)? s.w:"couple", a:_num(s.a,1,80,2), k:_num(s.k,0,20,0), m:/^20\d\d-\d\d$/.test(s.m)? s.m:"",
    cab:_own(CABINS,s.cab)? s.cab:"balcony", fl:s.fl?1:0, ap:_own(AIRPORTS,s.ap)? s.ap:"ICN", pre:_num(s.pre,0,7,0), post:_num(s.post,0,7,0),
    tours:{}, x:{}, nm:_str(s.nm,30), req:(Array.isArray(s.req)?s.req:[]).filter(v=>GROUP_REQ.includes(v)) };
  if(s._id) o._id=_str(s._id,30).replace(/[^\w-]/g,"");
  if(Array.isArray(s.days)){ const d=s.days.filter(c=>c==="-"||(_own(PORTS,c)&&PORTS[c].lat!==undefined)).slice(0,22); if(d.length>=2 && d[0]!=="-" && d[d.length-1]!=="-") o.days=d; }
  const n=(o.days||R[o.r].days).length;
  Object.entries(s.tours||{}).forEach(([i,t])=>{ const c=(o.days||R[o.r].days)[+i]; if(+i>0 && +i<n-1 && c!=="-" && !PORTS[c].cruising && _own(TOUR_TYPES,t)) o.tours[+i]=t; });
  Object.keys(s.x||{}).forEach(k=>{ if(_own(EXTRAS,k) && s.x[k]) o.x[k]=1; });
  if(_ymd(s.dd)){ o.dd=s.dd; o.m=s.dd.slice(0,7); }
  if(_hm(s.bo)) o.bo=s.bo;  // 승선 마감 (bt 는 예산 기준: p=1인, t=전체)
  if(_num(s.bud,0,999999,0)){ o.bud=_num(s.bud,0,999999,0); o.bt=s.bt==="t"?"t":"p"; }
  if(_hm(s.dt)) o.dt=s.dt;
  Object.entries(s.tm||{}).forEach(([i,v])=>{ if(+i>0 && +i<n-1 && Array.isArray(v) && (_hm(v[0])||_hm(v[1]))) (o.tm=o.tm||{})[+i]=[_hm(v[0]),_hm(v[1])]; });
  if(Array.isArray(s.g)) o.g=s.g.slice(0,20).map(p=>({ nm:_str(p.nm,20), n:_num(p.n,1,80,1), hm:_str(p.hm,30), md:_own(MOVES,p.md)? p.md:"", mv:_num(p.mv,0,720,0),
    ap:_own(AIRPORTS,p.ap)? p.ap:"ICN", f1:_flight(p.f1), f2:_flight(p.f2), tr:_num(p.tr,0,600,0), h1:_str(p.h1,40), h2:_str(p.h2,40), nt:_str(p.nt,200) }));
  if(s.one) o.one=1;
  return o;
}
/* 새 링크는 lz-string 으로 줄인 'z…' 코드, 예전 링크(base64)도 계속 열린다 */
function enc(s){ return "z"+LZString.compressToEncodedURIComponent(JSON.stringify(s)).replace(/\+/g,"_"); }
function decode(code){ try{
  const j = code[0]==="z" ? LZString.decompressFromEncodedURIComponent(code.slice(1).replace(/_/g,"+")) : decodeURIComponent(escape(atob(code.replace(/-/g,"+").replace(/_/g,"/"))));
  return clean(JSON.parse(j));
}catch(e){ return null; } }
/* ---------- 경비 계산 (만원, [최소,최대]) ---------- */
function calc(s){
  const r=rt(s), c=COST[r.rg], n=nights(r), pax=s.a+s.k, cab=CABINS[s.cab];
  const items=[];
  const add=(k,name,sub,lo,hi)=>{ if(hi>0) items.push({k,name,sub,lo,hi}); };
  let single = (s.a===1 && s.k===0) ? [1.5,2] : [1,1];
  const fareUnits = s.a + 0.5*s.k;
  add("fare","크루즈 객실 요금", cab.n+" · "+n+"박"+(single[0]>1?" · 1인 사용 할증 포함":""),
      r.tier[0]*cab.m[0]*n*fareUnits*single[0], r.tier[1]*cab.m[1]*n*fareUnits*single[1]);
  add("tax","항만세·부대비", pax+"명", c.tax[0]*pax, c.tax[1]*pax);
  add("tip","선내 팁(봉사료)", "1인 1박 기준 × "+n+"박", 2*n*pax, 2.6*n*pax);
  if(s.fl){
    if(r.fly) add("fly","왕복 항공", AIRPORTS[s.ap]+" 출발 기준 · 이코노미 · "+pax+"명", c.fly[0]*pax, c.fly[1]*pax);
    else add("fly",portName(r.days[0])+"항 왕복 교통", "KTX·택시 등 · "+pax+"명", 5*pax, 13*pax);
  }
  const hn = s.pre + s.post, rooms = Math.max(1, Math.ceil(s.a/2));
  if(hn){
    add("hotel","승선 전후 호텔", hn+"박 · 객실 "+rooms+"개", c.hotel[0]*hn*rooms, c.hotel[1]*hn*rooms);
    add("day","육지 체류 경비", "식비·교통 · "+hn+"일 × "+pax+"명", c.day[0]*hn*pax, c.day[1]*hn*pax);
  }
  let tlo=0, thi=0, tcount=0;
  Object.entries(s.tours||{}).forEach(([i,t])=>{
    if(t==="free"||t==="ship"){ tlo+=c.tour[t][0]*pax; thi+=c.tour[t][1]*pax; tcount++; }
    else if(t==="private"){ if(pax>=12){ const b=Math.ceil(pax/40); tlo+=c.priv[0]*2.5*b; thi+=c.priv[1]*2.5*b; } else { const g=Math.ceil(pax/6); tlo+=c.priv[0]*g; thi+=c.priv[1]*g; } tcount++; }
  });
  add("tour","기항지 투어", tcount+"곳", tlo, thi);
  let xlo=0, xhi=0; const xs=[];
  Object.keys(EXTRAS).forEach(k=>{
    if(!s.x||!s.x[k]) return; const e=EXTRAS[k];
    const mult = {adultNight:s.a*n, personNight:s.a*n, person:pax, adult:s.a, group:1}[e.u];
    xlo+=e.p[0]*mult; xhi+=e.p[1]*mult; xs.push(e.n);
  });
  add("extra","선택 옵션", xs.join(", "), xlo, xhi);
  const lo=items.reduce((a,b)=>a+b.lo,0), hi=items.reduce((a,b)=>a+b.hi,0);
  return { items, lo, hi, per:[lo/pax, hi/pax], pax };
}
function planTitle(s){ return s.nm || (WHO[s.w].n+" · "+rt(s).t); }
/* 견적서 코드 */
function won(n){ return Math.round(n).toLocaleString()+"원"; }
function decodeAny(code){ try{ const b=code.replace(/-/g,"+").replace(/_/g,"/"); return JSON.parse(decodeURIComponent(escape(atob(b)))); }catch(e){ return null; } }
/* 견적서: {p:플랜, it:[{n:항목,a:금액(원),m:메모}], inc:포함, exc:불포함, vd:유효기한, nt:고객에게 한마디, dt:발행일} */
function decodeQuote(code){ const q=decodeAny(code); if(!q||!q.p) return null; q.p=clean(q.p); if(!q.p) return null; q.it=(Array.isArray(q.it)?q.it:[]).filter(x=>x&&x.n); return q; }
function quoteTotal(q){ return q.it.reduce((a,b)=>a+(+b.a||0),0); }
/* 12-04 사용자 「크루즈플래너에 예상 예산도 넣게」 — s.bud = 만원 · s.bt = "p"(1인) / "t"(전체) */
function budTotal(s){ const b=+s.bud||0; if(!b) return 0; return s.bt==="t"? b : b*((s.a||0)+(s.k||0)); }
function budText(s){ const b=+s.bud||0; if(!b) return ""; const pax=(s.a||0)+(s.k||0); return s.bt==="t"? "전체 "+man(b)+(pax>1?" (1인 약 "+man(b/pax)+")":"") : "1인 "+man(b)+(pax>1?" (전체 약 "+man(b*pax)+")":""); }
function budFit(s,cc){ const t=budTotal(s); if(!t) return null; if(cc.hi<=t) return {k:"in",msg:"예상 경비가 예산 안에 들어와요"}; if(cc.lo<=t) return {k:"mid",msg:"예상 범위가 예산에 걸쳐 있어요 — 객실·옵션으로 맞출 수 있어요"}; return {k:"over",msg:"예상 경비가 예산보다 약 "+man(cc.lo-t)+" 많아요 — 상담 때 맞춰 드릴게요"}; }
