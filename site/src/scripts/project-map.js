// Shared map behavior. Markup and navigation are server-rendered; this enhances it.
import D from "../data/project-first.json";
const presets=D.presets;
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
if($('#map-panel')){
let mode=new URLSearchParams(location.search).get('view')==='dependencies'?'dependencies':new URLSearchParams(location.search).get('view')==='network'?'network':'overview',isList=false,zoom=1,fit=1,userZoomed=false,expanded=false,returnFocus=null;
const map=$('#map-panel'), diagram=$('#diagram'), scroll=$('#map-scroll'), svg=$('#wires');
function nEl(id){return diagram.querySelector(`[data-node="${id}"]`)}
function rect(el){const b=el.getBoundingClientRect(),a=diagram.getBoundingClientRect();return {l:(b.left-a.left)/zoom,r:(b.right-a.left)/zoom,t:(b.top-a.top)/zoom,b:(b.bottom-a.top)/zoom,x:(b.left+b.right-2*a.left)/2/zoom,y:(b.top+b.bottom-2*a.top)/2/zoom}}
const ns='http://www.w3.org/2000/svg';function addSvg(tag,attrs){const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);svg.append(el);return el;}
function path(d,cls='wire',arrow=false){addSvg('path',{d,class:cls,...(arrow?{'marker-end':cls.includes('planned')?'url(#arrow-plan)':cls.includes('dep')?'url(#arrow-dep)':'url(#arrow-net)'}:{})});}
function port(x,y){addSvg('circle',{cx:x,cy:y,r:3.4,class:'port'});}
function draw(){if(isList||!diagram.offsetWidth)return;const w=diagram.offsetWidth,h=diagram.offsetHeight;svg.setAttribute('viewBox',`0 0 ${w} ${h}`);svg.innerHTML='<defs><marker id="arrow-net" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0 0 6 3 0 6z" fill="#a8a8a8"/></marker><marker id="arrow-dep" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0 0 6 3 0 6z" fill="#78a9ff"/></marker><marker id="arrow-plan" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0 0 6 3 0 6z" fill="#f1c21b"/></marker></defs>';
 const R=rect(nEl('router')),F=rect(nEl('fw')),rem=rect($('#remote-group')),cl=rect($('#cloud-group')),H=rect($('#host-boundary')),bus=rect($('#bus')),zs=$$('#zones .zone').map(rect);
 // Top groups use short links; these are internet transport relationships, not direct links to every cloud service.
 path(`M${rem.r} ${R.y} H${R.l-3}`,'wire',true);path(`M${R.r} ${R.y} H${cl.l-3}`,'wire',true);port(rem.r,R.y);port(cl.l,R.y);
 // Router to firewall routed around the host heading, to the firewall card's top edge.
 const mid=(R.b+F.t)/2;path(`M${R.x} ${R.b} V${mid} H${F.x} V${F.t-3}`,'wire',true);
 // Trunk bus and branches. The middle horizontal line lies in its own reserved whitespace row.
 const y=bus.t+13;path(`M${F.x} ${F.b} V${y}`);path(`M${zs[0].x} ${y} H${zs[zs.length-1].x}`);zs.forEach(z=>{path(`M${z.x} ${y} V${z.t-3}`,'wire',true);port(z.x,y)});port(F.x,y);
 // Dashed short line from optional branch card to router shows proposed path only; draw in external group's right gutter.
 const br=rect(nEl('branch'));path(`M${br.r} ${br.y} H${rem.r+12} V${R.y+9} H${R.l-3}`,'wire planned',true);
 // Off-host config copy, outside the host boundary. This is a backup relationship, not a VLAN cable.
 const rec=rect($('#recovery-group'));path(`M${rec.x} ${H.b} V${rec.t-3}`,'wire backup');
 // In dependency mode show only selected service relationships using distinct directional curves.
 if(mode==='dependencies'){
 const p=presets[$('#dependency').value];for(const [a,b] of p.edges){if(!nEl(a)||!nEl(b))continue;let x=rect(nEl(a)),z=rect(nEl(b));const horizontal=Math.abs(x.x-z.x)>Math.abs(x.y-z.y)*.65;let sx,sy,ex,ey,d;
 if(horizontal){let s=z.x>=x.x?1:-1;sx=s>0?x.r:x.l;sy=x.y;ex=s>0?z.l:z.r;ey=z.y;const mx=(sx+ex)/2;d=`M${sx} ${sy} C${mx} ${sy} ${mx} ${ey} ${ex} ${ey}`;}else{let s=z.y>=x.y?1:-1;sx=x.x;sy=s>0?x.b:x.t;ex=z.x;ey=s>0?z.t:z.b;const my=(sy+ey)/2;d=`M${sx} ${sy} C${sx} ${my} ${ex} ${my} ${ex} ${ey}`;}
 path(d,`wire dep${p.planned?' planned':''}`,true);
 }}
}
function update(){map.classList.toggle('network-view',mode==='network');map.classList.toggle('list-mode',isList);$$('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));$('#list-toggle').setAttribute('aria-pressed',String(isList));$('#list-toggle').textContent=isList?'Map view':'List view';$('#dep-bar').hidden=mode!=='dependencies';$('#map-hint').textContent=mode==='network'?'Network addressing and VLAN boundaries. Private lab addresses; no public endpoint shown.':mode==='dependencies'?'Choose a scenario to highlight the relevant components and service paths.':'Select a system to open its page. Drag to move around; use + and − or pinch to zoom.';const p=presets[$('#dependency').value];$('#dep-text').textContent=p.text;$$('#map-panel [data-node]').forEach(el=>{const sel=mode==='dependencies';el.classList.toggle('dimmed',sel&&!p.ids.includes(el.dataset.node));el.classList.toggle('emphasized',sel&&p.ids.includes(el.dataset.node))});$$('.zoom').forEach(el=>el.disabled=isList);if(!isList)requestAnimationFrame(()=>applyFit(false));requestAnimationFrame(draw);}
$$('[data-mode]').forEach(b=>b.addEventListener('click',()=>{mode=b.dataset.mode;update()}));$('#dependency').addEventListener('change',update);$('#list-toggle').addEventListener('click',()=>{isList=!isList;update()});
// ---- Shared map viewer: fit, zoom about a point, drag/touch pan, pinch, ctrl+wheel, keyboard, fullscreen.
const MAX=1.6;
const natural=()=>diagram.offsetWidth; // layout width (CSS zoom does not change offsetWidth)
function fitScale(){const w=scroll.clientWidth;return Math.min(1,w/natural());}
function setZoom(z,anchorX=scroll.clientWidth/2){
 const min=Math.min(fit,1);const next=Math.max(min,Math.min(MAX,z));
 const contentX=(scroll.scrollLeft+anchorX)/zoom;
 zoom=next;diagram.style.zoom=zoom;
 scroll.scrollLeft=contentX*zoom-anchorX;
 $('#zoom-level').textContent=Math.round(zoom*100)+'%';
 $('#zoom-out').disabled=isList||zoom<=min+.001;$('#zoom-in').disabled=isList||zoom>=MAX-.001;
 requestAnimationFrame(draw);
}
function applyFit(force){fit=fitScale();if(force||!userZoomed){userZoomed=false;setZoom(fit);scroll.scrollLeft=0;}else setZoom(zoom);}
$('#zoom-in').onclick=()=>{userZoomed=true;setZoom(zoom*1.25)};
$('#zoom-out').onclick=()=>{userZoomed=true;setZoom(zoom/1.25)};
$('#reset-map').onclick=()=>applyFit(true);
scroll.addEventListener('keydown',e=>{if(e.target!==scroll)return;if(e.key==='+'||e.key==='='){e.preventDefault();$('#zoom-in').click()}else if(e.key==='-'||e.key==='_'){e.preventDefault();$('#zoom-out').click()}else if(e.key==='0'){e.preventDefault();applyFit(true)}});
// Trackpad pinch arrives as ctrl+wheel in Chromium/Firefox; a plain wheel keeps scrolling the page.
scroll.addEventListener('wheel',e=>{if(!e.ctrlKey)return;e.preventDefault();userZoomed=true;const r=scroll.getBoundingClientRect();setZoom(zoom*Math.exp(-e.deltaY/300),e.clientX-r.left)},{passive:false});
// Pointer pan (mouse drag on empty canvas) and two-finger pinch. One-finger touch uses native scrolling, so the page never gets trapped.
const pts=new Map();let drag=null,pinch=null,moved=false;
const isControl=t=>t.closest('a,button,select,input,summary');
scroll.addEventListener('pointerdown',e=>{
 pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(pts.size===2){const [p1,p2]=[...pts.values()];const r=scroll.getBoundingClientRect();pinch={d:Math.hypot(p1.x-p2.x,p1.y-p2.y),z:zoom,mx:(p1.x+p2.x)/2-r.left};drag=null;return;}
 if(e.pointerType==='mouse'&&e.button===0&&!isControl(e.target)){const host=expanded?map:document.scrollingElement;drag={x:e.clientX,y:e.clientY,sl:scroll.scrollLeft,host,st:host.scrollTop};moved=false;scroll.setPointerCapture(e.pointerId);}
});
scroll.addEventListener('pointermove',e=>{
 if(!pts.has(e.pointerId))return;pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(pinch&&pts.size===2){const [p1,p2]=[...pts.values()];const d=Math.hypot(p1.x-p2.x,p1.y-p2.y);userZoomed=true;setZoom(pinch.z*d/pinch.d,pinch.mx);return;}
 if(drag){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>4){moved=true;scroll.classList.add('grabbing');}scroll.scrollLeft=drag.sl-dx;drag.host.scrollTop=drag.st-dy;}
});
const endPointer=e=>{pts.delete(e.pointerId);if(pts.size<2)pinch=null;if(drag){drag=null;scroll.classList.remove('grabbing');}};
scroll.addEventListener('pointerup',endPointer);scroll.addEventListener('pointercancel',endPointer);
// A drag that ends over a link must not navigate; a tap or click still does.
scroll.addEventListener('click',e=>{if(moved){e.preventDefault();e.stopPropagation();moved=false;}},true);
// iOS Safari pinch gestures (no ctrl+wheel there).
let gz=1;scroll.addEventListener('gesturestart',e=>{e.preventDefault();gz=zoom});scroll.addEventListener('gesturechange',e=>{e.preventDefault();userZoomed=true;setZoom(gz*e.scale)});

// Planned nodes: tap or Enter toggles the note; nothing navigates.
map.addEventListener('click',e=>{const b=e.target.closest('button.node.unbuilt');$$('#map-panel button.node.unbuilt[aria-expanded="true"]').forEach(o=>{if(o!==b)o.setAttribute('aria-expanded','false')});if(b)b.setAttribute('aria-expanded',String(b.getAttribute('aria-expanded')!=='true'));});
map.addEventListener('focusout',e=>{const b=e.target.closest?.('button.node.unbuilt');if(b)b.setAttribute('aria-expanded','false')});

// Fullscreen: the same map filling the viewport, a visible exit, Escape closes, focus returns.
function setExpanded(on){
 expanded=on;map.classList.toggle('is-fullscreen',on);document.body.style.overflow=on?'hidden':'';
 const btn=$('#expand-map');btn.textContent=on?'Exit fullscreen ✕':'Fullscreen ⤢';btn.setAttribute('aria-pressed',String(on));
 if(on){returnFocus=document.activeElement;btn.focus();}else if(returnFocus&&returnFocus!==btn){returnFocus.focus?.();}
 requestAnimationFrame(()=>applyFit(true));
}
$('#expand-map').onclick=()=>setExpanded(!expanded);
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if($$('#map-panel button.node.unbuilt[aria-expanded="true"]').length){$$('#map-panel button.node.unbuilt').forEach(o=>o.setAttribute('aria-expanded','false'));return;}if(expanded)setExpanded(false);}});
window.addEventListener('resize',()=>requestAnimationFrame(()=>applyFit(false)));
const ro=new ResizeObserver(()=>requestAnimationFrame(draw));ro.observe(diagram);

const query=new URLSearchParams(location.search);
const legacy={identity:"identity",recovery:"recovery",files:"employee"};
const requested=query.get("scenario")||legacy[query.get("line")];
if(!query.has("view")&&!requested&&query.get("line")==="network")mode="network";
if(requested&&presets[requested]){$("#dependency").value=requested;mode="dependencies";}
update();
const focus=query.get("focus");
if(focus){const node=Object.values(D.nodes).find(n=>n.id===focus||n.link==="systems/"+focus+"/");if(node){const target=map.querySelector((isList?"#mobile-list ":"#diagram ")+'[data-node="'+node.id+'"]');if(target){target.classList.add("emphasized");target.setAttribute("aria-current","location");$("#map-hint").textContent="Selected component: "+node.title+".";requestAnimationFrame(()=>target.scrollIntoView({block:"nearest",inline:"center"}));}}}
}
