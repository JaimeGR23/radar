/* ---- the ten styles: each draws Pip and the radar through its own effect, big, in Claude's panel ---- */
const LOOKS=()=>[["classic",L2("Clásico","Classic")],["glass",L2("Cristal","Glass")],["ascii",L2("Degradado ASCII","ASCII gradient")],["bit1",L2("Trama 1 bit","1-bit dither")],["glow",L2("Partículas de luz","Particle glow")],["sand",L2("Grano de arena","Sand grain")],["duo",L2("Trama a dos tintas","Duotone dither")],["led",L2("Pantalla LED","LED screen")],["cutout",L2("Recortes ASCII","ASCII cutouts")],["grey",L2("Trama de grises","Greyscale dither")],["dots",L2("Matriz de puntos","Dot matrix")],["stars",L2("Punteado de estrellas","Starlight stipple")]];
/* paper, ink, accent: the same colours as style.css, for the drawer's pictures */
const LOOK_COL={ascii:["#ef6a4c","#1c0e0a","#ffe1d6"],bit1:["#ffffff","#000000","#000000"],glow:["#04050a","#3fe6d6","#e040fb"],sand:["#3d2519","#f5e6cf","#f0b779"],duo:["#efe8d8","#1d2a6e","#1d2a6e"],led:["#000000","#ffae2e","#ffd9a0"],cutout:["#0b0b0b","#f4f4f4","#2f5bff"],grey:["#f4f4f4","#111111","#111111"],dots:["#cdeedd","#0f3220","#14663e"],stars:["#0a1030","#eef1ff","#b9c6ff"]};
const DARK_LOOKS=new Set(["glow","sand","led","cutout","stars"]);
let artSrc=null;
/** Pip and the radar in grey, as a picture to put through the effects. */
function artSource(){
  if(artSrc) return artSrc;
  artSrc=new Promise(res=>{ const S=320, c=document.createElement("canvas"); c.width=c.height=S; const x=c.getContext("2d"), cx=S/2, cy=S*.56;
    x.strokeStyle="rgba(150,150,150,.75)"; x.lineWidth=3; for(const r of [70,112,154]){ x.beginPath(); x.arc(cx,cy,r,0,7); x.stroke(); }
    x.lineWidth=2; x.strokeStyle="rgba(150,150,150,.45)"; x.beginPath(); x.moveTo(cx-158,cy); x.lineTo(cx+158,cy); x.moveTo(cx,cy-158); x.lineTo(cx,cy+158); x.stroke();
    const g=x.createConicGradient?x.createConicGradient(-Math.PI/2,cx,cy):null; if(g){ g.addColorStop(0,"rgba(230,230,230,.55)"); g.addColorStop(.16,"rgba(230,230,230,0)"); g.addColorStop(1,"rgba(230,230,230,0)"); x.fillStyle=g; x.beginPath(); x.arc(cx,cy,154,0,7); x.fill(); }
    for(const [a,r] of [[.9,130],[2.4,92],[4.1,140]]){ x.fillStyle="rgba(245,245,245,.95)"; x.beginPath(); x.arc(cx+Math.cos(a)*r,cy+Math.sin(a)*r,5,0,7); x.fill(); }
    let svg=mascotSvg("art","none","none").replace(/var\(--mascot\)/g,"#c9c9c9").replace(/var\(--muted\)/g,"#888");
    svg=svg.replace('<svg viewBox="-4 -14 72 90" aria-hidden="true">','<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -14 72 90" width="288" height="360"><style>.m-happy,.m-closed,.m-spiral,.m-wow,.m-o,.m-sadb,.m-brow,.m-z,.m-cool,.m-stars,.m-ooh,.m-wave{opacity:0}.m-shadow{opacity:0}</style>');
    const img=new Image(); img.onload=()=>{ x.drawImage(img,cx-112,S-292,224,280); res(c); }; img.onerror=()=>res(c);
    img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg); });
  return artSrc;
}
/** Light (0..1) and cover (0..1) of the picture on an nx by ny grid. */
function artGrid(src,nx,ny,asp=1){ const c=document.createElement("canvas"); c.width=nx; c.height=ny; const x=c.getContext("2d"); const k=Math.min(nx/asp,ny); x.drawImage(src,(nx-k*asp)/2,(ny-k)/2,k*asp,k);
  const d=x.getImageData(0,0,nx,ny).data, L=new Float32Array(nx*ny), A=new Float32Array(nx*ny);
  for(let i=0;i<nx*ny;i++){ A[i]=d[i*4+3]/255; L[i]=A[i]?(.299*d[i*4]+.587*d[i*4+1]+.114*d[i*4+2])/255:0; } return {L,A}; }
const hexA=(h,a)=>{ const n=parseInt(h.slice(1),16); return `rgba(${n>>16},${n>>8&255},${n&255},${a})`; };
function lerpHex(a,b,t){ const p=parseInt(a.slice(1),16), q=parseInt(b.slice(1),16), m=(s)=>Math.round(((p>>s)&255)*(1-t)+((q>>s)&255)*t); return `rgb(${m(16)},${m(8)},${m(0)})`; }
/** Draw the picture through a style's effect onto a canvas w by h (CSS px), scale k for small pictures. */
function drawArt(cv,look,src,w,h,k=1){
  const [paper,ink,acc]=LOOK_COL[look]||LOOK_COL.ascii, dark=DARK_LOOKS.has(look), x=cv.getContext("2d"); x.clearRect(0,0,w,h);
  const val=(L,A,i)=>dark||look==="ascii"?A[i]*L[i]:A[i]*(1-L[i]*.82); // how much ink a cell gets
  const r=rnd(4242);
  if(look==="ascii"||look==="cutout"){ const cw=Math.max(4,7*k), ch=Math.max(6,12*k), nx=Math.floor(w/cw), ny=Math.floor(h/ch), {L,A}=artGrid(src,nx,ny,ch/cw), ramp=" .:-=+*#%@", txt="pip.txt radar ok scanning jobs ";
    x.font=`${Math.round(ch*.92)}px ui-monospace,Consolas,monospace`; x.textBaseline="top"; let t=0;
    for(let j=0;j<ny;j++) for(let i=0;i<nx;i++){ const n=j*nx+i, v=val(L,A,n); if(v<.06) continue;
      if(look==="ascii"){ x.fillStyle=lerpHex(acc,ink,Math.min(.85,j/ny*.95)); x.fillText(ramp[Math.min(9,Math.round(v*9))],i*cw,j*ch); }
      else { if(A[n]<.35||L[n]<.66) continue; x.fillStyle=hexA(acc,.85); x.fillRect(i*cw,j*ch,cw,ch); x.fillStyle=hexA(ink,.35+.65*L[n]); x.fillText(txt[t++%txt.length],i*cw+.5,j*ch); } }
    return; }
  if(look==="bit1"||look==="duo"||look==="grey"){ const px=look==="grey"?2:3, nx=Math.ceil(w/px), ny=Math.ceil(h/px), {L,A}=artGrid(src,nx,ny);
    for(let j=0;j<ny;j++) for(let i=0;i<nx;i++){ const v=val(L,A,j*nx+i), t=BAYER[j&7][i&7];
      if(look==="grey"){ const l=v*3, q=Math.floor(l)+(l%1>t?1:0); if(q){ x.fillStyle=hexA(ink,q/3); x.fillRect(i*px,j*px,px,px); } }
      else if(v>t){ x.fillStyle=ink; x.fillRect(i*px,j*px,px,px); } }
    return; }
  if(look==="dots"||look==="led"){ const g=(look==="led"?7:9)*k, nx=Math.floor(w/g), ny=Math.floor(h/g), {L,A}=artGrid(src,nx,ny);
    for(let j=0;j<ny;j++) for(let i=0;i<nx;i++){ const v=val(L,A,j*nx+i), cx=i*g+g/2, cy=j*g+g/2;
      if(look==="dots"){ x.fillStyle=hexA(ink,.08); x.beginPath(); x.arc(cx,cy,g*.14,0,7); x.fill(); if(v>.05){ x.fillStyle=ink; x.beginPath(); x.arc(cx,cy,g*.47*Math.sqrt(v),0,7); x.fill(); } }
      else { const q=Math.round(v*5)/5; x.fillStyle=q>0?hexA(q>.7?acc:ink,.18+.82*q):hexA(ink,.08); if(q>.6){ x.shadowColor=hexA(ink,.9); x.shadowBlur=6*k; } else x.shadowBlur=0; x.beginPath(); x.arc(cx,cy,g*.38,0,7); x.fill(); } }
    x.shadowBlur=0; return; }
  // stipple looks: glow, sand, stars
  const nx=Math.ceil(w/2), ny=Math.ceil(h/2), {L,A}=artGrid(src,nx,ny), n=Math.round(w*h/(look==="sand"?1.6:look==="glow"?5:2.6));
  if(look==="stars") for(let i=0;i<w*h/700;i++){ x.fillStyle=hexA(ink,.2+r()*.6); const s=r()<.9?1:1.6; x.fillRect(r()*w,r()*h,s,s); }
  if(look==="glow"){ x.globalCompositeOperation="lighter"; x.shadowBlur=5*k; }
  for(let i=0;i<n;i++){ const px=r()*w, py=r()*h, v=val(L,A,Math.min(ny-1,py/2|0)*nx+Math.min(nx-1,px/2|0)); if(r()>v*(look==="stars"?1.1:1)) continue;
    if(look==="glow"){ const c=lerpHex(ink,acc,py/h); x.fillStyle=c; x.shadowColor=c; const s=r()<.85?1:1.8; x.fillRect(px,py,s,s); }
    else { x.fillStyle=hexA(look==="sand"&&r()<.25?acc:ink,.55+r()*.45); x.fillRect(px,py,look==="stars"&&r()<.04?1.8:1,look==="stars"&&r()<.04?1.8:1); } }
  x.globalCompositeOperation="source-over"; x.shadowBlur=0;
}
/* in Claude's panel */
const art={cv:null,key:"",
  async refresh(){ const P=$("#chatpanel"), look=document.documentElement.dataset.look; if(!P) return;
    const on=!!LOOK_COL[look]&&document.documentElement.dataset.mascot!=="off"; P.classList.toggle("has-art",on);
    if(!on){ if(this.cv) this.cv.hidden=true; this.key=""; return; }
    const m=$("#ch-msgs"), sg=$("#ch-sugg"), pr=P.getBoundingClientRect(), z=pr.width/(P.offsetWidth||1)||1, mr=m.getBoundingClientRect(), sr=sg?.getBoundingClientRect(), top=(mr.top-pr.top)/z, low=((sr&&sr.height>12?sr.top:mr.bottom)-pr.top)/z, bottom=P.offsetHeight-low, w=P.offsetWidth, h=Math.max(60,low-top), key=[look,w,h].join("|");
    if(!this.cv){ this.cv=h_("canvas",{class:"m-art","aria-hidden":"true"}); P.prepend(this.cv); }
    this.cv.hidden=false; this.cv.style.top=top+"px"; this.cv.style.bottom=bottom+"px"; this.cv.style.height=h+"px"; this.cv.style.width=w+"px";
    if(key===this.key) return; this.key=key; const src=await artSource(); this.cv.width=w; this.cv.height=h; drawArt(this.cv,look,src,w,h); },
  empty(){ const P=$("#chatpanel"); if(P) P.classList.toggle("art-full",!(typeof chat!=="undefined"&&chat.turns.length)); },
};
const h_=(...a)=>h(...a);
/** A small picture of a style for the drawer. */
function lookThumb(look){ if(!LOOK_COL[look]) return h("span",{class:"lk-sw2"+(look==="glass"?" glass":"")});
  const c=h("canvas",{"aria-hidden":"true"}); c.width=118; c.height=72; c.style.background=LOOK_COL[look][0]; artSource().then(src=>drawArt(c,look,src,118,72,.6)); return c; }
(()=>{ let t=0; const later=()=>{ clearTimeout(t); t=setTimeout(()=>{ art.refresh(); art.empty(); },150); };
  new MutationObserver(later).observe(document.documentElement,{attributes:true,attributeFilter:["data-look","data-mascot"]});
  const P=$("#chatpanel"); if(P) new ResizeObserver(later).observe(P);
  const m=$("#ch-msgs"); if(m) new MutationObserver(()=>art.empty()).observe(m,{childList:true});
  later(); })();
