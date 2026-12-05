import {identities} from "./directory";
import {accessGroups} from "./groups";
import {shares} from "./fileCentre";
import {D} from "../lib/project-first.mjs";
import facts from "../content/nova/facts.json";

// Compose reviewed source data at build time rather than maintaining a second employee/ACL inventory.
export const simulatorModel={
 people:identities.filter(p=>p.enabled&&(p.category==="lab-person"||p.category==="test"&&!!p.ou)).map(p=>({slug:p.slug,name:p.name,logon:p.logon,enabled:p.enabled,location:p.location,directGroups:p.directGroups})),
 groups:accessGroups.map(g=>({name:g.name,slug:g.slug,directMemberGroups:g.directMemberGroups,folder:g.folder,shareRight:g.shareRight,ntfsRight:g.ntfsRight})),
 shares:shares.map(s=>({id:s.id,name:s.name,dfs:s.dfs})),
 snapshot:"22 November 2026",
 networkEvidence:"3–4 December 2026",
 vlans:facts.vlans,
 nodes:D.nodes
};
