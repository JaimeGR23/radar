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
