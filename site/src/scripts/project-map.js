// Shared map behavior. Markup and navigation are server-rendered; this enhances it.
import D from "../data/project-first.json";
const presets=D.presets;
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
if($('#map-panel')){
let mode=new URLSearchParams(location.search).get('view')==='dependencies'?'dependencies':new URLSearchParams(location.search).get('view')==='network'?'network':'overview',isList=window.innerWidth<650,zoom=1,expanded=false;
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
 const rec=rect($('#recovery-group'));const service=rect($('.related-grid'));path(`M${rec.x} ${service.b} V${rec.t-3}`,'wire backup');
 // In dependency mode show only selected service relationships using distinct directional curves.
 if(mode==='dependencies'){
 const p=presets[$('#dependency').value];for(const [a,b] of p.edges){let x=rect(nEl(a)),z=rect(nEl(b));const horizontal=Math.abs(x.x-z.x)>Math.abs(x.y-z.y)*.65;let sx,sy,ex,ey,d;
 if(horizontal){let s=z.x>=x.x?1:-1;sx=s>0?x.r:x.l;sy=x.y;ex=s>0?z.l:z.r;ey=z.y;const mx=(sx+ex)/2;d=`M${sx} ${sy} C${mx} ${sy} ${mx} ${ey} ${ex} ${ey}`;}else{let s=z.y>=x.y?1:-1;sx=x.x;sy=s>0?x.b:x.t;ex=z.x;ey=s>0?z.t:z.b;const my=(sy+ey)/2;d=`M${sx} ${sy} C${sx} ${my} ${ex} ${my} ${ex} ${ey}`;}
 path(d,`wire dep${p.planned?' planned':''}`,true);
 }}
}
function update(){map.classList.toggle('network-view',mode==='network');map.classList.toggle('list-mode',isList);$$('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));$('#list-toggle').setAttribute('aria-pressed',String(isList));$('#list-toggle').textContent=isList?'Map view':'List view';$('#dep-bar').hidden=mode!=='dependencies';$('#map-hint').textContent=mode==='network'?'Network addressing and VLAN boundaries. Private lab addresses; no public endpoint shown.':mode==='dependencies'?'Choose a scenario to highlight the relevant components and service paths.':'Select any component to explore its purpose and implementation.';const p=presets[$('#dependency').value];$('#dep-text').textContent=p.text;$$('#map-panel [data-node]').forEach(el=>{const sel=mode==='dependencies';el.classList.toggle('dimmed',sel&&!p.ids.includes(el.dataset.node));el.classList.toggle('emphasized',sel&&p.ids.includes(el.dataset.node))});$$('.zoom').forEach(el=>el.disabled=isList);requestAnimationFrame(draw);}
$$('[data-mode]').forEach(b=>b.addEventListener('click',()=>{mode=b.dataset.mode;update()}));$('#dependency').addEventListener('change',update);$('#list-toggle').addEventListener('click',()=>{isList=!isList;update()});
function setZoom(z){zoom=Math.max(1,Math.min(1.6,z));diagram.style.zoom=zoom;/* CSS zoom changes rects; draw coordinates use normalized positions */requestAnimationFrame(draw)}
$('#zoom-in').onclick=()=>setZoom(zoom+.15);$('#zoom-out').onclick=()=>setZoom(zoom-.15);$('#reset-map').onclick=()=>{setZoom(1);scroll.scrollLeft=0;};$('#expand-map').onclick=()=>{expanded=!expanded;if(expanded){map.style.cssText='position:fixed;inset:12px;z-index:50;overflow:auto;';$('#expand-map').textContent='Close ✕';document.body.style.overflow='hidden';}else{map.style.cssText='';$('#expand-map').textContent='Expand ⤢';document.body.style.overflow='';}setZoom(1);requestAnimationFrame(draw)};
function closeMap(){if(expanded)$('#expand-map').click()};document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMap()});
const ro=new ResizeObserver(()=>requestAnimationFrame(draw));ro.observe(diagram);window.addEventListener('resize',()=>requestAnimationFrame(draw));

const query=new URLSearchParams(location.search);
const legacy={identity:"identity",recovery:"recovery",files:"employee"};
const requested=query.get("scenario")||legacy[query.get("line")];
if(!query.has("view")&&!requested&&query.get("line")==="network")mode="network";
if(requested&&presets[requested]){$("#dependency").value=requested;mode="dependencies";}
update();
const focus=query.get("focus");
if(focus){const node=Object.values(D.nodes).find(n=>n.id===focus||n.link==="systems/"+focus+"/");if(node){const target=map.querySelector((isList?"#mobile-list ":"#diagram ")+'[data-node="'+node.id+'"]');if(target){target.classList.add("emphasized");target.setAttribute("aria-current","location");$("#map-hint").textContent="Selected component: "+node.title+". Select it to open the capability.";requestAnimationFrame(()=>target.scrollIntoView({block:"nearest",inline:"center"}));}}}
}
