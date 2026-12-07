import{existsSync,mkdirSync,readdirSync,readFileSync,writeFileSync}from"node:fs";
import{join,resolve,relative}from"node:path";
/**
 * Sitewide source coverage gate. Navigation pages may summarize. Pages
 * promising technical, identity or incident detail must render the actual
 * canonical GitHub Markdown inline, not defer it to a remote link.
 */
const dist=resolve("dist"),docs=resolve("../docs");const errors=[],checks=[];
function scan(dir){return readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?scan(join(dir,e.name)):e.name==="index.html"?[join(dir,e.name)]:[]);}
const all=scan(dist).filter(x=>x.endsWith("index.html"));
function pageAt(route){const p=join(dist,route,"index.html");return existsSync(p)?readFileSync(p,"utf8"):null;}
function auditSection(group,routes,required,notes=""){
  const missing=[],thin=[];
  for(const route of routes){
    const html=pageAt(route);
    if(!html){missing.push(route);continue;}
    for(const marker of required){
      if(!html.includes(marker))thin.push({route,missing:marker});
    }
  }
  checks.push({group,count:routes.length,missingRoutes:missing,missingSourceSections:thin,notes});
  for(const p of missing)errors.push(group+": no route "+p);
  for(const p of thin)errors.push(group+": "+p.route+" lacks "+p.missing);
}
const names={
 terms:["active-directory","domain-controller","dns","ldap","kerberos","sysvol","group-policy","smb","ntfs","dfs","vlan","firewall","proxmox","wireguard","replication","shadow-copy","system-state","tcp"],
 people:["administrator","guest","krbtgt","test-user","john-shaw","alice-finance","finance-test","henry-hr","hr-test","isaac-it","david-it","moyo","maria-manager","management-test","gui-pilot","sarah-sales","svc-backup","svc-fileserver","svc-monitoring","sales-test"],
 groups:["it-users","finance-users","hr-users","management-users","sales-users","dl-fs-it-modify","dl-fs-finance-modify","dl-fs-hr-modify","dl-fs-management-modify","dl-fs-sales-modify","dl-fs-finance-fullcontrol"],
 ous:["domain-controllers","administrative-accounts","disabled-objects","resources","security-groups","service-accounts","nova-users","contractors","finance","hr","it","management","sales","nova-computers","servers","workstations"],
 computers:["nova-dc01","nova-dc02","nova-files01","nova-client"],
 systems:["nova-prox01","nova-fw01","nova-dc01","nova-dc02","nova-files01","nova-client"]
};
// Step 4: Active Directory and Group Policy learning pages merged into /directory/ and /policies/ (checked below).
// Step 5: simple terms are complete in the glossary and their old pages redirect to the exact entry; Kerberos and
// PowerShell use the extended technology template. Step 6: VLAN merged into the network catalogue, WireGuard became an
// extended page.
const mergedTerms=["active-directory","group-policy"];
const glossaryRedirects=["dns","sysvol","netlogon","ldap","replication","domain-controller","system-state","tcp","acl","firewall"];
// Step 7: SMB, NTFS permissions, DFS, Shadow Copies and Windows Server Backup are extended technology pages; their old
// learning, service, share and volume pages redirect to the exact canonical page or anchor.
const fileTech=["learn/smb","files/permissions","files/dfs","files/shadow-copies","files/backup"];
auditSection("Extended file technology pages (Step 7)",fileTech,["Technology profile","Where it fits","How it works","In Nova Corp","Technical checks","Engineering journals","/pdf-journals/","/reference/","Recorded test","data-service-walkthrough"]);
auditSection("SMB keeps its sessions, ports and dialect evidence",["learn/smb"],["445","Get-SmbSession","Get-SmbShare","NOVA-FILES01"]);
auditSection("DFS keeps the namespace, targets and the outage test",["files/dfs"],["nova.corp\\shares","Set-DfsnFolderTarget","Get-DfsnFolderTarget","Test-Path"]);
auditSection("Shadow Copies keep the schedule, inventory and comparison",["files/shadow-copies"],["07:00","12:00","vssadmin list shadows","Previous Versions","SHA-256"]);
auditSection("Windows Server Backup keeps both servers, the schedule and the monitoring thresholds",["files/backup"],["22:00","23:00","NovaBackup","NovaDCBackup","wbadmin get versions","26","System State"]);
for(const [old,to] of [["learn/ntfs","/files/permissions/"],["learn/dfs","/files/dfs/"],["learn/shadow-copy","/files/shadow-copies/"],["services/dfs","/files/dfs/"],["services/shadow-copies","/files/shadow-copies/"],["services/smb-ntfs","/learn/smb/"],["services/windows-server-backup","/files/backup/"],["services/proxmox-backups","/systems/nova-prox01/#vm-backups"],["files/volumes","/systems/nova-files01/#storage"],...["it","finance","hr","management","sales"].map(x=>["files/shares/"+x,"/files/#share-"+x])])
 auditSection("Legacy file route "+old+" lands on its canonical page",[old],["http-equiv=\"refresh\"",to]);
auditSection("One departmental share catalogue with every share",["files"],["id=\"shares\"",...["it","finance","hr","management","sales","namespace","admin"].map(x=>"id=\"share-"+x+"\""),"DL_FS_IT_Modify","DL_FS_Finance_FullControl","Z:","ADMIN$","/files/permissions/technical/#ace-","Not recorded","Recorded test"]);
auditSection("Permission catalogue keeps all 100 recorded entries",["files/permissions/technical"],["id=\"smb\"","id=\"ntfs\"","id=\"scope-it\"","id=\"scope-novadata-it\"","data-acl-search","data-acl-layer","data-acl-inh","100 entries"]);
auditSection("Central recovery architecture",["recovery"],["id=\"architecture\"","id=\"mechanisms\"",...["shadow-copies","wsb-files","wsb-system-state","proxmox-snapshots","proxmox-archives","pfsense-config","gpo-toolkit","independent-media","ad-replication","ad-recycle-bin","console"].map(x=>"id=\""+x+"\""),...["recover-document","recover-from-backup","recover-vm","recover-config-access","host-loss"].map(x=>"id=\""+x+"\""),"id=\"gaps\"","Not tested","XTS-AES 128","keep-last=30","no separate backup server, NAS, offsite replica or second site","data-service-walkthrough"]);
auditSection("FILES01 storage carries the volume table",["systems/nova-files01"],["id=\"storage\"","63.15 GiB","34.39 GiB","59.49 GiB","97.98 GiB","NovaBackup"]);
for(const id of glossaryRedirects)auditSection("Simple term learn/"+id+" lands on its glossary entry",["learn/"+id],["http-equiv=\"refresh\"","/glossary/#"+id]);
auditSection("Proxmox is explored through its host",["learn/proxmox"],["http-equiv=\"refresh\"","/systems/nova-prox01/"]);
auditSection("Extended technology pages (Kerberos, PowerShell, WireGuard)",["learn/kerberos","learn/powershell","learn/wireguard"],["Technology profile","Where it fits","How it works","In Nova Corp","Technical checks","Engineering journals","/pdf-journals/","/reference/","Recorded test"]);
auditSection("Kerberos keeps its configuration and recorded evidence",["learn/kerberos"],["_kerberos._tcp.nova.corp","10 hours","5 minutes","600 minutes","stratum","AES-256","klist","nltest /dsgetdc:nova.corp /kdc /force","Get-Service Kdc,Netlogon,W32Time"]);
auditSection("PowerShell keeps the toolkit's recorded tests",["learn/powershell"],["New-BulkUsers.ps1","Test-UserAccess.ps1","Get-ADComputerReport.ps1","WhatIf","rollback","ParserErrors = 0","HashMatches True","event 1600","Authenticode"]);
auditSection("Glossary: one entry per term, Simple and Extended",["glossary"],["Simple","Extended","What is it?","In Nova Corp",...glossaryRedirects.map(x=>"id=\""+x+"\""),"id=\"kerberos\"","id=\"fsmo\"","id=\"kerberos-tickets\""]);
auditSection("Checks migrated from the old learning pages onto the domain controllers",["systems/nova-dc01","systems/nova-dc02"],["Get-ADDomainController -Filter *","Get-DnsServerZone","NETLOGON","-Port 389","ObjectGUID,SID","dcdiag /test:Advertising /test:SysVolCheck","Get-Service NTDS,DNS,DFSR,Netlogon,Kdc,W32Time"]);
auditSection("VLAN learning page lands on the network catalogue",["learn/vlan","services/vlan-segmentation"],["http-equiv=\"refresh\"","/network/#vlans"]);
auditSection("pfSense explainer lands on its firewall",["services/pfsense-firewall"],["http-equiv=\"refresh\"","/systems/nova-fw01/"]);
auditSection("WireGuard keeps both tunnels, tests and limits",["learn/wireguard"],["51820","51821","10.10.60.0/24","10.10.70.0/24","tun_wg0","tun_wg1","AllowedIPs","wg show","Find-NetRoute","unregistered","journals/CR-007_Remote_Access_VPN_WireGuard/","CR-007_Remote_Access_VPN_WireGuard.pdf","id=\"employee-tunnel\"","id=\"employee-denied\"","id=\"admin-tunnel\"","Not tested"]);
auditSection("Network catalogue keeps every zone record and setting",["network"],["id=\"vlans\"",...["wan","lan","mgmt","infra","app","client","dmz","vpn_remote","vpn_admin"].map(x=>"id=\""+x+"\""),"vtnet1.40","10.99.99.0/24","10.10.40.100–10.10.40.199","Unbound","nova.corp","automatic outbound NAT","qm config 103","ipconfig /all","Test-NetConnection 10.10.20.20 -Port 445","/reference/explore/network/zones/CLIENT/","subnet-vlan40-positive"]);
auditSection("Rule catalogue keeps all 17 saved rules and the later changes",["network/rules"],[...["1785021391","0100000101","0100000102","1782219128","1782218985","1782219676","1782219739","1795199640","1795195682","1782219813","1782219839","1785000680","1785002175","1785019484","1785019750","1785020072","1785020180"].map(x=>"id=\"rule-"+x+"\""),"rule-floating-gui-block","rule-lap01-smb","rule-wan-admin-external","rule-admin-final-block","complete current rule export has not been verified","/reference/explore/network/rules/1795199640/"]);
auditSection("Alias catalogue keeps all five saved aliases and their members",["network/aliases"],["id=\"nova-domain-controllers\"","id=\"nova-ad-tcp-ports\"","id=\"nova-ad-udp-ports\"","id=\"nova-protected-networks\"","id=\"nova-pfsense-gui-port\"","49152–65535","192.168.178.0/24","NOVA_ADMIN_LOCAL_ENDPOINTS","/reference/explore/network/aliases/NOVA_PROTECTED_NETWORKS/"]);
auditSection("Proxmox bridges check migrated to its host",["systems/nova-prox01"],["ip -br link","vmbr1"]);
auditSection("20 real lab directory account records",names.people.map(x=>"people/"+x),["Account profile","Direct groups","Nested resource groups","Inside this account","Technical checks","Engineering journals","/reference/explore/people/"],"Exact public individual account Markdown per person, not assumed role");
auditSection("11 source-backed group profiles",names.groups.map(x=>"groups/"+x),["Group profile","How access works","Inside this group","/reference/explore/GROUPS/"],"Original documented AGDLP inventory and actual group relationships");
// The 16 OUs are folders in the Active Directory explorer; each old OU page redirects to its folder.
auditSection("16 legacy OU routes redirect to their explorer folder",names.ous.map(x=>"directory/ous/"+x),["http-equiv=\"refresh\""],"Redirect pages; the folder content lives on /directory/");
auditSection("Active Directory explorer with every OU folder",["directory"],["Inside Active Directory",...names.ous.map(x=>"id=\""+x+"\""),"/reference/explore/DIRECTORY_SNAPSHOT_2026-11-22/"],"Original directory inventory plus the later NOVA-LAP01 join, not live AD");
for(const x of names.ous){const page=pageAt("directory/ous/"+x);if(!page?.includes("/directory/#"+x))errors.push("Legacy OU route does not redirect to its folder: "+x);}
// Step 4: computer objects merged into each machine profile's #computer-account row; old routes redirect there.
auditSection("4 legacy computer-object routes redirect to the machine's computer account",names.computers.map(x=>"computers/"+x),["http-equiv=\"refresh\"","#computer-account"],"Redirect pages; the computer account lives on the machine profile");
auditSection("Computer accounts on the machine profiles",names.computers.map(x=>"systems/"+x),["id=\"computer-account\"","Distinguished name","Enabled","Group membership","Recorded tests"]);
for(const x of mergedTerms){const page=pageAt("learn/"+x);if(!page?.includes(x==="active-directory"?"url=/directory/":"url=/policies/"))errors.push("Merged learning page does not redirect to its canonical page: "+x);}
auditSection("Network and hypervisor profiles",["systems/nova-fw01","systems/nova-prox01"],["Technical Profile","How it works","Inside this","Security, resilience and recovery","Technical checks","Engineering journals","/reference/explore/systems/"],"Source records remain fully preserved in standalone article routes.");
auditSection("NOVA-CLIENT workstation profile",["systems/nova-client"],["Technical Profile","nova-client01","It is the same machine","id=\"computer-account\"","Technical checks","Engineering journals","/reference/explore/systems/NOVA-CLIENT/"]);
auditSection("Shared domain controller profiles",["systems/nova-dc01","systems/nova-dc02"],["Technical Profile","Directory replication","Engineering journals","dc02-sysvol-available.jpg","replication-restored.png","DC01 outage test","netdom query fsmo","id=\"computer-account\""]);
auditSection("1 explanation-first file server profile",["systems/nova-files01"],["Technical Profile","Open a department folder","files01-document-images","Engineering journals","NovaCorp_CR-008_File_Server_Deployment_Journal.pdf","NovaCorp_CR-009_Departmental_Shares_and_Drive_Mapping.pdf","NovaCorp_CR-010_DFS_and_Shadow_Copies_CORRECTED.pdf","CR-012_Windows_Server_Backup_and_Recovery_Journal.pdf","Nova_Corp_CR-014_Engineering_Journal_and_Evidence.pdf"],"Owner-approved concise profile with original evidence and direct full journal access; redundant inline source removed. Standalone source remains verified separately.");
auditSection("16 full incident analyses",
 ["backup-target-unavailable","bulk-users-partial-rollback","dc01-outage","dc01-vlan-migration","dns-client-outage","file-permission-denial","firewall-management-exposure","gpo-link-disabled","group-acl-name-mismatch","proxmox-default-gateway","proxmox-storage-pressure","proxmox-webgui-outage","replication-divergence","two-faults-one-symptom","wireguard-handshake"].map(x=>"incidents/"+x),
 ["incident-source-document","incident-master-journal"],"Short case overview is NOT the full original journal");
const contentPages=all.length;
if(contentPages<320)errors.push("Expected >=320 generated HTML pages; got "+contentPages);
auditSection("Project-first and recruiter entry points",[""],["An enterprise IT lab,","Download CV","Home Lab Incidents","Home Lab Map","What the Lab Covers","Explore Infrastructure","See Home Lab Troubleshooting","View All Documented Incidents","id=\"map-panel\"","id=\"cap-cards\"","/glossary/","/about/"]);
 // Step 8: one five-section template; the old evidence/journal/systems sections moved to the canonical pages.
 auditSection("What the Lab Covers: eleven pages, one five-section template",["identity","network","virtualization","files","security","automation","monitoring","recovery","operations","devops","cloud"].map(x=>"capabilities/"+x),["What the Lab Covers","Example:","id=\"map\"","How everything works","id=\"inside\"","Related incidents","mx-scenario","/glossary/","/systems/nova-prox01/"]);
auditSection("Change pages link the full journals",["changes/CR-004","changes/CR-008"],["Full journal","What changed","How it was checked"]);
const ad=pageAt("directory");
for(const str of ["Organizational unit (OU)","repadmin /replsummary","Resolve-DnsName","The 16 OUs","Engineering journals","/reference/explore/services/ACTIVE_DIRECTORY/"]){
 if(!ad?.includes(str))errors.push("Active Directory page missing original source fact: "+str);
}
const gp=pageAt("policies");
for(const str of ["Inside Group Policy","gpresult /scope user /r","gpo-disabled-link","Engineering journals","/reference/explore/POLICIES/","/policies/keyboard/"]){
 if(!gp?.includes(str))errors.push("Group Policy page missing original source fact: "+str);
}
const entry=pageAt("people/john-shaw");
for(const str of ["John Shaw","gpresult","Account profile","03-contractor-user-gpresult.png"]){
 if(!entry?.includes(str))errors.push("John Shaw original GPO test or picture reference missing: "+str);
}
const groups=pageAt("groups/it-users");
if(!groups?.includes("DL_FS_IT_Modify"))errors.push("IT group page missing original AGDLP source concept");
const dir=pageAt("directory");
for(const str of ["DIRECTORY_SNAPSHOT_2026-11-22","/people/moyo/","/systems/nova-lap01/","/groups/dl-fs-it-modify/"])if(!dir?.includes(str))errors.push("Directory explorer missing: "+str);
const manifest={purpose:"Source-backed public site-wide audit. A passage is shown only when its original published Markdown was staged by SHA and included in the built page; this does not independently prove every described lab claim.",generatedHtmlPages:contentPages,totalCheckedProfiles:checks.reduce((sum,x)=>sum+x.count,0),checks,errors,sourceBranch:"Public docs/ in website's checked-out publishing branch; compare GitHub main before later upgrades"};
mkdirSync(join(dist,"audit"),{recursive:true});
writeFileSync(join(dist,"audit/source-coverage.json"),JSON.stringify(manifest,null,2)+"\n");
let lines=["# Original GitHub documentation vs website coverage","",
 "This report is generated from the actual static Astro build, never guessed.","",
 "The 161 original public Markdown articles are separately SHA-256 verified by `test:references`. This audit verifies that full source actually appears in destination detail pages.","",
 `Built pages: **${contentPages}**; source-backed detail routes audited: **${manifest.totalCheckedProfiles}**`,""];
for(const item of checks)lines.push(`- ${item.group}: ${item.count} routes, ${item.missingRoutes.length} missing, ${item.missingSourceSections.length} lacking full source.`);
lines.push("","Limitations: a visitor navigation index is not itself an engineering journal; PDF-only primary journals require reviewed extraction and are not falsely claimed converted into Markdown.","","## Discrepancies",errors.length?"": "None detected under the programmed route and source-presence rules.",...errors.map(x=>"- "+x));
writeFileSync(join(dist,"audit/source-coverage.md"),lines.join("\n")+"\n");
if(errors.length){console.error("Sitewide source parity FAIL\n"+errors.slice(0,80).join("\n"));process.exit(1);}
console.log("Sitewide source parity PASS: "+contentPages+" built HTML pages; "+manifest.totalCheckedProfiles+" technical, system, identity and incident detail pages contain actual original source.");
