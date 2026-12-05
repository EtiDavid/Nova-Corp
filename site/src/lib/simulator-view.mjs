import {D,icon,escapeHtml as e} from "./project-first.mjs";
import {sources,services,targets,labels} from "./access-simulator.mjs";
const extra={
 vpnStaff:{title:"Employee VPN",sub:"WireGuard · tun_wg0",net:"10.10.60.0/24 · .1 gateway · UDP 51820",icon:"wireguard",href:"reference/explore/services/WIREGUARD/"},
 vpnAdmin:{title:"Administrator VPN",sub:"WireGuard · tun_wg1",net:"10.10.70.0/24 · .1 gateway · UDP 51821",icon:"wireguard",href:"case-studies/secure-remote-access/"},
 wan:{title:"WAN bridge",sub:"Proxmox · vmbr0",net:"Private pfSense WAN · address withheld",icon:"network",href:"systems/nova-prox01/"},
 trunk:{title:"VLAN-aware bridge",sub:"Proxmox · vmbr1",net:"802.1Q trunk to pfSense",icon:"network",href:"services/vlan-segmentation/"},
 mgmt:{title:"MGMT · VLAN 10",sub:"Management network",net:"10.10.10.0/24 · GW 10.10.10.1",icon:"network",href:"case-studies/secure-remote-access/"},
 infra:{title:"INFRA · VLAN 20",sub:"Identity and file services",net:"10.10.20.0/24 · GW 10.10.20.1",icon:"network",href:"network/zones/infra/"},
 app:{title:"APP · VLAN 30",sub:"Reserved application network",net:"10.10.30.0/24 · GW 10.10.30.1",icon:"network",href:"network/zones/app/"},
 clientVlan:{title:"CLIENT · VLAN 40",sub:"Office employee network",net:"10.10.40.0/24 · GW 10.10.40.1",icon:"network",href:"network/zones/client/"},
 dmz:{title:"DMZ · VLAN 50",sub:"Reserved perimeter network",net:"10.10.50.0/24 · GW 10.10.50.1",icon:"network",href:"network/zones/dmz/"}
};
const overrides={
 staff:{title:"Employee laptop",sub:"NOVA-LAP01 · Windows 11 Pro",net:"Tunnel IP: 10.10.60.11",icon:"windows",href:"systems/nova-lap01/"},
 admin:{title:"Administrator laptop",sub:"Approved administrator peer",net:"Tunnel IP: 10.10.70.11",icon:"windows",href:"case-studies/secure-remote-access/"},
 client:{title:"Office workstation",sub:"NOVA-CLIENT · Windows 11",net:"10.10.40.100 · VLAN 40",href:"systems/nova-client/"},
 ddns:{title:"Cloudflare DNS",sub:"DNS-only A record · not VPN transport",net:"vpn.nova.example (illustrative)",href:"capabilities/network/#ddns"},
 router:{title:"Upstream internet router",sub:"NAT / UDP port forwarding",net:"Public address withheld · UDP 51820 / 51821",href:"case-studies/secure-remote-access/"},
 fw:{title:"pfSense firewall",sub:"NOVA-FW01 · routing / firewall policy",net:"10.10.10.1 · management HTTPS 443",href:"systems/nova-fw01/"},
 prox:{title:"Proxmox management",sub:"NOVA-PROX01 · vmbr1.10",net:"10.10.10.2 · TCP 8006 / 22",href:"systems/nova-prox01/"},
 dc1:{title:"Domain controller 01",sub:"NOVA-DC01 · AD / DNS / Kerberos",net:"10.10.20.10 · 53 / 88 / 389",href:"systems/nova-dc01/"},
 dc2:{title:"Domain controller 02",sub:"NOVA-DC02 · AD / DNS / Kerberos",net:"10.10.20.11 · 53 / 88 / 389",href:"systems/nova-dc02/"},
 files:{title:"Company file server",sub:"NOVA-FILES01 · SMB / NTFS / DFS",net:"10.10.20.20 · TCP 445",href:"systems/nova-files01/"}
};
export const topology=[
 ["staff","vpnStaff","transport"],["admin","vpnAdmin","transport"],
 ["vpnStaff","router","transport"],["vpnAdmin","router","transport"],
 ["router","wan","transport"],["wan","fw","network"],
 ["fw","trunk","network"],["trunk","mgmt","network"],["trunk","infra","network"],["trunk","clientVlan","network"],["trunk","app","network"],["trunk","dmz","network"],
 ["mgmt","prox","network"],["infra","dc1","network"],["infra","dc2","network"],["infra","files","network"],["clientVlan","client","network"],
 ["fw","ddns","dns"],["vpnStaff","ddns","dns"],["vpnAdmin","ddns","dns"]
];
const rowsNetwork=[["staff","admin","ddns"],["vpnStaff","vpnAdmin"],["router","wan","fw"],["trunk"],["mgmt","infra","clientVlan","app","dmz"],["prox","dc1","dc2","files","client"]];
const rowsIdentity=[["staff","client"],["vpnStaff","clientVlan"],["router","wan","fw"],["trunk"],["mgmt","infra"],["prox","dc1","dc2","files"]];
const nodeData=id=>({...D.nodes[id],...extra[id],...overrides[id]});
const name=id=>nodeData(id).title||id;
const statusText={allowed:"Permitted",blocked:"Denied",unreachable:"Unavailable",unknown:"Not established",nogrant:"No recorded grant"};
function tile(id,state,outcome,base){
 const n=nodeData(id);const active=outcome.path.includes(id);
 const unavailable=(id==="dc1"&&!state.dc1)||(id==="vpnStaff"&&state.source==="staff"&&!state.vpn)||(id==="vpnAdmin"&&state.source==="admin"&&!state.vpn);
 const selected=outcome.target===id;
 const folderDenial=selected&&id==="files"&&outcome.status==="nogrant";
 const decisionPoint=outcome.status==="blocked"&&id===(state.target==="public"?"router":"fw");
 const current=unavailable?"unreachable":decisionPoint?"blocked":folderDenial?"active":selected?outcome.status:active?"active":"idle";
 let detail=n.net;
 if(id==="staff"&&state.source==="staff"&&!state.vpn)detail="External network · tunnel IP unavailable";
 if(id==="admin"&&state.source==="admin"&&!state.vpn)detail="External network · tunnel IP unavailable";
 const label=unavailable?"Offline in scenario":decisionPoint?"Selected request denied here":folderDenial?"SMB reachable · folder grant missing":selected?(statusText[outcome.status]||"Selected"):active?"Selected route":"Other documented component";
 return '<a class="node sim-node" data-sim-node="'+e(id)+'" data-sim-state="'+e(current)+'" href="'+e(base+n.href)+'"><span class="icon">'+icon(n.icon)+'</span><span class="text"><span class="label">'+e(n.title)+'</span><span class="sub">'+e(n.sub)+'</span><span class="net">'+e(detail)+'</span><span class="sim-node-state">'+e(label)+'</span></span></a>';
}
function renderTopology(mode,state,outcome,base){
 const rows=mode==="network"?rowsNetwork:rowsIdentity;
 const ids=rows.flat(),edges=topology.filter(([a,b])=>ids.includes(a)&&ids.includes(b));
 if(state.target==="public"&&mode==="network")edges.push([sources[state.source].node,"router","direct"]);
 const pathEdges=new Set((outcome.paths??[outcome.path]).flatMap(path=>path.slice(1).map((b,i)=>[path[i],b].sort().join(":"))));
 // A denied endpoint is not traversed. Highlight the ingress decision, not a fictional downstream packet.
 const rendered=edges.map(([a,b,k])=>({a,b,k,active:pathEdges.has([a,b].sort().join(":")),status:k==="direct"&&outcome.status==="blocked"?"blocked":"route"}));
 const physical=mode==="network"?"Single Windows host → VMware Workstation → Proxmox · vmbr0 / vmbr1 and virtual guests share this failure domain.":"Office workstation, firewall, controllers and file server are virtual guests on one physical host. The remote laptop is separate.";
 return '<figure class="sim-map cap-focus-map" aria-label="Interactive '+e(mode)+' topology"><figcaption><h3>'+ (mode==="network"?"Network paths and trust boundaries":"Company systems and identity access")+'</h3><p>'+e(physical)+'</p></figcaption><div class="sim-map-canvas" data-sim-canvas><svg data-sim-lines aria-hidden="true"></svg>'+rows.map((r,i)=>'<div class="sim-map-row" style="--columns:'+r.length+'">'+r.map(id=>tile(id,state,outcome,base)).join("")+'</div>').join("")+'</div><script type="application/json" data-sim-edges>'+JSON.stringify(rendered)+'</script><div class="sim-legend"><span><i class="sim-line route"></i> Selected route</span><span><i class="sim-line idle"></i> Other connection</span><span><i class="sim-line dns"></i> DNS control path</span><span><i class="sim-line blocked"></i> Denied direct probe</span><a href="'+e(base+'infrastructure/?view=network')+'">Full architecture →</a></div><div class="sim-mobile-path"><b>Selected path'+(outcome.paths?.length>1?"s":"")+'</b>'+ (outcome.paths??[outcome.path]).map((path,i)=>'<div>'+((outcome.paths?.length??0)>1?'<span class="sim-mobile-route-label">'+(i===0?"Directory request":"File-service request")+'</span>':"")+'<ol>'+path.map(id=>'<li>'+e(name(id))+'</li>').join("")+'</ol></div>').join("")+'<details><summary>All relevant systems and networks</summary><div class="sim-mobile-nodes">'+rows.flat().map(id=>tile(id,state,outcome,base)).join("")+'</div></details></div><p class="sim-map-note">Highlighted connections are an educational path, not live packets. Encrypted outer transport and the inner service request are different layers.</p></figure>';
}
function renderPerson(model,state,outcome,base){
 const p=outcome.person;
 if(!p)return "";
 return '<div class="sim-person"><div><span class="sim-kicker">Selected directory identity</span><h3>'+e(p.name)+'</h3><p><code>'+e(p.logon)+'</code> · '+e(p.location)+'</p><a href="'+e(base+"people/"+p.slug+"/")+'">Directory record →</a></div><div><span class="sim-kicker">Account → global group → resource group</span><p>'+e(p.directGroups.join(", ")||"No departmental group recorded")+'</p><p>'+e(outcome.grants.filter(g=>g.granted).map(g=>g.group).join(", ")||"No matching resource group")+'</p></div></div>';
}
function renderFolders(outcome,state,base){
 if(!outcome.grants.length)return "";
 return '<section class="sim-folders" aria-label="Departmental folder access"><div class="sim-file-origin"><span>FILES01 · 10.10.20.20 · SMB TCP 445</span><span aria-hidden="true">↓</span></div><h3>Which folders can this employee open?</h3><p>Folder rights come from recorded department groups and share/NTFS grants. Select a folder to inspect its access path.</p><div class="sim-folder-grid">'+outcome.grants.map(g=>'<div class="sim-folder-card" data-folder-card="'+e(g.id)+'" data-folder-state="'+e(g.status)+'"><button type="button" class="sim-folder-choice" data-sim-folder="'+e(g.id)+'" aria-pressed="'+(state.action==="folder"&&state.folder===g.id)+'"><span class="sim-folder-icon">'+icon("folder")+'</span><strong>'+e(g.name)+'</strong><span class="sim-folder-status">'+e(g.status==="allowed"?(g.ntfsRight==="FullControl"?"Full Control":"Modify"):statusText[g.status]||"Not established")+'</span></button><span class="sim-folder-path">'+e(g.dfs)+'</span><span class="sim-folder-grant">'+e(g.granted?"Share: "+g.shareRight+" · NTFS: "+g.ntfsRight:"No matching departmental group")+'</span><a href="'+e(base+"files/shares/"+g.id+"/")+'">Folder record →</a></div>').join("")+'</div></section>';
}
export function renderResult(mode,model,state,outcome,base){
 const src=sources[state.source];const endpoint=src.remote&&!state.vpn?"External network · VPN off":src.address+(src.remote?" · tunnel address":" · VLAN 40");
 const requested=mode==="network"?targets[state.target].label+" · "+services[state.service].port:state.action==="folder"?"FILES01 · "+(model.shares.find(x=>x.id===state.folder)?.name||state.folder)+" · SMB TCP 445":state.action==="signin"?"Directory discovery / Kerberos":"Proxmox · TCP 8006";
 return '<div class="sim-summary" data-outcome="'+e(outcome.status)+'"><span class="sim-decision">'+e(labels[outcome.status])+'</span><div><h3>'+e(outcome.basis)+'</h3><p>'+e(outcome.reason)+'</p><span class="sim-address">Source: '+e(endpoint)+'</span><br><span class="sim-address">Request: '+e(requested)+'</span> <a href="'+e(base+outcome.record)+'">Engineering record →</a></div></div>'+ (mode==="identity"?renderPerson(model,state,outcome,base):"")+'<section class="sim-explanation" aria-label="Step-by-step explanation"><div class="sim-step-head"><span class="sim-kicker" data-sim-step-count>Step 1 of '+outcome.steps.length+'</span><h3 data-sim-step-title>'+e(outcome.steps[0]?.title||"Select a scenario")+'</h3><p data-sim-step-copy>'+e(outcome.steps[0]?.text||"")+'</p></div><details><summary>Read all steps</summary><ol>'+outcome.steps.map(s=>'<li><b>'+e(s.title)+'</b><p>'+e(s.text)+'</p></li>').join("")+'</ol></details></section>'+renderTopology(mode,state,outcome,base)+(mode==="identity"?renderFolders(outcome,state,base):"");
}
