/* 집 → 배 → 집 시간표, 실수 검사, 기항지 순서 맞추기, 캘린더 파일 — 손님 화면과 상담사 화면이 같이 씀
   시간은 전부 '그 자리의 현지 시각'. 손님이 직접 적지 않은 시간은 예시(ex)로 표시한다. */
const MOVES = { bus:"공항버스", car:"자가용", ktx:"KTX·기차", metro:"지하철", taxi:"택시", etc:"그 밖에" };
const EX = { board:"14:00", off:"09:00", arr:"08:00", back:"16:00", backEarly:"14:00" }; // 예시 시간
const LEAD = { airport:180, homeSpare:30, immig:90, port:60 }; // 넉넉히 잡는 시간(분)
const SEOUL = "Asia/Seoul";

/* ---------- 날짜·시간 ---------- */
function addDays(ymd,n){ const d=new Date(ymd+"T00:00:00Z"); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0,10); }
function diffDays(a,b){ return Math.round((Date.parse(a+"T00:00:00Z")-Date.parse(b+"T00:00:00Z"))/864e5); }
function ymdLabel(ymd){ const d=new Date(ymd+"T00:00:00Z"); return (d.getUTCMonth()+1)+"월 "+d.getUTCDate()+"일 ("+"일월화수목금토"[d.getUTCDay()]+")"; }
function toMin(hm){ const [h,m]=hm.split(":"); return +h*60 + +m; }
function hm(min){ min=((Math.round(min)%1440)+1440)%1440; return String(Math.floor(min/60)).padStart(2,"0")+":"+String(min%60).padStart(2,"0"); }
function dur(min){ min=Math.round(min); const h=Math.floor(min/60), m=min%60; return (h? h+"시간":"")+(m? (h?" ":"")+m+"분":"")||"0분"; }
const _tzf={};
function tzOff(tz, date){ // 그 시각의 UTC 차이(분)
  const p=Object.fromEntries((_tzf[tz]=_tzf[tz]||new Intl.DateTimeFormat("en-US",{timeZone:tz,hourCycle:"h23",year:"numeric",month:"numeric",day:"numeric",hour:"numeric",minute:"numeric"})).formatToParts(date).map(x=>[x.type,x.value]));
  return Math.round((Date.UTC(+p.year,p.month-1,+p.day,+p.hour,+p.minute)-date.getTime())/6e4);
}
function utcOf(dd, m, tz){ // 승선일 0시부터 m분(현지) → 실제 시각
  const w=Date.parse(dd+"T00:00:00Z")+m*6e4; let g=w-tzOff(tz,new Date(w))*6e4; g=w-tzOff(tz,new Date(g))*6e4; return new Date(g);
}

/* ---------- 뱃길 ---------- */
function leg(a,b){ // [해리, 점 목록]
  if(typeof LEGS==="undefined" || a===b) return null;
  let k=a+"-"+b, rev=false; if(!LEGS[k]){ k=b+"-"+a; rev=true; } const L=LEGS[k]; if(!L) return null;
  const pts=[[L[1],L[2]]]; for(let i=3;i<L.length;i+=2) pts.push([pts[pts.length-1][0]+L[i], pts[pts.length-1][1]+L[i+1]]);
  if(rev) pts.reverse(); return { nm:Math.round(L[0]*.87), pts }; // 뱃길 자료가 항구를 돌아 들어가 조금 길게 나온다
}
const _nm={};
function legOver(a,b){ const k=a+"-"+b; return _nm[k]!==undefined? _nm[k] : (_nm[k]=_legNm(a,b)); }
function _legNm(a,b){ if(a===b) return 0; const g=leg(a,b); if(g) return g.nm; const A=PORTS[a],B=PORTS[b], f=Math.PI/180;
  const h=Math.sin((B.lat-A.lat)*f/2)**2+Math.cos(A.lat*f)*Math.cos(B.lat*f)*Math.sin((B.lon-A.lon)*f/2)**2; return Math.round(3440*2*Math.asin(Math.sqrt(h))*1.3); }
function seaDaysNeeded(nm){ // 저녁 출항 → 아침 입항(약 14시간)에 못 가면 해상일을 넣는다
  return nm<=280? 0 : Math.ceil((nm-280)/460);
}
/* 고른 기항지를 가까운 순서로 놓고, 먼 구간엔 해상일을 넣는다 */
function autoRoute(start, ports, end){
  end=end||start; ports=[...new Set(ports)].filter(p=>p!==start && p!==end); let best=null, bd=1e9;
  const go=(cur,left,path,d)=>{ if(d>=bd) return; if(!left.length){ const t=d+(path.length||cur!==end? legOver(cur,end):0); if(t<bd){ bd=t; best=path; } return; }
    left.map(p=>[legOver(cur,p),p]).sort((a,b)=>a[0]-b[0]).slice(0, left.length>7?3:9).forEach(([l,p])=>go(p,left.filter(x=>x!==p),[...path,p],d+l)); };
  go(start,ports,[],0);
  const seq=[start,...(best||ports),end], out=[start];
  for(let i=1;i<seq.length;i++){ if(seq[i-1]!==seq[i]) for(let k=seaDaysNeeded(legOver(seq[i-1],seq[i]));k>0;k--) out.push("-"); out.push(seq[i]); }
  return out;
}
/* 고른 기항지가 많이 들어간 대표 일정 순서 */
function matchRoutes(picked){
  return ROUTES.map(r=>({ r, hit:[...new Set(r.days.filter(c=>picked.includes(c)))] })).filter(x=>x.hit.length).sort((a,b)=>b.hit.length-a.hit.length || a.r.days.length-b.r.days.length);
}

/* ---------- 일행 ---------- */
function newParty(s, nm, n){ return { nm:nm||"", n:n||1, hm:"", md:"", mv:0, ap:s.ap||"ICN", f1:{no:"",d:"",t:"",a:"",x:0}, f2:{no:"",d:"",t:"",a:"",x:0}, tr:0, h1:"", h2:"", nt:"" }; }
function parties(s){ return (s.g && s.g.length)? s.g : [newParty(s,"우리 일행",s.a+s.k)]; }
function partyName(g,i){ return g.nm || ("일행 "+(i+1)); }
function abroad(c){ return PORTS[c].c!=="한국"; }
/* 이 일행의 비행기 날짜(승선일 기준 며칠째) — 안 적었으면 승선 전 숙박 수로 계산 */
function flightDays(s,g){
  const r=rt(s), end=r.days.length-1, o={};
  if(s.fl && abroad(r.days[0])){ const x=g.f1.x?1:0; o.out=(s.dd&&g.f1.d)? diffDays(g.f1.d,s.dd) : -s.pre-x; o.arr=o.out+x; o.pre=-o.arr; } else o.pre=s.pre;
  if(s.fl && abroad(r.days[end])){ o.back=(s.dd&&g.f2.d)? diffDays(g.f2.d,s.dd) : end+s.post; o.home=o.back+(g.f2.x?1:0); o.post=o.back-end; } else o.post=s.post;
  return o;
}

/* ---------- 시간표 ---------- */
/* 돌려줌: [{off, date, title, port, ev:[{m, t, ex, k, b, p, tz, key}]}]  off = 승선일이 0 */
function buildTrip(s, g){
  const r=rt(s), D=r.days, end=D.length-1, P0=PORTS[D[0]], PL=PORTS[D[end]], n0=portName(D[0]), nL=portName(D[end]), F=flightDays(s,g);
  const days=new Map();
  const day=off=>{ if(!days.has(off)) days.set(off,{off, date:s.dd? addDays(s.dd,off):"", ev:[]}); return days.get(off); };
  // m: 승선일 0시부터 분. 시간을 모르면 off 만 준다
  const add=(o)=>{ const off=o.m!==undefined && o.m!==null? Math.floor(o.m/1440) : o.off; day(off).ev.push({...o, off, t:(o.m!==undefined&&o.m!==null)? hm(o.m):"" }); };
  const home=g.hm||"집", mv=g.mv||0, mvT=(g.md? MOVES[g.md]:"")+(mv? (g.md?" · ":"")+"약 "+dur(mv):""), tr=g.tr||(HOME_AIR[D[0]]||[0,90])[1], trL=(HOME_AIR[D[end]]||[0,90])[1];
  const flyOut=F.out!==undefined, flyBack=F.back!==undefined;
  const bm=toMin(s.bo||EX.board), goal=s.bo? bm-LEAD.port : bm; // 티켓 시간을 적었으면 1시간 먼저, 안 적었으면 14시 목표
  /* 1) 집 → 배가 있는 도시 */
  if(flyOut){
    const f=g.f1, ap=AIRPORTS[g.ap];
    if(f.t){ const t=F.out*1440+toMin(f.t), air=t-LEAD.airport;
      add({m:air-mv-LEAD.homeSpare, k:"home", key:1, b:`${home}에서 출발`, p:`${ap}공항까지 ${mvT||"이동"}. 길이 막힐 것까지 ${LEAD.homeSpare}분 더 잡았어요. 나가기 전에 여권을 손으로 만져 보세요.`, tz:SEOUL});
      add({m:air, k:"air", key:1, b:`${ap}공항 도착`, p:"출발 3시간 전이에요. 항공권에 적힌 터미널 번호를 보고 → 항공사 카운터에서 짐을 부쳐요. 보조배터리는 부치지 말고 들고 타요.", tz:SEOUL});
      add({m:t-40, k:"air", b:"탑승구 앞에 도착", p:"항공권에 적힌 탑승구 번호 앞에서 기다려요.", tz:SEOUL});
      add({m:t, k:"fly", key:1, b:`비행기 출발 ${f.no||""}`.trim(), p:`${ap} → ${n0}`, tz:SEOUL});
    } else { add({off:F.out, k:"home", b:`${home}에서 ${ap}공항으로`, p:"비행기 시간을 적으면 집에서 나갈 시간까지 계산해 드려요.", todo:1}); add({off:F.out, k:"fly", b:`${ap} → ${n0} 비행기`, p:"편명과 시간을 아직 안 적었어요.", todo:1}); }
    if(f.a){ const a=F.arr*1440+toMin(f.a);
      add({m:a, k:"fly", b:`${n0} 근처 공항 도착 (현지 시각)`, p:(HOME_AIR[D[0]]? "도착 공항 후보: "+HOME_AIR[D[0]][0]+". ":"")+"내려서 '입국 심사' 표지 → 짐 찾는 곳 → 나가는 문 순서예요.", tz:P0.tz});
      if(F.pre>0) add({m:a+LEAD.immig+tr, k:"hotel", b:`호텔 도착 ${g.h1? "· "+g.h1:""}`.trim(), p:`입국 심사와 짐 찾기 ${dur(LEAD.immig)}, 이동 ${dur(tr)}로 넉넉히 잡았어요.`, tz:P0.tz, ex:!g.tr});
    } else if(F.pre>0) add({off:F.arr, k:"hotel", b:`${n0} 호텔 ${g.h1? "· "+g.h1:"체크인"}`, p:"", todo:!g.h1});
  }
  if(!flyOut){
    if(F.pre>0){ add({off:-F.pre, k:"home", b:`${home}에서 ${n0}(으)로 출발`, p:mvT? mvT+" 걸려요.":"가는 방법과 걸리는 시간을 적어 주세요.", todo:!mv}); add({off:-F.pre, k:"hotel", b:`${n0} 호텔 ${g.h1? "· "+g.h1:"체크인"}`, p:"", todo:!g.h1}); }
    else add({m: goal-mv-LEAD.homeSpare, k:"home", key:1, b:`${home}에서 출발`, p:`${n0} 크루즈터미널까지 ${mvT||"이동"}. ${LEAD.homeSpare}분 더 여유 있게 잡았어요.`, tz:SEOUL, ex:!s.bo||!mv, todo:!mv});
  }
  for(let o=-(F.pre-1); o<0; o++) add({off:o, k:"free", b:`${n0} 자유 시간`, p:P0.see? "가 볼 곳: "+P0.see.slice(0,3).join(", "):""});
  /* 2) 승선 */
  if(F.pre>0) add({m:goal-60, k:"move", b:"호텔에서 나와 항구로", p:"승선권에 적힌 터미널 이름을 기사님께 그대로 보여 주세요. 항구가 여러 곳인 도시가 많아요.", tz:P0.tz, ex:!s.bo});
  add({m:goal, k:"ship", key:1, b:`${n0} 크루즈터미널 도착`, p:(s.bo? `승선 마감 ${s.bo}보다 1시간 먼저예요. `:"보통 이 시간까지 오시면 여유 있어요. 티켓 시간을 적어 주세요. ")+"큰 짐에 방 번호표를 달아 맡기고 → 여권과 승선권을 보여 주고 → 배에 타요.", tz:P0.tz, ex:!s.bo});
  add({off:0, k:"ship", b:"안전 교육 받기", p:"배에 타면 가장 먼저, 방 번호표나 앱에 적힌 비상 집합 장소에 꼭 들러요. 그다음 식사와 배 구경."});
  /* 3) 항해 */
  for(let i=1;i<=end;i++){
    const c=D[i], a=D.slice(0,i).reverse().find(x=>x!=="-"), Pp=PORTS[a], P=c==="-"? null:PORTS[c];
    if(P && Pp && P.tz && Pp.tz && P.tz!==Pp.tz){ const at=s.dd? new Date(addDays(s.dd,i)+"T03:00:00Z"):new Date(), z=tzOff(P.tz,at)-tzOff(Pp.tz,at);
      if(z) add({off:i, k:"info", b:`현지 시각이 ${dur(Math.abs(z))} ${z>0?"빨라져요":"느려져요"}`, p:"돌아오는 시간은 휴대폰 시계가 아니라 배 안 시계와 선내 신문에 맞춰요."}); }
    if(i===end) break;
    if(c==="-"){ add({off:i, k:"sea", b:"종일 항해", p:"늦잠, 수영장, 공연, 스파. 저녁 정찬 옷차림은 선내 신문에서 봐요."}); continue; }
    if(P.cruising){ add({off:i, k:"sea", b:`${P.n}`, p:P.d+" 따뜻한 겉옷을 챙겨요."}); continue; }
    const tm=(s.tm&&s.tm[i])||["",""], exB=!tm[1], ar=i*1440+toMin(tm[0]||EX.arr), bk=i*1440+toMin(tm[1]||(P.early? EX.backEarly:EX.back)), tour=s.tours[i]||"none";
    const lag=P.tender?60:30;
    add({m:ar, k:"port", b:`${P.n} 도착`, p:tour==="none"? "오늘은 배에서 쉬는 날로 골랐어요.":"승선카드와 여권 확인을 받고 내려요. 어떤 여권이 필요한지는 전날 선내 안내에 나와요.", tz:P.tz, ex:!tm[0]});
    if(tour!=="none"){
      const plan=(tour==="free"||tour==="private")&&P.plan? P.plan.map(x=>x[1]).filter(x=>!/귀선|승선/.test(x)) : null;
      add({m:ar+lag, k:"tour", b:tour==="ship"? "선사 투어 모임":"내려서 "+TOUR_TYPES[tour].n+" 시작",
        p:(tour==="ship"? "모이는 시간과 장소는 투어 티켓에 적혀 있어요. ":"")+(P.tender? "작은 배로 갈아타고 내릴 수 있어서 줄이 생겨요. ":"")+(!plan&&P.see&&tour!=="ship"? "가 볼 곳: "+P.see.join(", ")+". ":"")+(P.near==="f"? "시내까지 멀어서 이동 시간을 먼저 빼고 계획해요.":""), plan, tz:P.tz, ex:!tm[0]});
      const gb=bk-(exB?0:LEAD.port);
      add({m:gb, k:"back", key:1, b:"항구로 돌아오기", p:exB? (P.early? "여기는 다시 타기 전에 출국 심사가 있을 수 있어 일찍 잡았어요. ":"")+"예시 시간이에요. 선내 신문의 '돌아오는 마감'을 적으면 1시간 먼저로 맞춰 드려요.":`배로 돌아오는 마감은 ${tm[1]}, 1시간 먼저 와요. 배는 기다려 주지 않아요.`, tz:P.tz, ex:exB});
    }
  }
  /* 4) 하선 → 집 */
  add({off:end-1, k:"ship", b:"밤: 짐 싸서 내놓기", p:"큰 짐은 선내 안내 시간까지 방문 밖에. 여권, 약, 충전기, 내일 입을 옷은 꼭 손가방에 남겨요."});
  const om=end*1440+toMin(s.dt||EX.off);
  add({m:om, k:"ship", key:1, b:`${nL}에서 하선`, p:"방에 두고 온 것이 없는지 금고와 욕실을 한 번 더 봐요. 터미널에서 내 짐을 찾아 나가요.", tz:PL.tz, ex:!s.dt});
  if(F.post>0){ add({off:end, k:"hotel", b:`${nL} 호텔 ${g.h2? "· "+g.h2:""}`.trim(), p:"체크인 전이면 짐만 먼저 맡겨요.", todo:!g.h2}); for(let o=end+1;o<end+F.post;o++) add({off:o,k:"free",b:`${nL} 자유 시간`,p:PL.see? "가 볼 곳: "+PL.see.slice(0,3).join(", "):""}); }
  if(flyBack){ const f=g.f2, ap=AIRPORTS[g.ap];
    if(f.t){ const t=F.back*1440+toMin(f.t);
      const go=F.post>0? t-LEAD.airport-trL : Math.max(om,t-LEAD.airport-trL), at=go+trL, tight=at>t-LEAD.airport;  // 하선 전에는 떠날 수 없다
      add({m:go, k:"move", key:1, b:F.post>0? "호텔에서 공항으로 출발":"항구에서 공항으로 출발", p:`이동 ${dur(trL)}로 넉넉히 잡았어요.`, tz:PL.tz, ex:1});
      add({m:at, k:"air", b:"공항 도착", p:tight? (at>=t? "비행기가 이미 떠난 뒤예요. 더 늦은 비행기로 바꿔 주세요.":`출발 ${dur(t-at)} 전이라 빠듯해요. 3시간 전 도착이 안전해요.`):"출발 3시간 전이에요. 면세품과 여권을 다시 확인해요.", tz:PL.tz, ex:tight&&!s.dt});
      add({m:t, k:"fly", key:1, b:`비행기 출발 ${f.no||""}`.trim(), p:`${nL} → ${ap}`, tz:PL.tz});
    } else add({off:F.back, k:"fly", b:`${nL} → ${ap} 비행기`, p:"편명과 시간을 아직 안 적었어요.", todo:1});
    if(f.a){ const a=F.home*1440+toMin(f.a); add({m:a, k:"fly", b:`${ap}공항 도착`, p:`입국 심사와 짐 찾기에 ${dur(LEAD.immig)}쯤 잡아요.`, tz:SEOUL}); add({m:a+LEAD.immig+mv, k:"home", key:1, b:`${home} 도착`, p:`${mvT||""} 수고하셨어요. 여행 끝!`.trim(), tz:SEOUL, ex:!mv}); }
    else add({off:F.home, k:"home", b:`${home} 도착`, p:"도착 시간을 적으면 집에 닿는 시간까지 나와요.", todo:1});
  } else if(F.post>0) add({off:end+F.post, k:"home", b:`${nL}에서 ${home}(으)로`, p:mvT});
  else add({m:om+60+mv, k:"home", key:1, b:`${home} 도착`, p:"짐 찾기 1시간 + "+(mvT||"이동 시간")+". 여행 끝!", tz:SEOUL, ex:!s.dt||!mv});
  const list=[...days.values()].sort((a,b)=>a.off-b.off);
  list.forEach(d=>{ const c=D[d.off]; d.port=c; d.label = d.off<0? "승선 "+(-d.off)+"일 전" : d.off>end? "하선 "+(d.off-end)+"일 뒤" : (d.off+1)+"일차";
    d.title = d.off<0? (d.ev.some(e=>e.k==="home")? "집에서 출발":n0+" 머물기") : d.off>end? (d.ev.some(e=>e.k==="home")? "집으로":nL+" 머물기") : c==="-"? "종일 항해" : d.off===0? n0+" 승선" : d.off===end? nL+" 하선" : portName(c); });
  return list;
}

/* ---------- 실수 검사 ----------  lv: err(이대로면 안 됨) warn(확인) todo(아직 안 적음) ok */
function checkTrip(s, g){
  const r=rt(s), D=r.days, end=D.length-1, F=flightDays(s,g), P0=PORTS[D[0]], PL=PORTS[D[end]], out=[];
  const add=(lv,t,d,st)=>out.push({lv,t,d:d||"",st});
  const today=new Date(Date.now()+9*36e5).toISOString().slice(0,10);
  /* 날짜 */
  if(!s.dd) add("todo","배 타는 날짜를 정해 주세요","날짜를 넣어야 요일, 비행기 날짜, 여권 유효기간까지 검사할 수 있어요.",1);
  else { if(s.dd<today) add("err","배 타는 날짜가 이미 지났어요",ymdLabel(s.dd),1); else add("ok","배 타는 날 "+ymdLabel(s.dd), "돌아오는 날 "+ymdLabel(addDays(s.dd,F.home!==undefined? F.home:end+Math.max(0,F.post||0))));
    if(!r.my && !r.months.includes(+s.dd.slice(5,7))) add("warn","이 일정이 보통 다니지 않는 달이에요","실제 배가 있는지 상담 때 확인해 드려요.",1); }
  /* 집에서 나가기 */
  if(!g.hm || !g.mv) add("todo","어디서 출발하는지, 얼마나 걸리는지 적어 주세요","집에서 나갈 시간과 집에 돌아오는 시간을 계산해 드려요.",3);
  /* 가는 비행기 */
  const bm=toMin(s.bo||EX.board), tr=g.tr||(HOME_AIR[D[0]]||[0,90])[1];
  const flightLen=(f,o1,z1,o2,z2)=>{ const base=s.dd||today; return (utcOf(base,o2*1440+toMin(f.a),z2)-utcOf(base,o1*1440+toMin(f.t),z1))/6e4; };
  if(F.out!==undefined){ const f=g.f1;
    if(!f.t||!f.a) add("todo","가는 비행기 시간을 적어 주세요","출발과 도착 시간을 항공권 그대로 적으면 돼요.",3);
    else { const L=flightLen(f,F.out,SEOUL,F.arr,P0.tz);
      if(L<40||L>20*60) add("err","가는 비행기 시간이 이상해요",`적은 대로면 비행 시간이 ${L<0?"거꾸로예요":dur(L)+"예요"}. 도착이 다음 날이면 '다음 날 도착'을 켜 주세요.`,3); }
    if(F.pre<0) add("err","배가 떠난 뒤에 도착하는 비행기예요","비행기 날짜나 배 타는 날짜를 고쳐 주세요.",3);
    else if(F.pre===0){
      if(f.a){ const ready=toMin(f.a)+LEAD.immig+tr;
        if(ready>bm) add("err","이 비행기로는 배를 놓칠 수 있어요",`도착 ${f.a} → 입국 심사와 짐 ${dur(LEAD.immig)} → 이동 ${dur(tr)}이면 항구에 ${hm(ready)}쯤이에요. ${s.bo? "승선 마감 "+s.bo : "보통 권하는 "+EX.board}보다 늦어요. 하루 먼저 가는 비행기를 권해요.`,3);
        else add("warn","배 타는 날 도착하는 비행기예요",`계산으로는 ${hm(ready)}쯤 항구에 닿지만, 비행기가 늦어지면 배는 기다려 주지 않아요. 전날 도착이 안전해요.`,3); }
      else add("warn","승선 전날 도착을 권해요","당일 도착은 비행기가 조금만 늦어도 배를 놓쳐요.",3);
    } else { add("ok",`배 타기 ${F.pre}일 전에 도착해요`,"비행기가 늦어져도 여유가 있어요."); if(!g.h1) add("todo",`${portName(D[0])} 호텔 이름을 적어 주세요`,`${F.pre}박 묵어요.`,3); }
  } else if(F.pre===0 && g.mv){ const lv=(s.bo? bm-LEAD.port:bm)-g.mv-LEAD.homeSpare; if(lv<5*60) add("warn","새벽에 집에서 나가야 해요",`${hm(lv)}쯤이에요. 전날 ${portName(D[0])}에서 1박하면 편해요.`,3); }
  if(!s.fl && r.fly) add("todo","항공을 빼고 짜셨어요","비행기를 따로 준비하셨다면 '항공 포함'을 켜고 시간을 적어 주세요. 그래야 집에서 집까지 검사돼요.",3);
  /* 승선·하선 시간 */
  if(!s.bo) add("todo","승선 시간을 티켓대로 적어 주세요",`지금은 예시 ${EX.board}로 계산했어요.`,2);
  /* 기항지 */
  let miss=0, tdays=0;
  D.forEach((c,i)=>{ if(!isTourDay(r,i)) return; const P=PORTS[c], tm=(s.tm&&s.tm[i])||["",""], tour=s.tours[i]||"none"; tdays++;
    if(!tm[0]||!tm[1]) miss++;
    else { const st=toMin(tm[1])-toMin(tm[0]);
      if(st<=0) add("err",`${portName(c)}: 돌아오는 시간이 도착보다 빨라요`,`${tm[0]} 도착, ${tm[1]} 마감으로 적혀 있어요. 밤 12시를 넘겨 머문다면 상담 때 알려 주세요.`,2);
      else if(tour!=="none"){ const net=st-LEAD.port-(P.tender?60:30);
        if(net<120) add("warn",`${portName(c)}: 실제로 놀 수 있는 시간이 ${dur(Math.max(0,net))}뿐이에요`,"항구 가까운 곳만 가볍게 보는 걸 권해요.",2);
        else if(P.near==="f" && net<360 && (tour==="free"||tour==="private")) add("warn",`${portName(c)}: 시내까지 다녀오기 빠듯해요`,`머무는 시간에서 여유를 빼면 ${dur(net)}이에요. 시내가 먼 항구라 선사 투어가 안전해요.`,2); } }
    if(P.near==="f" && tour==="free" && miss && !tm[1]) add("warn",`${portName(c)}: 시내가 먼 항구예요`,"자유여행이면 돌아오는 차편을 먼저 정해 두세요. 늦어도 배가 기다려 주는 건 선사 투어뿐이에요.",2);
  });
  if(miss) add("todo",`기항지 ${miss}곳의 시간을 적어 주세요`,"승선권이나 선사 앱의 일정표에 도착과 돌아오는 시간이 있어요. 전날 선내 신문으로 한 번 더 확인해요.",2);
  else if(tdays) add("ok","기항지 시간을 모두 적었어요","전날 선내 신문으로 한 번 더 확인하면 완벽해요.");
  /* 배가 갈 수 있는 거리인지 */
  const known=(a,b,gap)=>ROUTES.some(x=>x.days.some((c,k)=>c===a && x.days[k+gap]===b && x.days.slice(k+1,k+gap).every(y=>y==="-")));
  let last=0; for(let i=1;i<=end;i++){ if(D[i]==="-") continue; const a=D[last], b=D[i];
    if(a===b && i-last===1 && i!==end){ add("warn",`${portName(a)}에 이틀 머무는 일정이에요`,"1박 정박하는 배가 맞는지 확인해 주세요.",2); }
    else if(a!==b && !known(a,b,i-last)){ const nm=legOver(a,b), t0=last===0? 17*60 : toMin((s.tm&&s.tm[last]&&s.tm[last][1])||(PORTS[a].early? EX.backEarly:EX.back))+60, t1=(i-last)*1440+(i===end? 7*60 : toMin((s.tm&&s.tm[i]&&s.tm[i][0])||EX.arr)), h=(t1-t0)/60, kn=nm/Math.max(1,h);
      if((r.edited||r.my) && kn>27) add("err",`${portName(a)} → ${portName(b)}: 배로 가기엔 시간이 모자라요`,`약 ${nm.toLocaleString()}해리예요. 사이에 해상일을 넣거나 순서를 바꿔 주세요.`,2);
      else if((r.edited||r.my) && kn>22) add("warn",`${portName(a)} → ${portName(b)}: 배가 빠듯하게 가야 하는 거리예요`,`약 ${nm.toLocaleString()}해리. 해상일을 하루 넣으면 여유 있어요.`,2); }
    last=i; }
  if((r.edited||r.my)) add("warn","기항지는 배마다 정해져 있어요","고친 순서 그대로 다니는 배가 없을 수 있어요. 상담 때 가장 비슷한 실제 배를 찾아 드려요.",2);
  if(D[0]!==D[end]) add("warn","타는 항구와 내리는 항구가 달라요",`${portName(D[0])}에서 타고 ${portName(D[end])}에서 내려요. 비행기는 '왕복'이 아니라 도시별로 따로 사야 해요.`,3);
  /* 오는 비행기 */
  if(F.back!==undefined){ const f=g.f2, trL=(HOME_AIR[D[end]]||[0,90])[1];
    if(!f.t||!f.a) add("todo","돌아오는 비행기 시간을 적어 주세요","",3);
    else { const L=flightLen(f,F.back,PL.tz,F.home,SEOUL); if(L<40||L>20*60) add("err","돌아오는 비행기 시간이 이상해요",`적은 대로면 비행 시간이 ${L<0?"거꾸로예요":dur(L)+"예요"}. 다음 날 도착이면 '다음 날 도착'을 켜 주세요.`,3); }
    if(F.post<0) add("err","배에서 내리기 전에 떠나는 비행기예요","돌아오는 비행기 날짜를 고쳐 주세요.",3);
    else if(F.post===0 && f.t){ const need=toMin(s.dt||EX.off)+trL+LEAD.airport;
      if(toMin(f.t)<need-60) add("err","내리는 날 비행기를 놓칠 수 있어요",`하선 ${s.dt||EX.off} → 이동 ${dur(trL)} → 출발 3시간 전 도착이면 ${hm(need)} 이후 비행기가 안전해요.`,3);
      else if(toMin(f.t)<need) add("warn","내리는 날 비행기가 빠듯해요",`${hm(need)} 이후 비행기면 여유 있어요.`,3);
      else add("ok","내리는 날 비행기 시간이 넉넉해요"); }
    else if(F.post>0 && !g.h2) add("todo",`하선 후 ${portName(D[end])} 호텔 이름을 적어 주세요`,`${F.post}박 묵어요.`,3);
  }
  /* 서류 */
  if(s.dd){ const h=addDays(s.dd,F.home!==undefined? F.home:end), y=new Date(h+"T00:00:00Z"); y.setUTCMonth(y.getUTCMonth()+6); add("warn","여권 만료일을 지금 펴서 봐 주세요",`${y.getUTCFullYear()}년 ${y.getUTCMonth()+1}월 ${y.getUTCDate()}일 이후까지 남아 있으면 안심이에요 (여행 끝나고 6개월).`); }
  if(s.dd && s.dd>="2027" && D.some(c=>c!=="-"&&PORTS[c].c==="중국")) add("warn","중국 비자를 다시 확인해야 해요","한국인 무비자는 2026년 12월 31일까지로 안내돼 있어요. 2027년 연장 발표를 확인하고 준비해요.");
  return out;
}
/* 일행 전체 검사 */
function checkAll(s){
  const gs=parties(s), all=[], seen=new Map();
  gs.forEach((g,i)=>checkTrip(s,g).forEach(c=>{ const k=c.lv+c.t+c.d; if(seen.has(k)) seen.get(k).who.push(i); else { const o={...c,who:[i]}; seen.set(k,o); all.push(o); } }));
  if(s.g && s.g.length>1){ const n=s.g.reduce((a,b)=>a+b.n,0), p=s.a+s.k; if(n!==p) all.push({lv:"err",t:"일행 인원이 맞지 않아요",d:`전체 ${p}명인데 일행을 더하면 ${n}명이에요.`,st:3,who:[]}); }
  const o={err:0,warn:1,todo:2,ok:3}; return all.sort((a,b)=>o[a.lv]-o[b.lv]);
}
/* 나라별 준비 서류 */
function entryList(s){ const r=rt(s), m=new Map(); r.days.forEach(c=>{ if(c==="-") return; const k=entryKey(PORTS[c].c); if(k){ if(!m.has(k)) m.set(k,new Set()); m.get(k).add(PORTS[c].c); } }); return [...m].map(([k,v])=>({k, cs:[...v], ...ENTRY[k]})); }

/* ---------- 글로 보내기 ---------- */
const EV_ICON={home:"🏠",air:"🛫",fly:"✈️",hotel:"🏨",move:"🚕",ship:"🚢",port:"⚓",tour:"🚶",back:"⏰",sea:"🌊",free:"☕",info:"🕐"};
function dayText(d){ return [`[${d.date? ymdLabel(d.date)+" · ":""}${d.label}] ${d.title}`, ...d.ev.map(e=>`${EV_ICON[e.k]||"·"} ${e.t? e.t+(e.ex?"(예시)":"")+" ":""}${e.b}${e.plan? "\n   → "+e.plan.join("\n   → "):""}`)].join("\n"); }

/* ---------- 캘린더 파일 ---------- */
function icsFor(s,g){
  if(!s.dd) return ""; const e=x=>String(x).replace(/\\/g,"\\\\").replace(/;/g,"\\;").replace(/,/g,"\\,").replace(/\r?\n/g,"\\n");
  const z=d=>d.toISOString().replace(/[-:]/g,"").replace(/\.\d+/,""), L=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Scarlett Cruise Planner//KO","CALSCALE:GREGORIAN"], now=z(new Date());
  buildTrip(s,g).forEach(d=>d.ev.forEach((v,i)=>{ if(v.k==="info") return;
    const id=[s.dd,d.off,i,v.k].join("-"); L.push("BEGIN:VEVENT","UID:"+id+"@cruise-planner","DTSTAMP:"+now);
    if(v.t){ const a=utcOf(s.dd,v.m,v.tz||SEOUL); L.push("DTSTART:"+z(a),"DTEND:"+z(new Date(+a+30*6e4))); } else L.push("DTSTART;VALUE=DATE:"+d.date.replace(/-/g,""),"DTEND;VALUE=DATE:"+addDays(d.date,1).replace(/-/g,""));
    L.push("SUMMARY:"+e((EV_ICON[v.k]||"")+" "+v.b+(v.ex?" (예시 시간)":"")),"DESCRIPTION:"+e((v.t? "현지 시각 "+v.t+"\n":"")+(v.p||"")+(v.plan? "\n"+v.plan.join("\n"):"")));
    if(v.key && v.t) L.push("BEGIN:VALARM","ACTION:DISPLAY","DESCRIPTION:"+e(v.b),"TRIGGER:-PT60M","END:VALARM");
    L.push("END:VEVENT"); }));
  L.push("END:VCALENDAR");
  // 한 줄 75바이트 규칙
  const enc8=new TextEncoder(); return L.map(l=>{ let o="",n=0; for(const ch of l){ const b=enc8.encode(ch).length; if(n+b>73){ o+="\r\n "; n=1; } o+=ch; n+=b; } return o; }).join("\r\n")+"\r\n";
}
/* 한 일행만 담은 링크용 플랜 — 다른 일행 정보와 금액 옵션은 뺀다 */
function partyPlan(s,i){ const {_id,savedAt,g,req,x,bud,bt,...o}=s; return {...o, x:{}, one:1, g:[parties(s)[i]]}; }
