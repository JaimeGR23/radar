/* ---------------- views ---------------- */
function setView(v){
  state.view=v; lsSet("radar.view",v);
  try{ history.replaceState(null,"",v==="overview"?location.pathname:"#"+v); }catch{}
  $("#ml-q").placeholder=L2("Buscar empresa, persona o asunto…","Search company, person or subject…");
  for(const t of document.querySelectorAll(".tab")) t.setAttribute("aria-selected",String(t.dataset.view===v));
  if(v!=="chat") state.lastMain=v;
  for(const id of ["overview","calendar","apps","mail","jobs","prep","notes","insights","profile"]) $("#view-"+id).hidden=(state.lastMain!==id);
  $("#shell").classList.toggle("chat-open",v==="chat");
  if(v==="chat") setTimeout(()=>$("#ch-input").focus(),50);
  renderAll();
}
function renderAll(){
  if(state.lastMain==="overview") renderOverview();
  if(state.lastMain==="calendar") renderCal();
  if(state.lastMain==="apps") renderBoard();
  if(state.lastMain==="insights") renderInsights();
  if(state.lastMain==="jobs") renderJobs();
  if(state.lastMain==="notes") renderNotes();
  if(state.lastMain==="mail") renderMail();
  const cm=$("#cnt-mail"), tm=topMail(), lw=chatsWaiting().length; if(cm){ cm.textContent=String(tm.length+lw||""); cm.classList.toggle("hot",!!lw||tm.some(g=>g.wait)); }
  if(state.lastMain==="prep") renderPrep();
  if(state.lastMain==="profile") renderProfile();
  const cp=$("#cnt-prep"); if(cp) cp.textContent=state.loaded?String(openTopics().length||""):"";
  const cn=$("#cnt-notes"); if(cn) cn.textContent=state.notes.length?String(state.notes.length):"";
  const cj=$("#cnt-jobs"); if(cj) cj.textContent=state.jobsLoaded?String(openJobs().filter(isTop).length||""):"";
  const ca=$("#cnt-apps"); if(ca) ca.textContent=state.loaded?String([...state.apps.values()].filter(a=>OPEN_ST.includes(a.status)).length):"";
  const ce=$("#cnt-events"); if(ce) ce.textContent=state.loaded?String(upcoming().filter(e=>!e.virtual&&e.kind!=="followup").length||""):"";
  const ow=$("#rh-owner"); if(ow){ const n=(state.search?.name||state.profile?.name||"").split(" ")[0]; ow.replaceChildren(h("i",{text:(n[0]||"?").toUpperCase()}),n||L2("Tu perfil","Your profile")); ow.title=L2("Tu perfil","Your profile"); }
  const nb=$("#notify"), bell=!!(state.reminders?.on||state.alerts?.on); nb.setAttribute("aria-pressed",String(bell)); nb.title=bell?L2("Notificaciones: encendidas","Notifications: on"):L2("Notificaciones: apagadas","Notifications: off"); nb.setAttribute("aria-label",nb.title);
  if(openDrawerApp) renderDrawer();
}

function renderOverview(){
  const apps=[...state.apps.values()], up=upcoming();
  const nextTimed=up.find(e=>isTimed(e)&&e.kind!=="followup"&&e.kind!=="deadline");
  const nc=$("#next-card"); nc.replaceChildren(); nc.onclick=null; nc.style.cursor="";
  if(!state.loaded) nc.append(h("div",{class:"label",text:T("loading")}),h("div",{class:"when",text:T("loadingApps")}));
  else if(state.feat.setup){ nc.append(h("div",{class:"label",text:L2("Empieza aquí","Start here")}),h("div",{class:"when",text:L2("Dime qué trabajo buscas","Say what job you want")}),h("div",{class:"muted",text:L2("Son unos minutos. Después las ofertas aparecen solas.","It takes a few minutes. Then the postings come by themselves.")})); nc.style.cursor="pointer"; nc.onclick=()=>setView("profile"); }
  else if(nextTimed){
    const a=appOf(nextTimed),s=new Date(nextTimed.start),e=evEnd(nextTimed);
    nc.append(h("div",{class:"label",text:`${T("nextUp")} · ${T("k_"+nextTimed.kind)}`}),
      h("div",{class:"when",text:`${fmtDay(s,{month:"short"})}, ${hm(s)}–${hm(e)}`}),
      h("div",{class:"who",text:evLabel(nextTimed)+(a&&nextTimed.title&&!nextTimed.title.includes(a.company)?` · ${a.company}`:"")}),
      h("div",{class:"meta"},h("span",{class:"countdown",text:relTime(s)}),nextTimed.with?h("span",{text:nextTimed.with}):null,nextTimed.where?h("span",{text:nextTimed.where}):null));
    nc.style.cursor="pointer"; nc.onclick=()=>openEvent(nextTimed.id);
  } else nc.append(h("div",{class:"label",text:T("nextUp")}),h("div",{class:"when",text:T("nothingScheduled")}),h("div",{class:"muted",text:T("nothingScheduledSub")}));

  const open=apps.filter(a=>OPEN_ST.includes(a.status)), inter=apps.filter(a=>a.status==="interview"||a.status==="offer");
  const last30=apps.filter(a=>a.status!=="drafted"&&daysSince(a.date)!=null&&daysSince(a.date)<=30);
  const sent=apps.filter(a=>a.status!=="drafted"&&/^\d{4}-\d{2}-\d{2}/.test(a.date||"")), answered=sent.filter(replied).length; // the same count as in Insights
  const go=(f)=>()=>{ state.filter=f; setView("apps"); };
  $("#tiles").replaceChildren(...[[inter.length,"tInterview",go("interview")],[open.length,"tOpen",go("open")],[last30.length,"t30",go("all")],[sent.length?Math.round(100*answered/sent.length)+"%":"–","tResp",go("all")]].map(([n,k,fn])=>h("button",{class:"tile",onclick:fn},h("div",{class:"n mono",text:String(n)}),h("div",{class:"t",text:T(k)}))));
  renderWeekStrip(); renderTopJobs();

  const lim=Date.now()+14*86400000, ag=up.filter(e=>evStart(e).getTime()<=lim);
  $("#ag-count").textContent=ag.length?String(ag.length):"";
  const agEl=$("#agenda"); agEl.replaceChildren(); if(!ag.length) agEl.append(h("div",{class:"empty",text:T("noEvents14")}));
  let last="";
  for(const e of ag){
    const s=evStart(e),k=e.date||ymd(s);
    if(k!==last){ agEl.append(h("div",{class:"ag-day",text:e.date?fmtYmd(e.date,{weekday:"long",day:"numeric",month:"long"}):fmtDay(s)})); last=k; }
    agEl.append(h("button",{class:"ag-item k-"+(e.kind||"other"),onclick:()=>openEvent(e.id)},h("span",{class:"ag-time",text:isTimed(e)?`${hm(s)}–${hm(evEnd(e))}`:T("allDay")}),h("span",{},h("div",{class:"ag-title",text:evLabel(e)}),h("div",{class:"ag-sub",text:[T("k_"+e.kind),appOf(e)?.role].filter(Boolean).join(" · ")}))));
  }

  const todo=[],t=todayYmd();
  for(const e of eventsList()) if(e.status==="pending") todo.push({ico:"?",cls:"st-interview",t:`${T("todoSchedule")}: ${evLabel(e)}`,s:e.notes||T("k_"+e.kind),go:()=>openEvent(e.id),o:0});
  for(const e of toReview(7)) todo.push({ico:"?",cls:"st-interview",t:L2("¿Qué tal fue? ","How did it go? ")+evLabel(e),s:L2("Apunta lo que te preguntaron","Write down what they asked"),go:()=>openReview(e),o:0});
  for(const a of open){
    const hasNext=up.some(e=>e.appKey===a.key&&!e.virtual);
    if(a.status!=="drafted"&&!hasNext&&a.followDue&&a.followUp<=addDaysYmd(t,3)){ const late=a.followUp<t; todo.push({ico:late?"!":"→",cls:late?"st-rejected":"st-drafted",t:`${T(late?"todoLate":"todoFollow")}: ${a.company}`,s:`${a.role} · ${fmtYmd(a.followUp)}`,go:()=>openApp(a.key),o:late?1:2}); }
    if(a.status==="drafted") todo.push({ico:"✎",cls:"st-drafted",t:`${T("todoDraft")}: ${a.company}`,s:a.role,go:()=>openApp(a.key),o:3});
    if(a.deadline&&a.deadline>=t&&a.deadline<=addDaysYmd(t,10)) todo.push({ico:"⏳",cls:"st-rejected",t:`${T("todoDeadline")}: ${a.company}`,s:fmtYmd(a.deadline),go:()=>openApp(a.key),o:1});
  }
  const staleN=apps.filter(isStale).length;
  if(staleN) todo.push({ico:"…",cls:"st-withdrawn",t:T("todoStale",staleN),s:T("todoStaleSub"),go:()=>{ state.filter="stale"; state.appsMode="table"; setView("apps"); },o:4});
  for(const c of chatsWaiting()) todo.push({ico:"in",cls:"st-drafted",t:L2(`Responder en LinkedIn a ${c.name}`,`Answer ${c.name} on LinkedIn`),s:c.say||(chatState(c)==="new"?L2("Mensaje nuevo: pega la conversación para verla aquí","New message: paste the conversation to see it here"):""),go:()=>{ setView("mail"); setTimeout(()=>$("#ml-li")?.scrollIntoView({block:"start"}),50); },o:-1});
  for(const g of topMail().filter(g=>g.wait)) todo.push({ico:"@",cls:"st-drafted",t:L2(`Responder a ${g.name}`,`Answer ${g.name}`),s:g.say,go:()=>openTalk(g.wait.id),o:-1});
  todo.sort((x,y)=>x.o-y.o);
  $("#todo-count").textContent=todo.length?String(todo.length):"";
  $("#todo").replaceChildren(...(todo.length?todo.slice(0,14).map(x=>h("button",{class:"todo-item",onclick:x.go},h("span",{class:"todo-ico "+x.cls,text:x.ico}),h("span",{style:"min-width:0"},h("div",{style:"font-weight:600",text:x.t}),h("div",{class:"ag-sub clamp2",text:x.s})))):[h("div",{class:"empty",text:T("nothingTodo")})]));

  const order=["drafted","applied","interview","offer","hired","rejected","no_response","withdrawn"];
  const counts=Object.fromEntries(order.map(s=>[s,apps.filter(a=>a.status===s||(s==="no_response"&&a.status==="offer_declined")).length]));
  const max=Math.max(1,...Object.values(counts));
  const col={drafted:"var(--amber)",applied:"var(--slate)",interview:"var(--accent)",offer:"var(--good)",hired:"var(--good)",rejected:"var(--bad)",no_response:"var(--faint)",withdrawn:"var(--faint)"};
  $("#funnel").replaceChildren(...order.filter(s=>counts[s]||["drafted","applied","interview","offer","rejected"].includes(s)).map(s=>h("div",{class:"fn-row"},h("span",{text:stLabel(s)}),h("div",{class:"fn-bar"},h("span",{style:`width:${(100*counts[s]/max).toFixed(1)}%;background:${col[s]}`})),h("span",{class:"mono",style:"text-align:right",text:String(counts[s])}))));

  const acts=[]; for(const a of apps) for(const n of datedNotes(a.notes).slice(-3)) acts.push({...n,text:niceNote(n.text),a});
  acts.sort((x,y)=>y.date.localeCompare(x.date));
  $("#activity").replaceChildren(...(acts.length?acts.slice(0,8).map(x=>h("button",{class:"act-item",style:"border:0;background:none;text-align:left;padding:0",onclick:()=>openApp(x.a.key)},h("span",{class:"mono faint",style:"font-size:12px",text:fmtYmd(x.date,{day:"numeric",month:"short"})}),h("span",{},h("b",{text:x.a.company+" "}),h("span",{class:"muted",text:x.text.length>150?x.text.slice(0,150)+"…":x.text})))):[h("div",{class:"empty",text:T("noActivity")})]));
}

/* calendar */
const H0=7,H1=23,PXH=44;
function weekStartYmd(date){ const t=ymd(date); const wd=DAYS.indexOf(wdOfYmd(t)); return addDaysYmd(t,-((wd+6)%7)); }
function renderCal(){
  $("#cal-mode-week").setAttribute("aria-pressed",String(state.cal.mode==="week"));
  $("#cal-mode-month").setAttribute("aria-pressed",String(state.cal.mode==="month"));
  const body=$("#cal-body"); body.replaceChildren();
  state.cal.mode==="week"?renderWeek(body):renderMonth(body);
  if(!state.finder) initFinder();
}
function renderWeek(body){
  const start=weekStartYmd(state.cal.anchor),days=[...Array(7)].map((_,i)=>addDaysYmd(start,i)),today=todayYmd();
  $("#cal-title").textContent=`${fmtYmd(days[0],{day:"numeric",month:"short"})} – ${fmtYmd(days[6],{day:"numeric",month:"long",year:"numeric"})}`;
  const grid=h("div",{class:"week"}); grid.append(h("div",{class:"wk-h"}));
  for(const d of days) grid.append(h("div",{class:"wk-h"+(d===today?" today":"")},h("span",{class:"muted",text:fmtYmd(d,{weekday:"short"})}),h("b",{text:String(parseYmd(d).d)}),(state.avail.daysOff||[]).includes(d)?h("span",{class:"wk-off",text:L2("día libre","day off")}):hoursOf(d)!==wdOfYmd(d)?h("span",{class:"wk-off",title:L2("Semana con un día libre: horario de un día normal de trabajo","A week with a day off: a normal workday's hours"),text:L2("horario normal","normal hours")}):null));
  const hours=h("div",{class:"wk-hours"}); for(let x=H0;x<H1;x++) hours.append(h("div",{text:`${x}:00`})); grid.append(hours);
  const total=(H1-H0)*60,pos=m=>((m-H0*60)/total*100);
  for(const d of days){
    const col=h("div",{class:"wk-col",style:`height:${(H1-H0)*PXH}px`,title:T("clickToAdd")}),wd=hoursOf(d);
    const ghost=h("div",{class:"ghost"}); col.append(ghost);
    const minAt=(ev)=>{ const r=col.getBoundingClientRect(); return Math.max(H0*60,Math.min(H1*60-15,Math.round(((ev.clientY-r.top)/r.height*total+H0*60)/15)*15)); };
    col.addEventListener("mousemove",ev=>{ if(ev.target.closest(".ev")){ ghost.style.display="none"; return; } ghost.style.display=""; const m=minAt(ev); ghost.style.top=pos(m)+"%"; ghost.textContent=`${String(Math.floor(m/60)).padStart(2,"0")}:${String(m%60).padStart(2,"0")}`; });
    col.addEventListener("click",ev=>{ if(ev.target.closest(".ev")) return; const m=minAt(ev),{y,mo,dd}={y:parseYmd(d).y,mo:parseYmd(d).m,dd:parseYmd(d).d}; openEventForm({start:zoned(y,mo,dd,Math.floor(m/60),m%60).toISOString(),durationMin:60}); });
    for(const r of (state.avail.windows?.[wd]||[]).map(parseRange).filter(Boolean)){ const a=Math.max(r.a,H0*60),b=Math.min(r.b,H1*60); if(b>a) col.append(h("div",{class:"avail",style:`top:${pos(a)}%;height:${(b-a)/total*100}%`})); }
    for(const r of (state.avail.fixed?.[fixedDay(d)]||[]).map(parseRange).filter(Boolean)){ const a=Math.max(r.a,H0*60),b=Math.min(r.b,H1*60); if(b>a) col.append(h("div",{class:"fixed",style:`top:${pos(a)}%;height:${(b-a)/total*100}%`,title:r.label||T("lgFixed")})); }
    for(const e of eventsList()){
      if(e.status==="cancelled") continue;
      if(isTimed(e)&&ymd(new Date(e.start))===d){
        const s=new Date(e.start),en=evEnd(e),ps=partsIn(s),pe=partsIn(en);
        const a=Math.max(ps.h*60+ps.mi,H0*60),b=Math.min(pe.h*60+pe.mi+(ymd(en)!==d?1440:0),H1*60);
        if(b>a) col.append(h("button",{class:"ev k-"+(e.kind||"other"),style:`top:${pos(a)}%;height:max(22px,${(b-a)/total*100}%)`+(e.status==="done"?";opacity:.55":""),onclick:()=>openEvent(e.id),title:`${hm(s)}–${hm(en)} ${evLabel(e)}`},...((b-a)<45?[h("span",{class:"one",text:`${hm(s)} ${evLabel(e)}`})]:[h("span",{class:"one",text:evLabel(e)}),h("small",{text:`${hm(s)}–${hm(en)}`})])));
      } else if(!isTimed(e)&&e.date===d) col.append(h("button",{class:"ev k-"+(e.kind||"other"),style:"top:0;height:22px",onclick:()=>openEvent(e.id),title:evLabel(e)},h("span",{class:"one",text:evLabel(e)})));
    }
    if(d===today){ const p=partsIn(new Date()),m=p.h*60+p.mi; if(m>H0*60&&m<H1*60) col.append(h("div",{class:"nowline",style:`top:${pos(m)}%`})); }
    grid.append(col);
  }
  body.append(h("div",{class:"week-scroll"},grid));
}
function renderMonth(body){
  const a=partsIn(state.cal.anchor),today=todayYmd();
  $("#cal-title").textContent=new Intl.DateTimeFormat(LOC(),{timeZone:"UTC",month:"long",year:"numeric"}).format(new Date(Date.UTC(a.y,a.m-1,1)));
  const start=weekStartYmd(zoned(a.y,a.m,1,12,0)),grid=h("div",{class:"month"});
  for(let i=1;i<=7;i++) grid.append(h("div",{class:"mh",text:fmtYmd(addDaysYmd("2026-01-04",i),{weekday:"short"})}));
  const byDay=new Map(); for(const e of eventsList()){ if(e.status==="cancelled") continue; const k=e.date||(e.start?ymd(new Date(e.start)):null); if(!k) continue; if(!byDay.has(k)) byDay.set(k,[]); byDay.get(k).push(e); }
  for(let i=0;i<42;i++){
    const d=addDaysYmd(start,i),p=parseYmd(d); if(i>=35&&p.m!==a.m) break;
    const evs=(byDay.get(d)||[]).sort((x,y)=>evStart(x)-evStart(y));
    const freeMin=dayWindows(d).reduce((s,[x,y])=>s+(y-x)/60000,0);
    grid.append(h("div",{class:"md"+(p.m!==a.m?" out":"")+(d===today?" today":"")},
      h("div",{class:"dn"},h("b",{text:String(p.d)}),freeMin&&d>=today?h("span",{class:"free",title:T("freeHours"),text:`${Math.round(freeMin/6)/10}h`}):null),
      ...evs.slice(0,3).map(e=>h("button",{class:"chip k-"+(e.kind||"other"),onclick:()=>openEvent(e.id),title:evLabel(e),text:(isTimed(e)?hm(new Date(e.start))+" ":"")+evLabel(e)})),
      evs.length>3?h("span",{class:"faint",style:"font-size:11px",text:`+${evs.length-3} ${T("more")}`}):null));
  }
  body.append(grid);
}
function initFinder(){
  const t=todayYmd(); $("#f-from").value=addDaysYmd(t,1); $("#f-to").value=addDaysYmd(t,14);
  const tzs=[...new Set([TZ,...TZ_CHOICES])];
  $("#f-tz").replaceChildren(...tzs.map(z=>h("option",{value:z,selected:z===TZ},z===TZ?`${tzCity(z)} (${T("spain")})`:tzCity(z))));
  state.finder={slots:[],text:""};
}
function runFinder(){
  const dur=+$("#f-dur").value,tz=$("#f-tz").value,from=$("#f-from").value,to=$("#f-to").value;
  if(!from||!to||to<from){ toast(T("checkRange")); return; }
  const slots=findSlots({durationMin:dur,from,to}),box=$("#f-slots"); box.replaceChildren();
  if(!slots.length){ box.append(h("div",{class:"empty",text:T("noSlots")})); $("#f-copy").disabled=true; $("#f-text").hidden=true; return; }
  for(const s of slots){
    const rng=(z)=>{ const a=hm(s.earliest,z),b=hm(s.latest,z); return a===b?a:`${a}–${b}`; };
    box.append(h("div",{class:"slot"},h("div",{},h("b",{text:fmtShort(s.earliest)}),h("div",{class:"ag-sub",text:`${T("startAt")} ${rng(TZ)} (${T("spain")})${tz!==TZ?` · ${rng(tz)} ${T("there")}`:""}`})),h("button",{class:"btn small",onclick:()=>openEventForm({start:s.earliest.toISOString(),durationMin:dur,tzOther:tz!==TZ?tz:null})},T("book"))));
  }
  const txt=slotsText(slots,tz,dur); state.finder={slots,text:txt};
  const pre=$("#f-text"); pre.textContent=txt; pre.hidden=false; $("#f-copy").disabled=false;
}
async function copyText(txt,el){ try{ await navigator.clipboard.writeText(txt); toast(T("copied")); }catch{ if(el){ const r=document.createRange(); r.selectNodeContents(el); const s=getSelection(); s.removeAllRanges(); s.addRange(r); } toast(T("selectCopy")); } }

/* applications board */
const nextEventFor=key=>upcoming().find(e=>e.appKey===key)||eventsList().find(e=>e.appKey===key&&e.status==="pending");
function appCard(a){
  const ne=nextEventFor(a.key),ds=daysSince(a.date);
  return h("button",{class:"acard",onclick:()=>openApp(a.key)},
    h("div",{class:"co",text:a.company}),h("div",{class:"ro",text:a.role}),
    ne?h("div",{class:"nextev",text:`${T("k_"+ne.kind)} · ${isTimed(ne)?fmtShort(new Date(ne.start))+" "+hm(new Date(ne.start)):ne.date?fmtYmd(ne.date):T("tbd")}`}):null,
    h("div",{class:"ft"},a.fit!=null?h("span",{class:"fit",text:`${T("fit")} ${a.fit}`}):null,ds!=null?h("span",{text:T("daysAgo",ds)}):null,isStale(a)?h("span",{class:"stale",text:T("quietDays",daysQuiet(a))}):null,!["applied","interview","drafted"].includes(a.status)?statusPill(a.status):null));
}
function renderBoard(){
  renderFilters();
  $("#mode-board").setAttribute("aria-pressed",String(state.appsMode==="board")); $("#mode-table").setAttribute("aria-pressed",String(state.appsMode==="table"));
  $("#board").hidden=state.appsMode!=="board"; $("#tablewrap").hidden=state.appsMode!=="table";
  $("#sort").hidden=state.appsMode==="table";
  if(state.appsMode==="table"){ renderTable(); return; }
  const q=state.q.trim().toLowerCase(); let list=filteredByChip([...state.apps.values()]);
  if(q) list=list.filter(a=>[a.company,a.role,a.notes,a.sector,a.contact].join(" ").toLowerCase().includes(q));
  const s=state.sort; list.sort((x,y)=>s==="fit"?(y.fit??-1)-(x.fit??-1):s==="company"?String(x.company).localeCompare(String(y.company)):String(y.date||"").localeCompare(String(x.date||"")));
  const board=$("#board"); board.replaceChildren();
  if(!state.loaded){ board.append(h("div",{class:"empty",text:T("loadingApps")})); return; }
  for(const [name,sts] of [["lane_active",["interview","offer","hired"]],["lane_applied",["applied"]],["lane_drafted",["drafted"]],["lane_closed",["rejected","no_response","offer_declined","withdrawn"]]]){
    const items=list.filter(a=>sts.includes(a.status)),closed=name==="lane_closed",cap=closed&&!state.showClosed&&!q?6:items.length;
    if(!items.length&&state.filter!=="all") continue;
    const laneColor={lane_active:"var(--accent)",lane_applied:"var(--good)",lane_drafted:"var(--faint)",lane_closed:"var(--bad)"}[name];
    const lane=h("div",{class:"lane"},h("div",{class:"lane-h"},h("span",{class:"lane-dot",style:`color:${laneColor}`}),h("h3",{text:T(name)}),h("span",{class:"mono",text:String(items.length)})));
    for(const a of items.slice(0,cap)) lane.append(appCard(a));
    if(items.length>cap) lane.append(h("button",{class:"more",onclick:()=>{state.showClosed=true;renderBoard();}},T("showRest",items.length-cap)));
    if(!items.length) lane.append(h("div",{class:"empty",style:"padding:6px 4px",text:T("none")}));
    board.append(lane);
  }
}

/* ---- quiet / filters / table ---- */
function lastActivity(a){ let last=a.date?a.date.slice(0,10):""; for(const n of datedNotes(a.notes)) if(n.date>last) last=n.date; return last; }
function daysQuiet(a){ const l=lastActivity(a); return l?daysSince(l):null; }
function isStale(a){ if(!["applied","interview"].includes(a.status)) return false; if(nextEventFor(a.key)) return false; const q=daysQuiet(a); return q!=null&&q>=(a.status==="interview"?21:30); }
function filteredByChip(list){
  const f=state.filter;
  if(f==="open") return list.filter(a=>OPEN_ST.includes(a.status));
  if(f==="interview") return list.filter(a=>["interview","offer","hired"].includes(a.status));
  if(f==="stale") return list.filter(isStale);
  return list;
}
function renderFilters(){
  const apps=[...state.apps.values()];
  const n={open:apps.filter(a=>OPEN_ST.includes(a.status)).length,interview:apps.filter(a=>["interview","offer","hired"].includes(a.status)).length,stale:apps.filter(isStale).length,all:apps.length};
  const chips=["open","interview","stale","all"].map(f=>h("button",{class:"chipf","aria-pressed":String(state.filter===f),onclick:()=>{ state.filter=f; lsSet("radar.filter",f); renderBoard(); }},`${T("f_"+f)} · ${n[f]}`));
  if(state.filter==="stale"&&n.stale){
    const keys=apps.filter(isStale).map(a=>a.key), w=h("span",{class:"inline-confirm",style:"margin-left:auto"});
    const reset=()=>w.replaceChildren(h("button",{class:"btn small",onclick:ask},T("bulkNoResp",keys.length)));
    const ask=()=>w.replaceChildren(h("span",{text:T("sure")}),h("button",{class:"btn small danger",onclick:()=>write(()=>api("/api/apps/bulk",{method:"POST",body:JSON.stringify({keys,patch:{status:"no_response",reason:"30+ days quiet"}})}),T("saved"))},T("bulkYes")),h("button",{class:"btn small",onclick:reset},T("cancel")));
    reset(); chips.push(w);
  }
  $("#filters").replaceChildren(...chips);
}
function renderTable(){
  const q=state.q.trim().toLowerCase(); let list=filteredByChip([...state.apps.values()]);
  if(q) list=list.filter(a=>[a.company,a.role,a.notes,a.sector,a.contact].join(" ").toLowerCase().includes(q));
  const {k,d}=state.tsort;
  const val=(a)=>k==="company"?String(a.company).toLowerCase():k==="role"?String(a.role).toLowerCase():k==="status"?STATUSES.indexOf(a.status):k==="fit"?(a.fit??-1):k==="quiet"?(daysQuiet(a)??-1):k==="next"?(nextEventFor(a.key)?evStart(nextEventFor(a.key))?.getTime()??9e15:9e15):String(a.date||"");
  list.sort((x,y)=>{ const A=val(x),B=val(y); return (A<B?-1:A>B?1:0)*d; });
  const cols=[["company","company"],["role","role"],["status","status"],["date","applied"],["fit","fitLabel"],["quiet","quiet"],["next","nextCol"]];
  const th=cols.map(([key,lab])=>h("th",{},h("button",{onclick:()=>{ state.tsort={k:key,d:state.tsort.k===key?-state.tsort.d:(key==="date"||key==="fit"||key==="quiet"?-1:1)}; renderTable(); }},T(lab).replace(/ \(0-100\)/,"")+(k===key?(d>0?" ↑":" ↓"):""))));
  const rows=list.map(a=>{
    const sel=h("select",{"aria-label":T("status"),onclick:ev=>ev.stopPropagation()},...STATUSES.map(s=>h("option",{value:s,selected:s===a.status},stLabel(s))));
    sel.onchange=()=>updateApp(a.key,{status:sel.value});
    const ne=nextEventFor(a.key), dq=daysQuiet(a);
    return h("tr",{onclick:()=>openApp(a.key)},
      h("td",{},h("b",{text:a.company})),h("td",{class:"muted",text:a.role}),h("td",{},sel),
      h("td",{class:"num",text:a.date?fmtYmd(a.date.slice(0,10),{day:"numeric",month:"short"}):"—"}),
      h("td",{class:"num",text:a.fit??"—"}),
      h("td",{class:"num"},isStale(a)?h("span",{class:"stale",text:`${dq} d`}):h("span",{class:"faint",text:dq!=null&&OPEN_ST.includes(a.status)?`${dq} d`:"—"})),
      h("td",{},ne?h("span",{class:"nextev",text:`${T("k_"+ne.kind)} · ${isTimed(ne)?fmtShort(new Date(ne.start)):ne.date?fmtYmd(ne.date):T("tbd")}`}):h("span",{class:"faint",text:"—"})));
  });
  $("#tablewrap").replaceChildren(h("table",{class:"tbl"},h("thead",{},h("tr",{},...th)),h("tbody",{},...(rows.length?rows:[h("tr",{},h("td",{colspan:"7",class:"empty",text:T("none")}))]))));
}

/* ---- overview: week strip + per-week chart ---- */
function renderWeekStrip(){
  const el=$("#weekstrip"); if(!el) return; el.replaceChildren();
  const A=7*60,B=23*60,span=B-A,pc=m=>((Math.max(A,Math.min(B,m))-A)/span*100);
  const scale=h("div",{class:"ws-scale"}); for(const hh of [8,10,12,14,16,18,20,22]) scale.append(h("span",{style:`left:${pc(hh*60)}%`,text:String(hh)}));
  el.append(h("span"),scale,h("span"));
  const t=todayYmd(), now=Date.now();
  for(let i=0;i<7;i++){
    const d=addDaysYmd(t,i),{y,m,d:dd}=parseYmd(d),dayStart=zoned(y,m,dd,0,0).getTime();
    const minOf=(ms)=>Math.round((ms-dayStart)/60000);
    const bar=h("div",{class:"ws-bar",role:"button",tabindex:"0",onclick:()=>{ state.cal.mode="week"; state.cal.anchor=zoned(y,m,dd,12,0); setView("calendar"); }});
    const free=freeIntervals(d,{notice:now});
    for(const [a,b] of free) bar.append(h("div",{class:"f",style:`left:${pc(minOf(a))}%;width:${pc(minOf(b))-pc(minOf(a))}%`}));
    for(const [a,b] of fixedBlocks(d)) bar.append(h("div",{class:"x",style:`left:${pc(minOf(a))}%;width:${pc(minOf(b))-pc(minOf(a))}%`}));
    for(const e of eventsList()) if(isTimed(e)&&e.status!=="cancelled"&&ymd(new Date(e.start))===d){ const a=minOf(new Date(e.start).getTime()),b=minOf(evEnd(e).getTime()); bar.append(h("div",{class:"e k-"+e.kind,style:`left:${pc(a)}%;width:max(4px,${pc(b)-pc(a)}%)`,title:`${hm(new Date(e.start))} ${evLabel(e)}`})); }
    if(i===0){ const nm=minOf(now); if(nm>A&&nm<B) bar.append(h("div",{class:"now",style:`left:${pc(nm)}%`})); }
    const freeMin=Math.round(free.reduce((s,[a,b])=>s+(b-a),0)/60000);
    el.append(h("div",{class:"ws-day"},h("b",{text:fmtYmd(d,{weekday:"short"})})," ",h("span",{class:"muted",text:fmtYmd(d,{day:"numeric",month:"short"})})),bar,h("div",{class:"ws-free"+(freeMin?"":" zero"),text:T("freeLeft",freeMin)}));
  }
}
/** The same three colours in every chart: what came of each application. */
const OUT=()=>[["interview","--s-interview",L2("Entrevista","Interview"),n=>L2(n===1?"1 entrevista":`${n} entrevistas`,n===1?"1 interview":`${n} interviews`)],["rejected","--s-rejected",L2("Rechazo","Rejection"),n=>L2(n===1?"1 rechazo":`${n} rechazos`,n===1?"1 rejection":`${n} rejections`)],["waiting","--s-applied",L2("Sin respuesta","No answer"),n=>L2(`${n} sin respuesta`,`${n} with no answer`)]];
const outcome=a=>reachedInterview(a)?"interview":a.status==="rejected"?"rejected":"waiting";
const split=list=>OUT().map(([k,c,,say])=>({n:list.filter(a=>outcome(a)===k).length,c,say}));
const legendRow=()=>h("div",{class:"lg"},...OUT().map(([,c,t])=>h("span",{},h("i",{style:`background:var(${c})`}),t)));
const sentNo=n=>L2(n===1?"1 enviada":`${n} enviadas`,`${n} sent`);
const hover=(el,tip,host,text)=>{ for(const e of ["mouseenter","focus"]) el.addEventListener(e,()=>tipAt(tip,host,el,text)); for(const e of ["mouseleave","blur"]) el.addEventListener(e,()=>{ tip.hidden=true; }); };
/** From the first application on: between 8 and 20 weeks. */
function weekCounts(sent){ const first=sent.map(a=>a.date.slice(0,10)).sort()[0], N=Math.min(20,Math.max(8,first?Math.ceil((daysSince(first)+1)/7)+1:8)), cur=weekStartYmd(new Date()), weeks=[...Array(N)].map((_,i)=>addDaysYmd(cur,-7*(N-1-i))), lists=weeks.map(()=>[]);
  for(const a of sent){ const i=weeks.indexOf(weekStartYmd(zoned(...Object.values(parseYmd(a.date.slice(0,10))),12,0))); if(i>=0) lists[i].push(a); } return {weeks,lists}; }
function renderPerWeek(sent,el){
  const {weeks,lists}=weekCounts(sent), top=Math.max(...lists.map(l=>l.length)), step=[1,2,5,10,20,50,100].find(x=>x*4>=top)||200, max=Math.max(1,Math.ceil(top/step))*step, last=weeks.length-1, best=lists.findIndex(l=>l.length===top);
  const tip=h("div",{class:"tip",hidden:true}), host=h("div",{class:"chart"}), plot=h("div",{class:"plot"}), inner=h("div",{class:"in"});
  for(let v=step;v<=max;v+=step) plot.append(h("div",{class:"gl",style:`bottom:${v/max*100}%`},h("span",{text:String(v)})));
  weeks.forEach((w,i)=>{ const l=lists[i], parts=split(l).filter(x=>x.n), text=`${L2("Semana del","Week of")} ${fmtYmd(w,{day:"numeric",month:"short"})}: ${[sentNo(l.length),...parts.map(x=>x.say(x.n))].join(" · ")}`;
    const slot=h("div",{class:"colslot",tabindex:"0",role:"img","aria-label":text},l.length&&(i===best||i===last)?h("b",{text:String(l.length)}):null,...parts.map(x=>h("i",{style:`height:calc(${x.n/max*100}% - 2px);background:var(${x.c})`})));
    for(const e of ["mouseenter","focus"]) slot.addEventListener(e,()=>{ tipAt(tip,host,slot,text); const half=tip.offsetWidth/2; tip.style.left=Math.min(host.offsetWidth-half,Math.max(half,parseFloat(tip.style.left)))+"px"; tip.style.top="2px"; }); for(const e of ["mouseleave","blur"]) slot.addEventListener(e,()=>{ tip.hidden=true; });
    inner.append(slot); });
  plot.append(inner); host.append(plot,h("div",{class:"xlabels"},...weeks.map((w,i)=>h("span",{text:(last-i)%2===0?fmtYmd(w,{day:"numeric",month:"short"}):""}))),tip);
  el.replaceChildren(legendRow(),host);
}
/** One row per group: how many were sent and what came of them. */
function outcomeRows(el,groups){
  const max=Math.max(1,...groups.map(g=>g.list.length)), tip=h("div",{class:"tip",hidden:true}), host=h("div",{class:"chart"});
  for(const g of groups){ const n=g.list.length, parts=split(g.list).filter(x=>x.n), int=g.list.filter(a=>outcome(a)==="interview").length, track=h("div",{class:"hb-track"});
    for(const x of parts){ const i=h("i",{style:`width:${x.n/max*100}%;background:var(${x.c})`,role:"img","aria-label":x.say(x.n)}); hover(i,tip,host,`${x.say(x.n)} (${Math.round(100*x.n/n)}%)`); track.append(i); }
    host.append(h("div",{class:"hb"},h("div",{style:"min-width:0"},h("div",{class:"hb-name",text:g.name,title:g.name}),h("div",{class:"hb-sub",text:int?L2(`${Math.round(100*int/n)}% llegó a entrevista`,`${Math.round(100*int/n)}% reached an interview`):L2("Ninguna entrevista","No interviews")})),track,h("div",{class:"hb-val",text:String(n)}))); }
  host.append(tip); el.replaceChildren(legendRow(),host);
}

/* ---- insights ---- */
const SGROUPS=[["interview",["interview"],"--s-interview"],["rejected",["rejected"],"--s-rejected"],["applied",["applied"],"--s-applied"],["drafted",["drafted"],"--s-drafted"],["other",["no_response","withdrawn","offer_declined"],"--s-other"],["offer",["offer","hired"],"--s-offer"]];
const reachedInterview=a=>["interview","offer","hired","offer_declined"].includes(a.status)||eventsList().some(e=>!e.virtual&&e.appKey===a.key&&["interview","call","test"].includes(e.kind))||/(screening|interview)\s+(call|with|on|invite|booked)|after (the )?(screening|interview)|invited to (a )?(technical )?interview/i.test(a.notes||"");
const replied=a=>reachedInterview(a)||["rejected","offer","hired","offer_declined"].includes(a.status);
function roleGroup(a){ const t=`${a.role} ${a.roleType||""}`.toLowerCase();
  for(const [name,re] of state.settings.roleGroups||[]) try{ if(new RegExp(re,"i").test(t)) return name; }catch{}
  return state.settings.roleGroups?.length?T("k_other"):(a.roleType||a.role||"—").trim(); }
function tipAt(tip,host,el,text){ const r=el.getBoundingClientRect(),hr=host.getBoundingClientRect(); tip.textContent=text; tip.hidden=false; tip.style.left=(r.left-hr.left+r.width/2)+"px"; tip.style.top=(r.top-hr.top)+"px"; }
function renderInsights(){
  const apps=[...state.apps.values()], sent=apps.filter(a=>a.status!=="drafted"&&/^\d{4}-\d{2}-\d{2}/.test(a.date||""));
  const first=sent.map(a=>a.date.slice(0,10)).sort()[0];
  $("#ins-range").textContent=first?`${fmtYmd(first,{day:"numeric",month:"short",year:"numeric"})} – ${fmtYmd(todayYmd(),{day:"numeric",month:"short",year:"numeric"})}`:"";
  // KPIs
  const nRep=sent.filter(replied).length, nInt=sent.filter(reachedInterview).length;
  const weeks=first?Math.max(1,(daysSince(first)+1)/7):1;
  const openQ=apps.filter(a=>["applied","interview"].includes(a.status)).map(daysQuiet).filter(x=>x!=null).sort((x,y)=>x-y);
  const med=openQ.length?openQ[Math.floor(openQ.length/2)]:null;
  const pct=(n,d)=>d?Math.round(100*n/d)+"%":"–";
  const wk=weekCounts(sent).lists.map(l=>l.length), top=Math.max(1,...wk), pt=wk.map((n,i)=>`${(i/(wk.length-1)*100).toFixed(1)},${(26-n/top*24).toFixed(1)}`);
  const spark=()=>{ const d=h("div",{"aria-hidden":"true"}); d.innerHTML=`<svg viewBox="0 0 100 28" preserveAspectRatio="none"><polygon points="0,28 ${pt.join(" ")} 100,28" fill="var(--s-interview)" opacity=".12"/><polyline points="${pt.join(" ")}" fill="none" stroke="var(--s-interview)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`; return d; };
  const meter=(n,c)=>h("div",{class:"meter",style:`--c:var(${c})`,"aria-hidden":"true"},h("i",{style:`width:${sent.length?100*n/sent.length:0}%`}));
  $("#ins-kpis").replaceChildren(...[[sent.length,"kSent",T("kSentSub",(sent.length/weeks).toLocaleString(LANG,{maximumFractionDigits:1})),spark()],[pct(nRep,sent.length),"kReply",T("kReplySub",nRep),meter(nRep,"--s-applied")],[pct(nInt,sent.length),"kInterview",T("kInterviewSub",nInt),meter(nInt,"--s-interview")],[med!=null?med+" d":"–","kQuiet",T("kQuietSub",openQ.length),null]].map(([n,k,sub,g])=>h("div",{class:"kpi"},h("div",{class:"t",text:T(k)}),h("div",{class:"n",text:String(n)}),h("div",{class:"s",text:sub}),g)));
  // heatmap (contribution graph)
  const heat=$("#heat"), tip=$("#heat-tip"), host=tip.parentElement; heat.replaceChildren();
  const byDay=new Map(); for(const a of sent){ const d=a.date.slice(0,10); byDay.set(d,(byDay.get(d)||0)+1); }
  const today=todayYmd(), startWeek=weekStartYmd(zoned(...Object.values(parseYmd(addDaysYmd(today,-7*25))),12,0));
  const firstWeek=first&&first<startWeek?weekStartYmd(zoned(...Object.values(parseYmd(first)),12,0)):startWeek;
  const nWeeks=Math.round((Date.UTC(...Object.values(parseYmd(weekStartYmd(new Date()))).map((v,i)=>i===1?v-1:v))-Date.UTC(...Object.values(parseYmd(firstWeek)).map((v,i)=>i===1?v-1:v)))/(7*864e5))+1;
  const level=n=>n<=0?0:n===1?1:n===2?2:n<=4?3:4;
  heat.append(h("span"));
  const dl=["mon","","wed","","fri","",""]; for(let r=0;r<7;r++) heat.append(h("span",{class:"dl",text:dl[r]?fmtYmd(addDaysYmd("2026-01-05",r),{weekday:"short"}):""}));
  let lastMonth=-1;
  for(let w=0;w<nWeeks;w++){
    const ws=addDaysYmd(firstWeek,7*w), mo=parseYmd(ws).m;
    heat.append(h("span",{class:"hd",text:mo!==lastMonth&&parseYmd(ws).d<=7||w===0?fmtYmd(ws,{month:"short"}):""})); if(parseYmd(ws).d<=7||w===0) lastMonth=mo;
    for(let r=0;r<7;r++){ const d=addDaysYmd(ws,r), n=byDay.get(d)||0, future=d>today;
      const c=h("span",{class:`c l${level(n)}${future?" out":""}${d===today?" today":""}`,role:"img","aria-label":T("heatDay",n,fmtYmd(d,{day:"numeric",month:"short"}))});
      if(!future){ c.addEventListener("mouseenter",()=>tipAt(tip,host,c,T("heatDay",n,fmtYmd(d,{weekday:"short",day:"numeric",month:"short"})))); c.addEventListener("mouseleave",()=>tip.hidden=true); }
      heat.append(c); }
  }
  let best=0,cur=0; for(let d=firstWeek;d<=today;d=addDaysYmd(d,1)){ if(byDay.get(d)){ cur++; best=Math.max(best,cur);} else cur=0; }
  $("#heat-sum").textContent=first?`${T("heatSum",sent.length,fmtYmd(first,{day:"numeric",month:"long"}))} · ${T("streak",best)}`:"";
  // status bar (like a repo's language bar)
  const total=apps.length; $("#ins-total").textContent=String(total);
  const lb=$("#langbar"), lg=$("#langlegend"), ltip=$("#lang-tip"), lhost=ltip.parentElement; lb.replaceChildren(); lg.replaceChildren();
  for(const [g,sts,tok] of SGROUPS){ const n=apps.filter(a=>sts.includes(a.status)).length; if(!n) continue;
    const label=g==="other"?T("grp_other"):g==="offer"?`${stLabel("offer")} / ${stLabel("hired")}`:stLabel(g), pc=(100*n/total);
    const seg=h("span",{style:`width:${pc}%;background:var(${tok})`,role:"img","aria-label":`${label}: ${n}`}); seg.addEventListener("mouseenter",()=>tipAt(ltip,lhost,seg,`${label}: ${n} (${Math.round(pc)}%)`)); seg.addEventListener("mouseleave",()=>ltip.hidden=true); lb.append(seg);
    lg.append(h("button",{onclick:()=>{ state.filter=g==="interview"?"interview":"all"; state.q=""; state.appsMode="table"; state.tsort={k:"status",d:1}; setView("apps"); }},h("i",{style:`background:var(${tok})`}),h("b",{text:label}),h("span",{class:"pc",text:`${n} · ${Math.round(pc)}%`}))); }
  // funnel
  const nOffer=sent.filter(a=>["offer","hired","offer_declined"].includes(a.status)).length;
  $("#ins-funnel").replaceChildren(...[["fSent",sent.length],["fReplied",nRep],["fInterview",nInt],["fOffer",nOffer]].map(([k,n],i)=>h("div",{class:"hb"},h("div",{style:"min-width:0"},h("div",{class:"hb-name",text:T(k)}),h("div",{class:"hb-sub",text:i?L2(`${pct(n,sent.length)} de las enviadas`,`${pct(n,sent.length)} of those sent`):L2("El total","The total")})),
    h("div",{class:"hb-track"},n?h("i",{style:`width:${100*n/sent.length}%;background:var(--f${i+1})`}):null),h("div",{class:"hb-val",text:String(n)}))));
  renderPerWeek(sent,$("#ins-weekly"));
  const byRole=new Map(); for(const a of sent){ const g=roleGroup(a); byRole.set(g,[...(byRole.get(g)||[]),a]); }
  outcomeRows($("#ins-role"),[...byRole].map(([name,list])=>({name,list})).sort((x,y)=>y.list.length-x.list.length).slice(0,7));
  const chan=a=>["online","portal"].includes(a.channel)?a.channel:"other";
  outcomeRows($("#ins-channel"),["online","portal","other"].map(c=>({name:T("ch_"+c),list:sent.filter(a=>chan(a)===c)})).filter(g=>g.list.length));
  const fit=sent.filter(a=>a.fit!=null), bands=[[80,101,L2("80 o más","80 or more")],[70,80,"70 – 79"],[60,70,"60 – 69"],[0,60,L2("Menos de 60","Under 60")]].map(([a,b,name])=>({name,list:fit.filter(x=>x.fit>=a&&x.fit<b)})).filter(g=>g.list.length);
  $("#ins-fit-card").hidden=!bands.length; outcomeRows($("#ins-fit"),bands);
}

/* ---- job postings ---- */
async function loadJobs(){ if(!state.scrape) loadScrape().then(()=>{ if(state.lastMain==="jobs") renderScrapeCard(); });
  try{ const d=await api("/api/jobs?days=21"); state.jobs=d.jobs; state.jobsInfo=d; state.jobsLoaded=true; }catch{ state.jobsLoaded=false; } }
function jobScore(j){
  const t=`${j.title||""}`.toLowerCase(); let s={high:60,medium:35,low:5}[j.fit]??10;
  const qs=state.scrape?.config?.sources?.linkedin?.queries||[]; let best=0;
  for(const q of qs){ const w=q.toLowerCase().split(/\s+/).filter(x=>x.length>2); if(w.length) best=Math.max(best,w.filter(x=>t.includes(x)).length/w.length); }
  s+=Math.round(best*30);
  const d=daysSince(j.first_seen||j.date||""); if(d!=null) s+=Math.max(0,14-d);
  return Math.round(s);
}
/** A posting that already has a tracker row (applied via /apply or by hand) is not "new" any more. */
const normCo=s=>String(s||"").toLowerCase().replace(/\b(inc|ltd|llc|gmbh|s\.?l|s\.?a|ab|bv|ag|studios?|games|entertainment|interactive|software)\b\.?/g,"").replace(/[^a-z0-9]/g,"");
const normT=s=>String(s||"").toLowerCase().replace(/\(.*?\)|\[.*?\]/g,"").replace(/[^a-z0-9]/g,"");
/* a posting leaves the list as soon as it has an application: from there it can be prepared, filled and sent */
const pastApp=j=>!!preparedApp(j);
function trackerAppFor(j){
  const c=normCo(j.company), t=normT(j.title); if(!c||!t) return null;
  for(const a of state.apps.values()){ const ac=normCo(a.company), at=normT(a.role); if(!ac||!at) continue;
    if((ac===c||ac.includes(c)||c.includes(ac))&&(at===t||at.includes(t)||t.includes(at))) return a; }
  return null;
}
function rankedJobs(filter){
  let list=state.jobs;
  if(filter==="new") list=list.filter(j=>(j.status==="new"||j.status==="ranked")&&!j.repeated&&!pastApp(j));
  else if(filter==="star") list=list.filter(j=>j.status!=="skipped"&&j.fit==="high");
  else if(filter==="applied") list=list.filter(j=>j.status==="applied"||trackerAppFor(j));
  else if(filter==="recent") list=list.filter(j=>daysSince(j.first_seen)!=null&&daysSince(j.first_seen)<=21);
  return sortJobs(list,state.jobSort||"fit");
}
const FIT_RANK={high:3,medium:2,low:1};
function sortJobs(list,how){
  const byScore=(a,b)=>(Number(b.rank_score)||0)-(Number(a.rank_score)||0)||jobScore(b)-jobScore(a);
  const recent=(a,b)=>String(b.posted_date||b.first_seen||"").localeCompare(String(a.posted_date||a.first_seen||""));
  const cmp={fit:(a,b)=>(FIT_RANK[b.fit]||0)-(FIT_RANK[a.fit]||0)||byScore(a,b),score:byScore,date:(a,b)=>recent(a,b)||byScore(a,b),
    loc:(a,b)=>(!a.location-!b.location)||String(a.location||"").localeCompare(String(b.location||""))||byScore(a,b)}[how]||byScore;
  return [...list].sort(cmp);
}
async function jobUpdate(body){ return write(async()=>{ await api("/api/jobs/update",{method:"POST",body:JSON.stringify(body)}); await loadJobs(); if(state.jobsMode==="search"&&state.hist) await runHistory(); },T("saved")); }
async function dismiss(j){ const back={key:j.key,status:["new","applied"].includes(j.status)?j.status:"new"}, ok=await jobUpdate({key:j.key,status:"skipped"}); renderJobs(); if(ok) toast(L2("Oferta descartada","Posting dismissed"),async()=>{ await jobUpdate(back); renderJobs(); }); }
async function ensureSaved(j){ if(j.seenKey) return j.seenKey; if(state.jobs.some(x=>x.key===j.key)) return j.key;
  const r=await api("/api/jobs/save",{method:"POST",body:JSON.stringify({title:j.title,company:j.company,url:j.url,portal:j.portal,date:j.date,location:j.location})}); await loadJobs(); j.seenKey=r.key; j.seenStatus="new"; return r.key; }
async function evaluateJob(j){
  toast(T("readingPosting"));
  let key; try{ key=await ensureSaved(j); }catch(e){ toast(T("saveFail")+": "+e.message); return; }
  let text=null; const fh=(j.portal==="freehire"||j.portal==="freehire-search")&&j.id&&!/^https:/.test(j.id);
  const ident=fh?j.id:(j.url||"");
  if(ident){ try{ const d=await api(`/api/jobs/detail?portal=${fh?"freehire":"web"}&id=${encodeURIComponent(ident)}`); text=d.text?d.text.slice(0,7000):null; }catch{} }
  askClaude(T("promptEval",j.title,j.company,j.location||"",j.url||"",key,text));
}
function jobRow(j,{search=false}={}){
  const url=safeUrl(j.url), st=search?j.seenStatus:j.status, fit=search?j.seenFit:j.fit, key=search?(j.seenKey||j.key):j.key;
  const labels=h("span",{class:"jlabels"},state.fresh.has(key)?h("span",{class:"lbl fresh",text:T("scFresh")}):null,fit?h("span",{class:"lbl "+({high:"green",medium:"blue",low:""}[fit]||""),text:T("fitL")[fit]}):null,
    contactsLabel(j),
    (()=>{ const ta=trackerAppFor(j); return ta?h("button",{class:"lbl purple",style:"background:none;cursor:pointer",onclick:()=>openApp(ta.key),text:`${T("inTracker")}: ${stLabel(ta.status)}`}):null; })(),
    st&&!(st==="new"&&trackerAppFor(j))?h("span",{class:"lbl "+({new:"blue",skipped:"red",applied:"purple"}[st]||""),text:T("stJob")[st]}):(!st&&search?h("span",{class:"lbl green",text:T("seenNo")}):null));
  const when=j.date||j.posted_date, seen=j.first_seen;
  const pin='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m12.596 11.596-3.535 3.536a1.5 1.5 0 0 1-2.122 0l-3.535-3.536a6.5 6.5 0 1 1 9.192-9.193 6.5 6.5 0 0 1 0 9.193Zm-1.06-8.132v-.001a5 5 0 1 0-7.072 7.072L8 14.07l3.536-3.534a5 5 0 0 0 0-7.072ZM8 9a2 2 0 1 1-.001-3.999A2 2 0 0 1 8 9Z"/></svg>';
  const locEl=h("div",{class:"jloc"+(j.location?"":" unknown")}); locEl.innerHTML=pin; locEl.append(h("span",{text:j.location||T("locUnknown")}));
  if(j.workMode||j.work_mode) locEl.append(h("span",{class:"wm",text:"· "+(j.workMode||j.work_mode)}));
  const meta=h("div",{class:"jmeta"},h("span",{text:j.company||"—"}),
    when?h("span",{text:"· "+T("postedOn",fmtYmd(String(when).slice(0,10),{day:"numeric",month:"short"}))}):null,
    !search&&seen?h("span",{text:"· "+T("firstSeen",fmtYmd(seen,{day:"numeric",month:"short"}))}):null,
    h("span",{text:"· "+(j.via?(LANG==="es"?"vía ":"via ")+j.via:String(j.portal||"").replace("-search",""))}),
    Number(j.rank_score)>0?h("span",{class:"score",title:T("score"),text:j.rank_score+"/100"}):null);
  const acts=h("div",{class:"jacts"},
    h("button",{class:"btn ai",onclick:()=>evaluateJob(j)},T("evaluate")),
    search&&!j.seenStatus?h("button",{class:"btn",onclick:async()=>{ await ensureSaved(j); toast(T("saved")); renderJobs(); }},T("saveJob")):null,
    st&&st!=="applied"?h("button",{class:"btn",title:fit==="high"?T("unstar"):T("star"),"aria-label":fit==="high"?T("unstar"):T("star"),onclick:async()=>{ await jobUpdate({key,fit:fit==="high"?"medium":"high",status:"new"}); if(search){ j.seenFit=fit==="high"?"medium":"high"; j.seenStatus="new"; } renderJobs(); }},fit==="high"?"★":"☆"):null,
    st==="new"||st==="ranked"?h("button",{class:"btn",onclick:async()=>{ await jobUpdate({key,status:"skipped"}); if(search) j.seenStatus="skipped"; renderJobs(); }},T("skip")):null,
    st==="skipped"?h("button",{class:"btn",onclick:async()=>{ await jobUpdate({key,status:"new"}); if(search) j.seenStatus="new"; renderJobs(); }},T("restore")):null,
    ...prepActions(j),
    h("button",{class:"btn work-fill",onclick:()=>fillFlow(j)},T("pkFill")));
  return h("div",{class:"jrow"},h("span",{class:"jico f-"+(fit||"low")}),
    h("div",{style:"min-width:0"},url?h("a",{class:"jtitle",href:url,target:"_blank",rel:"noopener noreferrer",text:j.title}):h("span",{class:"jtitle",text:j.title}),labels,locEl,meta),acts);
}
function renderJobs(){
  $("#jm-top").setAttribute("aria-pressed",String(state.jobsMode==="top")); $("#jm-search").setAttribute("aria-pressed",String(state.jobsMode==="search"));
  $("#jobs-top").hidden=state.jobsMode!=="top"; $("#jobs-search").hidden=state.jobsMode!=="search";
  const info=state.jobsInfo; $("#jobs-sum").textContent=info?T("jobsSum",rankedJobs("new").length,info.total):"";
  if(state.jobsMode==="search"){ renderHistoryControls(); renderSearch(); return; }
  const counts={new:rankedJobs("new").length,star:rankedJobs("star").length,applied:rankedJobs("applied").length};
  renderScrapeCard(); renderPicks(); return;
  $("#jobs-chips").replaceChildren(...["new","star","applied"].map(f=>h("button",{class:"chipf","aria-pressed":String(state.jobFilter===f),onclick:()=>{ state.jobFilter=f; renderJobs(); }},`${T("jf_"+f)} · ${counts[f]}`)));
  let list=rankedJobs(state.jobFilter); const q=state.jq.trim().toLowerCase();
  if(q) list=list.filter(j=>`${j.title} ${j.company} ${j.portal} ${j.location||""}`.toLowerCase().includes(q));
  const js=$("#jsort"); if(js.options.length!==4||js.dataset.lang!==LANG){ js.replaceChildren(...[["fit","jsFit"],["score","jsScore"],["date","jsDate"],["loc","jsLoc"]].map(([v,k])=>h("option",{value:v},T(k)))); js.dataset.lang=LANG; }
  js.value=state.jobSort;
  $("#jobs-head").textContent=T("jHead",list.length); $("#jobs-head-sub").textContent="· "+T({fit:"jHeadSubFit",score:"jHeadSubScore",date:"jHeadSubDate",loc:"jHeadSubLoc"}[state.jobSort]||"jHeadSub");
  const box=$("#jobs-list"); box.replaceChildren();
  if(!state.jobsLoaded||!list.length){ box.append(h("div",{class:"empty",style:"padding:16px",text:T("noJobs")})); return; }
  for(const j of list.slice(0,150)) box.append(jobRow(j));
}
function renderSearch(){
  const st=$("#s-status"), out=$("#s-results"); const sr=state.found;
  if(!sr){ st.textContent=""; out.replaceChildren(); }
  else if(sr.busy){ st.textContent=T("searching",sr.portal); }
  else { st.textContent=sr.error?`${T("sErr")}: ${sr.error}`:T("sFound",sr.results.length,sr.results.filter(r=>!r.seenStatus).length);
    out.replaceChildren(...[...sr.results].sort((a,b)=>(!!a.seenStatus-!!b.seenStatus)||(FIT_RANK[b.seenFit]||2)-(FIT_RANK[a.seenFit]||2)||jobScore({...b,fit:b.seenFit||"medium"})-jobScore({...a,fit:a.seenFit||"medium"})).map(r=>jobRow(r,{search:true}))); }
  const presets=(state.scrape?.config?.sources?.linkedin?.queries||[]).slice(0,8);
  $("#s-presets").replaceChildren(...presets.map(q=>h("button",{class:"chipf",onclick:()=>{ $("#s-q").value=q; runSearch(); }},q)));
}
async function runSearch(){
  const body={query:$("#s-q").value,location:$("#s-loc").value,portal:$("#s-portal").value,jobage:$("#s-age").value,remote:$("#s-remote").value||null,pages:$("#s-pages").value};
  if(!body.query.trim()) return;
  state.found={busy:true,portal:body.portal,results:[]}; renderSearch(); $("#s-go").disabled=true;
  try{ const r=await api("/api/jobs/search",{method:"POST",body:JSON.stringify(body)}); state.found={busy:false,portal:body.portal,results:r.results,error:r.errors?.[0]||null}; }
  catch(e){ state.found={busy:false,portal:body.portal,results:[],error:e.message}; }
  finally{ $("#s-go").disabled=false; renderSearch(); }
}
function renderTopJobs(){
  const el=$("#topjobs"); if(!el) return; const list=rankedJobs("new").slice(0,6);
  $("#topjobs-count").textContent=state.jobsLoaded?String(rankedJobs("new").length):"";
  el.replaceChildren(...(list.length?list.map(j=>h("button",{onclick:()=>{ state.jobsMode="top"; state.jobFilter="new"; setView("jobs"); }},h("span",{style:"min-width:0"},h("div",{class:"t",text:j.title}),h("div",{class:"c",text:[j.company,j.location,T("fitL")[j.fit]].filter(Boolean).join(" · ")})),Number(j.rank_score)>0?h("span",{class:"score",text:j.rank_score+"/100"}):null)):[h("div",{class:"empty",text:T("noJobs")})]));
}

/* ---- one-click scrape ---- */
let scrapePoll=null;
async function loadScrape(){ try{ state.scrape=await api("/api/scrape"); if(state.scrape?.triage?.running){ pollScrape(); } const sum=state.scrape.config?.lastRun; if(sum?.freshKeys&&!state.fresh.size&&daysSince(String(sum.at).slice(0,10))<=1) state.fresh=new Set(sum.freshKeys); }catch{ state.scrape=null; } if(state.scrape?.status?.running) pollScrape(); }
function renderScrapeCard(){
  $("#sc-al").textContent=state.alerts?.on?L2("Avisos activados","Alerts on"):L2("Avisarme","Alert me");
  const sc=state.scrape, btn=$("#sc-btn"), prog=$("#sc-prog"); if(!btn) return;
  if(!sc){ $("#sc-sub").textContent=""; return; }
  const st=sc.status||{}, cfg=sc.config||{};
  $("#sc-sub").textContent=cfg.lastRunAt?T("scSub",relTime(new Date(cfg.lastRunAt)),sc.windowDays,sc.tasks):T("scNever");
  btn.disabled=!!st.running; btn.textContent=st.running?T("scRunning"):sc.tasks?T("scGo"):L2("Decir qué trabajo busco","Say what job I want"); btn.onclick=sc.tasks||st.running?startScrape:()=>state.feat.setup?setView("profile"):openProfile();
  const tr=sc.triage||{};
  if(st.running&&st.phase==="sites"){ prog.hidden=false; $("#sc-bar").style.width="3%"; $("#sc-msg").textContent=L2("Antes de buscar, Claude está mirando qué webs de empleo tienen más ofertas de este trabajo en tu zona…","Before searching, Claude is finding out which job sites carry the most postings for this job where you live…"); }
  else if(st.running){ prog.hidden=false; $("#sc-bar").style.width=(st.total?100*st.done/st.total:0)+"%"; $("#sc-msg").textContent=`${T("scProg",st.done,st.total,st.raw)} · ${st.current||""}`; }
  else if(tr.running){ prog.hidden=false; btn.disabled=true; btn.textContent=T("scRunning"); const tot=Math.max(1,tr.total); const frac=tr.phase==="reading"?0.5*tr.read/tot:0.5+0.5*tr.judged/tot; $("#sc-bar").style.width=(100*frac)+"%"; $("#sc-msg").textContent=tr.phase==="reading"?T("trReading",tr.read,tr.total):T("trJudging",tr.judged,tr.total); }
  else if(tr.phase==="done"&&tr.finishedAt&&(!st.finishedAt||tr.finishedAt>=st.finishedAt)){ prog.hidden=false; $("#sc-bar").style.width="100%"; $("#sc-msg").textContent=T("trDone",tr.interesting||0,tr.maybe||0,tr.skipped||0,tr.cost||0).replace(state.feat?.ownProfile?/ · \$[\d.]+/:/$^/,""); }
  else if(st.failed){ prog.hidden=false; $("#sc-bar").style.width="0"; $("#sc-msg").textContent=say(st.failed); }
  else if(st.summary){ prog.hidden=false; $("#sc-bar").style.width="100%"; $("#sc-msg").textContent=st.summary.unique?T("scDone",st.summary.fresh,st.summary.unique):T("scNone"); }
  else prog.hidden=true;
}
function pollScrape(){
  clearInterval(scrapePoll);
  scrapePoll=setInterval(async()=>{
    try{ state.scrape=await api("/api/scrape"); }catch{ return; }
    renderScrapeCard();
    if(!state.scrape.status.running&&!state.scrape.triage?.running){
      clearInterval(scrapePoll); scrapePoll=null; const sum=state.scrape.status.summary;
      if(sum){ state.fresh=new Set(sum.freshKeys||[]); toast(sum.unique?T("scDone",sum.fresh,sum.unique):T("scNone")); }
      else if(state.scrape.status.failed) toast(say(state.scrape.status.failed));
      await loadJobs(); state.jobFilter="new"; state.jobSort=state.jobSort||"fit"; renderAll();
    }
  },1500);
}
async function startScrape(rejudge){
  try{ const st=await api("/api/scrape/run",{method:"POST",body:JSON.stringify({rejudge:rejudge===true})}); state.scrape={...(state.scrape||{}),status:st}; renderScrapeCard(); renderPicks(); pollScrape(); }
  catch(e){ toast(e.message); }
}
function openScrapeCfg(){
  const c=state.scrape?.config||{sources:{}}, S=c.sources||{};
  const q=h("textarea",{id:"cfg-q",rows:10}); q.value=(S.linkedin?.queries||S.freehire?.queries||[]).join("\n");
  const l=h("textarea",{id:"cfg-l",rows:3}); l.value=(S.linkedin?.locations||[]).join("\n");
  const games=/\bgam(e|es|ing)\b|videojuego|gameplay/i.test(q.value), portals=["linkedin","freehire","company-boards","workwithindies","tecnoempleo","eures","remote-boards"].filter(k=>!["company-boards","workwithindies"].includes(k)||games||S[k]?.runs||S[k]&&S[k].enabled!==false);
  const boxes=portals.map(k=>{ const cb=h("input",{type:"checkbox",id:"cfg-"+k}); cb.checked=S[k]?S[k].enabled!==false:false; return [k,cb]; });
  const inc=h("input",{type:"text",id:"cfg-inc",value:c.include||"",placeholder:"…"});
  const exc=h("input",{type:"text",id:"cfg-exc",value:c.exclude||"",placeholder:"senior, becario, …"});
  const save=async()=>{ if(await write(()=>api("/api/scrape/config",{method:"POST",body:JSON.stringify({queries:q.value,locations:l.value,enabled:Object.fromEntries(boxes.map(([k,cb])=>[k,cb.checked])),include:inc.value,exclude:exc.value})}),T("saved"))){ await loadScrape(); closeLayer(); renderJobs(); } };
  drawer(T("cfgTitle"),T("tabJobs"),
    h("div",{class:"field"},h("label",{class:"label",for:"cfg-q"},T("cfgQueries")),q),
    h("div",{class:"field"},h("label",{class:"label",for:"cfg-l"},T("cfgLocs")),l),
    h("div",{class:"field"},h("span",{class:"label"},T("cfgPortals")),h("div",{class:"row",style:"gap:14px"},...boxes.map(([k,cb])=>h("label",{style:"display:inline-flex;gap:6px;align-items:center;font-size:13px"},cb,PORTAL_NAMES()[k]))),
      h("div",{class:"muted",style:"font-size:12px;margin-top:6px",text:LANG==="es"?"Radar lee las páginas públicas de empleo de cada web, sin tu cuenta y despacio, solo para ti. Las condiciones de LinkedIn no permiten herramientas automáticas y las de EURES limitan copiar sus ofertas: si prefieres no usarlas, desmárcalas.":"Radar reads each site's public job pages, without your account and slowly, only for you. LinkedIn's terms do not allow automated tools and EURES's limit copying its postings: if you would rather not use them, untick them."})),
    companiesField(),
    h("div",{class:"field"},h("label",{class:"label",for:"cfg-inc"},T("cfgInclude")),inc),
    h("div",{class:"field"},h("label",{class:"label",for:"cfg-exc"},T("cfgExclude")),exc),
    h("div",{class:"ag-sub",text:T("cfgHint")}),
    h("div",{class:"row"},h("button",{class:"btn primary",onclick:save},T("save")),h("button",{class:"btn",onclick:closeLayer},T("cancel")),state.feat?.ownProfile?h("button",{class:"btn",style:"margin-left:auto",onclick:openProfile},LANG==="es"?"Mi perfil":"My profile"):null));
}
const PORTAL_NAMES=()=>LANG==="es"?{linkedin:"LinkedIn",freehire:"freehire (tecnología)",tecnoempleo:"tecnoempleo (informática)","company-boards":"webs de estudios de videojuegos",workwithindies:"Work With Indies (videojuegos)",eures:"EURES (empleo público, todos los oficios)","remote-boards":"webs de teletrabajo y empresas con contrato español en remoto"}:{linkedin:"LinkedIn",freehire:"freehire (tech)",tecnoempleo:"tecnoempleo (IT, Spain)","company-boards":"game studio career pages",workwithindies:"Work With Indies (games)",eures:"EURES (public employment, every trade)","remote-boards":"remote job boards and remote jobs on a Spanish contract"};
/* ---- Claude: each person signs in with their own account, on Anthropic's page ---- */
async function connectClaude(opts={}){ try{ await api("/api/claude/connect",{method:"POST",body:JSON.stringify(opts)}); await load(); }catch(e){ toast(e.message); } }
function fillConnect(el){
  const es=LANG==="es", c=state.feat?.connect||{}, st=c.state, btn=(t,o,cls="btn")=>h("button",{type:"button",class:cls,onclick:()=>connectClaude(o)},t);
  el.className="connect"+(st==="ready"?" ok":"");
  if(st==="ready"||st==="checking"){ el.replaceChildren(h("span",{text:st==="ready"?(es?"Claude conectado":"Claude connected"):(es?"Comprobando Claude…":"Checking Claude…")})); return; }
  if(st==="installing"){ el.replaceChildren(h("b",{text:es?"Instalando Claude…":"Installing Claude…"}),h("span",{class:"muted",text:es?"Tarda uno o dos minutos. Después se abrirá la página para iniciar sesión.":"This takes a minute or two. Then the sign-in page opens."})); return; }
  if(st==="login"){ el.replaceChildren(h("b",{text:es?"Inicia sesión en el navegador":"Sign in in your browser"}),h("span",{class:"muted",text:es?"Se ha abierto la página de Claude. Cuando termines, vuelve aquí.":"Claude's page has opened. Come back here when you are done."}),
    h("button",{type:"button",class:"lnk",onclick:()=>connectClaude()},es?"No se ha abierto: reintentar":"It did not open: try again"),h("button",{type:"button",class:"lnk",onclick:()=>connectClaude({terminal:true})},es?"Sigue sin funcionar: hacerlo en una ventana de texto":"Still not working: do it in a text window")); return; }
  el.replaceChildren(...[h("b",{text:es?"Inicia sesión con Claude":"Sign in with Claude"}),
    h("span",{class:"muted",text:es?"Lee las ofertas por ti, las ordena según lo que te gusta y cambia la búsqueda cuando se lo pides.":"It reads the postings for you, sorts them by what you like and changes the search when you ask."}),
    c.error?h("span",{style:"color:var(--bad);font-size:12px",text:(es?"No se ha podido conectar: ":"Could not connect: ")+c.error}):null,
    btn(es?"Iniciar sesión":"Sign in",{},"btn primary"),
    h("span",{class:"muted",style:"font-size:12px",text:es?"Hace falta un plan de pago de Claude (Pro o superior); la cuenta gratis no sirve. Radar no ve tu contraseña.":"Needs a paid Claude plan (Pro or higher); the free account does not work. Radar never sees your password."}),
    h("button",{type:"button",class:"lnk",onclick:()=>connectClaude({console:true})},es?"Prefiero pagar por uso (cuenta de Anthropic Console)":"I prefer to pay per use (Anthropic Console account)")].filter(Boolean));
}
function connectCard(){ const el=h("div",{}); fillConnect(el); return el; }

/* ---- my companies: careers pages the person adds ---- */
const ATS_NAMES={greenhouse:"Greenhouse",lever:"Lever","lever-eu":"Lever",ashby:"Ashby",workable:"Workable",smartrecruiters:"SmartRecruiters",teamtailor:"Teamtailor",recruitee:"Recruitee",personio:"Personio",breezy:"Breezy",workday:"Workday"};
function companiesField(){
  const box=h("div",{class:"field"}), url=h("input",{type:"text",id:"cfg-co",placeholder:L2("https://empresa.com/empleo","https://company.com/careers")});
  const add=h("button",{class:"btn"},L2("Añadir","Add"));
  const paint=()=>box.replaceChildren(...[h("label",{class:"label",for:"cfg-co"},L2("Mis empresas","My companies")),
    h("div",{class:"muted",style:"font-size:12px;margin-bottom:6px",text:L2("Pega la página de empleo de una empresa que te interese: Radar mira sus ofertas en cada búsqueda.","Paste the careers page of a company you like: Radar looks at its openings on every search.")}),
    state.myCompanies.length?h("div",{class:"pf-chips",style:"margin-bottom:8px"},...state.myCompanies.map(c=>h("span",{title:ATS_NAMES[c.ats]||c.ats},c.name,h("button",{class:"lnk","aria-label":L2("Quitar ","Remove ")+c.name,style:"margin-left:6px",onclick:async()=>{ await write(()=>api("/api/companies/remove",posts(c)),T("deleted")); paint(); }},"✕")))):null,
    h("div",{class:"row",style:"gap:8px"},url,add)].filter(Boolean));
  add.onclick=async()=>{ if(!url.value.trim()) return; add.disabled=true; add.textContent=L2("Comprobando…","Checking…");
    try{ const r=await api("/api/companies/add",posts({url:url.value})); await load(); toast(L2(`${r.company.name} añadida: ${r.open} ofertas abiertas ahora`,`${r.company.name} added: ${r.open} open roles now`)); paint(); }
    catch(e){ toast(e.message); add.disabled=false; add.textContent=L2("Añadir","Add"); } };
  url.addEventListener("keydown",e=>{ if(e.key==="Enter"){ e.preventDefault(); add.click(); } });
  paint(); return box;
}
/* ---- people they know at a company (from LinkedIn's Connections.csv; stays on this computer) ---- */
function referralText(c,j){ const first=c.name.split(" ")[0], me=state.search?.name||"", link=safeUrl(j.url)?` (${String(j.url).replace(/[?&]utm_[^&#]*/g,"").replace(/[?&]$/,"")})`:"";
  return L2(`Hola ${first}, ¿qué tal? He visto que en ${j.company} buscan ${j.title}${link} y encaja mucho con lo que hago. ¿Conoces al equipo o te parecería bien recomendarme? Si te viene bien, te paso mi CV. ¡Gracias!${me?"\n"+me:""}`,
    `Hi ${first}, hope you're well. I saw ${j.company} is hiring a ${j.title}${link} and it fits what I do. Do you know the team, or would you be happy to refer me? I can send you my CV. Thanks!${me?"\n"+me:""}`); }
function openContacts(j){
  drawer(L2(`Conoces a gente en ${j.company}`,`People you know at ${j.company}`),j.title,
    h("p",{class:"muted",text:L2("Una recomendación de dentro multiplica las posibilidades. Copia el mensaje, cámbialo a tu manera y envíaselo tú por LinkedIn.","A referral from inside multiplies your chances. Copy the message, make it yours and send it yourself on LinkedIn.")}),
    ...j.contacts.map(c=>{ const msg=h("textarea",{rows:6,style:"width:100%"}); msg.value=referralText(c,j); const u=safeUrl(c.url);
      return h("section",{class:"pf-sec",style:"margin-top:12px"},h("div",{class:"pf-sh"},h("h2",{text:c.name})),c.position?h("div",{class:"muted",text:c.position}):null,msg,
        h("div",{class:"row",style:"margin-top:8px"},h("button",{class:"btn primary",onclick:e=>copyText(msg.value,msg)},L2("Copiar mensaje","Copy message")),u?h("a",{class:"btn",href:u,target:"_blank",rel:"noopener noreferrer"},L2("Abrir su LinkedIn","Open their LinkedIn")):null)); }));
}
/** Radar's own lines in the notes, said in words: "status -> rejected (radar): email." is "Rechazada (por un correo)". */
function niceNote(t){ const why=r=>r==="email"?L2(" (por un correo)"," (from an email)"):r==="undone"?L2(" (deshecho)"," (undone)"):r==="radar"||!r?"":` (${r})`;
  let m=/^status -> (\w+) \(radar\)(?:: (.+?))?\.?$/.exec(t); if(m) return stLabel(m[1])+why(m[2]);
  m=/^applied \((\w+)\)\.?$/.exec(t); if(m) return L2("Marcada como enviada","Marked as sent")+why(m[1]);
  m=/^Follow-up ~(\d{4}-\d\d-\d\d) \(radar\)\.?$/.exec(t); if(m) return L2("Seguimiento para el ","Follow-up on ")+fmtYmd(m[1],{day:"numeric",month:"short"});
  if(/^Follow-up cleared \(radar\)\.?$/.test(t)) return L2("Seguimiento quitado","Follow-up removed");
  return t; }
