
import data from "../data/project-first.json";
import {nodeTargets} from "../data/canonical-registry.mjs";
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
/** Canonical destination of a map node (canonical-registry.mjs), or null when it is not built and must not navigate. */
export const nodeHref=(base,n)=>{const t=nodeTargets[n.id]?.now;return t==null?null:base+t;};
/** Inventory/record link: the canonical page, or the topic page's planned preview for unbuilt components. */
export const nodeRecordHref=(base,n)=>nodeHref(base,n)??base+"capabilities/"+n.cap+"/#"+n.id;
let plannedNoteSeq=0;
export function nodeHtml(id,base){
 const n=D.nodes[id]; if(!n)return "";
 const label=statusLabel(n.status)+(n.optional?" · optional":"");
 const inner='<span class="status">'+e(label)+'</span><span class="icon">'+icon(n.icon)+'</span><span class="text"><span class="label">'+e(n.title)+'</span><span class="sub">'+e(n.sub)+'</span>'+(n.net?'<span class="net">'+e(n.net)+'</span>':'')+'</span>';
 const href=nodeHref(base,n);
 if(href)return '<a class="node '+e(n.status)+'" data-node="'+e(n.id)+'" href="'+e(href)+'" aria-label="'+e(n.title+", "+label+". Open "+(nodeTargets[n.id].label||n.sub||n.title))+'">'+inner+'</a>';
 // Not built: a semantic, focusable non-link. Hover, keyboard focus or tap shows the note; nothing navigates.
 const note=n.status==="active"?"This work is in progress and is not yet built.":"This infrastructure has not yet been built.";
 const nid="planned-note-"+e(n.id)+"-"+(++plannedNoteSeq);
 return '<button type="button" class="node '+e(n.status)+' unbuilt" data-node="'+e(n.id)+'" aria-expanded="false" aria-describedby="'+nid+'" aria-label="'+e(n.title+", "+label+".")+'">'+inner+'<span class="planned-note" id="'+nid+'" role="tooltip">'+e(note)+'</span></button>';
}
/** Readable text equivalent of the master map. Lists only the components drawn on the map (onMap), in the same groups. */
const listGroupTitle={Recovery:["Off-host recovery","Independent copy kept outside the physical host."]};
export function listHtml(base,onMap){return D.groups.map(([t,d,ns])=>{const ids=onMap?ns.filter(id=>onMap.includes(id)):ns;if(!ids.length)return "";const [title,desc]=listGroupTitle[t]&&onMap?listGroupTitle[t]:[t,d];return '<div class="listgroup"><h3>'+e(title)+'</h3><p>'+e(desc)+'</p><div class="node-list">'+ids.map(id=>nodeHtml(id,base)).join("")+'</div></div>';}).join("");}
export const caseHref=(base,c)=>base+(c.link||"case-studies/"+c.id+"/");
/** Homepage Home Lab Incidents: a compact expandable list of the six featured investigations. No CR IDs in the rows. */
export function caseHtml(base){return D.featuredCaseIds.map(id=>D.cases.find(c=>c.id===id)).filter(Boolean).map(c=>'<details class="case-row" id="case-'+e(c.id)+'" data-case="'+e(c.id)+'"><summary><span class="case-title">'+e(c.title)+'</span><span class="case-type">'+e(c.kind)+'</span></summary><div class="case-body"><p><b>Problem.</b> '+e(c.problem)+'</p><p><b>How I found it.</b> '+e(c.investigation)+'</p><p><b>Result.</b> '+e(c.result)+'</p><a class="case-link" href="'+e(caseHref(base,c))+'">Explore This Incident →</a></div></details>').join("");}
export function capHtml(base){return Object.values(D.caps).map(c=>'<a class="cap-card '+e(c.status)+'" href="'+e(base+"capabilities/"+c.id+"/")+'"><div class="cap-head"><span class="cap-icon">'+icon(c.icon)+'</span>'+badge(c.status,c.status==="built"?(c.future.length?"Built · expanding":"Built"):"Planned")+'</div><h3>'+e(c.title)+'</h3><p>'+e(c.desc)+'</p><div class="tags">'+c.built.map(t=>'<span class="tag">'+e(t)+'</span>').join("")+c.future.map(t=>'<span class="tag '+(t.includes("(in progress)")?"active":"planned")+'">'+e(t.replace(" (in progress)","").replace(" (planned)",""))+(t.includes("(in progress)")?" · In progress":" · Planned")+'</span>').join("")+'</div><div class="cap-foot"><span>'+(c.status==="planned"?"Explore planned topic":"Explore this topic")+'</span><span>→</span></div></a>').join("");}
export function focusHtml(ids,base){const connections=D.edges.filter(([a,b])=>ids.includes(a)&&ids.includes(b));return '<div class="focus-map"><div class="group-title">Architecture context <a href="'+e(base+"infrastructure/")+'">Full map →</a></div><div class="node-list">'+[...new Set(ids)].map(id=>nodeHtml(id,base)).join("")+'</div><p>Selected relationships</p><ul class="focus-relationships">'+connections.map(([a,b,kind,label])=>'<li>'+e(D.nodes[a].title)+' '+(kind==="dependency"?"→":"—")+' '+e(D.nodes[b].title)+' <small>· '+e(label)+(kind==="planned"?" · Planned":"")+'</small></li>').join("")+'</ul><p>Logical context, not live traffic. The full map shows network placement.</p></div>';}
