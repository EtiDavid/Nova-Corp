import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
const read=p=>JSON.parse(readFileSync(new URL("../"+p,import.meta.url),"utf8"));
const D=read("src/data/project-first.json"),facts=read("src/content/nova/facts.json");
const ids=Object.keys(D.nodes), grouped=D.groups.flatMap(g=>g[2]);
assert.deepEqual([...grouped].sort(),[...ids].sort(),"each component belongs to exactly one architecture group");
const has=id=>assert(ids.includes(id),"Unknown component "+id);
for(const [id,n] of Object.entries(D.nodes)){assert.equal(n.id,id);assert(D.caps[n.cap],"Unknown capability "+n.cap);assert(["built","active","planned"].includes(n.status));if(n.link){const slug=n.link.split("/")[1];assert(existsSync(new URL("../src/content/nova/systems/"+slug+".json",import.meta.url)),"Missing system "+slug);}}
for(const [a,b] of D.edges){has(a);has(b);}
for(const p of Object.values(D.presets)){p.ids.forEach(has);for(const [a,b] of p.edges){has(a);has(b);assert(p.ids.includes(a)&&p.ids.includes(b));}}
for(const c of D.cases){c.nodes.forEach(has);}
assert.equal(new Set(D.cases.map(c=>c.id)).size,D.cases.length);
assert.equal(D.featuredCaseIds.length,6);assert.equal(new Set(D.featuredCaseIds).size,6);assert(D.featuredCaseIds.every(id=>D.cases.some(c=>c.id===id)));
assert.deepEqual(D.road.map(r=>r.id).sort(),Array.from({length:37},(_,i)=>"CR-"+String(i+1).padStart(3,"0")));
for(const r of D.road){const legacy=read("src/content/nova/changes/"+r.id+".json");assert.equal(legacy.status,["closed","conditional"].includes(r.status)?"done":r.status==="active"?"next":"planned","Roadmap status drift: "+r.id);}
assert.equal(D.road.find(r=>r.status==="active")?.id,facts.nextChange);
console.log("Project-first content checks passed:",ids.length,"components,",Object.keys(D.caps).length,"capabilities,",D.road.length,"numbered changes.");
