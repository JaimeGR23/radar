/* ---- interview practice: reviews, study list and practice interviews ---- */
const MEET=["interview","test","call"];
const openTopics=()=>(state.practice?.topics||[]).filter(t=>!t.done);
/** Interviews that are over and nobody has written about yet. */
const toReview=days=>eventsList().filter(e=>e.start&&MEET.includes(e.kind)&&!["cancelled","pending"].includes(e.status)&&evEnd(e)<=Date.now()&&evEnd(e)>Date.now()-days*864e5&&!state.practice?.reviews?.[e.id]).sort((a,b)=>evStart(b)-evStart(a));
const practice=(path,body)=>api("/api/practice/"+path,posts(body));
function openReview(e){
  const done=state.notes.find(n=>n.id===`review-${e.id}`.slice(0,64));
  if(done){ closeLayer(); setView("notes"); state.nedit=done.id; $("#n-text").value=done.text; $("#n-app").value=done.appKey||""; $("#n-pin").checked=!!done.pinned; $("#n-text").focus(); return; }
  let how=""; const a=appOf(e), ta=(id,rows,ph)=>h("textarea",{id,rows,placeholder:ph}), asked=ta("rv-a",6,L2("Con tus palabras, aunque no te acuerdes de todo.","In your own words, even if you do not remember everything.")), stuck=ta("rv-s",4,L2("Una cosa por línea.","One thing per line."));
  const seg=h("div",{class:"seg",role:"group"},...[["good",L2("Bien","Well")],["fair",L2("Regular","So-so")],["bad",L2("Mal","Badly")]].map(([v,t])=>h("button",{type:"button","aria-pressed":"false",onclick:ev=>{ how=v; for(const b of seg.children) b.setAttribute("aria-pressed",String(b===ev.currentTarget)); }},t)));
  const go=h("button",{class:"btn primary",onclick:async()=>{
    if(!how&&!asked.value.trim()&&!stuck.value.trim()) return toast(L2("Escribe algo primero","Write something first"));
    go.disabled=true; go.textContent=stuck.value.trim()&&state.feat?.claude?L2("Preparando tu lista de estudio…","Preparing your study list…"):L2("Guardando…","Saving…");
    try{ const r=await practice("review",{id:e.id,how,asked:asked.value,stuck:stuck.value}); closeLayer(); await load(); setView("prep"); toast(r.topics?L2(`Guardado. ${r.topics} ${r.topics>1?"temas":"tema"} para estudiar`,`Saved. ${r.topics} ${r.topics>1?"topics":"topic"} to study`):T("saved")); }
    catch(err){ toast(err.message); go.disabled=false; go.textContent=T("save"); } }},T("save"));
  const f=(id,t,el)=>h("div",{class:"field"},h("label",{class:"label",for:id},t),el);
  drawer(L2("¿Qué tal fue?","How did it go?"),[evLabel(e),fmtShort(new Date(e.start))].join(" · "),seg,f("rv-a",L2("¿Qué te preguntaron?","What did they ask?"),asked),f("rv-s",L2("¿Qué no supiste explicar?","What could you not explain?"),stuck),
    h("div",{class:"muted",text:L2("Lo que no supiste explicar pasa a tu lista de estudio. El resto se guarda en tus notas.","What you could not explain goes to your study list. The rest is kept in your notes.")}),
    h("div",{class:"row"},go,h("button",{class:"btn",onclick:()=>{ closeLayer(); skipReview(e); }},L2("No preguntar por esta","Do not ask about this one"))));
}
const skipReview=e=>write(()=>practice("review",{id:e.id,skip:true}));
const MOCK_KIND=()=>({mixed:L2("Primera entrevista","First interview"),technical:L2("Técnica o práctica","Technical or practical"),hr:L2("Recursos humanos","Human resources")});
const SCORES=()=>["",L2("Sin respuesta","No answer"),L2("Floja","Weak"),L2("Regular","Fair"),L2("Buena","Good"),L2("Excelente","Excellent")];
function newMock(appKey){ if(!state.mkBusy) state.mock=null; state.mkForm={...state.mkForm,app:appKey}; setView("prep"); }
async function mockDo(fn){ state.mkBusy=true; renderPrep(true); try{ await fn(); state.mkDraft=""; await load(); }catch(e){ toast(e.message); } finally{ state.mkBusy=false; renderPrep(true); const q=[...document.querySelectorAll(".mk-q")].pop(), ok=state.lastMain==="prep"&&state.view==="prep"; if(ok&&q){ (q.previousElementSibling||q).scrollIntoView({block:"start",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"}); $("#mk-a")?.focus({preventScroll:true}); } } }
const waiting=t=>h("div",{class:"muted",role:"status",style:"display:flex;gap:10px;align-items:center"},h("span",{class:"thinking"},h("i"),h("i"),h("i")),t);
function mockTurn(t,i){
  const out=[h("div",{class:"mk-q"},h("span",{text:String(i+1)}),h("div",{text:t.q}))];
  if(t.score) out.push(h("div",{class:"mk-a",text:t.a||L2("No lo sé","I do not know")}),h("div",{class:"mk-f s"+t.score},h("span",{class:"lbl "+["","red","red","","blue","green"][t.score],text:t.a&&t.score===1?L2("Muy floja","Very weak"):SCORES()[t.score]}),t.good?h("p",{text:t.good}):null,t.better?h("p",{},h("b",{text:L2("A mejorar: ","To improve: ")}),t.better):null,
    t.example?h("details",{class:"adv"},h("summary",{text:L2("Ver una respuesta mejor","See a better answer")}),h("p",{style:"margin-top:6px",text:t.example})):null));
  return out;
}
function mockCard(m){
  const n=m.turns.length, box=h("div",{class:"mk"}), back=h("button",{class:"btn small",style:"margin-left:auto",disabled:!!state.mkBusy,onclick:()=>{ state.mock=null; renderPrep(true); }},m.end?L2("Cerrar","Close"):L2("Seguir luego","Continue later"));
  if(m.end) box.append(h("div",{class:"mk-end"},h("div",{class:"pscore "+(m.end.score>=70?"":m.end.score>=50?"mid":"low"),text:String(m.end.score)}),h("div",{},h("div",{text:m.end.summary}),
    h("div",{class:"pcols"},h("div",{class:"ok"},h("div",{class:"label",text:L2("Lo que haces bien","What you do well")}),h("ul",{},...m.end.strengths.map(x=>h("li",{text:x})))),h("div",{class:"ko"},h("div",{class:"label",text:L2("Lo que puedes mejorar","What you can improve")}),h("ul",{},...m.end.improve.map(x=>h("li",{text:x}))))))));
  m.turns.forEach((t,i)=>box.append(...mockTurn(t,i)));
  if(!m.end){
    const ta=h("textarea",{id:"mk-a",placeholder:L2("Contesta como lo dirías en voz alta…","Answer the way you would say it…"),"aria-label":L2("Tu respuesta","Your answer"),disabled:!!state.mkBusy}); ta.value=state.mkDraft||""; ta.oninput=()=>{ state.mkDraft=ta.value; };
    const send=answer=>mockDo(()=>practice("answer",{id:m.id,answer})), go=()=>ta.value.trim()?send(ta.value):toast(L2("Escribe tu respuesta o pulsa «No lo sé»","Write your answer or press “I do not know”"));
    ta.onkeydown=e=>{ if(e.key==="Enter"&&(e.ctrlKey||e.metaKey)&&!e.isComposing){ e.preventDefault(); go(); } };
    box.append(h("div",{class:"mk-t"},ta,state.mkBusy?waiting(L2("Claude está leyendo tu respuesta. Suele tardar menos de medio minuto.","Claude is reading your answer. It usually takes less than half a minute.")):h("div",{class:"row"},h("button",{class:"btn primary",onclick:go},L2("Responder","Answer")),h("button",{class:"btn",onclick:()=>send("")},L2("No lo sé","I do not know")))));
  }
  return h("div",{class:"card"},h("h2",{},h("span",{text:[m.role,m.company].filter(Boolean).join(" · ")}),h("span",{class:"count",text:m.end?MOCK_KIND()[m.kind]:L2(`Pregunta ${n} de ${m.total}`,`Question ${n} of ${m.total}`)}),back),box);
}
function mockForm(){
  const next=upcoming().find(e=>isTimed(e)&&MEET.includes(e.kind)&&appOf(e)), F=state.mkForm={kind:"mixed",total:"6",lang:"",role:"",...state.mkForm}; F.app??=next?.appKey;
  const apps=[...state.apps.values()].filter(a=>["interview","offer","applied","drafted"].includes(a.status)).sort((x,y)=>(y.key===next?.appKey)-(x.key===next?.appKey)||(y.status==="interview")-(x.status==="interview")||String(x.company).localeCompare(String(y.company)));
  if(!apps.some(a=>a.key===F.app)) F.app=apps[0]?.key||"";
  const sel=(id,opts,redraw)=>h("select",{id:"mk-"+id,onchange:e=>{ F[id]=e.target.value; if(redraw) renderPrep(true); }},...opts.map(([v,t])=>h("option",{value:v,selected:v===F[id]},t))), f=(id,t,el,c="")=>h("div",{class:"field "+c},h("label",{class:"label",for:"mk-"+id},t),el);
  const role=h("input",{type:"text",id:"mk-role",placeholder:L2("p. ej. Recepcionista en un hotel","e.g. Hotel receptionist"),oninput:e=>{ F.role=e.target.value; }}); role.value=F.role;
  const start=()=>F.app||F.role.trim()?mockDo(async()=>{ state.mock=(await practice("mock",{appKey:F.app,role:F.role,kind:F.kind,total:F.total,lang:F.lang})).id; }):toast(L2("Escribe el puesto","Write the job"));
  return h("div",{class:"card"},h("h2",{},L2("Simulacro de entrevista","Practice interview")),
    h("div",{text:L2("Claude hace de entrevistador con la oferta y tu perfil. Contestas por escrito y te corrige cada respuesta.","Claude plays the interviewer, with the posting and your profile. You answer in writing and get every answer corrected.")}),
    next&&next.appKey===F.app?h("div",{class:"muted",style:"margin-top:6px",text:L2("Tu próxima entrevista: ","Your next interview: ")+`${fmtDay(new Date(next.start))}, ${hm(new Date(next.start))}`}):null,
    !state.feat?.claude?h("div",{style:"margin-top:14px"},connectCard()):[h("div",{class:"pr-form"},f("app",L2("Candidatura","Application"),sel("app",[...apps.map(a=>[a.key,`${a.company} · ${a.role}`.slice(0,90)]),["",L2("Otro puesto…","Another job…")]],true),"wide"),F.app?null:f("role",L2("Puesto","Job"),role,"wide"),
      f("kind",L2("Tipo","Type"),sel("kind",Object.entries(MOCK_KIND()))),f("total",L2("Preguntas","Questions"),sel("total",[["4","4"],["6","6"],["10","10"]])),f("lang",L2("Idioma","Language"),sel("lang",[["",L2("El de la oferta","The posting's")],["es","Español"],["en","English"]]))),
      state.mkBusy?waiting(L2("Claude está leyendo la oferta y preparando las preguntas…","Claude is reading the posting and preparing the questions…")):h("div",{class:"row"},h("button",{class:"btn primary",onclick:start},L2("Empezar","Start")))]);
}
function topicRow(t){
  const d=h("details",{class:"tp",open:state.tOpen===t.id},h("summary",{},h("span",{},t.title,t.from?h("small",{text:t.from}):null),t.times>1?h("span",{class:"lbl red",title:L2("Veces que ha salido","Times it came up"),text:"×"+t.times}):null),
    h("div",{class:"tp-b"},t.why?h("p",{class:"muted",text:t.why}):null,t.tip?h("p",{text:t.tip}):null,h("div",{class:"row"},
      h("button",{class:"btn small primary",onclick:()=>write(()=>practice("topic",{id:t.id,done:true}),L2("Aprendido","Learned"))},L2("Ya lo sé","I know it")),
      h("button",{class:"btn small ai",onclick:()=>askClaude(L2(`Explícame paso a paso «${t.title}», como para poder contarlo en una entrevista. Empieza por la idea principal y hazme una pregunta al final para ver si lo he entendido.`,`Explain “${t.title}” step by step, so that I can tell it in an interview. Start with the main idea and end with a question to check I understood.`))},L2("Explícamelo","Explain it")),
      h("button",{class:"btn small",onclick:()=>write(()=>practice("topic",{id:t.id,remove:true}),T("deleted"))},L2("Quitar","Remove")))));
  d.addEventListener("toggle",()=>{ if(d.open) state.tOpen=t.id; else if(state.tOpen===t.id) state.tOpen=null; });
  return d;
}
/* ---- their profile on LinkedIn, InfoJobs or Indeed: pasted by them, read against the jobs they go for ---- */
function adviceCard(){
  const P=state.practice||{}, a=P.advice, F=state.pfForm={site:"linkedin",text:"",...state.pfForm};
  const how={linkedin:L2("En LinkedIn: abre tu perfil, pulsa «Más» → «Guardar en PDF», abre el PDF, selecciona todo y cópialo.","On LinkedIn: open your profile, press “More” → “Save to PDF”, open the PDF, select everything and copy it."),
    infojobs:L2("En InfoJobs: abre «Mi CV», selecciona todo el texto y cópialo.","On InfoJobs: open “My CV”, select all the text and copy it."),
    indeed:L2("En Indeed: abre tu perfil, selecciona todo el texto y cópialo.","On Indeed: open your profile, select all the text and copy it."),
    other:L2("Abre tu perfil, selecciona todo el texto y cópialo.","Open your profile, select all the text and copy it.")};
  const sel=h("select",{id:"pf-site",onchange:e=>{ F.site=e.target.value; renderPrep(true); }},...[["linkedin","LinkedIn"],["infojobs","InfoJobs"],["indeed","Indeed"],["other",L2("Otra web","Another site")]].map(([v,t])=>h("option",{value:v,selected:v===F.site},t)));
  const ta=h("textarea",{id:"pf-text",rows:6,placeholder:L2("Pega aquí el texto de tu perfil…","Paste the text of your profile here…"),"aria-label":L2("Texto de tu perfil","Text of your profile"),disabled:!!state.pfBusy,oninput:e=>{ F.text=e.target.value; }}); ta.value=F.text;
  const go=async()=>{ if(F.text.trim().length<200) return toast(L2("Pega el texto completo de tu perfil.","Paste the whole text of your profile.")); state.pfBusy=true; renderPrep(true);
    try{ await practice("profile",{site:F.site,text:F.text}); F.text=""; await load(); }catch(e){ toast(e.message); } finally{ state.pfBusy=false; renderPrep(true); } };
  const result=a?h("div",{class:"pf-res",style:"margin-top:14px"},h("div",{class:"muted",style:"font-size:12px",text:`${{linkedin:"LinkedIn",infojobs:"InfoJobs",indeed:"Indeed"}[a.site]||L2("Otra web","Another site")} · ${fmtShort(new Date(a.at))}`}),h("p",{text:a.summary}),
    h("ol",{style:"padding-left:20px;display:grid;gap:10px"},...a.changes.map(c=>h("li",{},h("b",{text:c.part}),h("div",{style:"white-space:pre-wrap",text:c.change}),c.why?h("div",{class:"muted",text:c.why}):null)))):null;
  return h("div",{class:"card"},h("h2",{},L2("Tu perfil en las webs de empleo","Your profile on job sites")),
    h("div",{text:L2("Claude compara tu perfil con los puestos a los que aplicas y te dice qué cambiar para que te encuentren. Radar no entra en tu cuenta: pegas tú el texto.","Claude compares your profile with the jobs you apply to and tells you what to change so recruiters find you. Radar does not sign in to your account: you paste the text.")}),
    !state.feat?.claude?h("div",{style:"margin-top:14px"},connectCard()):[h("div",{class:"pr-form"},h("div",{class:"field"},h("label",{class:"label",for:"pf-site"},L2("Web","Site")),sel),h("div",{class:"field wide"},h("label",{class:"label",for:"pf-text"},L2("Tu perfil","Your profile")),ta),h("div",{class:"muted wide",style:"font-size:12px",text:how[F.site]})),
      state.pfBusy?waiting(L2("Claude está leyendo tu perfil. Suele tardar menos de un minuto.","Claude is reading your profile. It usually takes less than a minute.")):h("div",{class:"row"},h("button",{class:"btn primary",onclick:go},a?L2("Revisar otra vez","Review again"):L2("Revisar mi perfil","Review my profile")))],
    result);
}
function renderPrep(force){
  const now=document.activeElement; if(!force&&now&&$("#view-prep").contains(now)&&/^(INPUT|TEXTAREA|SELECT)$/.test(now.tagName)) return; // someone is writing
  const P=state.practice||{topics:[],mocks:[]}, m=P.mocks.find(x=>x.id===state.mock), main=$("#pr-main"), old=toReview(21), past=[...P.mocks].reverse().filter(x=>x!==m);
  if(!state.loaded){ main.replaceChildren(h("div",{class:"empty",text:T("loading")})); return; }
  main.replaceChildren(...[m?mockCard(m):mockForm(), m?null:adviceCard(),
    !m&&old.length?h("div",{class:"card"},h("h2",{},L2("¿Qué tal fueron?","How did they go?"),h("span",{class:"count",text:String(old.length)})),h("div",{class:"pr-rows"},...old.map(e=>h("div",{class:"pr-row"},h("div",{},h("b",{text:evLabel(e)}),h("span",{class:"muted",text:fmtShort(new Date(e.start))})),h("button",{class:"btn small",onclick:()=>openReview(e)},L2("Repasar","Review")),h("button",{class:"btn small",onclick:()=>skipReview(e)},L2("Omitir","Skip")))))):null,
    !m&&past.length?h("div",{class:"card"},h("h2",{},L2("Simulacros anteriores","Earlier practice")),h("div",{class:"pr-rows"},...past.slice(0,12).map(x=>h("div",{class:"pr-row"},h("div",{},h("b",{text:[x.role,x.company].filter(Boolean).join(" · ")}),h("span",{class:"muted",text:`${fmtShort(new Date(x.at))} · ${MOCK_KIND()[x.kind]} · `+(x.end?`${x.end.score}/100`:L2(`pregunta ${x.turns.length} de ${x.total}`,`question ${x.turns.length} of ${x.total}`))})),
      h("button",{class:"btn small"+(x.end?"":" primary"),onclick:()=>{ state.mock=x.id; state.mkDraft=""; renderPrep(true); scrollTo({top:0}); }},x.end?L2("Ver","See"):L2("Seguir","Continue")),h("button",{class:"btn small",onclick:()=>write(()=>api("/api/practice/mock/"+encodeURIComponent(x.id),{method:"DELETE"}),T("deleted"))},L2("Borrar","Delete")))))):null].filter(Boolean));
  const todo=openTopics().sort((a,b)=>b.times-a.times||String(b.at).localeCompare(String(a.at))), known=P.topics.filter(t=>t.done), add=h("input",{type:"text",id:"tp-new",placeholder:L2("Añadir un tema…","Add a topic…"),"aria-label":L2("Añadir un tema","Add a topic")});
  $("#pr-side").replaceChildren(h("div",{class:"card"},h("h2",{},L2("Para estudiar","To study"),h("span",{class:"count",text:todo.length?String(todo.length):""})),h("div",{class:"pr-rows"},
    ...(todo.length?todo.map(topicRow):[h("div",{class:"empty",style:"padding:14px 16px",text:L2("Aquí aparece lo que se te resista en las entrevistas y en los simulacros.","What gives you trouble in interviews and practice appears here.")})]),
    h("form",{class:"tp-add",onsubmit:e=>{ e.preventDefault(); const title=add.value.trim(); if(title){ add.blur(); write(()=>practice("topic",{title}),T("saved")); } }},add,h("button",{class:"btn",type:"submit"},L2("Añadir","Add"))),
    known.length?h("details",{class:"tp"},h("summary",{},h("span",{class:"muted",text:L2(`Ya aprendidos (${known.length})`,`Learned (${known.length})`)})),...known.map(t=>h("div",{class:"pr-row"},h("div",{text:t.title}),h("button",{class:"btn small",onclick:()=>write(()=>practice("topic",{id:t.id,done:false}),T("saved"))},L2("Volver a estudiar","Study again"))))):null)));
}

/* drawers */
let openDrawerApp=null;
function closeLayer(){ $("#layer").replaceChildren(); openDrawerApp=null; }
document.addEventListener("keydown",e=>{ if(e.key==="Escape"&&$("#layer").children.length&&!$("#layer dialog[open]")) closeLayer(); });
/** Escape or a click outside: if something was typed, ask first. */
function leave(d){ const typed=[...d.querySelectorAll("textarea,input[type=text],input[type=url],input[type=email]")].some(e=>e.value!==(e.dataset.was??e.value)); if(!typed||confirm(L2("Has escrito algo sin guardar. ¿Cerrar igualmente?","You typed something that is not saved. Close anyway?"))) closeLayer(); }
/** A click that starts inside (selecting text) and ends outside is not a click outside. */
function outside(d,fn){ let down=null; d.addEventListener("pointerdown",e=>{ down=e.target; }); d.addEventListener("click",e=>{ if(e.target===d&&down===d) fn(); }); }
function drawer(title,sub,...content){
  openDrawerApp=null; const layer=$("#layer"); layer.replaceChildren();
  const d=h("dialog",{class:"drawer","aria-label":title},
    h("div",{class:"dr-h"},h("div",{style:"min-width:0;flex:1"},sub?h("div",{class:"label",text:sub}):null,h("h2",{text:title})),h("button",{class:"icon-btn",onclick:closeLayer,"aria-label":"Close"},"✕")),
    h("div",{class:"dr-b",style:"width:min(560px,100vw)"},...content));
  d.addEventListener("cancel",e=>{ e.preventDefault(); leave(d); }); outside(d,()=>leave(d));
  layer.append(d);
  try{ d.showModal(); }catch{ d.setAttribute("open",""); }
  for(const e of d.querySelectorAll("textarea,input")) e.dataset.was=e.value; liftToast();
}
function deleteControl(label,onConfirm){
  const w=h("div",{class:"inline-confirm"});
  const reset=()=>w.replaceChildren(h("button",{class:"btn small danger",onclick:ask},label));
  const ask=()=>w.replaceChildren(h("span",{text:T("sure")}),h("button",{class:"btn small danger",onclick:onConfirm},T("yesDelete")),h("button",{class:"btn small",onclick:reset},T("cancel")));
  reset(); return w;
}
function openApp(key){ openDrawerApp=key; renderDrawer(); }
function renderDrawer(){
  const a=state.apps.get(openDrawerApp); if(!a){ closeLayer(); return; }
  if(document.activeElement && $("#layer").contains(document.activeElement) && ["ap-notes"].includes(document.activeElement.id)) return; // don't clobber typing
  const evs=eventsList().filter(e=>e.appKey===a.key).sort((x,y)=>(evStart(x)||0)-(evStart(y)||0));
  const sel=h("select",{id:"ap-status"},...STATUSES.map(s=>h("option",{value:s,selected:s===a.status},stLabel(s)))); sel.onchange=()=>updateApp(a.key,{status:sel.value});
  const fit=h("input",{type:"number",id:"ap-fit",min:0,max:100,value:a.fit??""}); fit.onchange=()=>updateApp(a.key,{fit:fit.value===""?null:Number(fit.value)});
  const fu=h("input",{type:"date",id:"ap-follow",value:a.followUp||""}); fu.onchange=()=>updateApp(a.key,{followUp:fu.value||null});
  const notes=h("textarea",{id:"ap-notes",rows:8}); notes.value=a.notes||"";
  const was=$("#ap-notes"), draft=was&&was.dataset.app===a.key&&was.value!==was.dataset.was?was.value+((a.notes||"").startsWith(was.dataset.was)?(a.notes||"").slice(was.dataset.was.length):""):null, top=was?.dataset.app===a.key?$("#layer .dr-b")?.scrollTop:0; notes.dataset.app=a.key; // what they were writing stays
  const src=safeUrl(a.source);
  const kv=(k,v)=>v?[h("dt",{},T(k)),h("dd",{text:v})]:[];
  drawer(a.company,a.role,
    h("div",{class:"row"},h("div",{class:"field"},h("label",{class:"label",for:"ap-status"},T("status")),sel),h("div",{class:"field"},h("label",{class:"label",for:"ap-fit"},T("fitLabel")),fit),h("div",{class:"field"},h("label",{class:"label",for:"ap-follow"},T("followUp")),fu)),
    h("dl",{class:"kv"},...kv("applied",a.date?fmtYmd(a.date.slice(0,10),{day:"numeric",month:"long",year:"numeric"}):""),...kv("sector",a.sector),...kv("roleType",a.roleType),...kv("channel",a.channel),...kv("contact",a.contact),...kv("deadline",a.deadline?fmtYmd(a.deadline):""),...kv("docs",[a.cvFile,a.coverFile].filter(Boolean).join("\n")),
      src?h("dt",{},T("posting")):null,src?h("dd",{},h("a",{href:src,target:"_blank",rel:"noopener noreferrer",text:new URL(src).hostname})):null),
    h("div",{},h("div",{class:"row",style:"justify-content:space-between;align-items:center;margin-bottom:8px"},h("span",{class:"label"},T("events")),h("button",{class:"btn small",onclick:()=>openEventForm({appKey:a.key})},T("addEvent"))),
      evs.length?h("div",{class:"agenda"},...evs.map(e=>h("button",{class:"ag-item k-"+(e.kind||"other"),onclick:()=>openEvent(e.id)},h("span",{class:"ag-time",text:e.status==="pending"?T("e_pending"):isTimed(e)?`${fmtShort(new Date(e.start))} ${hm(new Date(e.start))}`:e.date?fmtYmd(e.date):"—"}),h("span",{},h("div",{class:"ag-title",text:evLabel(e)}),h("div",{class:"ag-sub",text:[T("k_"+e.kind),e.status!=="scheduled"?T("e_"+e.status):null].filter(Boolean).join(" · ")}))))):h("div",{class:"empty",style:"padding:4px 0",text:T("noEventsApp")})),
    appChats(a),
    (()=>{ const ns=state.notes.filter(n=>n.appKey===a.key).sort((x,y)=>String(y.createdAt).localeCompare(String(x.createdAt)));
      return h("div",{},h("div",{class:"row",style:"justify-content:space-between;align-items:center;margin-bottom:8px"},h("span",{class:"label"},`${T("notesInApp")} · ${ns.length}`),h("button",{class:"btn small",onclick:()=>{ closeLayer(); state.nedit=null; setView("notes"); $("#n-app").value=a.key; $("#n-text").focus(); }},T("addNoteApp"))),
        ...ns.slice(0,5).map(n=>h("div",{class:"note"},h("div",{class:"note-h"},h("span",{text:fmtShort(new Date(n.createdAt))})),h("div",{class:"note-b",text:n.text})))); })(),
    h("div",{class:"field"},h("label",{class:"label",for:"ap-notes"},L2("Apuntes de esta candidatura","Details of this application")),notes,h("div",{class:"row"},h("button",{class:"btn small primary",onclick:()=>updateApp(a.key,{notes:notes.value})},T("saveNotes")),h("button",{class:"btn small ai",onclick:()=>{ closeLayer(); askClaude(LANG==="es"?`Resúmeme mi proceso con ${a.company} (${a.role}) y qué debería hacer ahora.`:`Summarize my process with ${a.company} (${a.role}) and what I should do next.`); }},T("askAbout")))),
    h("div",{class:"row"},h("button",{class:"btn",onclick:()=>openDocs({...a,title:a.role,url:a.source},a)},ic("doc"),L2("Documentos y oferta","Documents and posting")),(m=>m?h("button",{class:"btn",onclick:()=>openTalk(m.id)},ic("mail"),L2("Correos","Emails")):null)((state.mail?.items||[]).find(i=>i.appKey===a.key)),payButton({...a,title:a.role,url:a.source})),
    h("div",{class:"prep"},
      ["applied","interview"].includes(a.status)?h("button",{class:"btn small ai",onclick:()=>{ closeLayer(); askClaude(T("promptFollow",a.company,a.role)); }},T("draftFollow")):null,
      ["new","drafted"].includes(a.status)?h("button",{class:"btn small primary",onclick:()=>markApplied(a)},T("markApplied")):null,
      ["new","drafted","applied"].includes(a.status)?h("button",{class:"btn small work-fill",onclick:()=>{ closeLayer(); fillFlow({title:a.role,company:a.company,url:a.source}); }},T("pkFill")):null,
      a.status==="interview"?h("button",{class:"btn small ai",onclick:()=>{ closeLayer(); const ne=nextEventFor(a.key); askClaude(T("promptPrep",ne?evLabel(ne):a.role,a.company,a.role,ne&&ne.start?`${fmtDay(new Date(ne.start))} ${hm(new Date(ne.start))}`:T("tbd"))); }},T("prepInterview")):null,
      ["applied","interview"].includes(a.status)?h("button",{class:"btn small ai",onclick:()=>{ closeLayer(); newMock(a.key); }},L2("Hacer un simulacro","Do a practice interview")):null,
      isStale(a)?h("button",{class:"btn small",onclick:()=>updateApp(a.key,{status:"no_response",reason:T("quietDays",daysQuiet(a))})},T("markNoResp")):null),
    h("div",{class:"hr"}),h("div",{class:"row"},h("button",{class:"btn small",onclick:()=>editApp(a)},ic("edit"),L2("Corregir empresa, puesto o fecha","Correct company, job or date")),deleteControl(L2("Borrar candidatura","Delete application"),()=>write(()=>api("/api/apps/delete",posts({key:a.key})),T("deleted")).then(ok=>ok&&closeLayer()))));
  openDrawerApp=a.key; if(draft!=null) notes.value=draft; if(top) $("#layer .dr-b").scrollTop=top;
}
function editApp(a){
  const inp=(type,v)=>{ const e=h("input",{type}); e.value=v||""; return e; }, co=inp("text",a.company), ro=inp("text",a.role), da=inp("date",a.date?.slice(0,10)), src=inp("url",a.source), f=(t,el)=>h("label",{class:"field"},h("span",{class:"label",text:t}),el);
  const save=async()=>{ if(!co.value.trim()||!ro.value.trim()){ toast(T("needCoRole")); return; } let key; if(await write(async()=>{ key=(await api("/api/apps/update",posts({key:a.key,patch:{company:co.value,role:ro.value,date:da.value,source:src.value}}))).key; },T("saved"))) openApp(key); };
  drawer(L2("Corregir candidatura","Correct application"),a.company,f(T("company"),co),f(T("role"),ro),f(T("applied"),da),f(T("postingLink"),src),h("div",{class:"row"},h("button",{class:"btn primary",onclick:save},T("save")),h("button",{class:"btn",onclick:()=>openApp(a.key)},T("cancel"))));
}
function openEvent(id){
  const e=state.events.get(id); if(!e) return; if(e.virtual) return openApp(e.appKey); openDrawerApp=null;
  const a=appOf(e),s=e.start?new Date(e.start):null,en=evEnd(e),link=safeUrl(e.link);
  const kv=(k,v)=>v?[h("dt",{},T(k)),h("dd",{text:v})]:[];
  drawer(evLabel(e),T("k_"+e.kind),
    h("dl",{class:"kv"},...kv("when",e.status==="pending"?T("e_pending"):s?`${fmtDay(s)}, ${hm(s)}–${hm(en)}`:e.date?fmtYmd(e.date,{weekday:"long",day:"numeric",month:"long"}):"—"),
      ...kv("theirTime",e.tzOther&&s?`${hm(s,e.tzOther)}–${hm(en,e.tzOther)} (${tzCity(e.tzOther)})`:""),
      a?h("dt",{},T("application")):null,a?h("dd",{},h("a",{href:"#",onclick:ev=>{ev.preventDefault();openApp(a.key);},text:`${a.company} · ${a.role}`})):null,
      ...kv("withL",e.with),...kv("where",e.where),link?h("dt",{},T("link")):null,link?h("dd",{},h("a",{href:link,target:"_blank",rel:"noopener noreferrer",text:T("open")})):null,...kv("status",T("e_"+(e.status||"scheduled")))),
    e.notes?h("div",{class:"notes-view",text:e.notes}):null,
    h("div",{class:"row"},h("button",{class:"btn",onclick:()=>openEventForm(e)},T("edit")),e.status!=="done"?h("button",{class:"btn",onclick:()=>saveEvent({...e,status:"done"}).then(closeLayer)},T("markDone")):null,e.status!=="cancelled"?h("button",{class:"btn",onclick:()=>saveEvent({...e,status:"cancelled"}).then(closeLayer)},T("cancelEv")):null),
    a&&["interview","test","call"].includes(e.kind)&&e.status!=="done"&&e.status!=="cancelled"?h("div",{class:"prep"},h("button",{class:"btn primary ai",onclick:()=>{ closeLayer(); askClaude(T("promptPrep",evLabel(e),a.company,a.role,s?`${fmtDay(s)} ${hm(s)}`:T("tbd"))); }},T("prepInterview"))):null,
    e.start&&["interview","test","call"].includes(e.kind)&&e.status!=="cancelled"?h("div",{class:"prep"},evEnd(e)<=Date.now()?h("button",{class:"btn",onclick:()=>openReview(e)},L2("Repasar cómo fue","Review how it went")):a?h("button",{class:"btn ai",onclick:()=>{ closeLayer(); newMock(a.key); }},L2("Hacer un simulacro","Do a practice interview")):null):null,
    a&&e.kind==="followup"?h("div",{class:"prep"},h("button",{class:"btn primary ai",onclick:()=>{ closeLayer(); askClaude(T("promptFollow",a.company,a.role)); }},T("draftFollow"))):null,
    h("div",{class:"hr"}),deleteControl(T("deleteEv"),()=>deleteEvent(e.id).then(closeLayer)));
}
function openEventForm(init={}){
  const e={kind:"interview",status:"scheduled",...init};
  const sd=e.start?new Date(e.start):null, dur=init.durationMin||(e.start&&e.end?Math.round((new Date(e.end)-new Date(e.start))/60000):60);
  const appSel=h("select",{id:"evf-app"},h("option",{value:""},"—"),...[...state.apps.values()].filter(a=>OPEN_ST.includes(a.status)||a.key===e.appKey).sort((x,y)=>String(x.company).localeCompare(String(y.company))).map(a=>h("option",{value:a.key,selected:a.key===e.appKey},`${a.company} · ${a.role}`.slice(0,90))));
  const kindSel=h("select",{id:"evf-kind"},...KINDS.map(k=>h("option",{value:k,selected:k===e.kind},T("k_"+k))));
  const stSel=h("select",{id:"evf-status"},...["scheduled","pending","done","cancelled"].map(k=>h("option",{value:k,selected:k===e.status},T("e_"+k))));
  const date=h("input",{type:"date",id:"evf-date",value:sd?ymd(sd):(e.date||todayYmd())}), t1=h("input",{type:"time",id:"evf-t1",value:sd?hm(sd):""}), durIn=h("input",{type:"number",id:"evf-dur",min:5,step:5,value:String(dur)});
  const title=h("input",{type:"text",id:"evf-title",value:e.title||"",placeholder:T("titlePh")}), withIn=h("input",{type:"text",id:"evf-with",value:e.with||"",placeholder:T("withPh")}), whereIn=h("input",{type:"text",id:"evf-where",value:e.where||"",placeholder:T("wherePh")}), linkIn=h("input",{type:"url",id:"evf-link",value:e.link||"",placeholder:"https://…"});
  const tzSel=h("select",{id:"evf-tz"},h("option",{value:""},"—"),...TZ_CHOICES.filter(z=>z!==TZ).map(z=>h("option",{value:z,selected:z===e.tzOther},tzCity(z))));
  const notes=h("textarea",{id:"evf-notes",rows:4}); notes.value=e.notes||"";
  const save=async()=>{
    const out={id:e.id,appKey:appSel.value||null,kind:kindSel.value,status:stSel.value,title:title.value.trim()||null,with:withIn.value.trim()||null,where:whereIn.value.trim()||null,link:linkIn.value.trim()||null,tzOther:tzSel.value||null,notes:notes.value.trim()||null,start:null,end:null,date:null};
    if(out.status!=="pending"){ if(!date.value){ toast(T("needDate")); return; } if(t1.value){ const {y,m,d}=parseYmd(date.value),[hh,mm]=t1.value.split(":").map(Number),s=zoned(y,m,d,hh,mm); out.start=s.toISOString(); out.end=new Date(s.getTime()+(Number(durIn.value)||60)*60000).toISOString(); } else out.date=date.value; }
    if(!out.appKey&&!out.title){ toast(T("needTitle")); return; }
    if(await saveEvent(out)) closeLayer();
  };
  const f=(id,k,el)=>h("div",{class:"field"},h("label",{class:"label",for:id},T(k)),el);
  drawer(e.id?T("editEvent"):T("newEvent"),T("tabCalendar"),
    f("evf-app","application",appSel),h("div",{class:"row"},f("evf-kind","kind",kindSel),f("evf-status","status",stSel)),f("evf-title","title",title),
    h("div",{class:"row"},f("evf-date","date",date),f("evf-t1","timeLocal",t1),f("evf-dur","minutes",durIn)),h("div",{class:"ag-sub",text:T("noTimeHint")}),
    h("div",{class:"row"},f("evf-with","withL",withIn),f("evf-where","where",whereIn)),h("div",{class:"row"},f("evf-link","link",linkIn),f("evf-tz","theirTz",tzSel)),f("evf-notes","notes",notes),
    h("div",{class:"row"},h("button",{class:"btn primary",onclick:save},T("save")),h("button",{class:"btn",onclick:closeLayer},T("cancel"))));
}
function openNewApp(){
  const co=h("input",{type:"text",id:"na-co"}),ro=h("input",{type:"text",id:"na-ro"}),st=h("select",{id:"na-st"},...STATUSES.slice(0,4).map(s=>h("option",{value:s,selected:s==="applied"},stLabel(s)))),da=h("input",{type:"date",id:"na-da",value:todayYmd()}),src=h("input",{type:"url",id:"na-src",placeholder:"https://…"}),fit=h("input",{type:"number",id:"na-fit",min:0,max:100}),no=h("textarea",{id:"na-no",rows:4});
  const save=async()=>{ if(!co.value.trim()||!ro.value.trim()){ toast(T("needCoRole")); return; } let key; const ok=await write(async()=>{ key=(await api("/api/apps",{method:"POST",body:JSON.stringify({company:co.value,role:ro.value,status:st.value,date:da.value,source:src.value,fit:fit.value,notes:no.value})})).key; },T("created")); if(ok) openApp(key); };
  const f=(id,k,el)=>h("div",{class:"field"},h("label",{class:"label",for:id},T(k)),el);
  drawer(T("newAppT"),T("tabApps"),f("na-co","company",co),f("na-ro","role",ro),h("div",{class:"row"},f("na-st","status",st),f("na-da","date",da),f("na-fit","fitLabel",fit)),f("na-src","postingLink",src),f("na-no","notes",no),
    h("div",{class:"row"},h("button",{class:"btn primary",onclick:save},T("create")),h("button",{class:"btn",onclick:closeLayer},T("cancel"))));
}
function openAvailEditor(){
  const order=["mon","tue","wed","thu","fri","sat","sun"],win={},fix={};
  const rows=order.map(d=>{ win[d]=h("input",{type:"text",id:"av-"+d,value:(state.avail.windows?.[d]||[]).join(", ")}); fix[d]=h("input",{type:"text",id:"avf-"+d,value:(state.avail.fixed?.[d]||[]).join(", "),placeholder:T("lgFixed")}); return h("div",{class:"row"},h("div",{class:"field",style:"flex:2 1 200px"},h("label",{class:"label",for:"av-"+d},dayName(d)),win[d]),h("div",{class:"field",style:"flex:1 1 140px"},h("label",{class:"label",for:"avf-"+d},T("lgFixed")),fix[d])); });
  const buf=h("input",{type:"number",id:"av-buf",min:0,step:5,value:String(state.avail.bufferMin??15)}),notice=h("input",{type:"number",id:"av-notice",min:0,value:String(state.avail.minNoticeHours??12)});
  const tzIn=h("select",{id:"av-tz"},...[...new Set([TZ,...TZ_CHOICES])].map(z=>h("option",{value:z,selected:z===TZ},z)));
  /* days off: public holidays and vacation. Past ones older than a month go. */
  const old=addDaysYmd(todayYmd(),-31); let off=[...new Set(state.avail.daysOff||[])].filter(d=>d>=old).sort();
  const offList=h("div",{class:"chips av-off"}), offIn=h("input",{type:"date",id:"av-off","aria-label":L2("Añadir día libre","Add a day off")});
  const drawOff=()=>offList.replaceChildren(...(off.length?off.map(d=>h("span",{class:"chipf"},fmtYmd(d,{weekday:"short",day:"numeric",month:"short",year:d.slice(0,4)===todayYmd().slice(0,4)?undefined:"numeric"}),h("button",{class:"lnk",type:"button","aria-label":L2("Quitar","Remove"),onclick:()=>{ off=off.filter(x=>x!==d); drawOff(); }},"×"))):[h("span",{class:"muted",text:L2("Ninguno","None")})]));
  const addOff=()=>{ const v=offIn.value; if(v&&!off.includes(v)){ off=[...off,v].sort(); drawOff(); } offIn.value=""; }; offIn.onchange=addOff; drawOff();
  const ow=new Set(state.avail.offWeek||[]), owBox=Object.fromEntries(WORKDAYS.map(d=>[d,h("input",{type:"checkbox",id:"av-ow-"+d,checked:ow.has(d)})]));
  const save=async()=>{
    const windows={},fixed={};
    for(const d of order){ const p=win[d].value.split(",").map(s=>s.trim()).filter(Boolean),q=fix[d].value.split(",").map(s=>s.trim()).filter(Boolean); if([...p,...q].some(x=>!parseRange(x))){ toast(T("badRange",dayName(d))); return; } windows[d]=p; if(q.length) fixed[d]=q; }
    if(await write(()=>api("/api/settings",{method:"POST",body:JSON.stringify({timezone:tzIn.value,availability:{windows,fixed,bufferMin:Number(buf.value)||0,minNoticeHours:Number(notice.value)||0,daysOff:off,offWeek:WORKDAYS.filter(d=>owBox[d].checked)}})}),T("saved"))){ state.finder=null; closeLayer(); }
  };
  drawer(T("hoursT"),T("myHours"),h("div",{class:"ag-sub",text:T("hoursSub")}),...rows,
    h("div",{class:"field"},h("label",{class:"label",for:"av-off"},L2("Días libres: festivos y vacaciones","Days off: public holidays and vacation")),
      h("div",{class:"ag-sub",text:L2("Esos días Radar usa tu horario del sábado.","On those days Radar uses your Saturday hours.")}),offList,offIn),
    h("div",{class:"field"},h("span",{class:"label"},L2("En una semana con algún día libre, estos días son un día normal de trabajo","In a week with a day off, these days are a normal workday")),
      h("div",{class:"ag-sub",text:L2("Por ejemplo, si ese día no te dejan teletrabajar o salir antes. Radar usa tu horario de un día normal.","For example, if you cannot work from home or leave early then. Radar uses a normal workday's hours.")}),
      h("div",{class:"row av-ow"},...WORKDAYS.map(d=>h("label",{for:"av-ow-"+d},owBox[d]," ",dayName(d))))),
    h("div",{class:"row"},h("div",{class:"field"},h("label",{class:"label",for:"av-buf"},T("buffer")),buf),h("div",{class:"field"},h("label",{class:"label",for:"av-notice"},T("notice")),notice),h("div",{class:"field"},h("label",{class:"label",for:"av-tz"},T("tzL")),tzIn)),
    h("div",{class:"row"},h("button",{class:"btn primary",onclick:save},T("save")),h("button",{class:"btn",onclick:closeLayer},T("cancel"))));
}

