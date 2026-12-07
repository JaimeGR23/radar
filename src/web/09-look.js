
/* ---- personalization: how Radar looks, kept in this window (localStorage), applied by paintLook in page.html ---- */
const LOOK_KEYS=["radar.palette","radar.accent","radar.theme","radar.look","radar.size","radar.radius","radar.motion","radar.mascot","radar.mascotColor","radar.mascotName"];
const PALETTES=()=>[["github",L2("Radar","Radar"),["#0969da","#1f883d"]],["ocean",L2("Océano","Ocean"),["#0e7490","#0f766e"]],["forest",L2("Bosque","Forest"),["#3b7d23","#2b6a1a"]],
  ["sunset",L2("Atardecer","Sunset"),["#c2410c","#d9480f"]],["lavender",L2("Lavanda","Lavender"),["#6741d9","#7048e8"]],["rose",L2("Rosa","Rose"),["#c2255c","#d6336c"]],["graphite",L2("Grafito","Graphite"),["#495057","#343a40"]]];
const ACCENTS=["#0969da","#0e7490","#2f9e44","#e8590c","#e03131","#d6336c","#7048e8","#f59f00","#495057"];
const MASCOT_COLORS={auto:null,green:"#3fb950",blue:"#4c8dff",pink:"#f783ac",orange:"#ff922b",purple:"#9775fa",yellow:"#fcc419",mint:"#38d9a9",gray:"#adb5bd"};
const mascotName=()=>String(lsGet("radar.mascotName","")||"").trim()||"Pip";
function setLook(k,v){ lsSet(k,v); paintLook(); }

function openLook(){
  const body=h("div",{});
  const chips=(k,d,all)=>h("div",{class:"chips",role:"group"},...all.map(([v,n])=>h("button",{class:"chipf","aria-pressed":String(String(lsGet(k,d))===v),onclick:()=>{ setLook(k,v); paint(); }},n)));
  const sec=(title,...c)=>h("section",{class:"lk-sec"},h("h3",{text:title}),...c);
  const paint=()=>{
    const pal=lsGet("radar.palette","github"), acc=lsGet("radar.accent",""), mc=lsGet("radar.mascotColor","auto");
    const color=h("input",{type:"color",value:acc||"#0969da","aria-label":L2("Elegir otro color","Pick another colour"),style:"width:34px;height:30px;padding:0;border:0;background:none"});
    color.oninput=()=>{ setLook("radar.accent",color.value); }; color.onchange=()=>paint();
    const name=h("input",{type:"text",maxlength:"16",value:lsGet("radar.mascotName",""),placeholder:"Pip",style:"width:140px","aria-label":L2("Nombre de la mascota","Mascot's name")});
    name.oninput=()=>{ lsSet("radar.mascotName",name.value); for(const n of document.querySelectorAll(".m-name")) n.textContent=mascotName(); for(const m of mascots) m.setAttribute("aria-label",mascotName()); };
    const prev=mascot(); prev.style.width=prev.style.height="64px";
    body.replaceChildren(
      h("div",{class:"lk-prev"},prev,h("div",{},h("b",{text:L2("Así se ve Radar","This is how Radar looks")}),h("div",{class:"muted",style:"font-size:12.5px",text:L2("Los cambios se ven al momento y se guardan en este ordenador.","Changes show straight away and are kept on this computer.")}),
        h("div",{class:"row",style:"margin-top:8px;gap:8px"},h("button",{class:"btn primary small"},L2("Botón","Button")),h("button",{class:"btn small"},L2("Otro","Another")),h("a",{href:"#",onclick:e=>e.preventDefault(),text:L2("un enlace","a link")})))),
      sec(L2("Tema","Theme"),h("div",{class:"lk-pals"},...PALETTES().map(([k,n,[a,b]])=>h("button",{class:"lk-pal","aria-pressed":String(pal===k&&!acc),onclick:()=>{ lsSet("radar.accent",""); setLook("radar.palette",k); paint(); }},h("span",{class:"dots"},h("i",{style:`background:${a}`}),h("i",{style:`background:${b}`})),h("b",{text:n}))))),
      sec(L2("Tu propio color","Your own colour"),h("div",{class:"lk-row"},h("div",{class:"lk-sw",role:"group"},...ACCENTS.map(c=>h("button",{style:`background:${c}`,"aria-label":c,"aria-pressed":String(acc===c),onclick:()=>{ setLook("radar.accent",c); paint(); }}))),color,
        acc?h("button",{class:"lnk",onclick:()=>{ setLook("radar.accent",""); paint(); }},L2("Usar el del tema","Use the theme's")):null),
        h("div",{class:"muted",style:"font-size:12px;margin-top:6px",text:L2("Cambia los botones principales y los enlaces.","Changes the main buttons and the links.")})),
      sec(L2("Modo noche","Night mode"),chips("radar.theme","auto",[["auto",L2("Como el ordenador","Like the computer")],["light",L2("Claro","Light")],["dark",L2("Oscuro","Dark")],["black",L2("Negro total","Pitch black")]])),
      sec(L2("Estilo","Style"),chips("radar.look","classic",[["classic",L2("Clásico","Classic")],["glass",L2("Cristal","Glass")]])),
      sec(L2("Tamaño del texto","Text size"),chips("radar.size","normal",[["small",L2("Pequeño","Small")],["normal",L2("Normal","Normal")],["large",L2("Grande","Large")],["xl",L2("Muy grande","Very large")]])),
      sec(L2("Esquinas","Corners"),chips("radar.radius","normal",[["sharp",L2("Rectas","Square")],["normal",L2("Normales","Normal")],["round",L2("Redondeadas","Rounded")]])),
      sec(L2("Movimiento","Motion"),chips("radar.motion","full",[["full",L2("Con animaciones","With animations")],["reduced",L2("Sin animaciones","No animations")]])),
      sec(L2("Mascota","Mascot"),chips("radar.mascot","on",[["on",L2("Mostrarla","Show it")],["off",L2("Esconderla","Hide it")]]),
        h("div",{class:"lk-sw",style:"margin-top:10px",role:"group","aria-label":L2("Color de la mascota","Mascot colour")},...Object.entries(MASCOT_COLORS).map(([k,c])=>h("button",{title:k==="auto"?L2("Como el tema","Like the theme"):"",style:c?`background:${c}`:"background:conic-gradient(var(--btn-primary) 0 50%,var(--accent) 0)","aria-label":k,"aria-pressed":String(mc===k),onclick:()=>{ setLook("radar.mascotColor",k); paint(); }}))),
        h("div",{class:"lk-row",style:"margin-top:10px"},h("label",{class:"label",style:"margin:0",text:L2("Se llama","Its name")}),name),
        h("div",{class:"muted",style:"font-size:12px;margin-top:6px",text:L2(`${mascotName()} vive en el panel de Claude: piensa cuando Claude piensa, se alegra cuando termina y se duerme si no la usas. Tócala para saludarla.`,`${mascotName()} lives in Claude's panel: it thinks while Claude thinks, cheers when it is done and naps when you are away. Tap it to say hi.`)})),
      h("div",{class:"row",style:"margin-top:22px"},h("button",{class:"btn",onclick:()=>{ for(const k of LOOK_KEYS) localStorage.removeItem(k); paintLook(); paint(); toast(L2("Aspecto como al principio","Look reset")); }},L2("Dejarlo como al principio","Reset everything"))));
  };
  paint(); drawer(L2("Personalización","Personalization"),"Radar",body);
}
/** The profile's card: what is chosen now, and the way in. */
function lookCard(){
  const pal=PALETTES().find(p=>p[0]===lsGet("radar.palette","github"))||PALETTES()[0], acc=lsGet("radar.accent","");
  return h("section",{class:"pf-sec"},h("div",{class:"pf-sh"},h("h2",{text:L2("Personalización","Personalization")})),
    h("div",{class:"row",style:"gap:12px;align-items:center"},mascot(),h("div",{class:"muted pf-small",text:`${L2("Tema","Theme")}: ${acc?L2("tu color","your colour"):pal[1]} · ${mascotName()}`})),
    h("button",{class:"btn",style:"margin-top:10px",onclick:openLook},L2("Cambiar colores, tema y mascota","Change colours, theme and mascot")));
}

/* ---- the mascot: an original little radar blob with an antenna that sends waves while Claude thinks ---- */
const mascots=new Set(); let mascotMood="idle", moodTimer=null, mascotSeq=0, lastActive=Date.now();
function mascotSvg(id){
  return `<svg viewBox="0 0 64 64" aria-hidden="true"><defs><radialGradient id="mg${id}" cx="38%" cy="30%" r="75%"><stop offset="0" style="stop-color:color-mix(in srgb,var(--mascot) 55%,#fff)"/><stop offset=".55" style="stop-color:var(--mascot)"/><stop offset="1" style="stop-color:color-mix(in srgb,var(--mascot) 72%,#000)"/></radialGradient></defs>
  <ellipse class="m-shadow" cx="32" cy="58.5" rx="15" ry="2.6"/>
  <g class="m-body">
    <circle class="m-wave" cx="32" cy="6.5" r="5"/><circle class="m-wave w2" cx="32" cy="6.5" r="5"/>
    <path d="M32 17 L32 9.5" stroke="color-mix(in srgb,var(--mascot) 65%,#000)" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="32" cy="7" r="3.3" fill="color-mix(in srgb,var(--mascot) 40%,#fff)" stroke="color-mix(in srgb,var(--mascot) 65%,#000)" stroke-width="1.2"/>
    <path d="M32 15.5C46.5 15.5 54.5 25.5 54.5 38.5 54.5 50.5 45.5 56.5 32 56.5S9.5 50.5 9.5 38.5C9.5 25.5 17.5 15.5 32 15.5Z" fill="url(#mg${id})"/>
    <ellipse cx="22.5" cy="25" rx="6" ry="3.4" fill="#fff" opacity=".35" transform="rotate(-24 22.5 25)"/>
    <ellipse cx="18.5" cy="43" rx="4" ry="2.4" fill="#ff6b8a" opacity=".38"/><ellipse cx="45.5" cy="43" rx="4" ry="2.4" fill="#ff6b8a" opacity=".38"/>
    <g class="m-eyes">
      <g class="m-eye"><ellipse cx="24.5" cy="36" rx="3.3" ry="4.6" fill="#1b1f24"/><circle cx="25.6" cy="34.2" r="1.25" fill="#fff"/></g>
      <g class="m-eye"><ellipse cx="39.5" cy="36" rx="3.3" ry="4.6" fill="#1b1f24"/><circle cx="40.6" cy="34.2" r="1.25" fill="#fff"/></g>
      <path class="m-happy" d="M21 37.5q3.5-5 7 0M36 37.5q3.5-5 7 0" fill="none" stroke="#1b1f24" stroke-width="2.4" stroke-linecap="round"/>
      <path class="m-closed" d="M21 36.5q3.5 2.6 7 0M36 36.5q3.5 2.6 7 0" fill="none" stroke="#1b1f24" stroke-width="2.2" stroke-linecap="round"/>
    </g>
    <path class="m-mouth" d="M29 45q3 2.6 6 0" fill="none" stroke="#1b1f24" stroke-width="2" stroke-linecap="round"/>
    <path class="m-sadb" d="M29 47q3-2.4 6 0" fill="none" stroke="#1b1f24" stroke-width="2" stroke-linecap="round"/>
    <ellipse class="m-o" cx="32" cy="46" rx="2.4" ry="2.2" fill="#1b1f24"/>
    <text class="m-z" x="50" y="18" font-size="9" font-weight="700" fill="var(--muted)">z</text><text class="m-z z2" x="54" y="12" font-size="7" font-weight="700" fill="var(--muted)">z</text>
  </g></svg>`;
}
const SAYS=()=>L2(["¡Hola!","¡A por ese trabajo!","Aquí estoy","¿Buscamos ofertas?","¡Tú puedes!","Bip bip"],["Hi!","Let's land that job!","Right here","Shall we look for jobs?","You've got this!","Beep beep"]);
function mascot(){
  const el=h("button",{class:"mascot",type:"button","aria-label":mascotName()}); el.innerHTML=mascotSvg(++mascotSeq); el.dataset.mood=mascotMood;
  el.addEventListener("click",()=>{ wake(); el.classList.remove("poke"); void el.offsetWidth; el.classList.add("poke"); setTimeout(()=>el.classList.remove("poke"),520);
    let s=el.querySelector(".m-say"); if(!s){ s=h("span",{class:"m-say"}); el.append(s); } const all=SAYS(); s.textContent=all[Math.floor(Math.random()*all.length)]; s.classList.add("on"); clearTimeout(s._t); s._t=setTimeout(()=>s.classList.remove("on"),1800); });
  mascots.add(el); return el;
}
/** idle, think, talk, happy, sad or sleep; a mood with a time goes back to idle (or think, while Claude is still busy). */
function setMood(m,ms){ mascotMood=m; clearTimeout(moodTimer); for(const el of mascots){ if(!el.isConnected&&el!==hello.m&&mascots.size>12) mascots.delete(el); else el.dataset.mood=m; }
  if(ms) moodTimer=setTimeout(()=>setMood(typeof chat!=="undefined"&&chat.busy?"think":"idle"),ms); }
function wake(){ lastActive=Date.now(); if(mascotMood==="sleep") setMood("idle"); }
(()=>{
  const blink=()=>{ if(mascotMood==="idle"||mascotMood==="think"||mascotMood==="talk") for(const el of mascots){ el.classList.add("blink"); setTimeout(()=>el.classList.remove("blink"),140); } setTimeout(blink,2600+Math.random()*3800); };
  setTimeout(blink,2000);
  let raf=0, px=0, py=0;
  addEventListener("pointermove",e=>{ px=e.clientX; py=e.clientY; wake(); if(raf) return; raf=requestAnimationFrame(()=>{ raf=0; if(mascotMood!=="idle") return;
    for(const el of mascots){ if(!el.isConnected) continue; const r=el.getBoundingClientRect(), dx=px-(r.left+r.width/2), dy=py-(r.top+r.height/2), d=Math.hypot(dx,dy)||1, k=Math.min(1,d/260)*2.2;
      el.style.setProperty("--ex",(dx/d*k).toFixed(2)+"px"); el.style.setProperty("--ey",(dy/d*k*.8).toFixed(2)+"px"); } }); },{passive:true});
  addEventListener("keydown",wake,{passive:true});
  setInterval(()=>{ if(mascotMood==="idle"&&Date.now()-lastActive>240000) setMood("sleep"); },15000);
})();

/* in the page: the mascot heads Claude's panel, and the palette button opens the personalization */
(()=>{ const head=document.querySelector("#chatpanel .ch-h"); if(head) head.prepend(mascot());
  const b=document.getElementById("look-btn"); if(b){ b.onclick=openLook; b.title=b.ariaLabel=L2("Personalización","Personalization"); } })();
