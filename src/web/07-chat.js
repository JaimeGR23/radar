/* ---------------- chat (Claude Code via the local server) ---------------- */
const chat={mode:lsGet("radar.chatmode","chat"),turns:lsGet("radar.chat",[]),sessionId:lsGet("radar.session",null),busy:false,ctl:null,live:null,proposals:lsGet("radar.proposals",{})};
function chatSummary(){
  // Only what the chat needs to answer well; anything else it can Read from the repo.
  const apps=[...state.apps.values()].sort((x,y)=>String(y.date||"").localeCompare(String(x.date||"")));
  const t=todayYmd(), weekAgo=Date.now()-7*864e5, clip=(x,n)=>{ x=String(x||"").replace(/\s+/g," ").trim(); return x.length>n?"…"+x.slice(-n):x; };
  const active=apps.filter(a=>["interview","offer","drafted"].includes(a.status)||(a.status==="applied"&&!isStale(a)));
  const quiet=apps.filter(a=>a.status==="applied"&&isStale(a));
  const closedCounts={}; for(const a of apps) if(!OPEN_ST.includes(a.status)) closedCounts[a.status]=(closedCounts[a.status]||0)+1;
  const line=a=>`- key=${a.key} | ${a.company} | ${a.role} | ${a.status} | sent ${a.date||"?"}${a.fit!=null?` | fit ${a.fit}`:""}${a.followDue?` | follow-up ${a.followUp}`:""}${["interview","offer"].includes(a.status)?` | ${clip(a.notes,220)}`:""}`;
  const evs=eventsList().filter(e=>!e.virtual&&e.status!=="cancelled"&&(e.status==="pending"||(evEnd(e)?.getTime()??0)>=weekAgo)).sort((x,y)=>(evStart(x)||0)-(evStart(y)||0));
  const fmtEv=e=>{ const a=appOf(e),s=e.start?new Date(e.start):null; return `- id=${e.id} | ${e.kind} | ${e.status||"scheduled"} | ${s?`${ymd(s)} ${hm(s)}-${hm(evEnd(e))}`:e.date||"no date"} | ${evLabel(e)}${a?` [key=${a.key}]`:""}${e.with?` with ${e.with}`:""}${e.notes?` | ${clip(e.notes,140)}`:""}`; };
  const s60=findSlots({durationMin:60,from:t,to:addDaysYmd(t,14)}), s90=findSlots({durationMin:90,from:t,to:addDaysYmd(t,14)});
  const slotLines=list=>list.map(x=>`${x.day.slice(5)} ${hm(x.earliest)}-${hm(x.latest)}`).join("; ")||"none";
  const av=Object.entries(state.avail.windows||{}).filter(([,w])=>w.length).map(([d,w])=>`${d} ${w.join(",")}`).join("; ");
  const fx=Object.entries(state.avail.fixed||{}).map(([d,w])=>`${d} ${w.join(",")}`).join("; ");
  return [`Active applications (${active.length}):`,...active.map(line),
    "",`Applied but quiet 30+ days (${quiet.length}): ${quiet.map(a=>a.company).join(", ")||"none"}. Closed: ${Object.entries(closedCounts).map(([k,v])=>`${v} ${k}`).join(", ")||"none"}. Read job_search_tracker.csv for their keys and details if a question needs them.`,
    "","Events (pending, upcoming, last 7 days):",...evs.map(fmtEv),
    "",`Availability (${TZ}): ${av}. Fixed: ${fx||"none"}.${(state.avail.daysOff||[]).length?` Days off (holidays, vacation; Saturday's hours): ${state.avail.daysOff.join(", ")}.`:""}${(state.avail.offWeek||[]).length?` In a week with a day off, ${state.avail.offWeek.join(", ")} follow a normal workday's hours (no remote work, no early leave); the free windows below already apply it.`:""} Buffer ${state.avail.bufferMin??15} min, notice ${state.avail.minNoticeHours??12} h.`,
    `Free start windows, next 14 days (MM-DD earliest-latest start), 60 min: ${slotLines(s60)}`,
    `90 min: ${slotLines(s90)}`,
    ...(openTopics().length?["",`Study list (what they could not explain in past interviews; use it when preparing the next one): ${openTopics().slice(0,30).map(t=>t.title).join("; ")}`]:[]),
    ...(state.notes.length?["",`Recent journal notes (${Math.min(12,state.notes.length)} of ${state.notes.length}; radar/notes.json has all):`,...[...state.notes].sort((x,y)=>String(y.createdAt).localeCompare(String(x.createdAt))).slice(0,12).map(n=>`- ${String(n.createdAt).slice(0,10)}${n.appKey?` [${n.appKey}]`:""}: ${n.text.replace(/\s+/g," ").slice(0,220)}`)]:[]),
    ...(state.jobsLoaded?["",`Top new postings (${Math.min(10,rankedJobs("new").length)} of ${rankedJobs("new").length} new; key | title | company | fit | first seen):`,...rankedJobs("new").slice(0,10).map(j=>`- ${j.key} | ${j.title} | ${j.company} | ${j.fit} | ${j.first_seen}`)]:[])].join("\n");
}
/** Big "open" buttons for the CV / cover-letter PDFs an answer mentions (newest paths win, one per kind). */
function docButtons(text,el){
  const paths=[...new Set((String(text).match(/(?:cv|cover_letters|documents\/applications)\/[\w.\/-]+\.pdf/g)||[]))];
  if(!paths.length) return;
  const label=p=>/^cover_letters\//.test(p)||/cover/i.test(p)?(LANG==="es"?"Abrir carta (PDF)":"Open cover letter (PDF)"):/^cv\//.test(p)||/\bcv\b/i.test(p)?(LANG==="es"?"Abrir CV (PDF)":"Open CV (PDF)"):(LANG==="es"?"Abrir PDF":"Open PDF");
  const row=h("div",{class:"docbtns"});
  paths.slice(0,4).forEach((p,i)=>{ const a=h("a",{href:`/api/file?path=${encodeURIComponent(p)}`,target:"_blank",rel:"noopener",class:i>1?"sec":"",title:p,text:label(p)}); row.append(a); });
  el.append(row);
}
function md(text){
  const lines=redact(String(text)).split("\n"),out=[]; let list=null,inCode=false,code=[],tbl=null;
  const tblHtml=t=>`<table><thead><tr>${t.head.map(c=>`<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${t.rows.map(r=>`<tr>${r.map(c=>`<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  const inline=s=>hiddenHtml(esc(s)).replace(/`([^`]+)`/g,"<code>$1</code>").replace(/\*\*([^*]+)\*\*/g,"<b>$1</b>").replace(/\[([^\]]+)\]\((https:\/\/[^\s)&]+)\)/g,'<a href="$2">$1</a>')
    .replace(/(^|[\s(>])((?:cv|cover_letters|documents\/applications)\/[\w.\/-]+\.(?:pdf|md))/g,(m0,pre,path)=>`${pre}<a class="file" href="/api/file?path=${encodeURIComponent(path)}" target="_blank" rel="noopener">${path}</a>`);
  const flush=()=>{ if(list){ out.push(`<${list.t}>${list.items.map(i=>`<li>${i}</li>`).join("")}</${list.t}>`); list=null; } };
  for(const ln of lines){
    if(/^```/.test(ln)){ if(inCode){ out.push(`<pre>${hiddenHtml(esc(code.join("\n")))}</pre>`); code=[]; inCode=false; } else { flush(); inCode=true; } continue; }
    if(inCode){ code.push(ln); continue; }
    let m;
    if(/^\s*\|.*\|\s*$/.test(ln)){ flush(); const cells=ln.trim().replace(/^\||\|$/g,"").split("|").map(c=>c.trim());
      if(cells.every(c=>/^:?-{2,}:?$/.test(c))) continue;
      if(!tbl){ tbl={head:cells,rows:[]}; } else tbl.rows.push(cells); continue; }
    if(tbl){ out.push(tblHtml(tbl)); tbl=null; }
    if((m=/^\s*[-*•]\s+(.*)$/.exec(ln))){ if(!list||list.t!=="ul"){ flush(); list={t:"ul",items:[]}; } list.items.push(inline(m[1])); continue; }
    if((m=/^\s*\d+[.)]\s+(.*)$/.exec(ln))){ if(!list||list.t!=="ol"){ flush(); list={t:"ol",items:[]}; } list.items.push(inline(m[1])); continue; }
    flush();
    if((m=/^#{1,4}\s+(.*)$/.exec(ln))) out.push(`<p><b>${inline(m[1])}</b></p>`); else if(ln.trim()) out.push(`<p>${inline(ln)}</p>`);
  }
  if(inCode) out.push(`<pre>${hiddenHtml(esc(code.join("\n")))}</pre>`); if(tbl) out.push(tblHtml(tbl)); flush(); return out.join("");
}
function splitActions(text){
  const actions=[]; const clean=String(text).replace(/```radar-action\s*\n([\s\S]*?)```/g,(_,body)=>{ try{ const a=JSON.parse(body.trim()); if(a&&typeof a==="object") actions.push(a); }catch{} return ""; });
  return {clean:clean.replace(/\n{3,}/g,"\n\n").trim(),actions};
}
function describeAction(a){
  const app=state.apps.get(a.key||a.appKey); const who=app?app.company:(a.key||a.appKey||"");
  if(a.type==="set_status") return `${who}: ${T("status").toLowerCase()} → ${stLabel(a.status)}${a.reason?` (${a.reason})`:""}`;
  if(a.type==="add_note") return `${who}: ${T("notes").toLowerCase()} · ${String(a.text||"").slice(0,140)}`;
  if(a.type==="set_follow_up") return `${who}: ${T("followUp").toLowerCase()} → ${a.date}`;
  if(a.type==="add_event") return `${T("k_"+(a.kind||"other"))}: ${a.title||who} · ${a.date}${a.time?" "+a.time:""}`;
  if(a.type==="set_search") return (LANG==="es"?"Búsqueda cambiada":"Search changed")+[a.jobs,a.places].filter(Boolean).map(x=>": "+[x].flat().join(", ")).join("");
  if(a.type==="set_profile") return L2("Apuntado en tu perfil","Saved in your profile")+": "+[...(a.name?[a.name]:[]),...Object.keys(a.facts||{}).filter(k=>TOPIC_UI()[k]).map(k=>TOPIC_UI()[k][0].toLowerCase())].join(", ");
  if(a.type==="find_old_data") return L2("Buscar tus datos de antes","Look for your earlier data");
  if(a.type==="open_documents") return L2("Abrir el CV y la carta","Open the CV and letter");
  if(a.type==="open_profile") return L2("Abrir tu perfil","Open your profile");
  if(a.type==="run_search") return LANG==="es"?"Buscar ofertas nuevas":"Search for new postings";
  if(a.type==="sort_jobs") return LANG==="es"?"Ordenar las ofertas":"Sort the postings";
  if(a.type==="add_journal") return `${T("tabNotes")}: ${String(a.text||"").slice(0,160)}`;
  if(a.type==="set_job"){ const j=state.jobs.find(x=>x.key===a.key); return `${j?`${j.title} · ${j.company}`:a.key} → ${[a.fit?T("fitL")[a.fit]:null,a.status?T("stJob")[a.status]:null].filter(Boolean).join(", ")}`; }
  if(a.type==="update_event"){ const e=state.events.get(a.id); return `${e?evLabel(e):a.id} → ${[a.date,a.time,a.durationMin?a.durationMin+" min":null,a.status?T("e_"+a.status):null].filter(Boolean).join(" ")}`; }
  return JSON.stringify(a).slice(0,160);
}
const AUTO=["set_search","run_search","sort_jobs","set_profile","find_old_data","open_profile","open_documents"]; // the user just asked for these in the chat
async function sortJobs2(){ const t=await api("/api/triage",{method:"POST",body:JSON.stringify({scope:"all"})}); state.scrape={...(state.scrape||{}),triage:t}; renderScrapeCard(); pollScrape(); }
async function applyAction(a){
  if(AUTO.includes(a.type)){ try{
    if(a.type==="find_old_data"){ openImport(); return true; }
    if(a.type==="open_profile"){ setView("profile"); return true; }
    if(a.type==="open_documents"){ const j=state.jobs.find(x=>x.key===a.key), p=state.apps.get(a.key); if(!j&&!p) throw new Error(String(a.key)); openDocs(j||{...p,title:p.role,url:p.source},p); return true; }
    if(a.type==="set_profile"){ await api("/api/profile",{method:"POST",body:JSON.stringify({facts:a.facts||{},...(a.name?{name:a.name}:{})})}); await load(); return true; }
    if(a.type==="set_search"){ const b={}; for(const k of ["jobs","places","remote","tech","avoid","about","name","portals"]) if(a[k]!==undefined) b[k]=a[k]; await api("/api/profile",{method:"POST",body:JSON.stringify({...b,language:LANG})}); await load(); await loadScrape(); }
    if(innerWidth>1100) setView("jobs");
    if(a.type==="run_search") await startScrape();
    else if(a.type==="set_search"&&["jobs","places","remote","tech","portals"].some(k=>a[k]!==undefined)) await startScrape(true);
    else await sortJobs2();
    return true; }catch(e){ toast(T("saveFail")+": "+e.message); return false; } }
  if(a.type==="set_status"&&STATUSES.includes(a.status)) return updateApp(a.key,{status:a.status,reason:a.reason||""});
  if(a.type==="add_note"&&a.text) return updateApp(a.key,{addNote:String(a.text)});
  if(a.type==="set_follow_up"&&/^\d{4}-\d{2}-\d{2}$/.test(a.date)) return updateApp(a.key,{followUp:a.date});
  if(a.type==="add_event"&&/^\d{4}-\d{2}-\d{2}$/.test(a.date)){
    const ev={appKey:a.appKey||a.key||null,kind:KINDS.includes(a.kind)?a.kind:"other",title:a.title||null,with:a.with||null,notes:a.notes||null,status:"scheduled",date:null,start:null,end:null};
    if(/^\d{1,2}:\d{2}$/.test(a.time||"")){ const {y,m,d}=parseYmd(a.date),[hh,mm]=a.time.split(":").map(Number),s=zoned(y,m,d,hh,mm); ev.start=s.toISOString(); ev.end=new Date(s.getTime()+(Number(a.durationMin)||60)*60000).toISOString(); } else ev.date=a.date;
    return saveEvent(ev);
  }
  if(a.type==="add_journal"&&a.text) return saveNote({text:String(a.text),appKey:a.appKey&&state.apps.has(a.appKey)?a.appKey:null});
  if(a.type==="set_job"){ const body={key:a.key}; if(["low","medium","high"].includes(a.fit)) body.fit=a.fit; if(["new","skipped","applied"].includes(a.status)) body.status=a.status; return jobUpdate(body); }
  if(a.type==="update_event"){
    const e=state.events.get(a.id); if(!e||e.virtual){ toast(T("saveFail")); return false; }
    const ev={...e}; if(["scheduled","pending","done","cancelled"].includes(a.status)) ev.status=a.status; else if(a.date&&ev.status==="pending") ev.status="scheduled";
    const dur=Number(a.durationMin)||(e.start&&e.end?Math.round((new Date(e.end)-new Date(e.start))/60000):60);
    if(/^\d{4}-\d{2}-\d{2}$/.test(a.date||"")||/^\d{1,2}:\d{2}$/.test(a.time||"")){
      const date=a.date||(e.start?ymd(new Date(e.start)):e.date), time=a.time||(e.start?hm(new Date(e.start)):null);
      if(date&&time){ const {y,m,d}=parseYmd(date),[hh,mm]=time.split(":").map(Number),s=zoned(y,m,d,hh,mm); ev.start=s.toISOString(); ev.end=new Date(s.getTime()+dur*60000).toISOString(); ev.date=null; }
      else if(date){ ev.date=date; ev.start=null; ev.end=null; }
    } else if(a.durationMin&&e.start){ ev.end=new Date(new Date(e.start).getTime()+dur*60000).toISOString(); }
    return saveEvent(ev);
  }
  toast("?"); return false;
}
function saveChat(){ const n=chat.turns.length-60; if(n>0&&!chat.busy){ chat.turns=chat.turns.slice(n); chat.proposals=Object.fromEntries(Object.entries(chat.proposals).map(([k,v])=>{ const [t,a]=k.split("."); return [`${t-n}.${a}`,v]; }).filter(([k])=>!k.startsWith("-"))); }
  lsSet("radar.chat",chat.turns.slice(-60)); lsSet("radar.session",chat.sessionId); lsSet("radar.proposals",chat.proposals); lsSet("radar.chatmode",chat.mode); }
/** Run one of the repo's workflows (/apply, /fill-form...) right here: a fresh Claude Code session in work mode. */
function workTask(command,label,opts){
  if(chat.busy){ toast(T("workBusy")); return; }
  chat.mode="work"; chat.sessionId=null; chat.proposals={}; chat.autoProceed=/^\/(apply|fill-form)\s/.test(command); chat.redo=!!(opts&&opts.redo);
  chat.turns.push({role:"note",content:T("workStarted",label||command)}); saveChat();
  if(innerWidth<=1100) setView("chat");
  askClaude(command);
}
function exitWork(){ if(chat.busy) return; chat.mode="chat"; chat.sessionId=null; chat.turns.push({role:"note",content:T("workExit")}); saveChat(); renderChat(); }
function quickAnswers(a){
  const picked=new Set(), el=h("div",{class:"opts"});
  for(const o of a.options.slice(0,8).map(String)) el.append(h("button",{type:"button",onclick:e=>{ if(!a.many) return askClaude(o); picked.has(o)?picked.delete(o):picked.add(o); e.currentTarget.setAttribute("aria-pressed",String(picked.has(o))); }},o));
  if(a.many) el.append(h("button",{type:"button",class:"btn primary",onclick:()=>picked.size?askClaude([...picked].join(", ")):toast(L2("Elige al menos una, o pulsa Saltar","Choose at least one, or press Skip"))},L2("Listo","Done")));
  el.append(h("button",{type:"button",class:"skip",onclick:()=>askClaude(L2("Saltar esta pregunta","Skip this question"))},L2("Saltar","Skip")));
  return el;
}
function renderChat(){
  let quick=null; const box=$("#ch-msgs"); box.replaceChildren();
  if(state.loaded!==undefined&&state.feat&&!state.feat.claude) box.append(connectCard());
  else if(!chat.turns.length) box.append(h("div",{class:"msg bot"},h("p",{text:T("chatHello")})));
  const wb=$("#workbar"); if(wb){ wb.hidden=chat.mode!=="work"; $("#workbar-text").textContent=T("workBar"); $("#work-exit").textContent=T("workExit"); $("#work-exit").disabled=chat.busy; }
  chat.turns.forEach((t,ti)=>{
    if(t.role==="note"){ box.append(h("div",{class:"msg note",text:t.content})); return; }
    if(t.role==="user"){ box.append(h("div",{class:"msg user"},...hidden(redact(t.content)))); return; }
    const {clean,actions}=splitActions(t.content);
    if(clean){ const m=h("div",{class:"msg bot"}); m.innerHTML=md(clean); docButtons(clean,m); if(/```/.test(clean)) m.append(h("button",{class:"btn small copy",onclick:()=>{ const c=/```[a-z]*\n([\s\S]*?)```/.exec(clean); copyText(c?c[1].trim():clean,m); }},T("copy"))); box.append(m); }
    actions.forEach((a,ai)=>{ const pid=`${ti}.${ai}`,st=chat.proposals[pid]||"open";
      if(a.type==="options"){ if(ti===chat.turns.length-1&&!chat.busy&&Array.isArray(a.options)) quick=quickAnswers(a); return; }
      if(AUTO.includes(a.type)&&st==="applied"){ box.append(h("div",{class:"did",text:describeAction(a)})); return; }
      const card=h("div",{class:"proposal"+(st!=="open"?" done":"")},h("div",{},h("b",{text:T("proposal")+": "}),h("span",{text:describeAction(a)})));
      if(st==="open") card.append(h("div",{class:"acts"},h("button",{class:"btn small primary",onclick:async()=>{ if(await applyAction(a)){ chat.proposals[pid]="applied"; saveChat(); renderChat(); } }},T("apply")),h("button",{class:"btn small",onclick:()=>{ chat.proposals[pid]="discarded"; saveChat(); renderChat(); }},T("discard"))));
      else card.append(h("div",{class:"faint",text:T(st==="applied"?"appliedP":"discardedP")}));
      box.append(card); });
    if(t.cost!=null) box.append(h("div",{class:"cost",text:`$${Number(t.cost).toFixed(3)}`}));
  });
  if(quick) box.append(quick);
  if(chat.busy&&chat.live) box.append(chat.live);
  $("#ch-sugg").replaceChildren(...(chat.turns.length||state.feat?.setup?[]:T("sugg").map(s=>h("button",{onclick:()=>askClaude(s)},s))));
  box.scrollTop=box.scrollHeight;
}
async function askClaude(text){
  text=String(text||"").trim(); if(!text) return; if(chat.busy) return toast(L2("Claude está respondiendo, espera un momento","Claude is answering, one moment"));
  if(innerWidth<=1100&&state.view!=="chat") setView("chat");
  chat.turns.push({role:"user",content:text}); saveChat();
  chat.busy=true; chat.ctl=new AbortController(); setMood("think");
  const live=h("div",{style:"display:flex;flex-direction:column;gap:6px;align-self:stretch"}),bubble=h("div",{class:"msg bot"},h("span",{class:"thinking"},h("i"),h("i"),h("i"))); live.append(bubble); chat.live=live;
  $("#ch-send").hidden=true; $("#ch-stop").hidden=false; renderChat();
  let acc="",final=null,cost=null,err=null;
  try{
    const r=await fetch("/api/chat",{method:"POST",signal:chat.ctl.signal,headers:{"content-type":"application/json","x-radar":"1"},body:JSON.stringify({message:text,sessionId:chat.sessionId,mode:chat.mode,context:{lang:LANG,tz:TZ,now:`${ymd(new Date())} ${hm(new Date())}`,autoProceed:chat.mode==="work"&&!!chat.autoProceed&&!chat.sessionId,redo:chat.mode==="work"&&!!chat.redo&&!chat.sessionId,summary:chat.mode==="work"?"":chatSummary()}})});
    if(!r.ok||!r.body) throw new Error((await r.json().catch(()=>({}))).error||r.statusText);
    const reader=r.body.getReader(),dec=new TextDecoder(); let buf="";
    for(;;){
      const {value,done}=await reader.read(); if(done) break; buf+=dec.decode(value,{stream:true});
      let i; while((i=buf.indexOf("\n\n"))>=0){ const chunk=buf.slice(0,i); buf=buf.slice(i+2); if(!chunk.startsWith("data: ")) continue; let ev; try{ ev=JSON.parse(chunk.slice(6)); }catch{ continue; }
        // AG-UI events (see tools/radar/server.ts)
        if(ev.type==="TEXT_MESSAGE_START"){ if(acc&&!acc.endsWith("\n")) acc+="\n\n"; }
        else if(ev.type==="TEXT_MESSAGE_CONTENT"){ if(mascotMood!=="talk") setMood("talk"); acc+=ev.delta||""; bubble.innerHTML=md(splitActions(acc).clean.replace(/```radar-action[\s\S]*$/,"")||"…"); $("#ch-msgs").scrollTop=1e9; }
        else if(ev.type==="TOOL_CALL_START"){ setMood("think"); const verb=(T("toolLabel")||{})[ev.toolCallName]||ev.toolCallName; live.insertBefore(h("div",{class:"toolline",text:`${verb} ${String(ev.detail||"").slice(0,140)}`}),bubble); $("#ch-msgs").scrollTop=1e9; }
        else if(ev.type==="RUN_FINISHED"){ final=ev.result?.text||acc; cost=ev.result?.costUsd??null; claudeUse(); if(ev.threadId) chat.sessionId=ev.threadId; }
        else if(ev.type==="RUN_ERROR") err=ev.message; }
    }
  }catch(e){ err=e.name==="AbortError"?"stopped":e.message; }
  finally{
    chat.busy=false; chat.live=null; $("#ch-send").hidden=false; $("#ch-stop").hidden=true;
    if(err&&err!=="stopped"&&!final) setMood("sad",2600); else if(err==="stopped") setMood("idle"); else setMood("happy",1500);
    if(chat.mode==="work") setTimeout(()=>checkMail(true),2000);
    if(/No conversation found/i.test(err||"")&&chat.sessionId){ chat.sessionId=null; chat.turns.pop(); return askClaude(text); } // old conversations expire: start a new one with the same message
    if(err==="stopped") chat.turns.push({role:"assistant",content:(acc?acc+"\n\n":"")+T("stopped")});
    else if(err&&!final) chat.turns.push({role:"assistant",content:`${T("chatErr")}: ${say(err)}`});
    else { chat.turns.push({role:"assistant",content:final??acc,cost}); const ti=chat.turns.length-1;
      if(chat.mode!=="work"){ const mine=splitActions(final??acc).actions.filter((a,ai)=>AUTO.includes(a.type)&&(chat.proposals[`${ti}.${ai}`]="applied")); (async()=>{ for(const a of mine) await applyAction(a); })(); } }
    saveChat(); renderChat();
    if(chat.mode==="work") load();
  }
}

