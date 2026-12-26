/* 스칼렛의 크루즈 플래너 — 앱 로직 (서버 없이 동작, 저장은 이 기기 브라우저에만) */
(function(){
"use strict";
const $app = document.getElementById("app");
const SAVE_KEY = "scarlett_cruise_plans_v1";
const fits = (r,w) => !w || !WHO[w] || r.who.includes(WHO[w].fit);
const isGroup = s => WHO[s.w] && WHO[s.w].g && (s.a+s.k)>=4;

/* ---------- 공통 ---------- */
function toast(msg){ const t=document.getElementById("toast"); t.textContent=msg; t.classList.add("show"); clearTimeout(t._h); t._h=setTimeout(()=>t.classList.remove("show"),2600); }
function routeLine(r){
  return r.days.map((c,i)=> (i? "<i>›</i>":"") + (c==="-" ? '<span class="sea">바다</span>' : "<span>"+esc(portName(c))+"</span>")).join("");
}
function upcomingMonths(){ // 다음 달부터 12개월
  const out=[], d=new Date(); d.setDate(1);
  for(let i=1;i<=12;i++){ const x=new Date(d.getFullYear(), d.getMonth()+i, 1); out.push({y:x.getFullYear(), m:x.getMonth()+1, k:x.getFullYear()+"-"+String(x.getMonth()+1).padStart(2,"0")}); }
  return out;
}
function fromPrice(r){ // 인사이드 2인 기준 1인 크루즈 요금(항만세·팁 포함) 시작가
  const n=nights(r), c=COST[r.rg];
  return [r.tier[0]*n + c.tax[0] + 2*n, r.tier[1]*n + c.tax[1] + 2.6*n];
}
function getSaved(){ try{ return JSON.parse(localStorage.getItem(SAVE_KEY)||"[]"); }catch(e){ return []; } }
function setSaved(a){ try{ localStorage.setItem(SAVE_KEY, JSON.stringify(a)); return true; }catch(e){ return false; } }

/* ---------- 플랜 상태 ---------- */
let st = null; // 현재 만드는 플랜
function newState(rid, who){
  const r=R[rid], ms=upcomingMonths().filter(x=>r.months.includes(x.m));
  const w = (who && WHO[who]) ? who : "couple";
  const s={ v:1, r:rid, w, a: WHO[w].a, k: WHO[w].k, req:[], m: ms[0]?ms[0].k:"", cab:"balcony",
    fl: r.fly?1:0, ap:"ICN", pre: r.fly?1:0, post: r.fly?1:0, tours:{}, x:{}, nm:"" };
  r.days.forEach((c,i)=>{ if(isTourDay(r,i)) s.tours[i] = "free"; });
  return s;
}


/* ---------- 라우터 ---------- */
function parse(){
  const h=location.hash.replace(/^#/,"")||"/";
  const [path,qs]=h.split("?"); const q=Object.fromEntries(new URLSearchParams(qs||""));
  return { parts:path.split("/").filter(Boolean), q };
}
function setTab(t){ document.querySelectorAll(".tabbar a[data-tab]").forEach(a=>a.classList.toggle("on", a.dataset.tab===t)); }
function render(){
  const {parts,q}=parse(); window.scrollTo(0,0);
  const p=parts[0]||"";
  if(p==="explore"){ setTab("explore"); return viewExplore(q); }
  if(p==="cruise" && R[parts[1]] && !R[parts[1]].my){ setTab("explore"); return viewCruise(R[parts[1]]); }
  if(p==="find"){ setTab("explore"); return viewFind(); }
  if(p==="ports"){ setTab("ports"); return viewPorts(q); }
  if(p==="t"){ const s=decode(parts[1]||""); setTab(""); if(!s){ $app.innerHTML='<div class="empty">링크가 끝까지 복사되지 않았어요.<br>보내 주신 분께 다시 받아 주세요.</div>'; return; } return viewParty(s,parts[1],parts[2]); }
  if(p==="build" && R[parts[1]]){ setTab("explore"); return viewBuild(parts[1], +(parts[2]||1), q); }
  if(p==="plan"){ setTab("saved"); if(!st) { location.hash="#/saved"; return; } return viewPlan(); }
  if(p==="p"){ const s=decode(parts[1]||""); setTab("saved"); if(!s){ $app.innerHTML='<div class="empty">링크가 올바르지 않아요.<br><br><a class="btn out" href="#/">홈으로</a></div>'; return; } st=s; viewG=0; sent.clear(); return viewPlan(!s._id); }
  if(p==="q"){ const Q=decodeQuote(parts[1]||""); setTab("saved"); if(!Q){ $app.innerHTML='<div class="empty">견적서 링크가 올바르지 않아요.<br><br><a class="btn out" href="#/">홈으로</a></div>'; return; } return viewQuote(Q); }
  if(p==="saved"){ setTab("saved"); return viewSaved(); }
  setTab("home"); viewHome();
}
window.addEventListener("hashchange", render);

/* ---------- 홈 ---------- */
function cruiseCard(r){
  const fp=fromPrice(r);
  return `<a class="ccard" href="#/cruise/${r.id}">
    <div class="ph"><img src="${r.img||REGIONS[r.rg].img}" alt="" loading="lazy"><span class="tag">${esc(REGIONS[r.rg].n)} · ${nights(r)}박</span></div>
    <div class="body"><h3>${esc(r.t)}</h3><div class="ship">${esc(r.line)} · ${esc(r.ship)}</div>
      <div class="route">${routeLine(r)}</div>
      <div class="foot"><div class="price"><small>1인 크루즈 예상 (인사이드·2인 1실)</small><b>${rng(fp[0],fp[1])}</b></div><span class="more">플랜 짜기 ›</span></div>
    </div></a>`;
}
document.addEventListener("click", e=>{ const a=e.target.closest("[data-who]"); if(a) findAns.who=a.dataset.who; });
function viewHome(){
  const saved=getSaved();
  const picks=["bsn-jp4","kel-ok4","bcn-med7","sea-ak7"].map(id=>R[id]);
  $app.innerHTML = `
  <section class="hero"><img src="img/ship_port.jpg" alt="항구에 정박한 크루즈">
    <div class="in"><div class="eyebrow">Plan your own voyage</div>
      <h1>우리 모임 크루즈,<br>직접 그려 보세요</h1>
      <p>부부동반·동창·회사·동호회까지. 집에서 나서는 시간부터 집에 돌아오는 시간까지, 실수 없이 한 장으로 짜 드려요.</p>
      <div class="btns"><a class="btn pri" href="#/find">3분 만에 찾기</a><a class="btn sec2" href="#/ports">기항지로 찾기</a></div>
      <div class="free">회원가입 없이 무료 · 완성한 플랜은 스칼렛에게 바로 상담</div>
    </div></section>

  <section class="sec"><div class="eyebrow">Who's going</div><h2>어떤 모임이세요?</h2><p class="lead">모임을 고르면 어울리는 일정부터 보여 드려요.</p>
    <div class="chipwrap">${Object.entries(WHO).map(([k,w])=>`<a class="chip" href="#/explore?who=${k}" data-who="${k}">${w.e} ${esc(w.n)}</a>`).join("")}</div>
  </section>

  <section class="sec"><div class="eyebrow">How it works</div><h2>이렇게 만들어요</h2><p class="lead">처음 타는 크루즈도 세 단계면 그림이 그려져요.</p>
    <div class="steps">
      <div class="step"><div class="n">1</div><div><b>크루즈 고르기</b><span>지역·기간·일행에 맞는 대표 일정을 둘러봐요.</span></div></div>
      <div class="step"><div class="n">2</div><div><b>집에서 집까지 채우기</b><span>비행기, 호텔, 기항지 시간을 적으면 집에서 나갈 시간까지 계산하고 놓친 것을 찾아 드려요.</span></div></div>
      <div class="step"><div class="n">3</div><div><b>한 팀씩 보내고 상담받기</b><span>사는 곳이 다른 일행에게 각자의 시간표를 따로 보내고, 스칼렛에게 실제 요금을 물어봐요.</span></div></div>
    </div></section>

  <section class="sec"><div class="eyebrow">Where to</div><h2>어디로 떠나 볼까요?</h2><p class="lead">지역을 누르면 대표 일정이 나와요.</p>
    <div class="rgrid">${Object.entries(REGIONS).map(([k,g])=>`<a class="rcard" href="#/explore?rg=${k}"><img src="${g.img}" alt="" loading="lazy"><div><b>${esc(g.n)}</b><span>${esc(g.sub)}</span></div></a>`).join("")}</div>
  </section>

  ${saved.length? `<section class="sec"><h2>이어서 보기</h2><p class="lead">이 기기에 저장한 플랜 ${saved.length}개</p><div class="list">${saved.slice(0,2).map(savedRow).join("")}</div></section>`:""}

  <section class="sec"><div class="eyebrow">Scarlett's picks</div><h2>스칼렛이 먼저 권하는 일정</h2><p class="lead">처음이라면 여기서 시작해 보세요.</p>
    <div class="list">${picks.map(cruiseCard).join("")}</div>
    <div style="margin-top:12px"><a class="btn out block" href="#/explore">전체 ${ROUTES.length}개 일정 보기</a></div>
  </section>

  <div class="cta"><h3>단체 견적은 카톡으로 바로</h3><p>인원·희망 시기만 알려 주셔도 크루즈마스터 스칼렛이 직접 답해 드려요.</p><a class="btn kakao block" href="${CHAT_URL}" target="_blank" rel="noopener">💬 카카오톡 채널로 상담하기</a></div>

  <section class="sec"><h2>자주 묻는 것</h2><p class="lead"></p>
    <details class="faq"><summary>단체로 가면 뭐가 달라요?</summary><p>일정 객실 수 이상 모이면 단체 요금이나 혜택을 주는 선사가 많고, 객실 위치 묶기·단체 정찬·행사 공간 같은 요청도 함께 조율할 수 있어요. 기준과 혜택은 선사·시기마다 달라서 상담 때 확인해 드려요.</p></details>
    <details class="faq"><summary>여기 나온 가격으로 예약할 수 있나요?</summary><p>아니요. 화면의 금액은 ${PRICE_BASIS}을 바탕으로 한 <b>참고용 추정 범위</b>예요. 실제 요금은 출발일·객실 위치·프로모션에 따라 크게 달라지니, 완성한 플랜을 보내 주시면 스칼렛이 실제 견적으로 맞춰 드려요.</p></details>
    <details class="faq"><summary>회원가입이 필요한가요?</summary><p>필요 없어요. 플랜은 지금 쓰는 휴대폰 브라우저에 저장되고, 링크나 이미지로 가족·친구와 나눌 수 있어요.</p></details>
    <details class="faq"><summary>배와 일정은 실제로 운항하나요?</summary><p>각 선사가 해당 지역에서 운항해 온 대표적인 일정 예시예요. 선박 배치와 기항지는 시즌마다 바뀌므로, 원하시는 달의 실제 출항편은 상담 때 확인해 드려요.</p></details>
    <details class="faq"><summary>이미 크루즈를 예약했어도 쓸 수 있나요?</summary><p>네. 같은 지역·일정을 골라 앞뒤 호텔과 기항지 계획, 예산 정리용으로 쓰셔도 좋아요.</p></details>
  </section>
  ${footer()}`;
}
function footer(){
  return `<footer class="foot"><span class="mark">ÉCLAT PASSAGE</span>크루즈마스터 스칼렛 · 크루즈 상담<br>
  모든 금액은 참고용 추정치이며 예약·결제 기능은 없습니다.
  <p class="tiny">지도 해안선 Natural Earth · 뱃길 searoute · <a href="vendor/LICENSES.txt" target="_blank">오픈소스 라이선스</a></p><details><summary>사진 출처 (CC 라이선스)</summary><ul id="credits"><li>불러오는 중…</li></ul></details></footer>`;
}
function loadCredits(){
  const ul=document.getElementById("credits"); if(!ul||ul.dataset.ok) return;
  fetch("img/credits.json").then(r=>r.json()).then(j=>{
    const rows=[]; Object.values(j).forEach(v=>(Array.isArray(v)?v:[v]).forEach(c=>rows.push(c)));
    ul.innerHTML=rows.map(c=>`<li><a href="${esc(c.src)}" target="_blank" rel="noopener">${esc(c.title)}</a> — ${esc(c.creator)}, ${esc(c.license)}</li>`).join("");
    ul.dataset.ok=1;
  }).catch(()=>{ ul.innerHTML="<li>img/credits.json 참고</li>"; });
}
document.addEventListener("toggle", e=>{ if(e.target.matches("footer details")) loadCredits(); }, true);

/* ---------- 3분 찾기 ---------- */
const findAns={};
function viewFind(){
  const Q=[
    {k:"who", t:"누구와, 어떤 모임으로 떠나세요?", o:Object.entries(WHO).map(([k,w])=>[k,w.e+" "+w.n,w.sub])},
    {k:"len", t:"며칠 정도 생각하세요?", o:[["short","짧게 3~5박","휴가 하루이틀만 내고"],["long","제대로 7박","한 번 갈 때 길게"],["any","상관없어요",""]]},
    {k:"far", t:"얼마나 멀리 가 볼까요?", o:[["near","가까운 아시아","비행 2~6시간, 시차 적음"],["far","유럽·미주","인생 크루즈, 장거리 비행"],["any","둘 다 보여 주세요",""]]}
  ];
  const done = Q.every(x=>findAns[x.k]);
  $app.innerHTML = `<a class="back" href="#/">‹ 홈</a>
    <div class="bhead"><small>3분 만에 찾기</small><h2>몇 가지만 골라 주세요</h2><p>답에 맞는 대표 일정을 추려 드려요.</p></div>
    ${Q.map(x=>`<div class="qa"><h3>${x.t}</h3>${x.o.map(([v,l,s])=>`<button class="opt ${findAns[x.k]===v?"on":""}" data-k="${x.k}" data-v="${v}"><b>${l}</b>${s?`<small>${s}</small>`:""}</button>`).join("")}</div>`).join("")}
    <div class="wrap" style="margin:8px 0 24px"><button class="btn pri block" id="go" ${done?"":"disabled style='opacity:.4'"}>맞는 크루즈 보기</button></div>`;
  $app.querySelectorAll(".opt").forEach(b=>b.onclick=()=>{ findAns[b.dataset.k]=b.dataset.v; const y=window.scrollY; viewFind(); window.scrollTo(0,y); });
  const go=document.getElementById("go"); if(go) go.onclick=()=>{ if(!done) return; location.hash=`#/explore?who=${findAns.who}&len=${findAns.len}&far=${findAns.far}`; };
}

/* ---------- 둘러보기 ---------- */
function viewExplore(q){
  if(q.who && WHO[q.who]) findAns.who=q.who;
  const near=["japan","taiwan","sea"];
  let list=ROUTES.filter(r=>{
    if(q.rg && r.rg!==q.rg) return false;
    if(q.who && !fits(r,q.who)) return false;
    if(q.len==="short" && nights(r)>5) return false;
    if(q.len==="long" && nights(r)<7) return false;
    if(q.far==="near" && !near.includes(r.rg)) return false;
    if(q.far==="far" && near.includes(r.rg)) return false;
    return true;
  });
  const chip=(k,v,l)=>{ const on=(q[k]||"")===v; const nq={...q}; if(v) nq[k]=v; else delete nq[k]; return `<a class="chip ${on?"on":""}" href="#/explore?${new URLSearchParams(nq)}">${l}</a>`; };
  $app.innerHTML = `<section class="sec"><div class="eyebrow">Explore</div><h2>크루즈 둘러보기</h2><p class="lead">대표 일정 ${list.length}개 · 가격은 참고용 추정 범위예요.</p>
    <div class="chips">${chip("rg","","전체 지역")}${Object.entries(REGIONS).map(([k,g])=>chip("rg",k,g.n)).join("")}</div>
    <div class="chips">${chip("who","","모임 · 전체")}${Object.entries(WHO).map(([k,w])=>chip("who",k,w.e+" "+w.n)).join("")}</div>
    <div class="chips">${chip("len","","기간 · 전체")}${chip("len","short","3~5박")}${chip("len","long","7박")}</div>
    <div class="list">${list.length? list.map(cruiseCard).join("") : `<div class="empty">조건에 맞는 일정이 없어요.<br>필터를 하나 풀어 보세요.<br><br><a class="btn out" href="#/explore">필터 초기화</a></div>`}</div>
    <div class="note" style="margin:16px 0">찾는 일정이 없나요? 원하는 지역·날짜를 스칼렛에게 말씀해 주시면 실제 출항편을 찾아 드려요. <a class="lnk" href="#/ports">기항지로 찾기 ›</a> · <a href="${CHAT_URL}" target="_blank" rel="noopener" style="color:var(--teal);font-weight:700">카카오톡 문의 ›</a></div>
  </section>${footer()}`;
}

/* ---------- 크루즈 상세 ---------- */
function viewCruise(r){
  const fp=fromPrice(r), n=nights(r), ms=r.months.map(m=>m+"월").join(" · ");
  $app.innerHTML = `<div class="dhero"><img src="${r.img||REGIONS[r.rg].img}" alt=""><div class="in"><p>${esc(REGIONS[r.rg].n)} · ${n}박 ${n+1}일</p><h1>${esc(r.t)}</h1><p>${esc(r.line)} · ${esc(r.ship)}</p></div></div>
  <a class="back" href="#/explore?rg=${r.rg}">‹ ${esc(REGIONS[r.rg].n)} 일정 목록</a>
  <div class="wrap">
    <div class="facts"><div class="fact"><small>기간</small><b>${n}박 ${n+1}일</b></div><div class="fact"><small>기항지</small><b>${r.days.filter((c,i)=>isTourDay(r,i)).length}곳</b></div><div class="fact"><small>해상일</small><b>${r.days.filter(c=>c==="-").length}일</b></div></div>
    <div class="hl">${esc(r.hl)}</div>
    <div class="box" style="margin:0 0 12px"><h3>운항 시기</h3><p style="font-size:14px">${ms}</p><p style="font-size:12px;color:var(--mute);margin-top:4px">해마다 운항 달과 선박이 바뀔 수 있어요.</p></div>
    <div class="box" style="margin:0 0 12px"><h3>1인 크루즈 예상 (2인 1실, 항만세·팁 포함)</h3>
      ${Object.entries(CABINS).map(([k,c])=>{ const lo=r.tier[0]*c.m[0]*n+COST[r.rg].tax[0]+2*n, hi=r.tier[1]*c.m[1]*n+COST[r.rg].tax[1]+2.6*n; return `<div class="row"><span>${c.n}</span><b style="color:var(--amber)">${rng(lo,hi)}</b></div>`; }).join("")}
      <p style="font-size:11.5px;color:var(--mute);margin-top:8px">${PRICE_BASIS} 참고 범위 · 항공·호텔 별도 · 실제 요금은 상담 시 확인</p></div>
    <h3 style="color:var(--deep);margin:18px 0 10px">날짜별 일정 (예시)</h3>${mapSvg(r.days,"card")}
    <div class="tl">${r.days.map((c,i)=>dayItem(r,c,i,null)).join("")}</div>
    <div style="height:90px"></div>
  </div>
  <div class="bar"><div class="in"><div class="sum"><small>이 크루즈로 내 여행 만들기</small><b>${rng(fp[0],fp[1])}~</b></div><a class="btn pri" href="#/build/${r.id}/1">플랜 짜기 ›</a></div></div>`;
}
function dayItem(r,c,i,tour){
  const last=r.days.length-1;
  if(c==="-") return `<div class="tli sea"><div class="d">${i+1}일차</div><b>종일 항해</b><p>바다 위의 하루 — 수영장·스파·공연을 마음껏</p></div>`;
  const P=PORTS[c];
  const when = i===0? "승선 · 오후 출항" : i===last? "아침 하선" : P.cruising? "선상 관람" : "기항";
  let extra="";
  if(tour){
    extra = `<span class="badge">${TOUR_TYPES[tour].n}</span>`;
  }
  const plan = (tour==="ship") ? `<div class="plan"><div class="tip">🎫 선사 투어는 출발 전 선사 앱·홈페이지에서 고르고, 종류가 많아 상담 때 일행에 맞는 코스를 골라 드려요.</div></div>` : ((tour==="free"||tour==="private") && P.plan) ? `<div class="plan">${P.plan.map(([t,x])=>`<div><span>${t}</span><span>${esc(x)}</span></div>`).join("")}${P.tip?`<div class="tip">💡 ${esc(P.tip)}</div>`:""}</div>` : "";
  return `<div class="tli"><div class="d">${i+1}일차 · ${when}</div><b>${esc(P.n)}</b> <small style="color:var(--mute);font-size:12px">${esc(P.c)}</small>${extra}<p>${esc(P.d)}</p>${plan}</div>`;
}

/* ---------- 지도 (해안선: Natural Earth · 뱃길: searoute) ---------- */
function mapSvg(days, cls){
  const real=days.filter(c=>c!=="-"); if(!real.length || typeof LAND==="undefined") return "";
  const g=PORTS[real[0]].grp, my=la=>-Math.log(Math.tan(Math.PI/4+la*Math.PI/360))*180/Math.PI, at=c=>[PORTS[c].lon*100, my(PORTS[c].lat)*100];
  let line=""; const all=real.map(at);
  for(let i=1;i<real.length;i++){ const a=real[i-1], b=real[i]; if(a===b) continue; const L=leg(a,b), pts=L? L.pts:[at(a),at(b)]; all.push(...pts); line+="M"+pts.map(p=>p.map(Math.round).join(" ")).join("L"); }
  const xs=all.map(p=>p[0]), ys=all.map(p=>p[1]), x0=Math.min(...xs), x1=Math.max(...xs), y0=Math.min(...ys), y1=Math.max(...ys);
  let w=Math.max(x1-x0,250)*1.35, h=Math.max(y1-y0,150)*1.45; if(w/h<1.5) w=h*1.5; else h=w/1.5;
  const X=(x0+x1)/2-w/2, Y=(y0+y1)/2-h/2, u=w/100, seen=new Set(real), placed=[];
  const dots=[...seen].map(c=>{ const [px,py]=at(c), lab=portName(c), lw=lab.length*3.6*u, right=px+lw+4*u<X+w; let ly=py+1.2*u;
    const l=right?px:px-lw-3*u, rr=right?px+lw+3*u:px;
    for(let k=0;k<6 && placed.some(q=>Math.abs(q[1]-ly)<4*u && q[0]<rr && q[2]>l);k++) ly+=4*u;
    placed.push([l,ly,rr]);
    return `<circle cx="${px}" cy="${py}" r="${1.3*u}" class="dot"/><text x="${right?px+2.4*u:px-2.4*u}" y="${ly}" font-size="${3.6*u}" stroke-width="${.9*u}" text-anchor="${right?"start":"end"}">${esc(lab)}</text>`; }).join("");
  return `<svg class="map ${cls||""}" viewBox="${X} ${Y} ${w} ${h}" role="img" aria-label="뱃길 지도: ${esc(days.map(portName).join(", "))}"><rect x="${X}" y="${Y}" width="${w}" height="${h}" class="water"/><path d="${LAND[g]}" class="land"/><path d="${line}" class="lane" stroke-width="${.7*u}" stroke-dasharray="${1.6*u} ${1.1*u}"/>${dots}</svg>`;
}

/* ---------- 기항지로 찾기 ---------- */
const pick={ rg:"japan", ports:[], home:"" };
function viewPorts(q){
  if(q.rg && REGIONS[q.rg] && q.rg!==pick.rg){ pick.rg=q.rg; pick.ports=[]; pick.home=""; }
  const P=REGION_PORTS[pick.rg]; if(!P.home.includes(pick.home)) pick.home=P.home[0];
  const m=matchRoutes(pick.ports).slice(0,4), days=pick.ports.length? autoRoute(pick.home,pick.ports):null;
  $app.innerHTML=`<section class="sec"><div class="eyebrow">Ports of call</div><h2>가고 싶은 기항지부터 골라요</h2><p class="lead">누르기만 하면 맞는 크루즈를 찾고, 날짜 순서까지 맞춰 드려요.</p>
    <div class="chips">${Object.entries(REGIONS).map(([k,g])=>`<a class="chip ${pick.rg===k?"on":""}" href="#/ports?rg=${k}">${esc(g.n)}</a>`).join("")}</div>
    <div class="pgrid">${P.ports.map(c=>{ const p=PORTS[c], on=pick.ports.includes(c); return `<button class="pcard ${on?"on":""}" data-p="${c}" aria-pressed="${on}"><b>${esc(portName(c))}</b><small>${esc(p.c)} · ${NEAR[p.near]}</small><span>${esc((p.see||[]).slice(0,2).join(" · "))}</span></button>`; }).join("")}</div>
    ${days? `<h3 class="sub" id="pres">고른 ${pick.ports.length}곳이 들어간 대표 일정</h3>
      ${m.length? `<div class="list">${m.map(x=>`<a class="mrow" href="#/cruise/${x.r.id}"><b>${esc(x.r.t)}</b><span class="hit">${x.hit.length}곳 일치</span><small>${x.hit.map(portName).map(esc).join(", ")} · ${nights(x.r)}박</small></a>`).join("")}</div>`:`<p class="lead">딱 맞는 대표 일정은 아직 없어요. 아래에서 직접 짜 보세요.</p>`}
      <h3 class="sub">이 기항지로 직접 짜기</h3>
      <div class="box flat"><label class="fl">배 타는 곳<select id="phome">${P.home.map(h=>`<option value="${h}" ${pick.home===h?"selected":""}>${esc(portName(h))}</option>`).join("")}</select></label>
        ${mapSvg(days)}<div class="route" style="margin:10px 0">${routeLine({days})}</div><p class="tiny">가까운 순서로 놓고, 하룻밤에 못 가는 구간엔 바다 위의 날을 넣었어요. ${days.length-1}박 ${days.length}일. 기항지는 배마다 정해져 있어서, 상담 때 가장 비슷한 실제 배를 찾아 드려요.</p>
        <button class="btn pri block" id="pgo" style="margin-top:12px">이 순서로 여행 짜기 ›</button></div>`:`<div class="note" style="margin:16px 0">한 곳만 골라도 돼요. 세 곳에서 다섯 곳쯤 고르면 일주일 안팎의 일정이 나와요.</div>`}
  </section>${footer()}${days? `<div style="height:80px"></div><div class="bar"><div class="in"><div class="sum"><small>고른 기항지 ${pick.ports.length}곳</small><b>${pick.ports.map(portName).map(esc).join(", ")}</b></div><button class="btn pri" id="psee">결과 보기 ↓</button></div></div>`:""}`;
  const see=document.getElementById("psee"); if(see) see.onclick=()=>window.scrollTo({top:document.getElementById("pres").getBoundingClientRect().top+window.scrollY-70,behavior:"smooth"});
  const again=()=>{ const y=window.scrollY; viewPorts({}); window.scrollTo(0,y); };
  $app.querySelectorAll("[data-p]").forEach(b=>b.onclick=()=>{ const c=b.dataset.p,i=pick.ports.indexOf(c); if(i>=0) pick.ports.splice(i,1); else if(pick.ports.length<9) pick.ports.push(c); else return toast("기항지는 9곳까지 고를 수 있어요"); again(); });
  const h=document.getElementById("phome"); if(h) h.onchange=()=>{ pick.home=h.value; again(); };
  const go=document.getElementById("pgo"); if(go) go.onclick=()=>{ const id=P.base.id; st=newState(id, findAns.who); st.days=days; st.tours={}; days.forEach((c,i)=>{ if(isTourDay({days},i)) st.tours[i]="free"; }); const f=rt(st).fly?1:0; st.fl=st.pre=st.post=f; location.hash=`#/build/${id}/1`; };
}

/* ---------- 플랜 만들기 ---------- */
const STEPS=["일행·날짜·객실","일정·기항지","집에서 집까지","선택 옵션","실수 검사"];
const LV={ err:"⛔", warn:"⚠️", todo:"✏️", ok:"✅" };
function checkRows(cs, rid, names){
  return cs.map(c=>`<div class="ck ${c.lv}"><i>${LV[c.lv]}</i><div><b>${esc(c.t)}</b>${c.d?`<p>${esc(c.d)}</p>`:""}${names&&names.length>1&&c.who&&c.who.length&&c.who.length<names.length?`<small>${c.who.map(i=>esc(names[i])).join(", ")}</small>`:""}</div>${rid&&c.st&&c.lv!=="ok"?`<a href="#/build/${rid}/${c.st}">고치기</a>`:""}</div>`).join("");
}
function checkHead(cs){ const n=k=>cs.filter(c=>c.lv===k).length; return `<div class="ckh"><div class="${n("err")?"bad":"good"}"><b>${n("err")}</b>꼭 고치기</div><div><b>${n("warn")}</b>확인하기</div><div><b>${n("todo")}</b>안 적은 것</div></div>`; }
function dayItems(){ const r=rt(st); return r.days.map((c,i)=>({c, tour:st.tours[i], tm:st.tm&&st.tm[i]})); }
function setItems(a){
  st.days=a.map(x=>x.c); st.tours={}; st.tm={};
  a.forEach((x,i)=>{ if(isTourDay(st,i)){ st.tours[i]=x.tour||"free"; if(x.tm) st.tm[i]=x.tm; } });
  if(!R[st.r].my && st.days.join()===R[st.r].days.join()) delete st.days;
}
let adding=false, openG=0;
const kstToday=()=>new Date(Date.now()+9*36e5).toISOString().slice(0,10);
function step1(r){
  const ms=upcomingMonths();
  return `<div class="box"><h3>누구와, 어떤 모임으로 가세요?</h3><div class="chipwrap">${Object.entries(WHO).map(([k,w])=>`<button class="chip ${st.w===k?"on":""}" data-act="who" data-v="${k}">${w.e} ${w.n}</button>`).join("")}</div></div>
    <div class="box"><h3>인원</h3>
      ${stepper("a","성인","만 12세 이상",1,80)}${stepper("k","어린이","3·4번째 침대 요금 적용 가정",0,20)}
      ${st.a+st.k>=8? `<p class="tiny teal">👥 ${st.a+st.k}명 단체 — 일정 객실 수 이상이면 단체 요금·혜택을 주는 선사가 많아요. 기준은 선사마다 달라 상담 때 확인해 드려요.</p>`:""}</div>
    ${WHO[st.w].g? `<div class="box"><h3>모임 요청사항 <small class="thin">· 상담 때 전달돼요</small></h3><div class="chipwrap">${GROUP_REQ.map(v=>`<button class="chip ${(st.req||[]).includes(v)?"on":""}" data-act="req" data-v="${esc(v)}">${esc(v)}</button>`).join("")}</div></div>`:""}
    <div class="box"><h3>배 타는 날짜</h3>
      <label class="fl">날짜를 아시면<input type="date" data-in="dd" value="${st.dd||""}" min="${kstToday()}"></label>
      <p class="tiny" id="ddl">${st.dd? ymdLabel(st.dd)+"에 타서 "+ymdLabel(addDays(st.dd,nights(r)))+"에 내려요.":"아직 모르시면 아래에서 달만 골라도 돼요."}</p>
      <div class="chipwrap" style="margin-top:10px">${ms.map(x=>`<button class="chip ${st.m===x.k?"on":""}" data-act="m" data-v="${x.k}" ${r.months.includes(x.m)?"":"disabled"}>${x.y!==ms[0].y && x.m===1? x.y+"년 ":""}${x.m}월</button>`).join("")}</div>
      ${r.my?"":`<p class="tiny">흐린 달은 이 일정이 보통 운항하지 않는 달이에요.</p>`}</div>
    <div class="box"><h3>객실</h3><div class="cabins">${Object.entries(CABINS).map(([k,c])=>`<button class="cab ${st.cab===k?"on":""}" data-act="cab" data-v="${k}"><img src="${c.img}" alt=""><div><b>${c.n}</b><p>${c.d}</p></div></button>`).join("")}</div></div>`;
}
function step2(r){
  const last=r.days.length-1, inn=new Set(r.days);
  return `<div class="box">${mapSvg(r.days)}
      <p class="tiny">${nights(r)}박 ${nights(r)+1}일${r.edited||r.my? " · 직접 고친 일정이에요. 기항지는 배마다 정해져 있어서 상담 때 가장 비슷한 실제 배를 찾아 드려요.":" · 대표 일정 예시예요."}</p>
      ${r.edited&&!r.my? `<button class="mini" data-act="reset">처음 일정으로 되돌리기</button>`:""}</div>
    <div class="box"><h3>날짜별 일정</h3>
      ${r.days.map((c,i)=>{ const P=c==="-"?null:PORTS[c], tour=isTourDay(r,i), tm=(st.tm&&st.tm[i])||["",""], d=st.dd? ymdLabel(addDays(st.dd,i)):(i+1)+"일차";
        const ctl=(i>0&&i<last)? `<span class="ctl"><button data-act="up" data-i="${i}" ${i===1?"disabled":""} aria-label="${esc(portName(c))} 앞으로">↑</button><button data-act="down" data-i="${i}" ${i===last-1?"disabled":""} aria-label="${esc(portName(c))} 뒤로">↓</button><button data-act="del" data-i="${i}" aria-label="${esc(portName(c))} 빼기">×</button></span>`:"";
        return `<div class="port"><div class="ph"><div><small>${d}${i===0?" · 배 타는 날":i===last?" · 배에서 내리는 날":""}</small><b>${c==="-"? "바다 위의 날":esc(P.n)}</b></div>${ctl}</div>
          ${i===0? `<label class="fl">승선 마감 시간 (티켓에 적힌 시간)<input type="time" data-in="bo" value="${st.bo||""}"></label><p class="tiny">안 적으면 보통 권하는 ${EX.board} 도착으로 계산해요.</p>`:""}
          ${i===last? `<label class="fl">배에서 내리는 시간<input type="time" data-in="dt" value="${st.dt||""}"></label><p class="tiny">안 적으면 ${EX.off} 예시로 계산해요.</p>`:""}
          ${P&&i>0&&i<last? `<div class="desc">${esc(P.d)} <em>${NEAR[P.near]}</em></div>`:""}
          ${tour? `<div class="g2"><label>도착<input type="time" data-in="t0" data-i="${i}" value="${tm[0]}"></label><label>돌아오는 마감<input type="time" data-in="t1" data-i="${i}" value="${tm[1]}"></label></div>
          <div class="seg">${Object.entries(TOUR_TYPES).map(([k,t])=>`<button class="${st.tours[i]===k?"on":""}" data-act="tour" data-i="${i}" data-v="${k}">${k==="private"&&st.a+st.k>=12?"전용 버스":t.n}</button>`).join("")}</div>`:""}</div>`; }).join("")}
      <div class="addrow"><button class="btn out" data-act="adding">${adding?"닫기":"＋ 기항지 넣기"}</button><button class="btn out" data-act="addsea">＋ 바다 위의 날</button></div>
      ${adding? `<div class="chipwrap addp">${REGION_PORTS[r.rg].ports.filter(c=>!inn.has(c)).map(c=>`<button class="chip" data-act="addp" data-v="${c}">${esc(portName(c))}</button>`).join("")}</div>`:""}
      ${r.edited? `<button class="mini" data-act="auto">가까운 순서로 다시 맞추기</button>`:""}</div>
    <div class="note">${Object.entries(TOUR_TYPES).map(([k,t])=>`<b>${t.n}</b> — ${t.d}`).join("<br>")}</div>
    <div class="note">👥 ${esc(WHO[st.w].tip)}</div>`;
}
function step3(r){
  if(!st.g || !st.g.length) st.g=[newParty(st, "", st.a+st.k)];
  const last=r.days.length-1, n0=portName(r.days[0]), nL=portName(r.days[last]), out=abroad(r.days[0]), back=abroad(r.days[last]);
  openG=Math.min(openG, st.g.length-1);
  const dv=o=>st.dd&&o!==undefined? addDays(st.dd,o):"";
  const flight=(g,k,t,z0,z1,d0)=>`<h4>${t}</h4><div class="g2"><label>편명<input type="text" maxlength="12" data-g="${k}.no" value="${esc(g[k].no)}" placeholder="항공권 그대로"></label><label>출발 날짜<input type="date" data-g="${k}.d" value="${g[k].d||dv(d0)}" ${st.dd?"":"disabled"}></label><label>출발 (${z0})<input type="time" data-g="${k}.t" value="${g[k].t}"></label><label>도착 (${z1})<input type="time" data-g="${k}.a" value="${g[k].a}"></label></div>
    <div class="row"><div>다음 날 도착<small>밤 비행기거나 미주에서 돌아올 때</small></div><button class="toggle ${g[k].x?"on":""}" data-act="fx" data-v="${k}" aria-label="다음 날 도착"></button></div>`;
  return `<div class="box"><div class="row"><div>${r.fly? "항공 포함하기<small>비행기 시간까지 넣어 집에서 집까지 맞춰요</small>":esc(n0)+"항까지 교통비 포함<small>"+esc(n0)+"에 사시면 끄세요</small>"}</div><button class="toggle ${st.fl?"on":""}" data-act="fl" aria-label="항공·교통 포함"></button></div>
      ${stepper("pre","승선 전 "+esc(n0)+" 숙박",r.fly?"비행기가 늦어도 안전하게 전날 도착":"멀리서 오시면 전날 도착이 편해요",0,4)}
      ${stepper("post","하선 후 "+esc(nL)+" 숙박","내리는 날 이동이 빠듯할 때",0,4)}
      ${st.dd?"":`<p class="tiny">✏️ <a class="lnk" href="#/build/${st.r}/1">배 타는 날짜</a>를 먼저 정하면 비행기 날짜도 자동으로 맞춰져요.</p>`}</div>
    <div class="note">사는 곳이 다른 분들은 <b>일행을 나눠</b> 적어 주세요. 완성하면 한 팀씩 따로 보낼 수 있어요. 적은 내용은 이 휴대폰과, 직접 보내는 링크에만 들어가요.</div>
    ${st.g.map((g,i)=>{ const F=flightDays(st,g), nm=partyName(g,i);
      if(i!==openG) return `<button class="box gclosed" data-act="openg" data-i="${i}"><b>${esc(nm)} · ${g.n}명</b><small>${esc(g.hm||"출발지 미입력")}</small><i>열기 ›</i></button>`;
      return `<div class="box gopen"><div class="ph"><h3>${esc(nm)}</h3>${st.g.length>1? `<button class="mini" data-act="delg" data-i="${i}">이 일행 빼기</button>`:""}</div>
        <div class="g2"><label>이름·호칭<input type="text" maxlength="20" data-g="nm" value="${esc(g.nm)}" placeholder="예: 김OO님 부부"></label><label>인원<input type="number" inputmode="numeric" min="1" max="80" data-g="n" value="${g.n}"></label></div>
        <h4>🏠 집에서 ${st.fl&&out?"공항":esc(n0)+"항"}까지</h4>
        <div class="g2"><label>출발하는 곳<input type="text" maxlength="30" data-g="hm" value="${esc(g.hm)}" placeholder="예: 수원 영통"></label><label>걸리는 시간(분)<input type="number" inputmode="numeric" min="0" max="720" step="5" data-g="mv" value="${g.mv||""}" placeholder="예: 90"></label></div>
        <div class="chipwrap">${Object.entries(MOVES).map(([k,v])=>`<button class="chip sm ${g.md===k?"on":""}" data-act="md" data-v="${k}">${v}</button>`).join("")}</div>
        ${st.fl&&(out||back)? `<label class="fl" style="margin-top:12px">한국에서 이용할 공항<select data-g="ap">${Object.entries(AIRPORTS).map(([k,v])=>`<option value="${k}" ${g.ap===k?"selected":""}>${v}</option>`).join("")}</select></label>`:""}
        ${st.fl&&out? flight(g,"f1","✈️ 가는 비행기","한국 시각","현지 시각",F.out)+`<label class="fl">도착 공항에서 시내·항구까지(분)<input type="number" inputmode="numeric" min="0" max="600" step="5" data-g="tr" value="${g.tr||""}" placeholder="안 적으면 ${(HOME_AIR[r.days[0]]||[0,90])[1]}분으로 넉넉히"></label>`:""}
        ${st.pre>0||F.pre>0? `<label class="fl">🏨 승선 전 호텔<input type="text" maxlength="40" data-g="h1" value="${esc(g.h1)}" placeholder="호텔 이름"></label>`:""}
        ${st.post>0||F.post>0? `<label class="fl">🏨 하선 후 호텔<input type="text" maxlength="40" data-g="h2" value="${esc(g.h2)}" placeholder="호텔 이름"></label>`:""}
        ${st.fl&&back? flight(g,"f2","✈️ 돌아오는 비행기","현지 시각","한국 시각",F.back):""}
        <label class="fl">이 일행에게 남길 말<textarea maxlength="200" rows="2" data-g="nt" placeholder="예: 매일 드시는 약 꼭 챙기세요. 공항에서 만나요.">${esc(g.nt)}</textarea></label></div>`; }).join("")}
    <div style="margin:0 16px"><button class="btn out block" data-act="addg">＋ 따로 출발하는 일행 추가</button></div>
    <div class="box" id="live">${liveCheck()}</div>`;
}
function viewBuild(rid, step, q){
  if(!st || st.r!==rid || st.one) st=newState(rid, findAns.who);
  const r=rt(st); let body="";
  step=Math.min(Math.max(step||1,1),STEPS.length);
  if(step===1) body=step1(r);
  if(step===2) body=step2(r);
  if(step===3) body=step3(r);
  if(step===4) body=`<div class="box"><h3>있으면 좋은 선택 옵션</h3>${Object.entries(EXTRAS).map(([k,e])=>`<div class="row"><div>${e.n}<small>${e.d}</small></div><button class="toggle ${st.x[k]?"on":""}" data-act="x" data-v="${k}" aria-label="${e.n}"></button></div>`).join("")}</div>
    <div class="box"><h3>예상 예산 <small class="thin">· 선택 · 상담 때 이 안에서 맞춰 드려요</small></h3>
      <div class="seg" style="margin-bottom:8px;grid-template-columns:1fr 1fr"><button class="${st.bt!=="t"?"on":""}" data-act="bt" data-v="p">1인 기준</button><button class="${st.bt==="t"?"on":""}" data-act="bt" data-v="t">전체 기준</button></div>
      <div style="display:flex;align-items:center;gap:8px"><input type="text" inputmode="numeric" maxlength="6" data-in="bud" value="${st.bud||""}" placeholder="예: 300" style="flex:1"><span>만원</span></div>
      <p id="budHint" class="tiny teal">${budHintHtml()}</p></div>
    <div class="box"><h3>플랜 이름</h3><input type="text" maxlength="30" data-in="nm" value="${esc(st.nm)}" placeholder="예: OO고 32회 동창 크루즈 · 엄마 칠순 크루즈"></div>`;
  if(step===5){ const cs=checkAll(st);
    body=`<div class="box">${checkHead(cs)}<p class="tiny">${cs.some(c=>c.lv==="err")? "빨간 표시는 그대로 두면 배나 비행기를 놓칠 수 있어요. 먼저 고쳐 주세요.":"큰 실수는 없어요. 안 적은 시간은 티켓을 받은 뒤 채워도 돼요."}</p>${checkRows(cs,rid,parties(st).map(partyName))}</div>${entryBox(st)}`; }
  const cc=calc(st);
  $app.innerHTML = `<div class="has-bar"><div class="prog">${STEPS.map((x,i)=>`<a href="#/build/${rid}/${i+1}" class="${i<step?"on":""}" aria-label="${i+1}단계 ${x}"></a>`).join("")}</div>
    <a class="back" href="${step>1?`#/build/${rid}/${step-1}`: r.my? "#/ports":`#/cruise/${rid}`}">‹ ${step>1? "이전 단계":r.my?"기항지 고르기":"크루즈 정보"}</a>
    <div class="bhead"><small>${step} / ${STEPS.length} · ${esc(r.t)}</small><h2>${STEPS[step-1]}</h2></div>
    ${body}
    <div class="note">금액은 ${PRICE_BASIS}을 바탕으로 한 참고용 추정 범위예요. 실제 요금·운항은 상담 시 확인해 드려요.</div>
  </div>
  <div class="bar"><div class="in"><div class="sum"><small>총 예상 (${cc.pax}명)</small><b id="barsum">${rng(cc.lo,cc.hi)}</b></div>
    ${step<STEPS.length? `<a class="btn pri" href="#/build/${rid}/${step+1}">다음 ›</a>` : `<button class="btn pri" id="finish">플랜 완성 ›</button>`}</div></div>`;
  bindBuild(rid, step);
}
function homeTimes(s,g){ const H=buildTrip(s,g).flatMap(d=>d.ev.filter(e=>e.k==="home").map(e=>({...e,d}))); return [H[0], H.length>1? H[H.length-1]:null]; }
function whenText(e,none){ return e&&e.t? (e.d.date? ymdLabel(e.d.date)+" ":"")+e.t+(e.ex?" (예시)":"") : none; }
function liveCheck(){
  const g=st.g[openG], [a,z]=homeTimes(st,g), cs=checkTrip(st,g).filter(c=>c.st===3&&c.lv!=="ok"), no="시간을 적으면 나와요";
  return `<h3>${esc(partyName(g,openG))} 계산 결과</h3><div class="hhs"><div class="hh"><small>🏠 집에서 나가는 시간</small><b>${whenText(a,no)}</b></div><div class="hh"><small>🏠 집에 도착하는 시간</small><b>${whenText(z,no)}</b></div></div>${checkRows(cs)}`;
}
function entryBox(s){ const L=entryList(s); return L.length? `<div class="box"><h3>나라별 준비 서류</h3>${L.map(e=>`<div class="ent"><b>${e.hot?"❗ ":""}${esc(e.t)}</b><p>${esc(e.d)}</p><a href="${e.u}" target="_blank" rel="noopener">공식 누리집 열기 ›</a></div>`).join("")}<p class="tiny">2026년 12월에 확인한 내용이에요. 제도가 자주 바뀌니 출발 한 달 전과 일주일 전에 한 번 더 봐 주세요.</p></div>`:""; }
function budHintHtml(){ if(!st.bud) return "적어 주시면 그 예산 안에서 객실·항공·투어를 골라 드려요."; const f=budFit(st,calc(st)); return esc(budText(st))+(f? " · "+esc(f.msg):""); }
function stepper(k,label,sub,min,max){
  return `<div class="row"><div>${label}<small>${sub}</small></div><div class="stepper"><button data-act="dec" data-k="${k}" data-min="${min}" aria-label="${label} 줄이기">−</button><b>${st[k]}</b><button data-act="inc" data-k="${k}" data-max="${max}" aria-label="${label} 늘리기">+</button></div></div>`;
}
function addParty(){
  const all=st.a+st.k, sum=()=>st.g.reduce((x,y)=>x+y.n,0), f=st.g[0];
  if(sum()>=all && st.g[openG].n>1) st.g[openG].n-=1;
  st.g.push({...newParty(st,"",Math.max(1,all-sum())), f1:{...f.f1}, f2:{...f.f2}, h1:f.h1, h2:f.h2, tr:f.tr}); openG=st.g.length-1;
  toast("첫 일행의 비행기와 호텔을 가져왔어요. 다르면 고쳐 주세요");
}
function bindBuild(rid, step){
  const rerender=()=>{ const y=window.scrollY; viewBuild(rid, step); window.scrollTo(0,y); };
  /* 글자·시간 칸은 화면을 다시 그리지 않고 값만 저장 — 다음 칸으로 넘어갈 때 끊기지 않게 */
  $app.querySelectorAll("[data-in]").forEach(el=>el.onchange=el.oninput=()=>{ const k=el.dataset.in, v=el.value, i=el.dataset.i;
    if(k==="nm"||k==="bo"||k==="dt") st[k]=v;
    if(k==="bud"){ const n=v.replace(/[^0-9]/g,""); if(n!==v) el.value=n; st.bud=+n||0; document.getElementById("budHint").innerHTML=budHintHtml(); }
    if(k==="t0"||k==="t1"){ st.tm=st.tm||{}; const a=st.tm[i]||["",""]; a[k==="t0"?0:1]=v; st.tm[i]=a; }
    if(k==="dd"){ st.dd=_ymd(v); if(st.dd){ st.m=v.slice(0,7); document.getElementById("ddl").textContent=ymdLabel(v)+"에 타서 "+ymdLabel(addDays(v,nights(rt(st))))+"에 내려요."; $app.querySelectorAll('[data-act=m]').forEach(b=>b.classList.toggle("on",b.dataset.v===st.m)); } }
  });
  $app.querySelectorAll("[data-g]").forEach(el=>el.onchange=el.oninput=()=>{ const g=st.g[openG], [a,b]=el.dataset.g.split("."), v=el.type==="number"? Math.max(0,Math.round(+el.value)||0):el.value;
    if(b) g[a][b]=v; else g[a]= a==="n"? Math.max(1,v):v;
    if(a==="ap" && openG===0) st.ap=v;
    if(b==="d" && openG===0){ const F=flightDays(st,g); if(a==="f1"&&F.pre>=0&&F.pre<=7) st.pre=F.pre; if(a==="f2"&&F.post>=0&&F.post<=7) st.post=F.post; }
    document.getElementById("live").innerHTML=liveCheck(); });
  $app.querySelectorAll("[data-act]").forEach(el=>el.onclick=()=>{
    const a=el.dataset.act, i=+el.dataset.i, v=el.dataset.v, k=el.dataset.k;
    if(a==="who"){ st.w=v; st.a=WHO[v].a; st.k=WHO[v].k; if(st.g&&st.g.length===1) st.g[0].n=st.a+st.k; }
    if(a==="req"){ st.req=st.req||[]; const j=st.req.indexOf(v); if(j>=0) st.req.splice(j,1); else st.req.push(v); }
    if(a==="m"){ st.m=v; if(st.dd&&st.dd.slice(0,7)!==v) st.dd=""; }
    if(a==="cab") st.cab=v;
    if(a==="bt") st.bt=v;
    if(a==="fl") st.fl=st.fl?0:1;
    if(a==="tour") st.tours[i]=v;
    if(a==="x") st.x[v]=st.x[v]?0:1;
    if(a==="dec"||a==="inc"){ st[k]= a==="dec"? Math.max(+el.dataset.min,st[k]-1):Math.min(+el.dataset.max,st[k]+1);
      if((k==="a"||k==="k")&&st.g&&st.g.length===1) st.g[0].n=st.a+st.k;
      if((k==="pre"||k==="post")&&st.g) st.g.forEach(g=>{ g[k==="pre"?"f1":"f2"].d=""; }); }
    if(a==="up"||a==="down"){ const L=dayItems(), j=a==="up"?i-1:i+1; [L[i],L[j]]=[L[j],L[i]]; setItems(L); }
    if(a==="del"){ const L=dayItems(); L.splice(i,1); setItems(L); }
    if(a==="adding") adding=!adding;
    if(a==="addp"||a==="addsea"){ const L=dayItems(); if(L.length>=22) return toast("더 넣을 수 없어요"); L.splice(L.length-1,0,{c:a==="addsea"?"-":v}); setItems(L); adding=false; toast((a==="addsea"?"바다 위의 날":portName(v))+" 추가! 마지막 날 앞에 넣었어요"); }
    if(a==="auto"){ const L=dayItems(), by=Object.fromEntries(L.map(x=>[x.c,x])); setItems(autoRoute(L[0].c, L.slice(1,-1).map(x=>x.c).filter(c=>c!=="-"), L[L.length-1].c).map(c=>c==="-"?{c}:by[c])); }
    if(a==="reset"){ const n=newState(rid,st.w); delete st.days; st.tours=n.tours; st.tm={}; }
    if(a==="openg") openG=i;
    if(a==="md") st.g[openG].md= st.g[openG].md===v? "":v;
    if(a==="fx"){ const f=st.g[openG][v]; f.x=f.x?0:1; }
    if(a==="addg"){ if(st.g.length>=20) return toast("일행은 20팀까지예요"); addParty(); }
    if(a==="delg"){ st.g.splice(i,1); openG=0; if(st.g.length===1) st.g[0].n=st.a+st.k; }
    rerender();
  });
  const f=document.getElementById("finish"); if(f) f.onclick=()=>{ location.hash="#/plan"; };
}

/* ---------- 집에서 집까지 시간표 ---------- */
function sunLine(d){
  if(!d.date||!d.port||d.port==="-"||typeof SunCalc==="undefined") return ""; const P=PORTS[d.port], t=SunCalc.getTimes(new Date(d.date+"T12:00:00Z"),P.lat,P.lon).sunset;
  return isNaN(t)? "" : `<span class="sun">🌇 해 지는 시각 ${new Intl.DateTimeFormat("ko-KR",{timeZone:P.tz,hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(t)}</span>`;
}
function dayCard(d, today){
  return `<article class="day ${today?"today":""}" id="d${d.off}"><header><div><small>${d.date? ymdLabel(d.date)+" · ":""}${d.label}${today?" · 오늘":""}</small><h3>${esc(d.title)}</h3></div><button class="mini" data-day="${d.off}">이 날만 보내기</button></header>
    ${d.ev.map(e=>`<div class="ev ${e.key?"key":""} ${e.todo?"todo":""}"><span class="tt">${e.t||""}${e.ex&&e.t?"<small>예시</small>":""}</span><i>${EV_ICON[e.k]||"·"}</i><div><b>${esc(e.b)}</b>${e.p?`<p>${esc(e.p)}</p>`:""}${e.plan?`<ol>${e.plan.map(x=>`<li>${esc(x)}</li>`).join("")}</ol>`:""}</div></div>`).join("")}${sunLine(d)}</article>`;
}
function bindDays(s,g,url){ $app.querySelectorAll("[data-day]").forEach(b=>b.onclick=()=>{ const d=buildTrip(s,g).find(x=>x.off===+b.dataset.day); send(dayText(d)+"\n\n자세히 보기: "+url+"/"+d.off, d.title+" 일정"); }); }
/* 휴대폰이면 카톡·문자를 고르는 창, 컴퓨터면 복사 */
function send(text, title){
  const cp=()=>copy(text,"복사했어요. 채팅창에 붙여넣어 보내 주세요");
  if(navigator.share && /Android|iPhone|iPad/i.test(navigator.userAgent)) navigator.share({title,text}).catch(e=>{ if(e.name!=="AbortError") cp(); }); else cp();
}
function baseUrl(){ return location.href.split("#")[0]; }
function partyUrl(s,i){ return baseUrl()+"#/t/"+enc(partyPlan(s,i)); }
function partyText(s,i){
  const g=parties(s)[i], [a,z]=homeTimes(s,g), no="시간 미정";
  return [`[${partyName(g,i)}] ${planTitle(s)}`,`🏠 집에서 출발: ${whenText(a,no)}`,`🚢 배 타는 날: ${s.dd?ymdLabel(s.dd):monthLabel(s.m)} ${portName(rt(s).days[0])}`,`🏠 집에 도착: ${whenText(z,no)}`,...(g.nt?[`💬 ${g.nt}`]:[]),"",`날짜별 시간표와 준비물: ${partyUrl(s,i)}`].join("\n");
}
function saveIcs(s,g,nm){
  if(!s.dd) return toast("배 타는 날짜를 먼저 정해 주세요");
  const a=document.createElement("a"); a.href=URL.createObjectURL(new Blob([icsFor(s,g)],{type:"text/calendar"})); a.download="크루즈일정_"+nm.replace(/[^\w가-힣]/g,"")+".ics"; document.body.appendChild(a); a.click(); a.remove(); toast("받은 파일을 열면 일정과 알림이 달력에 들어가요");
}
function showQr(url,nm){
  let svg=""; if(url.length<=1100) try{ const q=qrcode(0,"L"); q.addData(url); q.make(); svg=q.createSvgTag({cellSize:4,margin:8,scalable:true}); }catch(e){}
  if(!svg) return toast("내용이 길어 QR로는 어려워요. 링크로 보내 주세요");
  const sh=document.createElement("div"); sh.className="sheet"; sh.innerHTML=`<div class="sheet-in" role="dialog" aria-label="QR 코드"><h3>${esc(nm)} 일정 QR</h3><p class="tiny">옆에 있는 분이 휴대폰 카메라로 비추면 바로 열려요.</p><div class="qr">${svg}</div><button class="btn out block">닫기</button></div>`;
  document.body.appendChild(sh); sh.onclick=e=>{ if(e.target===sh||e.target.tagName==="BUTTON") sh.remove(); };
}

/* ---------- 완성 플랜 ---------- */
const sent=new Set(); let viewG=0;
function viewPlan(shared){
  const s=st, r=rt(s), cc=calc(s), gs=parties(s);
  viewG=Math.min(viewG,gs.length-1);
  const maxHi=Math.max(...cc.items.map(i=>i.hi)), cs=checkAll(s), names=gs.map(partyName), T=buildTrip(s,gs[viewG]), total=T[T.length-1].off-T[0].off+1;
  $app.innerHTML = `
  ${shared? `<div class="note" style="margin-top:14px">누군가 공유한 크루즈 플랜이에요. 마음에 들면 저장하거나 고쳐서 내 플랜으로 만들 수 있어요.</div>`:""}
  <div class="card-share" id="shareCard">
    <div class="ph"><img src="${r.img||REGIONS[r.rg].img}" alt=""></div>
    <div class="in"><span class="mark">ÉCLAT PASSAGE · MY CRUISE PLAN</span>
      <h2>${esc(planTitle(s))}</h2>
      <div class="meta">${esc(r.line)} ${esc(r.ship)} · ${s.dd? ymdLabel(s.dd)+" 승선":monthLabel(s.m)} · 총 ${total}일<br>${WHO[s.w].e} ${esc(WHO[s.w].n)} · 성인 ${s.a}${s.k?` · 어린이 ${s.k}`:""} · ${CABINS[s.cab].n}</div>
      <div class="route">${routeLine(r)}</div>
      <div class="tot"><div><small>총 예상 경비 (참고용 범위)</small><b>${rng(cc.lo,cc.hi)}</b><small>1인 약 ${rng(cc.per[0],cc.per[1])}</small>${s.bud? `<small>내 예산 ${esc(budText(s))}</small>`:""}</div><div class="by">크루즈마스터<br>스칼렛</div></div>
    </div>
  </div>

  <div class="actions">
    <button class="btn deep" id="aSave">${shared? "내 플랜으로 저장":"이 기기에 저장"}</button>
    <button class="btn out" id="aLink">전체 링크 복사</button>
    <button class="btn out" id="aImg">이미지로 저장</button>
    <a class="btn out" href="#/build/${r.id}/1">고치기</a>
  </div>

  <section class="sec"><h2>실수 검사</h2><p class="lead">집에서 나가 집에 돌아올 때까지 빠진 것을 찾았어요.</p>
    <div class="box flat">${checkHead(cs)}${checkRows(cs.filter(c=>c.lv==="err"),r.id,names)}<details><summary>나머지 ${cs.filter(c=>c.lv!=="err").length}개 보기</summary>${checkRows(cs.filter(c=>c.lv!=="err"),r.id,names)}</details></div></section>

  <section class="sec"><h2>한 팀씩 따로 보내기</h2><p class="lead">받는 분에게는 그 팀의 출발지, 비행기, 시간표와 준비물만 보여요. 경비와 다른 팀 내용은 안 보여요.</p>
    <div class="list">${gs.map((g,i)=>`<div class="snd"><b>${esc(partyName(g,i))} · ${g.n}명${sent.has(i)?' <em>보냄 ✓</em>':""}</b><small>${esc(g.hm||"출발지 미입력")} 출발</small>
      <div class="sb"><button class="btn kakao" data-send="${i}">카톡·문자로 보내기</button><a class="btn out" href="#/t/${enc(partyPlan(s,i))}">받는 화면</a><button class="btn out" data-qr="${i}">QR</button></div></div>`).join("")}</div>
    ${gs.length<2 && s.a+s.k>1? `<p class="tiny">집이 다른 분들이 있으면 <a class="lnk" href="#/build/${r.id}/3">일행 나누기</a>에서 팀을 더해 주세요.</p>`:""}</section>

  <section class="sec"><h2>집에서 집까지 시간표</h2><p class="lead">'예시'가 붙은 시간은 티켓을 받으면 꼭 바꿔 주세요.</p>
    ${gs.length>1? `<div class="chips">${gs.map((g,i)=>`<button class="chip ${i===viewG?"on":""}" data-vg="${i}">${esc(partyName(g,i))}</button>`).join("")}</div>`:""}
    ${mapSvg(r.days,"card")}
    <div class="days">${T.map(d=>dayCard(d)).join("")}</div>
    <div class="note" style="margin:12px 0">👥 ${esc(WHO[s.w].tip)}</div></section>

  <div class="cta"><h3>이 플랜, 실제 요금으로 받아 보세요</h3>
    <p>버튼을 누르면 플랜 내용이 복사되고 스칼렛의 카카오톡 채팅이 열려요. 붙여넣기만 하면 원하는 달의 실제 출항편·객실 요금·항공을 찾아 드려요.</p>
    <button class="btn kakao block" id="aKakao">💬 스칼렛에게 상담받기</button></div>

  <section class="sec"><h2>예상 경비</h2><p class="lead">${cc.pax}명 기준 · 단위 만원 · 참고용 범위</p>
    <div class="box" style="margin:0"><div class="bud">${cc.items.map(i=>`<div class="bi"><div class="t"><span>${i.name}<small>${esc(i.sub)}</small></span><span>${rng(i.lo,i.hi)}</span></div><div class="b"><span style="width:${Math.max(4,i.hi/maxHi*100)}%"></span></div></div>`).join("")}</div>
    <div class="total"><span>합계</span><b>${rng(cc.lo,cc.hi)}</b></div></div>
    ${s.bud? `<div class="note" style="margin:12px 0">💰 <b>내 예산</b> ${esc(budText(s))}<br>${esc(budFit(s,cc).msg)}</div>`:""}
    <div class="note" style="margin:12px 0">이 금액은 ${PRICE_BASIS}을 바탕으로 계산한 <b>추정 범위</b>이며 실제 판매가·예약 가능 여부가 아니에요. 환율·출발일·객실 위치·프로모션에 따라 달라지고, 비자·여행자보험·개인 쇼핑은 포함하지 않았어요.</div>
  </section>
  ${footer()}`;
  document.getElementById("aSave").onclick=savePlan;
  document.getElementById("aLink").onclick=()=>copy(shareUrl(), "공유 링크를 복사했어요");
  document.getElementById("aImg").onclick=saveImage;
  document.getElementById("aKakao").onclick=toKakao;
  $app.querySelectorAll("[data-send]").forEach(b=>b.onclick=()=>{ const i=+b.dataset.send; if(checkTrip(s,gs[i]).some(c=>c.lv==="err") && !confirm("꼭 고쳐야 할 것이 남아 있어요. 이대로 보낼까요?")) return; send(partyText(s,i), partyName(gs[i],i)+" 크루즈 일정"); sent.add(i); const h=b.closest(".snd").querySelector("b"); if(!h.querySelector("em")) h.insertAdjacentHTML("beforeend"," <em>보냄 ✓</em>"); });
  $app.querySelectorAll("[data-qr]").forEach(b=>b.onclick=()=>showQr(partyUrl(s,+b.dataset.qr),partyName(gs[+b.dataset.qr],+b.dataset.qr)));
  $app.querySelectorAll("[data-vg]").forEach(b=>b.onclick=()=>{ viewG=+b.dataset.vg; const y=window.scrollY; viewPlan(shared); window.scrollTo(0,y); });
  bindDays(s,gs[viewG],partyUrl(s,viewG));
}

/* ---------- 받는 분 화면 (한 팀만) ---------- */
const PACK=["여권 원본 (사진으로도 한 장 찍어 두기)","승선권과 짐에 달 방 번호표 출력","선사 앱에 로그인해 두기","보조배터리는 1인 2개까지, 부치는 짐 말고 손가방에","매일 먹는 약과 멀미약","해외에서 쓸 수 있는 카드와 현지 돈 조금","휴대폰 로밍이나 유심 (바다 위는 배 와이파이)","여행자보험 가입","정찬에 입을 단정한 옷 한 벌","가벼운 겉옷 (배 안은 냉방이 세요)"];
function viewParty(s, code, off){
  const g=parties(s)[0], r=rt(s), T=buildTrip(s,g), nm=partyName(g,0), today=kstToday(), left=T[0].date? diffDays(T[0].date,today):null;
  const key="scarlett_chk_"+code.slice(-24); let done={}; try{ done=JSON.parse(localStorage.getItem(key)||"{}")||{}; }catch(e){}
  const list=[...entryList(s).map(e=>({t:e.t,d:e.d,u:e.u})),...PACK.map(t=>({t}))], cs=checkTrip(s,g).filter(c=>c.lv==="err"||c.lv==="warn");
  $app.innerHTML=`<div class="phead"><span class="mark">ÉCLAT PASSAGE · TRAVEL SCHEDULE</span><h1>${esc(nm)} 여행 시간표</h1><p>${esc(planTitle(s))}</p>
      <div class="dday">${left===null? "날짜 미정" : left>0? "출발까지 "+left+"일" : T.some(d=>d.date===today)? "여행 중":"다녀온 여행"}</div>
      <p>${T[0].date? ymdLabel(T[0].date)+" 집에서 출발 → "+ymdLabel(T[T.length-1].date)+" 집에 도착":monthLabel(s.m)}</p></div>
    ${g.nt? `<div class="note say">💬 ${esc(g.nt)}</div>`:""}
    <div class="actions noprint"><button class="btn deep" id="pCal">휴대폰 달력에 넣기</button><button class="btn out" id="pPrint">종이로 출력</button></div>
    ${cs.length? `<div class="box"><h3>떠나기 전에 꼭 확인</h3>${checkRows(cs)}</div>`:""}
    <section class="sec"><h2>날짜별 시간표</h2><p class="lead">시간은 모두 그 나라 현지 시각이에요. '예시'는 티켓과 선내 신문의 시간으로 바꿔 봐 주세요.</p>
      ${mapSvg(r.days,"card")}<div class="days">${T.map(d=>dayCard(d,!!d.date&&d.date===today)).join("")}</div></section>
    <div class="box"><h3>준비물 <small class="thin" id="pcount"></small></h3>${list.map((x,i)=>`<label class="pk"><input type="checkbox" data-pk="${i}" ${done[x.t]?"checked":""}><span>${esc(x.t)}${x.d?`<small>${esc(x.d)} <a href="${x.u}" target="_blank" rel="noopener">공식 누리집 ›</a></small>`:""}</span></label>`).join("")}</div>
    <div class="box sos"><h3>🆘 배를 놓쳤거나 길을 잃었을 때</h3><ol><li>선내 신문에 적힌 <b>항구 대리점(Port Agent) 전화번호</b>로 먼저 전화해요. 내리기 전에 신문을 사진으로 찍어 두세요.</li><li>여권을 잃어버렸거나 위급하면 <b>영사콜센터 <a href="tel:+82232100404">+82-2-3210-0404</a></b> (24시간).</li><li>함께 온 분과 스칼렛에게 지금 있는 곳을 사진으로 보내요.</li></ol></div>
    <div class="cta noprint"><h3>궁금한 게 있으면 저에게</h3><p>크루즈마스터 스칼렛이 직접 답해 드려요.</p><a class="btn kakao block" href="${CHAT_URL}" target="_blank" rel="noopener">💬 스칼렛에게 물어보기</a></div>${footer()}`;
  const cnt=()=>{ document.getElementById("pcount").textContent=$app.querySelectorAll("[data-pk]:checked").length+" / "+list.length; }; cnt();
  $app.querySelectorAll("[data-pk]").forEach(b=>b.onchange=()=>{ done[list[b.dataset.pk].t]=b.checked?1:0; try{ localStorage.setItem(key,JSON.stringify(done)); }catch(e){} cnt(); });
  document.getElementById("pCal").onclick=()=>saveIcs(s,g,nm);
  document.getElementById("pPrint").onclick=()=>window.print();
  bindDays(s,g,baseUrl()+"#/t/"+code);
  const t=/^-?\d+$/.test(off||"")? document.getElementById("d"+off) : $app.querySelector(".day.today"); if(t) setTimeout(()=>t.scrollIntoView({block:"start"}),60);
}

function shareUrl(){ const {_id,savedAt,...s}=st; return baseUrl()+"#/p/"+enc(s); }
function savePlan(){
  const a=getSaved(); const id = st._id || ("p"+Date.now().toString(36));
  const s={...st, _id:id}; st=s;
  const i=a.findIndex(x=>x._id===id); const row={...s, savedAt:Date.now()};
  if(i>=0) a[i]=row; else a.unshift(row);
  if(setSaved(a.slice(0,30))) toast("이 기기에 저장했어요 · 내 플랜에서 다시 볼 수 있어요"); else toast("이 브라우저에선 저장이 안 돼요. 링크 복사를 이용해 주세요");
}
function summaryText(){
  const s=st, r=rt(s), cc=calc(s), gs=parties(s);
  return [`[크루즈 플랜 상담 요청]`, `· ${planTitle(s)}`, `· ${r.t} (${r.line} ${r.ship})`, `· 시기: ${s.dd? s.dd.slice(0,4)+"년 "+ymdLabel(s.dd)+" 승선":monthLabel(s.m)}`,
    `· 모임: ${WHO[s.w].n} / 성인 ${s.a}${s.k?`, 어린이 ${s.k}`:""}`, `· 객실: ${CABINS[s.cab].n}`,
    ...((s.req&&s.req.length)? [`· 요청사항: ${s.req.join(", ")}`]:[]),
    `· 항공: ${s.fl? (r.fly? AIRPORTS[s.ap]+" 출발":portName(r.days[0])+"항 교통 포함") : "불필요"} / 호텔: 승선 전 ${s.pre}박, 하선 후 ${s.post}박`,
    ...(s.bud? [`· 예상 예산: ${budText(s)}`]:[]),
    ...(r.edited? [`· 원하는 기항지: ${r.days.map(portName).join(" → ")}`]:[]),
    ...(gs.length>1? [`· 따로 출발하는 팀: ${gs.map((g,i)=>partyName(g,i)+" "+g.n+"명"+(g.hm?"("+g.hm+")":"")).join(", ")}`]:[]),
    `· 플래너 예상: ${rng(cc.lo,cc.hi)}`, `· 플랜 보기: ${shareUrl()}`].join("\n");
}
function copy(text, msg){
  const done=()=>toast(msg);
  if(navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, ()=>fallback());
  else fallback();
  function fallback(){ const t=document.createElement("textarea"); t.value=text; t.style.position="fixed"; t.style.opacity="0"; document.body.appendChild(t); t.select(); try{document.execCommand("copy"); done();}catch(e){ prompt("아래 내용을 복사해 주세요", text); } t.remove(); }
}
function toKakao(){
  const text=summaryText();
  const sh=document.createElement("div"); sh.className="sheet";
  sh.innerHTML=`<div class="sheet-in" role="dialog" aria-label="카카오톡 상담">
    <h3>스칼렛에게 이 플랜 보내기</h3>
    <ol><li><b>복사하고 카톡 열기</b>를 누르면 아래 내용이 복사되고 스칼렛 채널 채팅방이 열려요.</li><li>채팅 입력칸을 길게 눌러 <b>붙여넣기</b> → 보내기.</li></ol>
    <textarea readonly>${esc(text)}</textarea>
    <button class="btn kakao block" id="kGo">💬 복사하고 카톡 열기</button>
    <button class="btn out block" id="kClose" style="margin-top:8px">닫기</button></div>`;
  document.body.appendChild(sh);
  const close=()=>sh.remove();
  sh.onclick=e=>{ if(e.target===sh) close(); };
  sh.querySelector("#kClose").onclick=close;
  sh.querySelector("#kGo").onclick=()=>{ copy(text,"복사했어요 · 채팅창에 붙여넣어 보내 주세요"); setTimeout(()=>{ window.open(CHAT_URL,"_blank","noopener"); close(); },500); };
}
function saveImage(){
  if(!window.html2canvas){ toast("잠시 후 다시 눌러 주세요"); return; }
  const el=document.getElementById("shareCard"); toast("이미지를 만드는 중…");
  html2canvas(el,{scale:2,useCORS:true,backgroundColor:"#04465A"}).then(cv=>{
    cv.toBlob(b=>{
      const name="크루즈플랜_"+rt(st).t.replace(/\s+/g,"")+".png";
      const file=new File([b],name,{type:"image/png"});
      if(navigator.canShare && navigator.canShare({files:[file]})){ navigator.share({files:[file], title:"내 크루즈 플랜"}).catch(()=>{}); return; }
      const a=document.createElement("a"); a.href=URL.createObjectURL(b); a.download=name; document.body.appendChild(a); a.click(); a.remove();
      toast("이미지를 저장했어요");
    });
  }).catch(()=>toast("이미지 저장에 실패했어요. 화면 캡처를 이용해 주세요"));
}

/* ---------- 스칼렛 견적서 (상담사가 보낸 링크) ---------- */
function viewQuote(Q){
  const s=Q.p, r=rt(s), tot=quoteTotal(Q), pax=s.a+s.k;
  const expired = Q.vd && new Date(Q.vd+"T23:59:59") < new Date();
  $app.innerHTML = `
  <div class="card-share" id="shareCard">
    <div class="ph"><img src="${r.img||REGIONS[r.rg].img}" alt=""></div>
    <div class="in"><span class="mark">ÉCLAT PASSAGE · QUOTATION</span>
      <h2>${esc(planTitle(s))}</h2>
      <div class="meta">${esc(r.t)} · ${esc(r.line)} ${esc(r.ship)}<br>${s.dd? s.dd.slice(0,4)+"년 "+ymdLabel(s.dd)+" 승선":monthLabel(s.m)} · ${WHO[s.w].e} ${esc(WHO[s.w].n)} · 성인 ${s.a}${s.k?` · 어린이 ${s.k}`:""} · ${CABINS[s.cab].n}</div>
      <div class="tot"><div><small>스칼렛 견적 합계</small><b>${won(tot)}</b><small>1인 약 ${won(tot/pax)}</small></div><div class="by">크루즈마스터<br>스칼렛</div></div>
    </div>
  </div>
  ${expired? `<div class="note" style="border-color:var(--amber);color:var(--amber)">유효기한(${esc(Q.vd)})이 지난 견적이에요. 요금이 바뀌었을 수 있으니 다시 문의해 주세요.</div>`:""}
  ${Q.nt? `<div class="cta" style="margin-top:4px"><h3>스칼렛이 드리는 말씀</h3><p style="white-space:pre-line;margin-bottom:0">${esc(Q.nt)}</p></div>`:""}
  <section class="sec"><h2>견적 내역</h2><p class="lead">발행 ${esc(Q.dt||"")}${Q.vd? " · 유효기한 "+esc(Q.vd):""}</p>
    <div class="box" style="margin:0"><div class="bud">${Q.it.map(i=>`<div class="bi"><div class="t"><span>${esc(i.n)}${i.m?`<small>${esc(i.m)}</small>`:""}</span><span>${won(+i.a||0)}</span></div></div>`).join("")}</div>
    <div class="total"><span>합계 (${pax}명)</span><b>${won(tot)}</b></div></div>
    ${Q.inc? `<div class="box" style="margin:12px 0 0"><h3>포함</h3><p style="font-size:13.5px;white-space:pre-line">${esc(Q.inc)}</p></div>`:""}
    ${Q.exc? `<div class="box" style="margin:12px 0 0"><h3>불포함</h3><p style="font-size:13.5px;white-space:pre-line">${esc(Q.exc)}</p></div>`:""}
    <div class="note" style="margin:12px 0">요금은 선사·항공 좌석 상황과 환율에 따라 바뀔 수 있어요. 예약 확정 전 카카오톡 대화에서 최종 금액을 다시 확인해 드려요.</div>
  </section>
  <div class="actions"><button class="btn out" id="qImg">이미지로 저장</button><a class="btn out" href="#/p/${enc(s)}">일정 자세히 보기</a></div>
  <div class="cta"><h3>이 견적으로 진행할까요?</h3><p>궁금한 점이나 바꾸고 싶은 부분을 편하게 말씀해 주세요.</p><a class="btn kakao block" href="${CHAT_URL}" target="_blank" rel="noopener">💬 스칼렛에게 답장하기</a></div>
  ${footer()}`;
  st=s; document.getElementById("qImg").onclick=saveImage;
}

/* ---------- 내 플랜 ---------- */
function savedRow(s){
  s=clean(s); if(!s) return ""; const r=rt(s), cc=calc(s);
  return `<div class="sv"><img src="${r.img||REGIONS[r.rg].img}" alt=""><a class="t" href="#/p/${enc(s)}"><b>${esc(planTitle(s))}</b><small>${s.dd? ymdLabel(s.dd):monthLabel(s.m)} · ${CABINS[s.cab].n} · ${rng(cc.lo,cc.hi)}</small></a><button class="del" data-del="${s._id}">삭제</button></div>`;
}
function viewSaved(){
  const a=getSaved();
  $app.innerHTML = `<section class="sec"><div class="eyebrow">My plans</div><h2>내 플랜</h2><p class="lead">이 기기 브라우저에 저장된 플랜이에요. 다른 기기에서 보려면 링크를 복사해 두세요.</p>
    <div class="list">${a.length? a.map(savedRow).join("") : `<div class="empty">아직 저장한 플랜이 없어요.<br><br><a class="btn pri" href="#/find">첫 플랜 만들기</a></div>`}</div></section>${footer()}`;
  $app.querySelectorAll("[data-del]").forEach(b=>b.onclick=()=>{ if(!confirm("이 플랜을 지울까요?")) return; setSaved(getSaved().filter(x=>x._id!==b.dataset.del)); viewSaved(); toast("지웠어요"); });
}

render();
})();
