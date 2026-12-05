
import data from "../data/project-first.json";
/** @typedef {{id:string,title:string,sub:string,icon:string,cap:string,status:string,cr:string,desc:string,net:string,link:string,optional:boolean}} Node */
/** @typedef {{id:string,title:string,desc:string,icon:string,built:string[],future:string[],status:string}} Capability */
/** @type {{nodes:Record<string,Node>,caps:Record<string,Capability>,icons:Record<string,string>,cases:typeof data.cases,featuredCaseIds:string[],road:typeof data.road,asOf:string,groups: Array<[string,string,string[]]>,presets:typeof data.presets,edges:string[][]}} */
const D = /** @type {any} */ (data);
export {D};
export const escapeHtml=s=>String(s??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]));
const e=escapeHtml;
export const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">'+(D.icons[k]||D.icons.network)+'</svg>';
export const statusLabel=s=>s==="built"?"Implemented":s==="active"?"In progress":"Planned";
export const badge=(s,label)=>'<span class="badge '+e(s)+'"><span class="dot '+(s==="active"?"amber":s==="planned"?"grey":"")+'"></span>'+e(label||statusLabel(s))+'</span>';
export const nodeHref=(base,n)=>base+"capabilities/"+n.cap+"/#"+n.id;
export function nodeHtml(id,base){
 const n=D.nodes[id]; if(!n)return "";
 const label=statusLabel(n.status)+(n.optional?" · optional":"");
 return '<a class="node '+e(n.status)+'" data-node="'+e(n.id)+'" href="'+e(nodeHref(base,n))+'" aria-label="'+e(n.title+", "+label+". Open capability details")+'"><span class="status">'+e(label)+'</span><span class="icon">'+icon(n.icon)+'</span><span class="text"><span class="label">'+e(n.title)+'</span><span class="sub">'+e(n.sub)+'</span>'+(n.net?'<span class="net">'+e(n.net)+'</span>':'')+'</span></a>';
}
export function listHtml(base){return D.groups.map(([t,d,ns])=>'<div class="listgroup"><h3>'+e(t)+'</h3><p>'+e(d)+'</p><div class="node-list">'+ns.map(id=>nodeHtml(id,base)).join("")+'</div></div>').join("");}
export const caseHref=(base,c)=>base+(c.link||"case-studies/"+c.id+"/");
export function caseHtml(base){return D.featuredCaseIds.map(id=>D.cases.find(c=>c.id===id)).filter(Boolean).map(c=>'<article class="case"><div class="case-head"><span class="category">'+e(c.category)+'</span><span class="case-type">'+e(c.kind)+'</span></div><h3>'+e(c.title)+'</h3><p><b>Problem.</b> '+e(c.problem)+'</p><p><b>Investigation.</b> '+e(c.investigation)+'</p><div class="result"><b>Result.</b> '+e(c.result)+'</div><div class="tags">'+c.tags.map(t=>'<span class="tag">'+e(t)+'</span>').join("")+'</div><div class="case-foot"><span class="mono">'+e(c.cr)+'</span><a href="'+e(caseHref(base,c))+'">Explore investigation →</a></div></article>').join("");}
export function capHtml(base){return Object.values(D.caps).map(c=>'<a class="cap-card '+e(c.status)+'" href="'+e(base+"capabilities/"+c.id+"/")+'"><div class="cap-head"><span class="cap-icon">'+icon(c.icon)+'</span>'+badge(c.status,c.status==="built"?(c.future.length?"Built · expanding":"Built"):"Planned")+'</div><h3>'+e(c.title)+'</h3><p>'+e(c.desc)+'</p><div class="tags">'+c.built.map(t=>'<span class="tag">'+e(t)+'</span>').join("")+c.future.map(t=>'<span class="tag '+(t.includes("(in progress)")?"active":"planned")+'">'+e(t.replace(" (in progress)","").replace(" (planned)",""))+(t.includes("(in progress)")?" · In progress":" · Planned")+'</span>').join("")+'</div><div class="cap-foot"><span>'+(c.status==="planned"?"Explore planned capability":"Explore capability")+'</span><span>→</span></div></a>').join("");}
export function focusHtml(ids,base){const connections=D.edges.filter(([a,b])=>ids.includes(a)&&ids.includes(b));return '<div class="focus-map"><div class="group-title">Architecture context <a href="'+e(base+"infrastructure/")+'">Full map →</a></div><div class="node-list">'+[...new Set(ids)].map(id=>nodeHtml(id,base)).join("")+'</div><p>Selected relationships</p><ul class="focus-relationships">'+connections.map(([a,b,kind,label])=>'<li>'+e(D.nodes[a].title)+' '+(kind==="dependency"?"→":"—")+' '+e(D.nodes[b].title)+' <small>· '+e(label)+(kind==="planned"?" · Planned":"")+'</small></li>').join("")+'</ul><p>Logical context, not live traffic. The full map shows network placement.</p></div>';}
