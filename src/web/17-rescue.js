/* ---- rescue and learn: a dropped posting back on the list, and the criterion it shows they have now ---- */
const crit={pending:null};
/** Back on the list; then Claude looks at what may have changed in their taste and asks before changing anything. */
async function rescueJob(j,{search=false}={}){
  const key=search?(j.seenKey||j.key):j.key; let r;
  try{ r=await api("/api/jobs/rescue",posts({key})); }catch(e){ toast(e.message); return; }
  if(search) j.seenStatus="new";
  await loadJobs(); renderJobs(); if(search&&state.hist) await runHistory();
  toast(L2("Rescatada: vuelve a tu lista","Rescued: back on your list"),async()=>{ await api("/api/jobs/unrescue",posts({key})); await loadJobs(); renderJobs(); if(search&&state.hist) await runHistory(); });
  if(state.feat?.claude) openCriteria({...j,key},r?.was);
}
function openCriteria(j,was){
  const box=h("div",{class:"crit"}), mine=()=>state.scrape?.criteria||[];
  let think=null, picked=new Set(), done=null, note="";
  const ask=()=>api("/api/criteria/think",posts({key:j.key,note})).then(r=>{ think=r; picked=new Set(r.changes.map((_,i)=>i)); },e=>{ think={error:e.message}; }).finally(()=>{ if(box.isConnected) paint(); });
  const paint=()=>{
    box.replaceChildren(...[
      h("p",{class:"muted",text:L2(`Has rescatado «${j.title}» (${j.company||"?"}). ${was?.by==="words"?"La había dejado fuera el filtro de palabras de tus búsquedas.":was?.by==="first-look"?"La había descartado el primer vistazo rápido.":"Claude la había descartado."} Puede que tu criterio haya cambiado desde que configuraste la búsqueda: Claude mira qué ha cambiado y te lo propone. No se cambia nada hasta que lo aceptes.`,`You rescued “${j.title}” (${j.company||"?"}). ${was?.by==="words"?"Your searches' word filter had left it out.":was?.by==="first-look"?"The quick first look had dropped it.":"Claude had dropped it."} Your criteria may have changed since you set up the search: Claude looks at what changed and proposes it. Nothing changes until you accept.`)}),
      !think?waiting(L2("Claude está mirando qué ha cambiado en tu criterio…","Claude is looking at what changed in your criteria…"))
      :think.error?h("div",{class:"ins-note",style:"color:var(--bad)",text:say(think.error)})
      :h("div",{},h("p",{style:"font-weight:500",text:think.summary||L2("No parece un cambio de criterio.","It does not look like a change of criteria.")}),
        ...think.changes.map((c,i)=>{ const cb=h("input",{type:"checkbox"}); cb.checked=picked.has(i); cb.disabled=!!done; cb.onchange=()=>{ cb.checked?picked.add(i):picked.delete(i); paint(); };
          return h("label",{class:"crit-c"},cb,h("div",{},h("div",{text:c.text||c.word}),h("div",{class:"muted",style:"font-size:12px",text:[{rule:L2("Tu criterio","Your criteria"),unexclude:L2(`Quitar «${c.word}» de las palabras que descartan títulos`,`Take “${c.word}” out of the words that leave titles out`),unplace:L2(`Quitar «${c.word}» de los lugares descartados`,`Take “${c.word}” out of the places left out`),include:L2(`Añadir «${c.word}» a las palabras que dejan pasar títulos`,`Add “${c.word}” to the words that let titles in`)}[c.kind],c.why].filter(Boolean).join(" · ")})));
        })),
      think&&!think.error&&!done?(()=>{ const t=h("textarea",{rows:2,placeholder:L2("Si quieres, dile a Claude qué ha cambiado (por ejemplo: «ahora me valen los puestos de CAD en España»)","If you like, tell Claude what changed (for example: “CAD jobs in Spain are fine now”)")}); t.value=note; t.oninput=()=>{ note=t.value; };
        return h("div",{class:"field",style:"margin-top:10px"},t,h("div",{class:"row",style:"margin-top:6px"},h("button",{class:"btn",onclick:()=>{ if(!note.trim()) return t.focus(); think=null; paint(); ask(); }},L2("Proponer otra vez con esto","Propose again with this")))); })():null,
      think&&!think.error&&!done?h("div",{class:"row"},think.changes.length?h("button",{class:"btn primary",disabled:!picked.size,onclick:apply},L2("Cambiar mi criterio","Change my criteria")):null,h("button",{class:"btn",onclick:closeLayer},L2("Solo esta oferta","Just this posting"))):null,
      done?h("div",{},h("p",{text:L2("Hecho. Las próximas búsquedas y revisiones usan tu nuevo criterio.","Done. Next searches and reviews use your new criteria.")}),
        h("div",{class:"row"},h("button",{class:"btn primary",onclick:async()=>{ try{ const t=await api("/api/triage",posts({scope:"all"})); state.scrape={...(state.scrape||{}),triage:t}; closeLayer(); setView("jobs"); renderScrapeCard(); pollScrape(); }catch(e){ toast(e.message); } }},L2("Revisar otra vez las de las últimas 3 semanas","Review the last 3 weeks again")),h("button",{class:"btn",onclick:closeLayer},L2("Ahora no","Not now"))),
        h("div",{class:"muted",style:"font-size:12px;margin-top:6px",text:L2("Claude vuelve a leer las ofertas recientes que había descartado, con el criterio nuevo.","Claude reads again the recent postings it had dropped, with the new criteria.")})):null,
      mine().length?criteriaList():null].filter(Boolean));
  };
  const apply=async()=>{ const changes=think.changes.filter((_,i)=>picked.has(i));
    try{ done=await api("/api/criteria/apply",posts({changes,from:`${j.title} · ${j.company||""}`})); await loadScrape(); }catch(e){ toast(e.message); } paint(); };
  paint(); drawer(L2("¿Ha cambiado tu criterio?","Have your criteria changed?"),L2("Rescatar y aprender","Rescue and learn"),box);
  ask();
}
/** What they decided, each with a way to take it back. */
function criteriaList(){
  const list=state.scrape?.criteria||[];
  return h("div",{class:"field crit-list"},h("span",{class:"label",text:L2("Tu criterio, aprendido de lo que rescatas","Your criteria, learned from what you rescue")}),
    ...list.map((c,i)=>h("div",{class:"crit-row"},h("span",{text:c.text}),h("span",{class:"muted",style:"font-size:12px",text:fmtYmd(c.at,{day:"numeric",month:"short"})}),
      h("button",{class:"icon-btn","aria-label":L2("Quitar","Remove"),onclick:async()=>{ try{ await api("/api/criteria/remove",posts({i})); await loadScrape(); const el=document.querySelector(".crit-list"); el?.replaceWith(criteriaList()); }catch(e){ toast(e.message); } }},"✕"))));
}
/** Dropped by Claude or by the first look: each with its reason, to rescue what should not have gone. */
function droppedSection(){
  const all=state.jobs.filter(j=>j.rank_verdict==="skip"&&j.status==="skipped"&&!j.repeated), shown=new Set(all.map(j=>j.key));
  const list=all.filter(j=>!j.rank_copied||!shown.has(j.rank_copied)).sort((a,b)=>String(b.rank_date).localeCompare(String(a.rank_date))||(Number(b.rank_score)||0)-(Number(a.rank_score)||0));
  if(!list.length) return null;
  const first=list.filter(j=>j.rank_first).length;
  return h("details",{class:"adv dropped",style:"margin-top:12px"},h("summary",{text:L2(`Descartadas por Claude (${list.length})`,`Dropped by Claude (${list.length})`)}),
    h("div",{class:"ins-note",style:"margin-top:6px",text:L2(`Cada una con su motivo. ${first?`${first} las descartó el primer vistazo rápido (solo lo que seguro no es para ti). `:""}Si alguna sí te interesa, rescátala: Claude aprende de ello.`,`Each with its reason. ${first?`${first} were dropped by the quick first look (only what is surely not for you). `:""}If one does interest you, rescue it: Claude learns from it.`)}),
    h("div",{class:"box",style:"margin-top:8px"},...list.slice(0,150).map(j=>{ const url=safeUrl(j.url);
      return h("div",{class:"maybe-row"},h("div",{class:"pscore low",text:j.rank_first?"–":String(Number(j.rank_score)||0)}),
        h("div",{style:"min-width:0"},url?h("a",{class:"jtitle",href:url,target:"_blank",rel:"noopener noreferrer",text:j.title}):h("span",{class:"jtitle",text:j.title}),
          h("div",{class:"jmeta"},h("span",{text:[j.company,j.location].filter(Boolean).join(" · ")}),j.rank_first?h("span",{class:"lbl",text:L2("primer vistazo","first look")}):null),
          j.radar_why?h("div",{class:"ag-sub",style:"margin-top:2px",text:j.radar_why}):null),
        h("div",{class:"jacts"},h("button",{class:"btn",onclick:()=>rescueJob(j)},L2("Rescatar","Rescue"))));
    })));
}

/* ---- Insights: what the search costs and which searches bring something ---- */
async function renderSearchInsights(){
  const el=$("#ins-search"); if(!el) return;
  let c,a; try{ [c,a]=await Promise.all([api("/api/costs?days=30"),api("/api/scrape/audit")]); }catch{ el.hidden=true; return; }
  el.hidden=!(c.total||a.measured); if(el.hidden) return;
  const usd=n=>`$${(Number(n)||0).toFixed(2)}`, NAMES={search:L2("Buscar, elegir webs y tu criterio","Searching, sites and your criteria"),triage:L2("Leer ofertas (Claude)","Reading postings (Claude)"),sift:L2("Primer vistazo (Haiku)","First look (Haiku)"),chat:L2("Chat","Chat"),docs:L2("CV y cartas","CVs and letters"),mail:L2("Correo y LinkedIn","Email and LinkedIn"),prep:L2("Preparar entrevistas","Interview prep"),other:L2("Otros","Other")};
  const kinds=Object.entries(c.byKind||{}).sort((x,y)=>y[1].usd-x[1].usd), top=Math.max(0.01,...kinds.map(([,v])=>v.usd));
  const run=(c.runs||[])[0], weak=(a.list||[]).filter(q=>q.weak);
  el.replaceChildren(...[h("h2",{text:L2("Lo que cuesta la búsqueda","What the search costs")}),
    h("p",{class:"muted",style:"font-size:13px",text:L2(`Últimos 30 días: ${usd(c.total)} en total${c.perPosting!=null?` · ${usd(c.perPosting)} por oferta leída`:""}. Con un plan de Claude no pagas esto aparte: es lo que costaría por la API, y sirve para ver cuánto de tu plan usa cada cosa.`,`Last 30 days: ${usd(c.total)} in all${c.perPosting!=null?` · ${usd(c.perPosting)} per posting read`:""}. On a Claude plan you do not pay this on top: it is what the API would charge, a measure of how much of your plan each thing uses.`)}),
    ...kinds.map(([k,v],i)=>h("div",{class:"hb"},h("div",{style:"min-width:0"},h("div",{class:"hb-name",text:NAMES[k]||k}),h("div",{class:"hb-sub",text:L2(`${v.calls} ${v.calls===1?"respuesta":"respuestas"}`,`${v.calls} ${v.calls===1?"answer":"answers"}`)})),h("div",{class:"hb-track"},h("i",{style:`width:${100*v.usd/top}%;background:var(--f${Math.min(4,i+1)})`})),h("div",{class:"hb-val",text:usd(v.usd)}))),
    run?h("div",{class:"ins-note",text:L2(`Última revisión: ${run.read} leídas${run.closed?`, ${run.closed} ya cerradas`:""}, ${run.copied} repetidas (veredicto copiado, gratis), ${run.firstLookNo} descartadas en el primer vistazo, ${run.careful} leídas a fondo por Claude · ${usd(run.usd)}.`,`Last review: ${run.read} read${run.closed?`, ${run.closed} already closed`:""}, ${run.copied} repeats (verdict copied, free), ${run.firstLookNo} dropped at first look, ${run.careful} read closely by Claude · ${usd(run.usd)}.`)}):null,
    a.measured?h("div",{style:"margin-top:16px"},h("div",{class:"ins-sub-h",text:L2("Tus búsquedas","Your searches")}),
      h("p",{class:"muted",style:"font-size:13px",text:weak.length?L2(`${weak.length} de ${a.searches} búsquedas no han traído nada que acabara en tu lista tras 5 o más búsquedas. Quitarlas hace la búsqueda más rápida; decide tú en «Qué busco».`,`${weak.length} of ${a.searches} searches have brought nothing that reached your list after 5 or more runs. Removing them makes searching faster; you decide in “What I search for”.`):L2(`Medidas ${a.measured} de ${a.searches} búsquedas desde ${fmtYmd(a.since||todayYmd(),{day:"numeric",month:"short"})}. Todas aportan algo por ahora (se valora tras 5 búsquedas).`,`${a.measured} of ${a.searches} searches measured since ${fmtYmd(a.since||todayYmd(),{day:"numeric",month:"short"})}. All bring something so far (judged after 5 runs).`)}),
      ...weak.slice(0,12).map(q=>h("div",{class:"crit-row"},h("span",{text:q.label}),h("span",{class:"muted",style:"font-size:12px",text:L2(`${q.runs} veces · ${q.raw} resultados · ${q.stored} nuevas solo de aquí`,`${q.runs} runs · ${q.raw} results · ${q.stored} new only from here`)}))),
      weak.length?h("button",{class:"btn",style:"margin-top:8px",onclick:openScrapeCfg},L2("Abrir «Qué busco»","Open “What I search for”")):null):null].filter(Boolean));
}
