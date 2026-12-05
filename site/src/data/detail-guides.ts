type Link = [label:string, href:string];
type Guide = {title:string; copy:string; links:Link[]; steps?:string[]};

const account:Link=["Moyo’s lab account","people/moyo/"];
const directory:Link=["Browse the directory","directory/"];
const itFolder:Link=["IT folder and permissions","files/shares/it/"];
const signIn:Link=["Recorded DC01 outage test","incidents/dc01-outage/"];
const replication:Link=["Recorded directory replication test","incidents/replication-divergence/"];
const policy:Link=["Workstation policy and evidence","policies/workstation-baseline/"];
const fileRestore:Link=["Recorded deleted-file restore","incidents/backup-target-unavailable/"];
const management:Link=["CR-016 tested management access","changes/CR-016/#access"];
const fileServer:Link=["NOVA-FILES01 system profile","systems/nova-files01/"];
const accessRules:Link=["Recorded SMB and NTFS access entries","files/permissions/technical/"];

const identity:Guide={
  title:"Follow Moyo from sign-in to the IT folder",
  copy:"Moyo is a simulated IT employee. The domain controller checks the company sign-in. Group Policy supplies applicable settings to the computer or account. The file server separately checks whether the account can open the requested folder.",
  steps:["DC01 or DC02 checks the company account","The workstation processes applicable settings","FILES01 checks access to the IT folder"],
  links:[account,policy,itFolder,signIn]
};

const controllers:Guide={
  title:"How the two directory servers work together",
  copy:"When a lab account is created or its group membership changes, the writable controllers copy that directory update to each other. In a separate controlled exercise, a workstation found DC02 while DC01 was offline. The lab also verified that replication was healthy after DC01 returned.",
  steps:["A controller records an account or group change","Replication copies the update to its partner","A workstation can use an available controller"],
  links:[account,replication,signIn]
};

const fileAccess:Guide={
  title:"What actually gives Moyo access?",
  copy:"The IT organizational unit is where Moyo’s account is stored. The IT_Users group connects the account to DL_FS_IT_Modify, which is listed in the SMB share and NTFS folder rules. The recorded session check confirmed access to IT and denial for the tested unrelated folders.",
  links:[account,["IT organizational unit","directory/ous/it/"],itFolder,accessRules]
};

const firewall:Guide={
  title:"When does the firewall make a decision?",
  copy:"Traffic between machines on the same correctly configured network can stay on that network. Traffic crossing from one network to another goes to pfSense, where the incoming rules are checked in order. The saved November rule records and the later CR-016 access test show different points in time.",
  steps:["Same network: send directly to the other machine","Another network: send to the firewall gateway","pfSense checks the rules on the incoming interface"],
  links:[["Recorded wrong-return-path investigation","incidents/fileserver-subnet/"],["Saved firewall rule order","network/rules/"],management]
};

const host:Guide={
  title:"How one computer runs the lab",
  copy:"The physical Windows PC runs VMware Workstation. Inside VMware, Proxmox hosts the firewall, Windows servers and virtual employee workstation. The local VMware console could reach Proxmox when the firewall VM was stopped. Both access paths still depend on the physical PC.",
  steps:["Physical Windows PC","VMware Workstation","Proxmox","Firewall, Windows servers and workstation"],
  links:[["Proxmox system profile","systems/nova-prox01/"],["Recorded firewall recovery exercise","case-studies/console/"]]
};

const recovery:Guide={
  title:"Choose the evidence that matches the recovery job",
  copy:"Use a Previous Version to recover an earlier document while the file server is available. Use a separate backup when that earlier copy is unavailable. Use the configuration copy to inspect or recover infrastructure settings. The lab has verified a file restore, a configuration copy and console recovery in separate exercises.",
  links:[["Earlier document versions","files/shadow-copies/"],fileRestore,["Separate configuration copy verification","changes/CR-016/#backup-copy"],["Firewall recovery exercise","case-studies/console/"]]
};

const exact:Record<string,Guide>={
  "learn/active-directory":{...identity,links:[["Active Directory in Nova Corp","services/active-directory/"],directory,...identity.links]},
  "services/active-directory":{...identity,links:[["Learn what Active Directory does","learn/active-directory/"],directory,...identity.links]},
  directory:{...identity,links:[["Learn Active Directory","learn/active-directory/"],...identity.links,["Domain controllers and replication","services/replication/"]]},
  "people/moyo":fileAccess,
  "services/replication":controllers,
  "systems/nova-dc01":{...controllers,links:[["NOVA-DC02","systems/nova-dc02/"],...controllers.links]},
  "systems/nova-dc02":{...controllers,links:[["NOVA-DC01","systems/nova-dc01/"],...controllers.links]},
  "systems/nova-client":{
    title:"The computer Moyo signs in to",copy:"NOVA-CLIENT is the virtual employee workstation used to check sign-in, mapped drives and applied policy. Its computer account records how the device belongs to the domain. The test results show which settings actually reached it.",
    links:[account,["Directory computer account","computers/nova-client/"],policy,itFolder]
  },
  "systems/nova-lap01":{
    title:"The laptop outside the virtual lab",copy:"The physical laptop uses the staff VPN to reach the company services allowed for the test. Its successful sign-in and the separately investigated missing drive show why signing in and reaching a shared folder are different checks.",
    links:[["VPN connection investigation","incidents/vpn-hotspot-endpoint/"],["Missing drive investigation","incidents/missing-departmental-drive/"],itFolder]
  },
  files:{
    title:"Find, open or recover a department document",copy:"Start with the company address for the share. The server stores the files and checks whether the account may open them. Recovery follows a separate path if a document is overwritten or deleted.",
    steps:["Find the share through the company address","Open it with the right folder permissions","Recover an earlier version or restore a backup"],
    links:[fileServer,["Company share addresses","files/dfs/"],["Folder permissions","files/permissions/"],["Recovery options","recovery/"]]
  },
  "systems/nova-files01":{
    title:"The server behind the five department folders",copy:"NOVA-FILES01 stores department documents on its separate data volume. Employees reach the shares by a mapped drive or company address. Windows checks both the network share and the folder on disk.",
    links:[["Where the files are stored","files/volumes/"],["Company share addresses","files/dfs/"],itFolder,fileRestore]
  },
  "files/dfs":{
    title:"A company address can stay stable when storage changes",copy:"DFS directs the workstation to the actual share. Folder permissions still apply at the file server. In the lab’s single-target test, the company address remained visible while the target and its files were unavailable.",
    links:[itFolder,["Recorded single-target outage","incidents/dfs-single-target-outage/"],fileServer]
  },
  "files/volumes":{
    title:"Separate Windows, live documents and backup storage",copy:"Windows uses its own volume. Department files live on NovaData. The backup policy writes to the separate NovaBackup target. The data volume and backup target serve different recovery roles.",
    links:[fileServer,["File backup policy and restore","files/backup/"],["Recovery options","recovery/"]]
  },
  "files/permissions":fileAccess,
  "files/backup":recovery,
  "files/shadow-copies":{
    title:"Recover an earlier version from the file server",copy:"The lab changed a disposable file and restored its earlier contents through Previous Versions. This recovery uses a version retained on the file server. For a separate backup copy, follow the Windows Server Backup test.",
    links:[fileServer,["Separate backup and restore","files/backup/"],["Recovery options","recovery/"]]
  },
  recovery,
  network:firewall,
  "systems/nova-fw01":firewall,
  "services/pfsense-firewall":firewall,
  "services/vlan-segmentation":firewall,
  "systems/nova-prox01":host,
  "services/nested-virtualization":host,
  "services/proxmox-backups":recovery,
  "services/windows-server-backup":recovery,
  "services/shadow-copies":{title:"Recover an earlier saved version",copy:"The lab restored an earlier version of a file and compared its contents with the baseline. This test is documented separately from restoring a file from a backup.",links:[["Shadow Copy test","files/shadow-copies/"],fileRestore]},
  "services/dfs":{title:"Connect a company folder name to its target",copy:"The namespace gives employees one address for their shares. If a folder’s only target is down, the namespace can remain visible while its files are unavailable.",links:[["DFS configuration and referrals","files/dfs/"],["Recorded single-target outage","incidents/dfs-single-target-outage/"]]},
  "services/smb-ntfs":fileAccess,
  "services/dns":{title:"How the workstation finds a service",copy:"The workstation uses company DNS to find domain controllers and turn the file server’s name into an address. In the DNS exercise the file server was reachable, but the workstation was asking the wrong DNS server.",links:[["Learn DNS","learn/dns/"],["Recorded DNS investigation","incidents/dns-client-outage/"],fileServer]},
  "services/group-policy":{title:"How to tell whether a setting reached the computer",copy:"Linking a policy shows where it can apply. The test record shows whether Windows processed it in the chosen user and computer session.",links:[policy,["Learn Group Policy","learn/group-policy/"],["Recorded policy catalog","policies/"]]},
  "services/kerberos":{title:"From the company sign-in to a service ticket",copy:"A domain controller verifies the account and supplies tickets that the workstation can present to company services. The target server still checks the employee’s permission to use the resource.",links:[["Learn Kerberos","learn/kerberos/"],account,itFolder,signIn]}
};

const families:Record<string,Guide>={
  "directory/ous":{title:"An organizational unit holds directory objects",copy:"An OU organizes accounts and computers and can be a place to link policy. Folder access comes from group membership and the file server’s rules.",links:[directory,["Company groups","groups/"],["Company policies","policies/"],account]},
  people:{title:"What this account record shows",copy:"The directory snapshot records the account type, location and group memberships. A policy link shows where settings can reach. The session or service evidence shows what access was actually observed.",links:[directory,["Company groups","groups/"],["Company policies","policies/"]]},
  groups:{title:"How group membership reaches a shared folder",copy:"A department group collects accounts. A resource group connects that membership to recorded folder rules. This structure lets administrators change who belongs to the team without editing each folder entry.",links:[account,["Folder permissions explained","files/permissions/"],accessRules]},
  computers:{title:"What belongs to the computer account?",copy:"The directory computer record shows the device’s account and policy location. The system profile describes the machine running Windows. A recorded policy check is needed to show which settings reached the device.",links:[directory,["Company policies","policies/"],["Employee workstation system profile","systems/nova-client/"]]},
  policies:{title:"A linked setting and an applied setting are different checks",copy:"The links show which users or computers could receive a policy. The recorded test shows who received it, or which part is still unverified.",links:[["Learn Group Policy","learn/group-policy/"],["Recorded computer accounts","computers/"],directory]},
  "files/shares":{title:"Find the folder, then check access",copy:"The company address leads to the share. Windows checks the network share and the folder on disk against the employee’s groups. The entries below show the recorded setup for this department.",links:[["Company share addresses","files/dfs/"],["How folder permissions work","files/permissions/"],accessRules]},
  "files/permissions/technical":{title:"Use this table to inspect an exact access entry",copy:"SMB rules apply when opening the network share. NTFS rules apply to the folder or file on disk. Use the department explanation for the access journey and this record for the saved entries.",links:[["Folder permissions explained","files/permissions/"],account]},
  "network/zones":{title:"What changes when traffic leaves this network?",copy:"Devices on the same correctly configured segment can communicate directly. A request to a different segment goes through the gateway. The rule catalogue below describes the saved November snapshot.",links:[["Saved firewall rules","network/rules/"],["Recorded subnet mismatch","incidents/fileserver-subnet/"],management]},
  "network/rules":{title:"Read rules in the order traffic meets them",copy:"These entries describe the saved November snapshot. pfSense checks the rules on the incoming interface in order. The first matching rule decides what happens to the new connection.",links:[["Network areas and boundaries","network/"],["Saved aliases used in rules","network/aliases/"],management]},
  "network/aliases":{title:"An alias names a set of addresses or ports",copy:"A rule can reference a named set instead of repeating each entry. The alias alone does not permit traffic. The rule using it determines which connections match in the saved snapshot.",links:[["Saved firewall rule order","network/rules/"],["Network areas and boundaries","network/"],management]}
};

export function detailGuide(path:string){
  const route=path.replace(/^\/+|\/+$/g,"");
  return exact[route]??Object.entries(families).find(([family])=>route===family||route.startsWith(family+"/"))?.[1];
}
