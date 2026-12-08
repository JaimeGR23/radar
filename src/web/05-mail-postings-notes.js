/* ---- email: what matters first, the rest in the history ---- */
const ml={q:"",f:"all",max:30,sel:null,talk:null,err:"",replies:new Map(),asked:false,timer:null,busy:false};
const MK=()=>({received:[L2("Recibida","Received"),"--s-applied"],rejected:[L2("Rechazo","Rejection"),"--s-rejected"],interview:[L2("Entrevista","Interview"),"--s-interview"],test:[L2("Prueba","Test"),"--s-interview"],offer:[L2("Oferta","Offer"),"--s-offer"],info:[L2("Mensaje","Message"),"--faint"]});
const kindTag=k=>{ const [t,c]=MK()[k]||MK().info; return h("span",{class:"ml-kind"},h("i",{style:`background:var(${c})`}),t); };
const sender=s=>(s||"").replace(/<.*/,"").replace(/"/g,"").trim()||(s||"").replace(/[<>]/g,"");
const norm=s=>String(s||"").normalize("NFKD").replace(/[̀-ͯ]/g,"").toLowerCase();
const waits=i=>i.reply&&!i.done;
function mailGroups(){
  const by=new Map(), brief=state.mail?.briefing?.lines; for(const i of state.mail?.items||[]){ const k=i.appKey||`${i.box} ${i.thread}`; by.set(k,[...(by.get(k)||[]),i]); }
  return [...by.values()].map(items=>{ items.sort((a,b)=>b.at.localeCompare(a.at)); const last=items[0], app=state.apps.get(last.appKey), known=items.find(i=>i.company), wait=items.find(waits), line=brief?.find(l=>items.some(i=>i.id===l.id));
    const fresh=items.some(i=>!i.seen&&Date.now()-new Date(i.at)<14*864e5);
    return {items,last,app,name:app?.company||known?.company||sender(last.from)||L2("Correo","Email"),role:app?.role||known?.role||"",wait,fresh,say:line?.say||(wait||last).say||(wait||last).subject||"",top:!!wait||fresh&&(["interview","test","offer"].includes(last.kind)||(brief?!!line:last.kind==="rejected")),n:line?brief.indexOf(line):99}; }).sort((a,b)=>b.last.at.localeCompare(a.last.at));
}
const topMail=()=>mailGroups().filter(g=>g.top).sort((a,b)=>!!b.wait-!!a.wait||a.n-b.n);
const mailDate=at=>{ const d=new Date(at); return ymd(d)===todayYmd()?hm(d):fmtShort(d); };
const setMail=(ids,p)=>write(()=>api("/api/mail/mark",posts({ids,...p})));
/** Seen: off this list. Nothing is deleted: what Radar noted stays, the email goes to the history, and comes back if they write again. */
async function dropMail(gs){ const all=gs.flatMap(g=>g.items), ids=f=>all.filter(f).map(i=>i.id), unseen=ids(i=>!i.seen), open=ids(i=>!i.done), own=ids(i=>waits(i)&&i.own), said=ids(i=>i.own===false);
  if(await setMail(ids(()=>true),{done:true,seen:true,own:false})) toast(L2("Visto. Lo anotado sigue en Candidaturas y Calendario, y el correo en el historial.","Seen. What was noted stays in Applications and Calendar, and the email in the history."),async()=>{ await setMail(ids(()=>true),{own:null}); if(said.length) await setMail(said,{own:false}); await setMail(open,{done:false}); if(own.length) await setMail(own,{own:true}); if(unseen.length) await setMail(unseen,{seen:false}); }); }
/** Claude can be wrong about what is pending: the person has the last word. */
function pendingPick(g){ const b=(on,t,tip,go)=>h("button",{class:"chipf","aria-pressed":String(on),title:tip,onclick:async()=>{ if(!on&&await go()) renderTalk(); }},t);
  return h("div",{class:"chips",role:"group","aria-label":L2("¿Queda algo por hacer?","Is there anything left to do?"),style:"margin:10px 0 0"},
    b(!!g.wait,L2("Te toca a ti","Your turn"),L2("Tienes que responder o hacer algo. Sale en Lo importante.","You have to answer or do something. It shows in What matters."),()=>setMail([g.last.id],{reply:true,done:false,own:true})),
    b(!g.wait,L2("Nada pendiente","Nothing pending"),L2("Ya está hecho o no hace falta. Si te escriben otra vez, Radar te avisa.","It is done or not needed. If they write again, Radar tells you."),()=>setMail(g.items.map(i=>i.id),{done:true,own:false}))); }
const whenLong=at=>new Date(at).toLocaleString(LOC(),{weekday:"short",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",timeZone:TZ});
/** What Radar wrote down from these emails: the application's new status and the date in the calendar. Said plainly, so "Seen" is not read as throwing it away. */
function mailNoted(g){
  const moved=g.items.find(i=>i.to), ev=g.items.map(i=>i.ev?.id&&state.events.get(i.ev.id)).find(Boolean), dated=["interview","test"].includes((g.wait||g.last).kind);
  const since=new Date((g.wait||g.last).at).getTime()-3600e3, mine=dated&&g.app?eventsList().filter(e=>e.appKey===g.app.key&&e.status!=="cancelled"&&e.start&&new Date(e.start)>=since).sort((a,b)=>String(a.start).localeCompare(String(b.start))):[];
  const next=ev||mine.find(e=>new Date(e.start)>Date.now())||mine.at(-1);
  const parts=[moved?h("span",{},L2("Candidatura: ","Application: "),h("b",{text:stLabel(moved.to)})):null,
    next?h("button",{class:"lnk",title:L2("Abrir la cita","Open the event"),onclick:()=>openEvent(next.id)},L2("En el calendario: ","In the calendar: "),h("b",{text:whenLong(next.start)})):null].filter(Boolean);
  if(!parts.length&&!dated) return null;
  return h("div",{class:"ml-noted"+(parts.length?"":" need")},
    ...(parts.length?[h("span",{class:"ok",text:"✓ "+L2("Anotado","Noted")}),...parts]:[h("span",{text:L2("Sin fecha en tu calendario todavía","No date in your calendar yet")}),
      h("button",{class:"lnk",onclick:()=>openEventForm({appKey:g.app?.key||null,kind:(g.wait||g.last).kind})},L2("Apuntar cita","Add the date"))])); }
function topRow(g){ const i=g.wait||g.last;
  return h("li",{class:"ml-top"+(g.wait?" wait":"")},h("button",{class:"ml-open",onclick:()=>openTalk(i.id)},h("span",{class:"ml-who"},h("b",{text:g.name}),g.wait?h("span",{class:"ml-wait",text:L2("Te toca a ti","Your turn")}):kindTag(i.kind),h("time",{text:mailDate(i.at)})),h("span",{class:"ml-say",text:g.say})),
    g.wait&&state.feat?.claude?h("button",{class:"btn small primary",onclick:()=>openTalk(i.id,true)},L2("Responder","Answer")):null,
    h("button",{class:"btn small",title:g.wait?L2("Ya lo has hecho: sale de esta lista. Sigue en el historial.","You have done it: it leaves this list. It stays in the history."):L2("Ya lo has visto: sale de esta lista. Lo anotado se queda en Candidaturas y Calendario, y el correo en el historial.","You have seen it: it leaves this list. What was noted stays in Applications and Calendar, and the email in the history."),onclick:()=>dropMail([g])},g.wait?L2("Ya está hecho","Already done"):L2("Visto","Seen")),
    mailNoted(g));
}
function renderMail(){
  const boxes=state.settings.mail||[], P=state.mail?.progress||{}, all=mailGroups(), top=topMail(), B=state.mail?.briefing, go=$("#ml-check");
  $("#ml-boxes").textContent=L2("Correos conectados","Connected mailboxes"); $("#ml-boxes").hidden=!boxes.length; go.hidden=!boxes.length; go.disabled=!!P.running; go.textContent=P.running?L2("Revisando…","Checking…"):L2("Revisar correo","Check email");
  $("#ml-when").textContent=P.at?L2("Revisado ","Checked ")+relTime(new Date(P.at)):""; mailProgress(P); renderKeep();
  renderChats(); $("#ml").hidden=!all.length; const none=$("#ml-none"); none.hidden=!!all.length;
  if(!all.length) none.replaceChildren(...[h("h2",{text:boxes.length?L2("Aún no hay correos","No emails yet"):L2("Tus respuestas de empresas, aquí","Your answers from companies, here")}),h("p",{class:"muted",text:boxes.length?L2("Pulsa Revisar correo. La primera vez lee los últimos dos meses y tarda unos minutos.","Press Check email. The first time it reads the last two months and takes a few minutes."):L2("Conecta el correo con el que te apuntas a las ofertas. Radar pone al día tus candidaturas y te ayuda a responder.","Connect the mailbox you apply with. Radar keeps your applications up to date and helps you answer.")}),boxes.length?null:h("button",{class:"btn primary",onclick:openMailboxes},L2("Conectar correo","Connect email"))].filter(Boolean));
  $("#ml-now").replaceChildren(...[h("header",{},h("h3",{text:L2("Lo importante","What matters")}),top.length>1?h("button",{class:"lnk",title:L2("Quita todo de esta lista. Lo anotado se queda y los correos siguen en el historial.","Takes everything off this list. What was noted stays and the emails stay in the history."),onclick:()=>dropMail(top)},L2("Marcar todo como visto","Mark all as seen")):null,state.feat?.claude?h("button",{class:"btn small",disabled:ml.busy||!!P.running,onclick:sumMail},ic("chat"),ml.busy?L2("Resumiendo…","Summing up…"):L2("Resumir novedades","Sum up the news")):null),
    top.length?h("ul",{},...top.map(topRow)):h("p",{class:"muted",text:L2("Estás al día. No hay nada que necesite tu atención.","You are up to date. Nothing needs your attention.")})]);
  const F=[["all",L2("Todo","All"),()=>true],["interview",L2("Entrevistas","Interviews"),["interview","test","offer"]],["rejected",L2("Rechazos","Rejections"),["rejected"]],["received",L2("Confirmaciones","Confirmations"),["received"]]], pass=F.find(f=>f[0]===ml.f)[2], q=norm(ml.q);
  $("#ml-f").replaceChildren(...F.map(([k,t])=>h("button",{class:"chipf","aria-pressed":String(ml.f===k),onclick:()=>{ ml.f=k; ml.max=30; renderMail(); }},t)));
  const K=state.mail?.keep; // with the copy, the search also looks inside the emails
  if(K?.on&&q.trim().length>=3&&ml.hitsFor!==q){ clearTimeout(ml.st); ml.st=setTimeout(()=>api("/api/mail/search",posts({q:ml.q})).then(r=>{ ml.hits=new Set(r.ids); ml.hitsFor=q; renderMail(); }).catch(()=>{}),300); }
  const inText=g=>!!K?.on&&ml.hitsFor===q&&g.items.some(i=>ml.hits?.has(i.id));
  const rest=all.filter(g=>(q||!g.top)&&(pass===F[0][2]||g.items.some(i=>pass.includes(i.kind)))&&(!q||norm([g.name,g.role,...g.items.flatMap(i=>[i.from,i.subject,i.say])].join(" ")).includes(q)||inText(g)));
  $("#ml-items").replaceChildren(...(rest.length?rest.slice(0,ml.max).map(g=>h("button",{class:"ml-row",onclick:()=>openTalk(g.last.id)},kindTag(g.last.kind),h("b",{text:g.name}),h("span",{class:"ml-sub",text:g.last.say||g.last.subject||g.role}),h("time",{text:mailDate(g.last.at)}))):[h("div",{class:"empty",text:q?L2("Nada con esa búsqueda.","Nothing matches."):L2("Nada por aquí.","Nothing here.")})]),rest.length>ml.max?h("button",{class:"btn small",style:"margin-top:10px",onclick:()=>{ ml.max+=60; renderMail(); }},L2(`Ver más (${rest.length-ml.max})`,`Show more (${rest.length-ml.max})`)):"");
  if(!ml.asked&&boxes.length&&all.length&&!P.running){ ml.asked=true; api("/api/mail/load",posts({})).then(d=>{ state.mail=d; renderAll(); }).catch(e=>toast(e.message)); }
  if(P.running) followMail();
}
async function sumMail(){ const lang=LANG; ml.busy=true; renderMail(); try{ state.mail=await api("/api/mail/brief",posts({})); }catch(e){ toast(e.message); } ml.busy=false; if(lang!==LANG) return sumMail(); renderAll(); }
const mailError=e=>/is not a function|is not defined|Cannot read propert|TypeError|ReferenceError/.test(e)
  ?L2(`No se pudo revisar el correo por un fallo de Radar. Vuelve a probar en un rato o actualiza Radar. (Detalle: ${e})`,`Could not check email because of a fault in Radar. Try again later or update Radar. (Detail: ${e})`)
  :L2("No se pudo revisar el correo: ","Could not check email: ")+e;
function mailProgress(P){
  const box=$("#ml-prog"), n=P.total?` ${P.done} ${L2("de","of")} ${P.total}`:""; box.hidden=!P.running&&!P.error; box.classList.toggle("bad",!!P.error);
  box.querySelector("i").style.width=(P.percent||0)+"%"; box.firstElementChild.hidden=!!P.error; box.firstElementChild.setAttribute("aria-valuenow",P.percent||0);
  box.lastElementChild.textContent=P.error?mailError(P.error):{open:L2("Abriendo tu correo…","Opening your mailbox…"),read:L2("Leyendo correos de trabajo:","Reading job emails:")+n,think:L2("Claude los está entendiendo:","Claude is making sense of them:")+n,sum:L2("Separando lo importante…","Picking out what matters…")}[P.phase]||"";
}
function followMail(quiet){
  if(ml.timer) return;
  ml.timer=setInterval(async()=>{ let P; try{ P=(await api("/api/mail/progress")).progress; }catch{ return; } state.mail.progress=P; mailProgress(P); if(P.running) return;
    clearInterval(ml.timer); ml.timer=null; await load(); if(P.error||quiet&&!P.changed?.length) return;
    if(state.lastMain==="jobs") loadJobs();
    toast(P.changed?.length?L2(`${P.found} correos nuevos. ${P.changed.length===1?"1 candidatura actualizada":P.changed.length+" candidaturas actualizadas"}.`,`${P.found} new emails. ${P.changed.length} application${P.changed.length===1?"":"s"} updated.`):P.found?L2(P.found===1?"1 correo nuevo":`${P.found} correos nuevos`,`${P.found} new email${P.found===1?"":"s"}`):L2("No hay correos nuevos","No new emails")); },600);
}
async function startMail(){ try{ const d=await api("/api/mail/check",posts({})); state.mail={...state.mail,progress:d.progress}; renderMail(); }catch(e){ toast(e.message); } }
const talkGroup=()=>mailGroups().find(g=>g.items.some(i=>i.id===ml.sel));
async function openTalk(id,answer){
  Object.assign(ml,{sel:id,talk:null,err:"",url:null}); const g=talkGroup(); if(!g) return;
  drawer(g.name,g.role,h("div",{id:"ml-read"})); $("#layer dialog").classList.add("ml-dlg"); renderTalk();
  const ids=g.items.filter(i=>!i.seen).map(i=>i.id); if(ids.length) api("/api/mail/mark",posts({ids,seen:true})).catch(()=>{});
  try{ const d=await api("/api/mail/talk",posts({id})); if(ml.sel===id){ ml.talk=d.msgs; ml.url=d.url; } }catch(e){ if(ml.sel===id) ml.err=e.message; }
  if(ml.sel!==id) return; renderTalk(); const last=$("#ml-read .tl li:last-child"); last?.scrollIntoView({block:"start"});
  if(answer&&ml.talk&&!ml.replies.get(id)) $("#ml-read .ml-reply .btn")?.click();
}
const withLinks=t=>t.split(/(https:\/\/[^\s<>()"]+)/).flatMap((x,i)=>i%2?[h("a",{href:x,target:"_blank",rel:"noopener noreferrer",text:x.length>60?x.slice(0,57)+"…":x})]:hidden(x));
function renderTalk(){
  const g=talkGroup(), box=$("#ml-read"); if(!g||!box) return;
  const act=(fn,msg)=>async()=>{ if(await write(fn,msg)) renderTalk(); }, last=(ml.talk?.length||0)-1;
  let adopt=null; if(!g.app){ const pick=h("select",{"aria-label":L2("Candidatura","Application")},h("option",{value:"",text:L2("Elige una candidatura","Choose an application")}),h("option",{value:"+",text:L2("Es una nueva","It is a new one")}),...[...state.apps.values()].sort((a,b)=>a.company.localeCompare(b.company)).map(a=>h("option",{value:a.key,text:`${a.company} · ${a.role}`.slice(0,90)}))), c=h("input",{type:"text",placeholder:L2("Empresa","Company")}), r=h("input",{type:"text",placeholder:L2("Puesto","Job")}); c.value=g.items.find(i=>i.company)?.company||""; r.value=g.role;
    adopt=h("details",{class:"ml-adopt"},h("summary",{text:L2("No está unido a ninguna candidatura. Elegir","Not linked to an application. Choose")}),h("div",{class:"row"},pick,c,r,h("button",{class:"btn small",onclick:()=>pick.value?act(()=>api("/api/mail/adopt",posts({id:g.last.id,appKey:pick.value==="+"?"":pick.value,company:c.value,role:r.value})),T("saved"))():pick.focus()},L2("Guardar","Save")))); c.hidden=r.hidden=true; pick.value=""; pick.onchange=()=>{ c.hidden=r.hidden=pick.value!=="+"; }; pick.querySelector("option").disabled=true; }
  const line=h("ol",{class:"tl"},...(ml.talk||[]).map((m,n)=>{ const i=g.items.find(x=>x.at===m.at), body=h("div",{class:"tl-b"+(n<last&&m.text.length>200?" cut":"")},...withLinks(m.text));
    return h("li",{class:m.mine?"mine":"",style:i?`--k:var(${MK()[i.kind][1]})`:""},h("div",{class:"tl-h"},h("b",{text:m.mine?L2("Tú","You"):sender(m.from)}),i?kindTag(i.kind):null,h("time",{text:new Date(m.at).toLocaleString(LOC(),{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",timeZone:TZ})}),m.url?h("button",{class:"lnk",title:L2("Abre este correo en Gmail","Opens this email in Gmail"),onclick:()=>api("/api/open",posts({url:m.url})).catch(e=>toast(e.message))},L2("Abrir en Gmail","Open in Gmail")):null),body,
      body.classList.contains("cut")?h("button",{class:"lnk",onclick:e=>{ body.classList.remove("cut"); e.target.remove(); }},L2("Ver entero","Show all")):null,
      i?.to||i?.ev?h("div",{class:"tl-c"},[i.to?`${stLabel(i.was)} → ${stLabel(i.to)}`:"",i.ev?L2("Entrevista en tu calendario","Interview in your calendar"):""].filter(Boolean).join(" · ")," ",h("button",{class:"lnk",onclick:act(async()=>{ const r=await api("/api/mail/undo",posts({id:i.id})); if(r.kept) setTimeout(()=>toast(L2("Deshecho, pero la candidatura se queda como está: un correo posterior la cambió.","Undone, but the application stays as it is: a later email changed it.")),3200); return r; },L2("Deshecho","Undone"))},L2("Deshacer","Undo"))):null); }));
  const foot=h("div",{class:"ml-reply"}), web=ml.url&&!ml.talk?.some(m=>m.url)?h("button",{class:"btn small",style:"float:right",onclick:()=>api("/api/open",posts({url:ml.url})).catch(e=>toast(e.message))},ic("mail"),ml.url.includes("google")?L2("Abrir en Gmail","Open in Gmail"):L2("Abrir en mi correo","Open in my mail")):null; box.replaceChildren(...[web,g.app?h("div",{class:"row",style:"align-items:center"},statusPill(g.app.status),h("button",{class:"lnk",onclick:()=>openApp(g.app.key)},L2("Ver candidatura","See application"))):adopt,pendingPick(g),ml.talk?line:h("div",{class:"empty",text:ml.err||L2("Abriendo la conversación…","Opening the conversation…")}),ml.talk?foot:null].filter(Boolean));
  if(ml.talk) renderReply(foot,g);
}
/** First what only the person can decide, then the text, and at the end their own mail. What they write stays if they close the window. */
function renderReply(box,g){
  const id=ml.sel, R=ml.replies.get(id), put=x=>{ if(x) ml.replies.set(id,x); else ml.replies.delete(id); if(ml.sel===id&&box.isConnected) renderReply(box,g); };
  const run=async(body,busy)=>{ const was=ml.replies.get(id); put({...was,busy,err:""}); try{ const d=await api("/api/mail/reply",posts({id,slots:`(${TZ})\n`+slotsText(findSlots({durationMin:60,from:todayYmd(),to:addDaysYmd(todayYmd(),14)}),TZ,60),...body})); const now=ml.replies.get(id)||{}; put({...now,...d,busy:"",log:body.step==="write"?[...(now.log||[]),{ask:body.change||"",note:d.note||""}]:now.log}); }catch(e){ put({...ml.replies.get(id),busy:"",err:e.message}); } };
  const err=R?.err?h("div",{style:"color:var(--bad)",text:R.err}):null, area=(a,v,on)=>{ const t=h("textarea",a); t.value=t.dataset.was=v; t.oninput=()=>{ t.dataset.was=t.value; on(t.value); }; return t; };
  if(R?.busy&&R.text===undefined) return box.replaceChildren(h("div",{class:"muted",role:"status",text:R.busy}));
  if(!R||!R.questions&&R.text===undefined) return box.replaceChildren(...[err,h("div",{class:"row"},state.feat?.claude?h("button",{class:"btn "+(g.wait?"primary":""),onclick:()=>run({step:"ask"},L2("Claude está mirando qué necesita preguntarte…","Claude is working out what to ask you…"))},ic("chat"),L2("Preparar respuesta","Prepare an answer")):null,g.wait?h("button",{class:"btn",title:L2("Ya lo has hecho o no hace falta: sale de Lo importante. Sigue en el historial.","Done or not needed: it leaves What matters. It stays in the history."),onclick:()=>{ closeLayer(); dropMail([g]); }},L2("Ya está hecho","Already done")):null)].filter(Boolean));
  if(R.text===undefined){
    const A=R.questions.map(q=>area({rows:(q.a??q.suggestion).length>90?3:2,placeholder:L2("Si lo dejas vacío, el correo no lo menciona","If you leave it empty, the email does not mention it")},q.a??q.suggestion,v=>{ q.a=v; }));
    return box.replaceChildren(...[h("h3",{text:R.questions.length?L2("Confirma esto antes de escribir","Confirm this before writing"):L2("No hace falta preguntarte nada","There is nothing to ask you")}),...R.questions.map((q,i)=>h("div",{class:"ml-q"},h("label",{},h("b",{text:q.q}),A[i]),q.options.length?h("div",{class:"chips"},...q.options.map(o=>h("button",{class:"chipf",type:"button",onclick:()=>{ A[i].value=o; A[i].oninput(); }},o))):null)),
      err,h("div",{class:"row"},h("button",{class:"btn primary",onclick:()=>{ const answers=R.questions.map((q,i)=>({q:q.q,a:A[i].value})); ml.replies.set(id,{...R,answers}); run({step:"write",answers},L2("Escribiendo el correo…","Writing the email…")); }},L2("Confirmar y escribir","Confirm and write")),h("button",{class:"btn",onclick:()=>put(null)},T("cancel")))].filter(Boolean));
  }
  const t=area({class:"ml-draft",rows:Math.min(22,Math.max(8,R.text.split("\n").length+3)),"aria-label":L2("Borrador","Draft")},R.text,v=>{ R.text=v; }), ch=h("input",{type:"text",placeholder:L2("Pide un cambio: más corto, otro horario…","Ask for a change: shorter, another time…")}), note=h("div",{class:"muted",role:"status",text:R.sent||""});
  const change=()=>{ if(ch.value.trim()&&!R.busy){ R.asking=ch.value.trim(); run({step:"write",answers:R.answers,draft:t.value,change:ch.value},L2("Claude está cambiando el correo…","Claude is changing the email…")); } }; ch.onkeydown=e=>{ if(e.key==="Enter") change(); };
  if(R.busy){ t.readOnly=true; ch.disabled=true; }
  /* what Claude says about the draft, under it, with what you asked */
  const said=(R.log||[]).filter(x=>x.ask||x.note), talk=said.length||R.busy?h("div",{class:"ml-talk","aria-live":"polite"},...said.flatMap(x=>[x.ask?h("div",{class:"msg user",text:x.ask}):null,x.note?h("div",{class:"msg bot"},h("b",{class:"ml-who",text:"Claude"}),h("span",{text:x.note})):null]).filter(Boolean),
    ...(R.busy?[h("div",{class:"msg user",text:R.asking||""}),h("div",{class:"msg bot ml-wait",role:"status"},h("span",{class:"dots"},h("i"),h("i"),h("i")),h("span",{text:R.busy}))]:[])):null;
  const open=async e=>{ const b=e.currentTarget; b.disabled=true; note.textContent=L2("Guardando el borrador en tu correo…","Saving the draft in your mailbox…"); try{ const d=await api("/api/mail/draft",posts({id,text:t.value})); R.sent=note.textContent=L2("El borrador está en tu correo, dentro de la conversación. Léelo y pulsa Enviar allí.","The draft is in your mailbox, inside the conversation. Read it and press Send there.")+(d.url?"":L2(" Abre tu correo y mira en Borradores."," Open your mail and look in Drafts.")); }catch(x){ note.textContent=x.message; b.disabled=false; } };
  box.replaceChildren(...[h("h3",{text:L2("Tu respuesta","Your answer")}),h("div",{class:"muted",text:`${L2("Para","To")}: ${R.to}`}),t,talk,h("div",{class:"dv-ask"},ch,h("button",{class:"btn",disabled:!!R.busy,onclick:change},L2("Cambiar","Change"))),err,R.dead?h("div",{class:"muted",text:L2("Esa dirección no admite respuestas. Copia el texto y contesta donde te indiquen.","That address does not take answers. Copy the text and answer where they tell you.")}):null,
    h("div",{class:"row"},R.dead?null:h("button",{class:"btn primary",onclick:open},ic("mail"),L2("Abrir borrador en mi correo","Open the draft in my mail")),h("button",{class:"btn",onclick:()=>copyText(t.value,t)},L2("Copiar texto","Copy text")),h("button",{class:"btn",style:"margin-left:auto",onclick:()=>put(null)},L2("Descartar borrador","Discard draft"))),note].filter(Boolean));
}
/* ---- the same, written by hand ---- */
function openProfile(){
  const es=LANG==="es", P=state.search||{}, first=!!state.feat?.setup;
  const ta=(id,rows,v,ph)=>{ const e=h("textarea",{id,rows,placeholder:ph}); e.value=v||""; return e; };
  const name=h("input",{type:"text",id:"pf-name",value:P.name||"",autocomplete:"off"});
  const jobs=ta("pf-jobs",4,(P.jobs||[]).join("\n"),es?"administrativa\nrecepcionista":"office assistant\nreceptionist");
  const places=ta("pf-places",2,(P.places||[]).join("\n"),es?"Madrid, España":"Madrid, Spain");
  const remote=h("input",{type:"checkbox",id:"pf-remote"}); remote.checked=!!P.remote;
  const tech=h("input",{type:"checkbox",id:"pf-tech"}); tech.checked=!!P.tech;
  const avoid=h("input",{type:"text",id:"pf-avoid",value:P.avoid||"",placeholder:es?"becario, comercial":"internship, sales"});
  const about=ta("pf-about",6,P.about,es?"Experiencia, estudios, idiomas, horario, sueldo mínimo, lo que no quieres…":"Experience, studies, languages, hours, minimum pay, what you do not want…");
  const f=(id,label,el)=>h("div",{class:"field"},h("label",{class:"label",for:id},label),el);
  const chk=(el,t)=>h("label",{style:"display:flex;gap:8px;align-items:center;font-size:13px"},el,t);
  const save=async()=>{ if(!jobs.value.trim()){ toast(es?"Escribe al menos un trabajo":"Write at least one job"); jobs.focus(); return; }
    if(await write(async()=>{ await api("/api/profile",{method:"POST",body:JSON.stringify({language:LANG,name:name.value,jobs:jobs.value,places:places.value,remote:remote.checked,tech:tech.checked,avoid:avoid.value,about:about.value})}); await api("/api/settings",{method:"POST",body:JSON.stringify({language:LANG})}); },T("saved"))){ closeLayer(); await loadScrape(); setView("jobs"); startScrape(true); } };
  drawer(first?(es?"Hola. ¿Qué trabajo buscas?":"Hi. What job are you looking for?"):(es?"Mi perfil":"My profile"),first?(es?"Se queda en tu ordenador":"This stays on your computer"):null,
    connectCard(),f("pf-name",es?"Tu nombre":"Your name",name),f("pf-jobs",es?"Trabajos que buscas (uno por línea)":"Jobs you are looking for (one per line)",jobs),
    f("pf-places",es?"Dónde (un lugar por línea)":"Where (one place per line)",places),chk(remote,es?"También en remoto":"Remote too"),chk(tech,es?"Busco en informática o tecnología":"I am looking in IT or tech"),
    f("pf-avoid",es?"No me enseñes ofertas con estas palabras":"Do not show me postings with these words",avoid),
    h("div",{class:"field"},h("label",{class:"label",for:"pf-about"},es?"Sobre ti (Claude lo usa para elegir ofertas)":"About you (Claude uses it to pick postings)"),about),
    h("div",{class:"row"},h("button",{class:"btn primary",onclick:save},es?"Guardar y buscar":"Save and search"),h("button",{class:"btn",onclick:closeLayer},T("cancel"))));
}
/* ---- picks: only what Claude judged worth it ---- */
/* ---- prepare once: a posting whose application already has its PDFs shows them instead of preparing again ---- */
function preparedApp(j){
  const base=s=>String(s||"").split("?")[0].replace(/\/+$/,"").toLowerCase(), u=base(safeUrl(j.url));
  if(u) for(const a of state.apps.values()) if(a.source&&base(a.source)===u) return a;
  return trackerAppFor(j);
}
function prepActions(j,cls="btn"){
  const url=safeUrl(j.url), a=preparedApp(j), made=state.docs?.[docKeyOf(j)]||a?.cvPdf;
  const sent=async()=>{ if(a) return markApplied(a); if(await write(async()=>{ await api("/api/apps",{method:"POST",body:JSON.stringify({company:j.company||"—",role:j.title,status:"applied",source:url||""})}); await api("/api/jobs/update",{method:"POST",body:JSON.stringify({key:j.seenKey||j.key,status:"applied"})}); },T("saved"))) renderJobs(); };
  return [h("button",{class:cls+(made?" made":""),onclick:()=>openDocs(j,a)},ic("doc"),made?L2("Ver CV y carta","See CV and letter"):L2("CV y carta","CV and letter")),payButton(j,cls),
    !a||["new","drafted"].includes(a.status)?h("button",{class:cls,onclick:sent},T("markApplied")):null];
}
/* ---- fill a form: the user pastes the real form URL (the company page reached after "Apply"),
   Claude prepares the documents first if this exact posting has none, then fills; never submits ---- */
function fillFlow(j){
  const posting=safeUrl(j.url);
  const inp=h("input",{type:"url",id:"ff-url",placeholder:"https://…",autocomplete:"off",spellcheck:"false"});
  const err=h("div",{class:"ag-sub",style:"color:#d1242f",hidden:true});
  const q=s=>String(s||"").replace(/["\n\r]/g,"'").trim();
  const go=()=>{
    const form=safeUrl(inp.value.trim());
    if(!form){ err.textContent=T("ffBad"); err.hidden=false; inp.focus(); return; }
    closeLayer();
    const args=[form, posting&&posting!==form?`--posting ${posting}`:"", `--role "${q(j.title)}"`, `--company "${q(j.company)}"`].filter(Boolean).join(" ");
    workTask(`/fill-form ${args}`,`${T("pkFill")} · ${j.title} (${j.company})`);
  };
  inp.addEventListener("keydown",e=>{ if(e.key==="Enter"&&!e.isComposing){ e.preventDefault(); go(); } });
  drawer(T("ffTitle"),[j.title,j.company].filter(Boolean).join(" · "),
    h("ol",{class:"ag-sub",style:"margin:0 0 12px;padding-left:18px;line-height:1.6"},...T("ffSteps").map(s=>h("li",{text:s}))),
    posting?h("div",{class:"row",style:"margin-bottom:12px"},h("a",{class:"btn",href:posting,target:"_blank",rel:"noopener noreferrer"},T("openPosting"))):null,
    h("div",{class:"field"},h("label",{class:"label",for:"ff-url"},T("ffFormLabel")),inp,err),
    h("div",{class:"row"},h("button",{class:"btn primary",onclick:go},T("ffStart")),h("button",{class:"btn",onclick:closeLayer},T("cancel"))));
  setTimeout(()=>inp.focus(),60);
}
function pickActions(j){
  const url=safeUrl(j.url);
  return h("div",{class:"pacts"},
    url?h("a",{class:"btn primary",href:url,target:"_blank",rel:"noopener noreferrer"},T("openPosting")):null,
    ...prepActions(j),
    h("button",{class:"btn work-fill",onclick:()=>fillFlow(j)},T("pkFill")),
    h("button",{class:"btn ai",onclick:()=>{ askClaude(LANG==="es"?`Háblame más de la oferta "${j.title}" en ${j.company} (${j.url}). Lee el texto si puedes y dime cómo enfocaría la candidatura.`:`Tell me more about "${j.title}" at ${j.company} (${j.url}) and how I should pitch my application.`); }},T("pkAsk")),
    h("button",{class:"btn danger",onclick:()=>dismiss(j)},T("skip")));
}
function contactsLabel(j){ const c=j.contacts; if(!c?.length) return null;
  return h("button",{class:"lbl green",style:"background:none;cursor:pointer",title:L2("Conoces a gente en esta empresa","You know people at this company"),onclick:()=>openContacts(j),text:L2(c.length===1?`Conoces a ${c[0].name}`:`Conoces a ${c.length} personas`,c.length===1?`You know ${c[0].name}`:`You know ${c.length} people`)}); }
function pickCard(j){
  const sc=Number(j.rank_score)||0, cls=sc>=70?"":sc>=55?"mid":"low", url=safeUrl(j.url);
  const pin='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m12.596 11.596-3.535 3.536a1.5 1.5 0 0 1-2.122 0l-3.535-3.536a6.5 6.5 0 1 1 9.192-9.193 6.5 6.5 0 0 1 0 9.193Zm-1.06-8.132v-.001a5 5 0 1 0-7.072 7.072L8 14.07l3.536-3.534a5 5 0 0 0 0-7.072ZM8 9a2 2 0 1 1-.001-3.999A2 2 0 0 1 8 9Z"/></svg>';
  const place=h("span",{class:"place"}); place.innerHTML=pin; place.append(h("span",{text:j.location||T("locUnknown")}));
  const lvl=T("levelL")[j.radar_level]||"";
  return h("div",{class:"pick"},
    h("div",{class:"pscore "+cls,title:T("score"),text:String(sc)}),
    h("div",{style:"min-width:0"},
      url?h("a",{class:"ptitle",href:url,target:"_blank",rel:"noopener noreferrer",text:j.title}):h("span",{class:"ptitle",text:j.title}),
      h("div",{class:"pmeta"},h("b",{style:"color:var(--fg)",text:j.company||""}),place,lvl?h("span",{class:"lbl blue",text:lvl}):null,
        state.fresh.has(j.key)?h("span",{class:"lbl fresh",text:T("scFresh")}):null,
        contactsLabel(j),
        j.posted_date?h("span",{text:T("postedOn",fmtYmd(j.posted_date,{day:"numeric",month:"short"}))}):null),
      j.radar_what?h("div",{class:"pwhat"},h("b",{text:T("pkWhat")+": "}),j.radar_what):null,
      j.radar_why?h("div",{class:"pwhy",text:j.radar_why}):null,
      (j.strengths?.length||j.gaps?.length)?h("div",{class:"pcols"},
        h("div",{class:"ok"},h("div",{class:"label",text:T("pkStrengths")}),h("ul",{},...(j.strengths||[]).map(x=>h("li",{text:x})))),
        h("div",{class:"ko"},h("div",{class:"label",text:T("pkGaps")}),h("ul",{},...(j.gaps||[]).map(x=>h("li",{text:x}))))):null,
      pickActions(j)));
}
function maybeRow(j){
  const sc=Number(j.rank_score)||0, url=safeUrl(j.url);
  return h("div",{class:"maybe-row"},h("div",{class:"pscore "+(sc>=55?"mid":"low"),text:String(sc)}),
    h("div",{style:"min-width:0"},url?h("a",{class:"jtitle",href:url,target:"_blank",rel:"noopener noreferrer",text:j.title}):h("span",{class:"jtitle",text:j.title}),
      h("div",{class:"jmeta"},h("span",{text:[j.company,j.location].filter(Boolean).join(" · ")}),contactsLabel(j)),
      j.radar_why?h("div",{class:"ag-sub",style:"margin-top:2px",text:j.radar_why}):null),
    h("div",{class:"jacts"},url&&state.feat?.ownProfile?h("a",{class:"btn primary",href:url,style:"text-decoration:none"},L2("Ver oferta","See posting")):null,...prepActions(j),
      h("button",{class:"btn",onclick:async()=>{ await jobUpdate({key:j.key,fit:"high",status:"new"}); }},T("star")),
      h("button",{class:"btn",onclick:()=>dismiss(j)},T("skip"))));
}
const openJobs=()=>state.jobs.filter(j=>!j.repeated&&!pastApp(j)&&!["skipped","applied","expired"].includes(j.status));
/** Judged interesting by Claude, or shortlisted by the person, who has the last word. */
const isTop=j=>j.fit==="high"&&(!!j.rank_verdict||j.status!=="ranked");
function renderPicks(){
  const el=$("#picks"); if(!el) return; el.replaceChildren();
  const open=openJobs();
  const inter=open.filter(isTop).sort((a,b)=>(Number(b.rank_score)||0)-(Number(a.rank_score)||0));
  const maybe=open.filter(j=>j.rank_verdict&&!isTop(j)).sort((a,b)=>(Number(b.rank_score)||0)-(Number(a.rank_score)||0));
  const info=state.jobsInfo; $("#jobs-sum").textContent=LANG==="es"?`${inter.length} interesantes · ${maybe.length} para mirar con calma · ${info?.total??"?"} vistas en total`:`${inter.length} really worth it · ${maybe.length} to look at calmly · ${info?.total??"?"} seen in total`;
  if(!state.feat?.claude){ const list=rankedJobs("new"); $("#jobs-sum").textContent=T("jobsSum",list.length,info?.total??0);
    el.append(h("div",{class:"box",style:"margin-top:16px"},...(list.length?list.slice(0,150).map(x=>jobRow(x)):[h("div",{class:"empty",style:"padding:16px",text:T("noJobs")})]))); return; }
  el.append(h("div",{class:"sec-h"},h("span",{text:T("pkInteresting")}),h("span",{class:"Counter",text:String(inter.length)}),h("span",{class:"muted",text:"· "+T("pkInterestingSub")})));
  if(inter.length) for(const j of inter) el.append(pickCard(j)); else el.append(h("div",{class:"empty-picks",text:(state.scrape?.status?.running||state.scrape?.triage?.running?L2("Buscando y leyendo ofertas para ti. Tarda unos minutos; puedes seguir hablando con Claude.","Finding and reading postings for you. It takes a few minutes; you can keep talking to Claude."):T("pkNone"))}));
  if(maybe.length){ el.append(h("div",{class:"sec-h"},h("span",{text:T("pkMaybe")}),h("span",{class:"Counter",text:String(maybe.length)})));
    el.append(h("div",{class:"box"},...maybe.map(maybeRow))); }
  const pending=state.scrape?.pending||0, tr=state.scrape?.triage||{};
  if(pending&&!tr.running) el.append(h("div",{class:"pending-bar"},h("span",{text:T("pkPending",pending)}),h("button",{class:"btn",onclick:async()=>{ try{ const t=await api("/api/triage",{method:"POST",body:JSON.stringify({scope:"pending"})}); state.scrape={...(state.scrape||{}),triage:t}; renderScrapeCard(); pollScrape(); }catch(e){ toast(e.message); } }},T("pkReview"))));
  if(tr.errors?.length) el.append(h("div",{class:"ins-note",style:"color:var(--bad)",text:(LANG==="es"?"Claude no pudo revisar algunas: ":"Claude could not review some: ")+say(tr.errors[0])}));
  const raw=open.filter(j=>j.status==="new"&&!j.rank_verdict&&j.fit!=="high");
  if(raw.length) el.append(h("details",{class:"adv",style:"margin-top:12px"},h("summary",{text:LANG==="es"?`Ver las ${raw.length} sin revisar`:`Show the ${raw.length} not reviewed`}),h("div",{class:"box",style:"margin-top:12px"},...sortJobs(raw,"fit").slice(0,100).map(x=>jobRow(x)))));
  const live=state.jobs.filter(j=>["new","ranked"].includes(j.status)), twice=live.filter(j=>j.repeated).length, mine=live.filter(j=>!j.repeated&&pastApp(j)).length;
  if(twice||mine) el.append(h("div",{class:"ins-note",text:L2("Ocultas: ","Hidden: ")+[mine?L2(`${mine} que ya ${mine>1?"están":"está"} en tus candidaturas`,`${mine} already in your applications`):"",twice?L2(`${twice} ${twice>1?"repetidas":"repetida"}`,`${twice} repeated`):""].filter(Boolean).join(L2(" y "," and "))+"."}));
  const skippedByAi=state.jobs.filter(j=>j.rank_verdict==="skip").length;
  if(skippedByAi) el.append(h("div",{class:"ins-note",text:T("pkSkipped",skippedByAi)}));
}

/* ---- history search over every posting ever seen ---- */
let histTimer=null;
function renderHistoryControls(){
  $("#hq").placeholder=T("hPh");
  const sel=$("#hstatus"); if(!sel.options.length||sel.dataset.lang!==LANG){ sel.replaceChildren(...[["all",T("hAll")],["ranked",LANG==="es"?"evaluada por Claude":"judged by Claude"],["new",T("stJob").new],["skipped",T("stJob").skipped],["applied",T("stJob").applied],["expired",LANG==="es"?"cerrada":"closed"]].map(([v,t])=>h("option",{value:v},t))); sel.dataset.lang=LANG; }
  sel.value=state.hstatus;
  if(!state.hist) runHistory();
  else drawHistory();
}
async function runHistory(){
  try{ state.hist=await api(`/api/jobs/history?q=${encodeURIComponent(state.hq)}&status=${state.hstatus==="all"?"":state.hstatus}&limit=200`); }catch(e){ state.hist={total:0,jobs:[],error:e.message}; }
  drawHistory();
}
function drawHistory(){
  const hst=state.hist||{total:0,jobs:[]};
  $("#h-head").textContent=T("hHead",hst.total,hst.jobs.length); $("#h-sub").textContent="· "+T("hSub");
  const box=$("#h-list"); box.replaceChildren(...(hst.jobs.length?hst.jobs.map(j=>jobRow(j)):[h("div",{class:"empty",style:"padding:16px",text:T("noJobs")})]));
}

/* ---- notes journal ---- */
async function saveNote(n){ return write(()=>api("/api/notes",{method:"POST",body:JSON.stringify(n)}),T("saved")); }
function noteBody(text){
  const el=h("div",{class:"note-b"}); const parts=String(text).split(/(#[\p{L}\p{N}_-]{2,30})/u);
  for(const part of parts){ if(/^#[\p{L}\p{N}_-]{2,30}$/u.test(part)){ const tg=part.slice(1).toLowerCase(); el.append(h("span",{class:"tag",onclick:()=>{ state.ntag=tg; renderNotes(); }},part)); } else if(part) el.append(document.createTextNode(part)); }
  return el;
}
function renderNotes(){
  const sel=$("#n-app"), keep=sel.value;
  sel.replaceChildren(h("option",{value:""},T("noApp")),...[...state.apps.values()].filter(a=>OPEN_ST.includes(a.status)||a.key===keep).sort((x,y)=>String(x.company).localeCompare(String(y.company))).map(a=>h("option",{value:a.key},`${a.company} · ${a.role}`.slice(0,70))));
  sel.value=keep;
  $("#n-text").placeholder=LANG==="es"?"¿Qué ha pasado? Una entrevista, una llamada, una idea…":"What happened? An interview, a call, an idea…";
  $("#nq").placeholder=T("nqPh");
  const tagCount=new Map(); for(const n of state.notes) for(const t of n.tags||[]) tagCount.set(t,(tagCount.get(t)||0)+1);
  $("#tags").replaceChildren(...(tagCount.size?[...tagCount].sort((a,b)=>b[1]-a[1]).map(([t,c])=>h("button",{"aria-pressed":String(state.ntag===t),onclick:()=>{ state.ntag=state.ntag===t?null:t; renderNotes(); }},`#${t} · ${c}`)):[h("span",{class:"muted",style:"font-size:12px",text:"—"})]));
  $("#ntpl").replaceChildren(...T("tpl").map(([name,body])=>h("button",{onclick:()=>{ const ta=$("#n-text"); ta.value=body+(ta.value?"\n\n"+ta.value:""); ta.focus(); }},name)));
  let list=[...state.notes]; const q=state.nq.trim().toLowerCase();
  if(state.ntag) list=list.filter(n=>(n.tags||[]).includes(state.ntag));
  if(q) list=list.filter(n=>`${n.text} ${state.apps.get(n.appKey)?.company||""}`.toLowerCase().includes(q));
  list.sort((x,y)=>(y.pinned-x.pinned)||String(y.createdAt).localeCompare(String(x.createdAt)));
  const box=$("#notes-list"); box.replaceChildren();
  if(!list.length){ box.append(h("div",{class:"empty",text:T("noNotes")})); return; }
  let lastDay=null;
  for(const n of list){
    const day=n.pinned?"__pin":String(n.createdAt).slice(0,10);
    if(day!==lastDay){ box.append(h("div",{class:"nday",text:n.pinned?T("pinned"):fmtDay(new Date(n.createdAt),{year:"numeric"})})); lastDay=day; }
    const a=n.appKey?state.apps.get(n.appKey):null;
    box.append(h("div",{class:"note"+(n.pinned?" pinned":"")},
      h("div",{class:"note-h"},h("span",{text:hm(new Date(n.createdAt))}),a?h("button",{onclick:()=>openApp(a.key)},`${T("linkedTo")}: ${a.company}`):null,h("span",{class:"sp"}),
        h("button",{onclick:()=>saveNote({...n,pinned:!n.pinned})},n.pinned?T("unpin"):T("pin")),
        h("button",{onclick:()=>{ state.nedit=n.id; $("#n-text").value=n.text; $("#n-app").value=n.appKey||""; $("#n-pin").checked=!!n.pinned; $("#n-text").focus(); }},T("editN")),
        h("button",{onclick:ev=>{ const b=ev.currentTarget; if(b.dataset.c){ write(()=>api("/api/notes/"+encodeURIComponent(n.id),{method:"DELETE"}),T("deleted")); } else { b.dataset.c="1"; b.textContent=T("sure"); b.style.color="var(--bad)"; setTimeout(()=>{ if(b.isConnected){ delete b.dataset.c; b.textContent=T("deleteN"); b.style.color=""; } },3000); } }},T("deleteN"))),
      noteBody(n.text)));
  }
}

/* ---- LinkedIn messages: the email says who wrote; the person pastes the conversation ---- */
const li={old:false,edit:new Set(),open:new Set(),busy:new Set(),all:new Set(),drafts:new Map(),asking:new Map(),asks:new Map(),pastes:new Map(),expand:new Set(),adding:false,form:{name:"",app:"",text:""}};
const LI_WHY=()=>L2("LinkedIn no deja que ningún programa abra ni lea tus mensajes por ti: sus normas prohíben el acceso automático y podrían restringirte la cuenta. Por eso Radar solo usa el correo que LinkedIn te manda cuando alguien te escribe (quién es, cuándo y el enlace al chat). Tú abres el chat, copias la conversación y la pegas aquí. Una vez al mes puedes subir el export oficial de LinkedIn (messages.csv) para comprobar que no falta nada.",
  "LinkedIn does not let any program open or read your messages for you: its rules forbid automated access and your account could be restricted. So Radar only uses the email LinkedIn sends when someone writes (who, when and the link to the chat). You open the chat, copy the conversation and paste it here. Once a month you can upload LinkedIn's official export (messages.csv) to check nothing is missing.");
const LI_EXPORT=()=>L2("En LinkedIn: Ajustes › Privacidad de datos › Obtener una copia de tus datos › Mensajes. Llega por correo un archivo con messages.csv dentro.","On LinkedIn: Settings › Data privacy › Get a copy of your data › Messages. A file with messages.csv inside arrives by email.");
const markChat=(id,p)=>write(()=>api("/api/linkedin/mark",posts({id,...p})));
/** Gone from Radar without a trace; if they write again, it shows as new. */
async function discardChat(c){ try{ await api("/api/linkedin/discard",posts({id:c.id})); await load(); renderAll(); toast(L2(`Chat con ${c.name} borrado de Radar. Si vuelve a escribir, aparecerá otra vez.`,`Chat with ${c.name} deleted from Radar. If they write again, it shows again.`),async()=>{ try{ await api("/api/linkedin/restore",posts({chat:c})); await load(); renderAll(); }catch(e){ toast(e.message); } }); }catch(e){ toast(e.message); } }
function importChats(){ const inp=h("input",{type:"file",accept:".csv,text/csv",style:"display:none"}); document.body.append(inp);
  inp.addEventListener("change",async()=>{ const f=inp.files[0]; inp.remove(); if(!f) return;
    try{ const r=await api("/api/linkedin/import",posts({csv:await f.text()})); await load(); toast(L2(`${r.conversations} conversaciones en el export; ${r.matched} de Radar comprobadas`,`${r.conversations} conversations in the export; ${r.matched} of Radar's checked`)); renderAll(); }catch(e){ toast(e.message); } });
  inp.click(); }
function chatAppPick(c){ const apps=[...state.apps.values()].sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  return h("select",{class:"ml-li-app","aria-label":L2("Candidatura","Application"),onchange:e=>markChat(c.id,{appKey:e.target.value||null})},
    h("option",{value:"",text:L2("Sin candidatura","No application")}),...apps.map(a=>h("option",{value:a.key,selected:a.key===c.appKey,text:`${a.company}${a.role?" · "+a.role:""}`}))); }
const checkTag=c=>c.check==="same"?h("span",{class:"ml-li-ok",text:L2("✓ Coincide con LinkedIn","✓ Matches LinkedIn")}):c.check==="more"?h("span",{class:"ml-wait",text:L2("El export tiene mensajes que no pegaste","The export has messages you did not paste")}):!c.text&&c.export?.length?h("span",{class:"ml-li-ok",text:L2("Texto del export de LinkedIn","Text from LinkedIn's export")}):null;
const chatSlots=()=>`(${TZ})\n`+slotsText(findSlots({durationMin:60,from:todayYmd(),to:addDaysYmd(todayYmd(),14)}),TZ,60);
const chatState=c=>c.state||(c.done?"closed":"new");
const chatsWaiting=()=>(state.mail?.chats||[]).filter(c=>["new","reply"].includes(chatState(c)));
const firstName=c=>String(c.name||"").split(/\s+/)[0];
const STATE_TAG={new:c=>[L2("Mensaje nuevo","New message"),"hot"],reply:c=>[L2("Te toca responder","Your turn to reply"),"hot"],waiting:c=>[L2(`Esperando a ${firstName(c)}`,`Waiting for ${firstName(c)}`),""],closed:c=>[L2("Cerrada","Closed"),""]};
const stateTag=c=>{ const [t,k]=STATE_TAG[chatState(c)](c); return h("span",{class:"ml-li-st "+k,text:t}); };
const msgWhen=m=>m.at?new Date(m.at).toLocaleString(LOC(),{weekday:"short",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",timeZone:TZ}):(m.time||"");
/** The conversation as a chat: the person on one side, the other on the other. The last few, the rest on request. */
function chatThread(c,last=4,where="m"){
  const all=c.msgs||[]; if(!all.length) return null; const open=li.all.has(c.id), shown=open?all:all.slice(-last);
  return h("div",{class:"ml-talk ml-li-talk","data-k":`${where}th-${c.id}`},
    all.length>shown.length?h("button",{class:"lnk",onclick:()=>{ li.all.add(c.id); renderAll(); }},(n=>n===1?L2("Ver el anterior","See the earlier one"):L2(`Ver los ${n} anteriores`,`See the ${n} earlier ones`))(all.length-shown.length)):null,
    ...shown.map(m=>h("div",{class:"msg "+(m.me?"user":"bot")},h("span",{class:"ml-li-meta",text:`${m.me?L2("Tú","You"):m.from}${msgWhen(m)?" · "+msgWhen(m):""}`}),h("div",{class:"ml-li-said"},...hidden(m.text))))); }
async function pasteChat(c,text){ li.busy.add(c.id); renderChats();
  try{ const r=await api("/api/linkedin/paste",posts({id:c.id,text,slots:chatSlots()})); li.pastes.delete(c.id); li.edit.delete(c.id); await load();
    toast(r.error?r.error:r.msgs?.length?L2(`${r.msgs.length} mensajes en la conversación`,`${r.msgs.length} messages in the conversation`):L2("Texto guardado","Text saved")); }catch(e){ toast(e.message); }
  li.busy.delete(c.id); renderAll(); }
/** Claude writes the answer again: a new one, or with what the person asks ("this Wednesday I can't"). */
async function rethink(c,ask){ li.busy.add(c.id); if(ask) li.asking.set(c.id,ask); renderAll();
  try{ const r=await api("/api/linkedin/think",posts({id:c.id,slots:chatSlots(),...(ask?{ask,draft:li.drafts.get(c.id)??c.draft}:{})})); if(r?.error) toast(r.error); else li.drafts.delete(c.id); await load(); }catch(e){ toast(e.message); }
  li.busy.delete(c.id); li.asking.delete(c.id); renderAll(); }
function chatDraft(c){
  if(chatState(c)!=="reply") return null; const busy=li.busy.has(c.id);
  if(!c.draft) return state.feat?.claude&&(c.msgs?.length||c.text)?h("div",{class:"acts"},h("button",{class:"btn small ai",disabled:busy,onclick:()=>rethink(c)},busy?L2("Pensando…","Thinking…"):L2("Proponer respuesta","Suggest an answer"))):null;
  const text=li.drafts.get(c.id)??c.draft;
  const ta=h("textarea",{rows:Math.min(8,2+text.split("\n").length),class:"ml-li-draft-t","aria-label":L2("Respuesta propuesta","Suggested answer"),readOnly:busy,"data-k":"dr-"+c.id}); ta.value=text; ta.oninput=()=>li.drafts.set(c.id,ta.value);
  /* what Claude says about the answer, and what the person told it */
  const asking=li.asking.get(c.id), said=(c.talk||[]).filter(x=>x.ask||x.note);
  const talk=said.length||busy?h("div",{class:"ml-talk","aria-live":"polite"},...said.flatMap(x=>[x.ask?h("div",{class:"msg user",text:x.ask}):null,x.note?h("div",{class:"msg bot"},h("b",{class:"ml-who",text:"Claude"}),h("span",{},...hidden(x.note))):null]).filter(Boolean),
    ...(busy?[asking?h("div",{class:"msg user",text:asking}):null,h("div",{class:"msg bot ml-wait",role:"status"},h("span",{class:"dots"},h("i"),h("i"),h("i")),h("span",{text:asking?L2("Claude está cambiando la respuesta…","Claude is changing the answer…"):L2("Claude está escribiendo otra respuesta…","Claude is writing another answer…")}))].filter(Boolean):[])):null;
  const ask=h("input",{type:"text",disabled:busy,placeholder:L2("Dile algo a Claude: «este miércoles no puedo», «más corto»…","Tell Claude something: \"not this Wednesday\", \"shorter\"…"),"aria-label":L2("Pide un cambio a Claude","Ask Claude for a change"),"data-k":"ask-"+c.id}); ask.value=li.asks.get(c.id)||""; ask.oninput=()=>li.asks.set(c.id,ask.value);
  const send=()=>{ const v=ask.value.trim(); if(v&&!busy){ li.asks.delete(c.id); rethink(c,v); } }; ask.onkeydown=e=>{ if(e.key==="Enter") send(); };
  return h("div",{class:"ml-li-draft"},h("span",{class:"label",text:L2("Respuesta propuesta por Claude · revísala y envíala tú en LinkedIn","Answer suggested by Claude · check it and send it yourself on LinkedIn")}),ta,talk,
    h("div",{class:"dv-ask"},ask,h("button",{class:"btn small",disabled:busy,onclick:send},L2("Cambiar","Change"))),
    h("div",{class:"acts"},h("button",{class:"btn small primary",onclick:()=>copyText(ta.value,ta)},L2("Copiar","Copy")),
      h("button",{class:"btn small",onclick:()=>api("/api/open",posts({url:c.url})).catch(e=>toast(e.message))},L2("Abrir chat","Open chat")),
      h("button",{class:"lnk",disabled:busy,onclick:()=>rethink(c)},busy&&!asking?L2("Pensando…","Thinking…"):L2("Empezar otra desde cero","Start another from scratch")))); }
/** A meeting agreed in the chat: already in the calendar (said so), or a button to put it there. Its own event: the one it was added as,
 *  one added by hand from this chat ("Correct it first"), or one at that time for the same application. Another event at that time is a clash, not this meeting. */
const liveEvents=()=>eventsList().filter(e=>e.status!=="cancelled"&&e.start);
const near=(e,m)=>Math.abs(new Date(e.start)-new Date(m.start))<60000;
function meetEvent(c){ const m=c.meeting, ev=liveEvents(), own=m.eventId&&ev.find(e=>e.id===m.eventId);
  return own||ev.find(e=>e.where==="LinkedIn"&&e.with===c.name&&new Date(e.start)>Date.now()-3600e3)||ev.find(e=>near(e,m)&&(c.appKey?e.appKey===c.appKey:e.with===c.name)); }
const meetLen=m=>m.minutes?(m.minutes%60?`${m.minutes} min`:`${m.minutes/60} h`):"";
function chatMeet(c){ const m=c.meeting; if(!m||new Date(m.start)<Date.now()-3600e3) return null; const e=meetEvent(c), when=whenLong(m.start)+(meetLen(m)?` (${meetLen(m)})`:"");
  if(e) return h("div",{class:"ml-noted"},h("span",{class:"ok",text:"✓ "+L2("En tu calendario","In your calendar")}),h("button",{class:"lnk",onclick:()=>openEvent(e.id)},h("b",{text:whenLong(e.start)}),e.title?" · "+e.title:m.what?" · "+m.what:""));
  const clash=liveEvents().find(x=>{ const a=new Date(x.start).getTime(), b=x.end?new Date(x.end).getTime():a+3600e3, s=new Date(m.start).getTime(), f=s+(m.minutes||60)*60000; return a<f&&s<b; });
  return h("div",{class:"ml-noted need"},h("span",{},L2("Cita acordada: ","Agreed meeting: "),h("b",{text:when}),m.what?" · "+m.what:""),
    h("button",{class:"btn small primary",onclick:async()=>{ try{ await api("/api/linkedin/meeting",posts({id:c.id})); await load(); renderAll(); toast(L2("Apuntada en tu calendario","Added to your calendar"),null); }catch(e){ toast(e.message); } }},L2("Apuntar en el calendario","Add to calendar")),
    h("button",{class:"lnk",onclick:()=>openEventForm({appKey:c.appKey,kind:"interview",start:m.start,end:m.minutes?new Date(new Date(m.start).getTime()+m.minutes*60000).toISOString():null,title:m.what||"",with:c.name,where:"LinkedIn"})},L2("Corregir antes","Correct it first")),
    clash?h("span",{class:"bad",style:"flex-basis:100%",text:L2(`Ojo: a esa hora ya tienes «${evLabel(clash)}».`,`Careful: you already have "${evLabel(clash)}" at that time.`)}):null); }
function chatBody(c){
  const exp=c.export?.length&&(!(c.msgs?.length||c.text)||c.check==="more")?h("details",{},h("summary",{text:L2(`Export de LinkedIn (${c.export.length} mensajes)`,`LinkedIn's export (${c.export.length} messages)`)}),
    h("div",{class:"ml-li-text"},...c.export.map(m=>h("p",{},h("b",{text:`${m.from} · ${m.at?new Date(m.at).toLocaleString(LOC(),{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",timeZone:TZ}):""}`}),h("br"),...hidden(m.text))))):null;
  return [c.say?h("div",{class:"ml-say"},...hidden(c.say)):null,chatMeet(c),chatThread(c),
    c.text?h("details",{open:li.open.has(c.id),ontoggle:e=>e.target.open?li.open.add(c.id):li.open.delete(c.id)},h("summary",{text:L2("Texto pegado","Pasted text")}),h("div",{class:"ml-li-text"},...hidden(c.text))):null,exp,chatDraft(c)]; }
const PASTE_HINT=()=>L2("En LinkedIn, selecciona con el ratón los mensajes que quieras guardar, cópialos (Ctrl+C) y pégalos aquí. Radar se queda solo con los mensajes. Si ya pegaste antes, basta con los nuevos.","On LinkedIn, select with the mouse the messages you want to keep, copy them (Ctrl+C) and paste them here. Radar keeps only the messages. If you pasted before, the new ones are enough.");
function chatRow(c){
  const app=state.apps.get(c.appKey), st=chatState(c), has=!!(c.msgs?.length||c.text), editing=li.edit.has(c.id)||st==="new"&&!has&&!c.export?.length, busy=li.busy.has(c.id);
  const ta=editing?h("textarea",{rows:5,placeholder:PASTE_HINT(),disabled:busy,"data-k":"pa-"+c.id}):null;
  if(ta){ ta.value=li.pastes.get(c.id)||""; ta.oninput=()=>li.pastes.set(c.id,ta.value); }
  const save=()=>{ const t=ta.value.trim(); if(t) pasteChat(c,t); else ta.focus(); };
  if(ta) ta.addEventListener("keydown",e=>{ if(e.key==="Enter"&&(e.ctrlKey||e.metaKey)) save(); });
  const stBtn=(label,s,title,extra)=>h("button",{class:"btn small",title,onclick:()=>{ const x=typeof extra==="function"?extra():extra; markChat(c.id,{state:s,...x}); if(x?.sent) li.drafts.delete(c.id); }},label);
  const sent=li.drafts.get(c.id)??c.draft;
  // waiting for them: small, the last message and what comes next; the whole chat on request
  if(st==="waiting"&&!li.expand.has(c.id)&&!editing){ const last=(c.msgs||[]).at(-1);
    return h("li",{class:"ml-chat st-waiting small",id:"chat-"+c.id},
      h("div",{class:"ml-who"},h("b",{text:c.name}),stateTag(c),app?h("button",{class:"lnk",onclick:()=>openApp(app.key)},app.company):null,h("time",{text:mailDate(c.at)})),
      last?h("div",{class:"ml-talk ml-li-talk"},h("div",{class:"msg "+(last.me?"user":"bot")},h("span",{class:"ml-li-meta",text:`${last.me?L2("Tú","You"):last.from}${msgWhen(last)?" · "+msgWhen(last):""}`}),h("div",{class:"ml-li-said"},...hidden(last.text)))):null,
      chatMeet(c),
      h("div",{class:"muted pf-small",text:L2(`Cuando ${firstName(c)} conteste, LinkedIn te avisará por correo y este chat volverá arriba.`,`When ${firstName(c)} answers, LinkedIn emails you and this chat comes back to the top.`)}),
      h("div",{class:"acts"},h("button",{class:"btn small",onclick:()=>{ li.expand.add(c.id); renderChats(); }},L2("Ver conversación","See conversation")),
        h("button",{class:"btn small",onclick:()=>{ li.edit.add(c.id); li.expand.add(c.id); renderChats(); }},L2("Añadir mensajes","Add messages")),
        stBtn(L2("Me toca a mí","My turn"),"reply"),stBtn(L2("Cerrar","Close"),"closed"),
        h("button",{class:"lnk ml-li-drop",title:L2("No te interesa: lo borra de Radar sin dejar registro. Si vuelve a escribir, aparecerá otra vez.","Not interested: deletes it from Radar without a trace. If they write again, it shows again."),onclick:()=>discardChat(c)},L2("Borrar de Radar","Delete from Radar")))); }
  return h("li",{class:"ml-chat st-"+st,id:"chat-"+c.id},
    h("div",{class:"ml-who"},h("b",{text:c.name}),stateTag(c),c.count>1&&st==="new"?h("span",{class:"ml-wait",text:L2(`${c.count} avisos`,`${c.count} notices`)}):null,checkTag(c),h("time",{text:mailDate(c.at)})),
    c.headline?h("div",{class:"muted ml-li-head",text:c.headline}):null,
    h("div",{class:"row ml-li-link"},chatAppPick(c),app?h("button",{class:"lnk",onclick:()=>openApp(app.key)},L2("Ver candidatura","See application")):null),
    ...chatBody(c),
    ta?h("div",{class:"ml-li-paste"},ta):null,
    h("div",{class:"acts"},
      st==="reply"&&c.draft?null:h("button",{class:"btn small"+(st==="new"&&!has?" primary":""),title:L2("Abre la conversación en LinkedIn, en tu navegador","Opens the conversation on LinkedIn, in your browser"),onclick:()=>api("/api/open",posts({url:c.url})).catch(e=>toast(e.message))},L2("Abrir chat","Open chat")),
      ta?h("button",{class:"btn small primary",disabled:busy,onclick:save},busy?(state.feat?.claude?L2("Leyendo…","Reading…"):L2("Guardando…","Saving…")):L2("Guardar mensajes","Save messages")):h("button",{class:"btn small",onclick:()=>{ li.edit.add(c.id); renderChats(); }},has?L2("Añadir mensajes","Add messages"):L2("Pegar mensajes","Paste messages")),
      editing&&has?h("button",{class:"lnk",onclick:()=>{ li.edit.delete(c.id); renderChats(); }},L2("Cancelar","Cancel")):null,
      st==="reply"?stBtn(L2("Ya le he respondido","I have replied"),"waiting",sent?L2("Añade al chat la respuesta de arriba como enviada y lo deja esperando su respuesta.","Adds the answer above to the chat as sent and leaves it waiting for their answer."):L2("Lo deja esperando su respuesta. Pega tu mensaje si quieres que quede guardado.","Leaves it waiting for their answer. Paste your message if you want it kept."),sent?()=>{ const t=(li.drafts.get(c.id)??c.draft??"").trim(); return t?{sent:t}:{}; }:undefined):null,
      st==="waiting"?stBtn(L2("Me toca a mí","My turn"),"reply"):null,
      st==="waiting"?h("button",{class:"lnk",onclick:()=>{ li.expand.delete(c.id); li.edit.delete(c.id); renderChats(); }},L2("Hacer pequeño","Make small")):null,
      st==="closed"?stBtn(L2("Reabrir","Reopen"),c.msgs?.length&&c.msgs[c.msgs.length-1].me?"waiting":"reply"):stBtn(L2("Cerrar","Close"),"closed",L2("No queda nada pendiente. Se guarda en Cerradas; si vuelve a escribir, sale otra vez.","Nothing left to do. It goes to Closed; if they write again, it shows again.")),
      h("button",{class:"lnk ml-li-drop",title:L2("No te interesa: lo borra de Radar sin dejar registro. Si vuelve a escribir, aparecerá otra vez.","Not interested: deletes it from Radar without a trace. If they write again, it shows again."),onclick:()=>discardChat(c)},L2("Borrar de Radar","Delete from Radar")))); }
const ST_ORDER={new:0,reply:1,waiting:2,closed:3};
/** A chat by hand: the name, the application if there is one, and the messages selected in LinkedIn. */
function newChatForm(){
  const name=h("input",{type:"text",id:"li-new-name","data-k":"li-new-name",placeholder:L2("Nombre de la persona","The person's name")});
  const app=h("select",{"data-k":"li-new-app"},h("option",{value:""},L2("— Sin candidatura —","— No application —")),...[...state.apps.values()].filter(a=>OPEN_ST.includes(a.status)).sort((x,y)=>String(x.company).localeCompare(String(y.company))).map(a=>h("option",{value:a.key},`${a.company} · ${a.role}`.slice(0,80))));
  const ta=h("textarea",{rows:5,"data-k":"li-new-text",placeholder:L2("Abre el chat en LinkedIn, selecciona los mensajes con el ratón, cópialos y pégalos aquí","Open the chat on LinkedIn, select the messages with the mouse, copy them and paste them here")});
  const F=li.form; name.value=F.name; app.value=F.app; ta.value=F.text; name.oninput=()=>F.name=name.value; app.onchange=()=>F.app=app.value; ta.oninput=()=>F.text=ta.value;
  const go=async()=>{ if(!name.value.trim()) return name.focus(); if(!ta.value.trim()) return ta.focus(); li.busy.add("new"); renderChats();
    try{ const r=await api("/api/linkedin/new",posts({name:name.value,appKey:app.value||null,text:ta.value,slots:chatSlots()})); li.adding=false; li.form={name:"",app:"",text:""}; await load(); toast(r.error||L2(`Chat con ${r.name} añadido`,`Chat with ${r.name} added`)); }catch(e){ toast(e.message); }
    li.busy.delete("new"); renderAll(); };
  return h("div",{class:"ml-chat ml-li-new"},h("div",{class:"row",style:"gap:8px;flex-wrap:wrap"},name,app),ta,
    h("div",{class:"row"},h("button",{class:"btn small primary",disabled:li.busy.has("new"),onclick:go},li.busy.has("new")?L2("Leyendo…","Reading…"):L2("Guardar chat","Save chat")),h("span",{class:"muted pf-small",text:L2("Solo se guardan los mensajes. Claude te propone una respuesta si te toca.","Only the messages are kept. Claude suggests an answer if it is your turn.")}))); }
function renderChats(){
  const box=$("#ml-li"); if(!box) return; const all=[...(state.mail?.chats||[])].sort((a,b)=>ST_ORDER[chatState(a)]-ST_ORDER[chatState(b)]||String(b.at).localeCompare(String(a.at)));
  const open=all.filter(c=>chatState(c)!=="closed"), old=all.filter(c=>chatState(c)==="closed"), hot=chatsWaiting().length, at=state.mail?.exportAt;
  box.hidden=!all.length&&!(state.settings.mail||[]).length; if(box.hidden) return;
  box.classList.toggle("hot",!!hot);
  const kept=keepUi(box); // Radar draws again when data changes: what you are typing and where you were stay
  box.replaceChildren(...[
    h("header",{},h("h3",{text:L2("Mensajes de LinkedIn","LinkedIn messages")}),h("button",{class:"ml-help",type:"button",title:LI_WHY(),"aria-label":LI_WHY(),onclick:()=>toast(LI_WHY())},"?"),
      hot?h("span",{class:"Counter hot",text:String(hot)}):null,h("span",{class:"grow"}),
      h("button",{class:"btn small",title:L2("Para una conversación que Radar no ha visto en tu correo","For a conversation Radar has not seen in your email"),onclick:()=>{ li.adding=!li.adding; renderChats(); setTimeout(()=>$("#li-new-name")?.focus(),0); }},li.adding?L2("Cancelar","Cancel"):L2("+ Añadir un chat","+ Add a chat")),
      h("button",{class:"lnk",title:LI_EXPORT(),onclick:importChats},at?L2("Subir otro messages.csv","Upload another messages.csv"):L2("Subir messages.csv","Upload messages.csv"))),
    li.adding?newChatForm():null,
    at?h("p",{class:"muted pf-small",text:L2("Comprobado con el export de LinkedIn ","Checked against LinkedIn's export ")+fmtShort(new Date(at))}):null,
    open.length?h("ul",{},...open.map(chatRow)):h("p",{class:"muted",text:all.length?L2("No tienes conversaciones de LinkedIn pendientes.","No LinkedIn conversations pending."):L2("Cuando alguien te escriba por LinkedIn, aparecerá aquí al revisar el correo.","When someone writes to you on LinkedIn, it shows here when you check your email.")}),
    old.length?h("button",{class:"lnk",onclick:()=>{ li.old=!li.old; renderChats(); }},li.old?L2("Ocultar cerradas","Hide closed ones"):L2(`Cerradas (${old.length})`,`Closed (${old.length})`)):null,
    li.old&&old.length?h("ul",{class:"ml-li-old"},...old.map(chatRow)):null].filter(Boolean));
  restoreUi(box,kept);
}
/** Before drawing a part again: the field being typed in (caret included), and how far each scrolling part was scrolled. */
const scroller=el=>{ for(let p=el.parentElement;p;p=p.parentElement){ const o=getComputedStyle(p).overflowY; if((o==="auto"||o==="scroll")&&p.scrollHeight>p.clientHeight) return p; } return document.scrollingElement; };
function keepUi(box){ const a=document.activeElement, page=scroller(box);
  return { k:box.contains(a)?a.dataset?.k:null, s:a?.selectionStart, e:a?.selectionEnd, at:a?.scrollTop, page, top:page?.scrollTop,
    scroll:new Map([...box.querySelectorAll("[data-k]")].map(x=>[x.dataset.k,{top:x.scrollTop,end:x.scrollTop+x.clientHeight>=x.scrollHeight-4}])) }; }
function restoreUi(box,K){
  for(const x of box.querySelectorAll("[data-k]")){ const was=K.scroll.get(x.dataset.k); if(was) x.scrollTop=was.end?x.scrollHeight:was.top; else if(x.classList.contains("ml-li-talk")) x.scrollTop=x.scrollHeight; } // a chat opens at its newest message
  if(K.k){ const f=box.querySelector(`[data-k="${CSS.escape(K.k)}"]`); if(f&&!f.disabled){ f.focus({preventScroll:true}); try{ f.setSelectionRange(K.s,K.e); }catch{} if(K.at!=null) f.scrollTop=K.at; } }
  if(K.page&&K.top!=null) K.page.scrollTop=K.top; }
/** In an application: its LinkedIn conversations. */
function appChats(a){ const cs=(state.mail?.chats||[]).filter(c=>c.appKey===a.key); if(!cs.length) return null;
  return h("div",{},h("span",{class:"label"},`LinkedIn · ${cs.length}`),...cs.map(c=>h("div",{class:"ml-chat ap-chat"},
    h("div",{class:"ml-who"},h("b",{text:c.name}),stateTag(c),h("time",{text:mailDate(c.at)})),c.say?h("div",{class:"ml-say"},...hidden(c.say)):null,chatMeet(c),chatThread(c,3,"a"),chatDraft(c),
    h("div",{class:"acts"},h("button",{class:"btn small",onclick:()=>{ closeLayer(); setView("mail"); requestAnimationFrame(()=>document.getElementById("chat-"+c.id)?.scrollIntoView({block:"center"})); }},L2("Ir al chat en Correo","Go to the chat in Email")))))); }
/* ---- the optional encrypted copy of the job emails (src/mailcopy.ts) ---- */
function renderKeep(){ const b=$("#ml-keep"); if(!b) return; const K=state.mail?.keep||{}; b.hidden=!(state.settings.mail||[]).length; if(b.hidden) return;
  b.onclick=openKeep; b.classList.toggle("on",!!K.on); b.title=L2("Qué es, por qué y cómo funciona","What it is, why and how it works");
  b.replaceChildren(ic("lock"),K.on?(K.fill?L2(`Guardando copia cifrada… ${K.fill.done}/${K.fill.total}`,`Saving encrypted copy… ${K.fill.done}/${K.fill.total}`):L2("Copia cifrada activada","Encrypted copy on")):L2("Copia local: desactivada","Local copy: off"));
  if(K.fill&&!ml.keepTimer) ml.keepTimer=setTimeout(async()=>{ ml.keepTimer=null; try{ const d=await api("/api/mail/progress"); state.mail={...state.mail,keep:d.keep}; renderKeep(); }catch{} },2500); }
function openKeep(){ const K=state.mail?.keep||{}, li=t=>h("li",{text:t});
  const flip=async on=>{ if(!on&&!confirm(L2("¿Desactivo la copia y borro todo lo guardado? Tus correos siguen en tu buzón.","Turn the copy off and delete everything saved? Your emails stay in your mailbox."))) return;
    try{ state.mail=await api("/api/mail/keep",posts({on})); closeLayer(); renderMail(); toast(on?L2("Copia activada. Se guarda en segundo plano.","Copy on. It is saved in the background."):L2("Copia desactivada y borrada.","Copy off and deleted.")); }catch(e){ toast(e.message); } };
  drawer(L2("Copia cifrada de tus correos de trabajo","Encrypted copy of your job emails"),L2("Opcional. Desactivada salvo que la actives.","Optional. Off unless you turn it on."),
    h("div",{class:"nt-sec ml-keep-info"},
      h("p",{text:L2("Normalmente Radar no guarda el texto de ningún correo: lo vuelve a leer de tu buzón cada vez. Si activas la copia, guarda en este ordenador el texto de los correos de trabajo que ya encuentra (nunca el resto de tu buzón). Así puedes buscar palabras dentro de ellos y las conversaciones se abren al momento.","Normally Radar keeps the text of no email: it reads it again from your mailbox each time. With the copy on, it keeps on this computer the text of the job emails it already finds (never the rest of your mailbox). So you can search words inside them and conversations open at once.")}),
      h("h3",{text:L2("Cómo se protege","How it is protected")}),
      h("ul",{},li(L2("Va cifrada (AES-256). La clave se guarda en el almacén seguro del sistema (Administrador de credenciales en Windows, Llavero en Mac), no junto al archivo: si alguien copia la carpeta, una copia de seguridad o un archivo sincronizado, no puede leerla.","It is encrypted (AES-256). The key is kept in the system's secure vault (Credential Manager on Windows, Keychain on Mac), not next to the file: a copied folder, a backup or a synced file cannot be read.")),
        li(L2("Antes de guardar nada se tapan el DNI y el NIE, el IBAN, las tarjetas, el nº de la Seguridad Social, los pasaportes, las contraseñas y los códigos de acceso. Este filtro funciona siempre, también sin copia: en lo que lee Claude y en lo que ves en pantalla, chat incluido.","Before anything is kept, ID numbers, IBANs, cards, social security numbers, passports, passwords and access codes are hidden. This filter always works, also without the copy: in what Claude reads and in what you see, chat included.")),
        li(L2("A los 7 días de que una candidatura pase a rechazada se borra todo lo suyo: correos y chats de LinkedIn. Los correos de trabajo que no están enlazados a ninguna candidatura (por ejemplo, un recruiter que te escribe por una oferta nueva), a los 60 días. El resto de tu buzón nunca se guarda.","7 days after an application is rejected, everything about it goes: emails and LinkedIn chats. Job emails not linked to any application (for example, a recruiter writing about a new opening), after 60 days. The rest of your mailbox is never kept.")),
        li(L2("Al desactivarla se borran el archivo y su clave.","Turning it off deletes the file and its key."))),
      h("h3",{text:L2("Lo que no puede hacer","What it cannot do")}),
      h("p",{class:"muted",text:L2("Un programa malicioso que ya funcione con tu usuario podría pedir la clave igual que Radar. Tus correos siguen siempre en tu buzón, actives o no la copia.","A malicious program already running as you could ask for the key just like Radar. Your emails always stay in your mailbox, copy or not.")}),
      K.on?h("p",{class:"muted",text:K.fill?L2(`Guardando… ${K.fill.done} de ${K.fill.total} conversaciones.`,`Saving… ${K.fill.done} of ${K.fill.total} conversations.`):L2(`${K.threads} conversaciones guardadas.`,`${K.threads} conversations saved.`)}):null,
      h("div",{class:"row",style:"margin-top:8px"},K.on?h("button",{class:"btn",onclick:()=>flip(false)},L2("Desactivar y borrar la copia","Turn off and delete the copy")):h("button",{class:"btn primary",onclick:()=>flip(true)},ic("lock"),L2("Activar la copia cifrada","Turn on the encrypted copy"))))); }
