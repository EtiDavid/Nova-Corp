// Pure educational decision model. No network calls, credentials, or live telemetry.
export const sources={
 office:{node:"client",label:"Office employee",address:"10.10.40.100",remote:false},
 staff:{node:"staff",label:"Remote employee",address:"10.10.60.11",remote:true,tunnel:"vpnStaff",port:51820},
 admin:{node:"admin",label:"Remote administrator",address:"10.10.70.11",remote:true,tunnel:"vpnAdmin",port:51821}
};
export const services={
 dns:{label:"DNS",port:"UDP 53",purpose:"Resolve names and discover domain controllers"},
 kerberos:{label:"Kerberos",port:"TCP 88",purpose:"Request authentication tickets (TCP example)"},
 ldap:{label:"LDAP",port:"TCP 389",purpose:"Directory queries; not a claim about bind security"},
 smb:{label:"SMB",port:"TCP 445",purpose:"Reach a file service; share and NTFS checks are separate"},
 rdp:{label:"Remote Desktop",port:"TCP 3389",purpose:"Reach the remote desktop listener; sign-in is separate"},
 https:{label:"pfSense HTTPS",port:"TCP 443",purpose:"Reach the firewall administration interface"},
 prox:{label:"Proxmox web/API",port:"TCP 8006",purpose:"Reach the hypervisor management interface"},
 ssh:{label:"SSH",port:"TCP 22",purpose:"Reach the hypervisor shell; account authentication still applies"}
};
export const targets={
 dc1:{label:"DC01 — 10.10.20.10",services:["dns","kerberos","ldap","rdp"]},
 dc2:{label:"DC02 — 10.10.20.11",services:["dns","kerberos","ldap","rdp"]},
 files:{label:"FILES01 — 10.10.20.20",services:["smb","rdp"]},
 fw:{label:"pfSense — 10.10.10.1",services:["https"]},
 prox:{label:"Proxmox — 10.10.10.2",services:["prox","ssh"]},
 public:{label:"Public endpoint (direct, without tunnel)",services:["https","prox","ssh","rdp","smb"]}
};
export const labels={allowed:"Permitted in model",blocked:"Denied in documented scope",unreachable:"Unavailable in scenario",unknown:"Not established",nogrant:"No recorded grant"};
export const defaultState=mode=>({employee:"moyo",source:mode==="identity"?"office":"staff",vpn:true,dc1:true,action:"folder",folder:"it",target:"files",service:"smb"});
const result=(status,basis,reason,record="changes/CR-016/")=>({status,basis,reason,record});
export function departmentGrants(model,employee){
 const person=model.people.find(p=>p.slug===employee);
 const membership=new Set(person?.directGroups??[]);
 // Follow documented group nesting, not OU membership. No arbitrary ACE inheritance assumptions.
 let changed=true;
 while(changed){changed=false;for(const g of model.groups){if(!membership.has(g.name)&&g.directMemberGroups.some(n=>membership.has(n))){membership.add(g.name);changed=true;}}}
 return model.shares.map(share=>{
  const groups=model.groups.filter(g=>g.folder===share.id&&membership.has(g.name));
  const grant=groups.find(g=>g.ntfsRight==="FullControl")||groups.find(g=>g.ntfsRight==="Modify");
  return {id:share.id,name:share.name,dfs:share.dfs,group:grant?.name??"",shareRight:grant?.shareRight??"",ntfsRight:grant?.ntfsRight??"",granted:!!grant&&!!person?.enabled};
 });
}
export function networkDecision(state){
 const source=sources[state.source];const target=state.target,service=state.service;
 if(!source||!targets[target]?.services.includes(service))return result("unknown","No matching case","Choose a supported destination and service.");
 if(target==="public"){
  return source.remote?result("blocked","Recorded public IPv4 probes","The direct public TCP management and file-service probes failed. Only reviewed WireGuard UDP forwarding is intended; this test bypasses the VPN."):
   result("unknown","Untested origin","External direct public probes were recorded, not this office-origin hairpin scenario.");
 }
 if(source.remote&&!state.vpn)return result("unreachable","Illustrative disconnected scenario","The private lab has no approved route from this external endpoint without an established tunnel.");
 if(target==="dc1"&&!state.dc1)return result("unreachable","Controlled outage model","DC01 is unavailable in this scenario. For directory discovery, select DC02 or let the Identity scenario use the alternate controller.","incidents/dc01-outage/");
 if(state.source==="admin"){
  if((target==="fw"&&service==="https")||(target==="prox"&&["prox","ssh"].includes(service))||
     (["dc1","dc2","files"].includes(target)&&service==="rdp"))
   return result("allowed","Recorded CR-016 transport scope","The approved administrator VPN and scoped destination/host rules permit this service. A connection is not proof of account authorization.");
  return result("unknown","Not established for this combination","The documented administrator rule set and tests do not establish this selected application service. Administrator VPN access is not unrestricted.");
 }
 if(service==="rdp"&&["dc1","dc2","files"].includes(target)){
  return state.source==="staff"?result("blocked","Recorded employee RDP denial","Employee VPN TCP 3389 probes failed against all three Windows servers. The Windows inbound rule is scoped to the approved administrator peers."):
   result("unknown","Office RDP not established","The recorded employee RDP matrix used VPN_REMOTE. Do not extrapolate it to every office client rule.");
 }
 if(target==="prox"&&service==="prox")return result("blocked","Recorded employee management denial","The tested employee route to the Proxmox management service was denied. An employee network path does not grant infrastructure administration.");
 if(target==="fw"&&service==="https")return result("blocked","Configured management isolation","The protected firewall GUI policy separates approved management from employee access. This is a policy interpretation, not a new test.");
 if(target==="files"&&service==="smb")return result("allowed","Recorded business-service path","Approved IT file access was verified from the office and staff VPN. This establishes service reachability; the user's actual share and NTFS permission must still be checked.");
 if(["dc1","dc2"].includes(target)&&["dns","kerberos","ldap"].includes(service))
  return result("allowed","Documented directory-service configuration","The employee scenario uses the allowed internal directory services. Individual protocol/host combinations are configuration-derived, not all independently replayed.","services/active-directory/");
 return result("unknown","No supported case","A result is not inferred for a service that is outside the documented test/configuration scope.");
}
const step=(node,title,text)=>({node,title,text});
const zoneFor=target=>target==="prox"?"mgmt":["dc1","dc2","files"].includes(target)?"infra":null;
const unique=a=>[...new Set(a)];
function route(state,decision){
 const s=sources[state.source];if(!s)return [];
 if(state.target==="public")return [s.node,"router"];
 if(s.remote&&!state.vpn)return [s.node];
 let p=s.remote?[s.node,s.tunnel,"router","wan","fw"]:[s.node,"clientVlan","trunk","fw"];
 if(decision.status==="blocked"||decision.status==="unknown"||decision.status==="unreachable")return p;
 const z=zoneFor(state.target);return z?[...p,"trunk",z,state.target]:p;
}
export function evaluateNetwork(state){
 const decision=networkDecision(state),s=sources[state.source],svc=services[state.service],path=route(state,decision);
 if(!s||!svc)return {...decision,path,steps:[],target:state.target,grants:[]};
 const steps=[step(s.node,"Select the source",s.remote?(state.vpn?s.address+" inside the established tunnel. The endpoint also has an external network address, not displayed.":"External network; no active private tunnel."):"NOVA-CLIENT · "+s.address+" on VLAN 40.")];
 if(state.target==="public"){steps.push(step("router","Direct public connection",svc.port+" to the illustrative endpoint without using the encrypted tunnel. "+decision.reason));}
 else if(s.remote&&!state.vpn){steps.push(step(s.node,"No private route",decision.reason));}
 else{
  if(s.remote){steps.push(step(s.tunnel,"Encrypted WireGuard transport","vpn.nova.example:"+s.port+" · outer UDP "+s.port+". The name is illustrative; the real public address is withheld."));steps.push(step("router","Forward the outer UDP packet","The upstream router performs destination NAT toward the private pfSense WAN. The inner "+svc.port+" service request remains encapsulated."));steps.push(step("wan","WAN bridge","vmbr0 connects the upstream network to the pfSense WAN interface."));}
  else steps.push(step("clientVlan","Office network","VLAN 40 uses gateway 10.10.40.1. The VLAN-aware bridge carries the traffic to pfSense."));
  steps.push(step("fw","Apply the relevant policy",svc.port+" · "+decision.basis+". "+decision.reason));
  if(decision.status==="allowed"){
   const z=zoneFor(state.target);if(z)steps.push(step(z,"Route to the private destination","vmbr1 is the VLAN-aware internal bridge; "+(z==="mgmt"?"VLAN 10 uses 10.10.10.1; Proxmox uses vmbr1.10.":"VLAN 20 uses gateway 10.10.20.1.")));
   steps.push(step(state.target,"Service endpoint",targets[state.target].label+" · "+svc.port+". "+svc.purpose+"."));
  }else if(decision.status==="unreachable"&&state.target==="dc1"){steps.push(step("dc1","Unavailable controller",decision.reason));}
 }
 return {...decision,path,paths:[path],steps,target:state.target,grants:[],service:svc.port};
}
export function evaluateIdentity(model,state){
 const person=model.people.find(p=>p.slug===state.employee);
 const grants=departmentGrants(model,state.employee),dc=state.dc1&&state.preferredDC!=="dc2"?"dc1":"dc2";
 const account=person?.enabled?person.logon:"No enabled selected account";
 const n={...state,target:dc,service:"kerberos"},auth=networkDecision(n);
 if(state.action==="management"){const x=evaluateNetwork({...state,target:"prox",service:"prox"});const business=networkDecision({...state,target:"files",service:"smb"});return {...x,grants:grants.map(g=>({...g,status:business.status!=="allowed"?business.status:g.granted?"allowed":"nogrant"})),identity:account,person,activeDC:dc};}
 const authPath=route(n,auth),steps=[];
 const src=sources[state.source];
 steps.push(step(src.node,"Employee and device",account+" · "+(person?.location??"Directory record unavailable")+". The device and the AD account are different identities."));
 if(src.remote){steps.push(step(src.tunnel,state.vpn?"Establish approved VPN":"VPN disconnected",state.vpn?"WireGuard authenticates the registered device peer; the employee's AD identity is checked separately.":"No private route to company services. A cached Windows sign-in may still work; the laptop's pre-logon VPN was not tested."));}
 if(auth.status!=="allowed"||!person?.enabled){const decision=auth.status==="allowed"?result("unknown","Account not available","No enabled employee account was selected."):auth;return {...decision,path:authPath,paths:[authPath],steps:[...steps,step(src.node,"Domain service unavailable",decision.reason)],target:dc,grants:grants.map(g=>({...g,status:"unreachable"})),identity:account,person,activeDC:dc};}
 steps.push(step(dc,"1 · DNS service discovery","DNS locates the domain controller using directory service records. "+(dc==="dc2"?"DC02 responds in this example.":"DC01 responds in this example.")));
 steps.push(step(dc,"2 · Authenticate with Kerberos","The KDC validates an account's credentials and can issue a ticket-granting ticket (TGT). No password or real sign-in is evaluated here."));
 if(state.action==="signin"){const decision=result("allowed","Directory reachability model",dc==="dc2"?"DC02 is available in this scenario; office continuity was tested in CR-013. Remote failover for every account was not tested.":"The directory service is reachable in the model. Successful sign-in requires valid credentials.","incidents/dc01-outage/");return {...decision,path:authPath,paths:[authPath],steps,target:dc,grants:grants.map(g=>({...g,status:g.granted?"allowed":"nogrant"})),identity:account,person,activeDC:dc};}
 const fs=evaluateNetwork({...state,target:"files",service:"smb"});
 const selected=grants.find(g=>g.id===state.folder);
 steps.push(step(dc,"3 · Request a file-service ticket","The client requests a CIFS service ticket for FILES01. Group membership is carried in the authorization data; it is not determined by the OU name."));
 steps.push(step("files","4 · Connect to SMB","TCP 445 goes directly to FILES01 through the approved network path. The file request does not pass through the domain controller as a router."));
 steps.push(step("files","5 · Evaluate both permissions",selected?.granted?selected.group+" grants share "+selected.shareRight+" and NTFS "+selected.ntfsRight+".":"No department resource group grant is present for the selected folder in the recorded membership model."));
 const observed=person.slug==="moyo"&&selected?.id==="it"&&state.dc1;
 const decision=fs.status!=="allowed"?fs:selected?.granted?result("allowed",observed?"Recorded Moyo IT access + group model":"Configured group/permission model","The documented group chain grants "+selected.ntfsRight+" on "+selected.name+". This assumes valid credentials and a reachable service; it is not a recursive effective-access audit.","files/shares/"+selected.id+"/"):result("nogrant","Recorded membership model","No matching departmental group grant is recorded. "+(person.slug==="john-shaw"?"John had no assigned departmental drive in the tested profile. ":"")+"This is not a proof of every possible ACL or access path.","files/permissions/");
 return {...decision,path:unique([...authPath,...fs.path]),paths:[authPath,fs.path],steps,target:"files",grants:grants.map(g=>({...g,status:fs.status!=="allowed"?fs.status:g.granted?"allowed":"nogrant"})),identity:account,person,activeDC:dc};
}
export const evaluate=(mode,model,state)=>mode==="identity"?evaluateIdentity(model,state):evaluateNetwork(state);

export function evaluateIdentityMap(model, state) {
 if (state.source==="admin") return evaluateNetwork({...state,target:"prox",service:"prox"});
 if (!state.employee) {
  const path=route({...state,target:"files"},{status:"unknown"});
  return {path,paths:[path],steps:[],grants:[]};
 }
 return evaluateIdentity(model,state);
}
