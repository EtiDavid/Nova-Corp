/**
 * Canonical destination registry (v2 website standard, §4.2–4.3).
 *
 * One subject, one visitor-facing destination. This file records, for every built route family and every
 * homepage map node, where its subject finally lives and in which numbered step it is migrated.
 * It is the single source later steps use for map links, redirects and search results, instead of
 * scattered hand-written hrefs. Nothing here redirects or removes a page by itself.
 *
 * Plain .mjs so both Astro components and the Node test scripts can import it.
 *
 * Route `type`:
 *   canonical  – the subject's own destination; keep and improve in `step`.
 *   merge      – content moves to `target` in `step`, then this URL becomes a redirect (content first, never lost).
 *   redirect   – already a working legacy redirect to `target`.
 *   archive    – original engineering record or reader; never redirected to a modern summary.
 *   utility    – supporting page with its own job (search, about, 404, data endpoint …).
 * `decide` – the survivor between competing routes is proposed, to be confirmed with evidence in `step`.
 */

/** @typedef {{ pattern: RegExp, family: string, type: "canonical"|"merge"|"redirect"|"archive"|"utility", target: (m: RegExpMatchArray) => string, step: number, note?: string, decide?: boolean }} RouteRule */

const same = (m) => m[0];

/** Generic learning pages: simple terms go to their glossary entry, extended subjects to their one canonical page. */
const learnTargets = {
  "active-directory": ["directory/", 4, "Canonical Active Directory explorer"],
  "group-policy": ["policies/", 4, "Canonical Group Policy explorer"],
  kerberos: ["learn/kerberos/", 5, "Extended page; learn/kerberos has the most content (vs services/kerberos)"],
  powershell: ["learn/powershell/", 5, "One extended PowerShell administration page"],
  dns: ["glossary/#dns", 5, "Simple term; actual DNS settings stay on DC01/DC02 and the network pages"],
  sysvol: ["glossary/#sysvol", 5, "Simple term; actual SYSVOL detail on DC profiles and Group Policy"],
  netlogon: ["glossary/#netlogon", 5, "Simple term"],
  ldap: ["glossary/#ldap", 5, "Simple term"],
  replication: ["glossary/#replication", 5, "Simple term; actual replication on DC01/DC02"],
  "domain-controller": ["glossary/#domain-controller", 5, "Simple term; actual DCs are machine profiles"],
  "system-state": ["glossary/#system-state", 5, "Simple term; actual coverage on DC profiles and recovery"],
  tcp: ["glossary/#tcp", 5, "Simple term"],
  acl: ["glossary/#acl", 5, "Simple term; actual ACLs in the permissions catalogue"],
  firewall: ["glossary/#firewall", 5, "Simple term; actual firewall is NOVA-FW01 and the rule catalogue"],
  proxmox: ["systems/nova-prox01/", 5, "Proxmox is explored through its host profile"],
  vlan: ["network/#vlans", 6, "One VLAN catalogue on the network page"],
  wireguard: ["learn/wireguard/", 6, "One extended WireGuard page; the remote-access case study stays a distinct implementation record"],
  smb: ["learn/smb/", 7, "Extended SMB page; learn/smb has the most content (vs services/smb-ntfs)"],
  ntfs: ["files/permissions/", 7, "Extended NTFS permissions page"],
  dfs: ["files/dfs/", 7, "Extended DFS page"],
  "shadow-copy": ["files/shadow-copies/", 7, "Extended Shadow Copies page"],
};

/** Service explainers that compete with a machine, technology or catalogue. */
const serviceTargets = {
  "active-directory": ["directory/", 4],
  "group-policy": ["policies/", 4],
  kerberos: ["learn/kerberos/", 5],
  dns: ["glossary/#dns", 5],
  replication: ["glossary/#replication", 5],
  "pfsense-firewall": ["systems/nova-fw01/", 6],
  "nested-virtualization": ["systems/nova-prox01/#physical-host", 10, "Merged in Step 10: the physical-host layers and the nested-virtualization incident are on NOVA-PROX01"],
  "vlan-segmentation": ["network/#vlans", 6],
  dfs: ["files/dfs/", 7],
  "shadow-copies": ["files/shadow-copies/", 7],
  "smb-ntfs": ["learn/smb/", 7],
  "windows-server-backup": ["files/backup/", 7],
  "proxmox-backups": ["systems/nova-prox01/#vm-backups", 7],
};

/** @type {RouteRule[]} Ordered: the first matching rule classifies a route. */
export const routeRules = [
  { pattern: /^$/, family: "Home", type: "canonical", target: () => "", step: 2 },
  { pattern: /^(about|skills|roadmap|search|sources)\/$/, family: "Supporting", type: "utility", target: same, step: 10 },
  { pattern: /^404\.html$/, family: "Supporting", type: "utility", target: same, step: 10 },
  { pattern: /^glossary\.json$/, family: "Supporting", type: "utility", target: same, step: 5, note: "Data endpoint; keep compatible" },
  { pattern: /^infrastructure\/$/, family: "Master map", type: "canonical", target: same, step: 2 },
  { pattern: /^map\/$/, family: "Master map", type: "redirect", target: () => "infrastructure/", step: 11, note: "Final correction MAP-02: one standalone map; query and hash are kept" },
  { pattern: /^infrastructure\/inventory\/$/, family: "Master map", type: "canonical", target: same, step: 10, note: "Inventory table; same node registry" },
  { pattern: /^(company|tour|explore)\/$|^areas\/[^/]+\/$/, family: "Legacy entry points", type: "redirect", target: (m) => m[0], step: 10, note: "Existing static redirect (map or home)" },
  { pattern: /^glossary\/$/, family: "Glossary", type: "canonical", target: same, step: 5 },
  { pattern: /^capabilities\/$/, family: "What the Lab Covers", type: "canonical", target: same, step: 8 },
  { pattern: /^capabilities\/([^/]+)\/$/, family: "What the Lab Covers", type: "canonical", target: same, step: 8, note: "Five processes, Inside tree, related incidents only" },
  { pattern: /^systems\/([^/]+)\/$/, family: "Machine profiles", type: "canonical", target: same, step: 3 },
  { pattern: /^computers\/$/, family: "Computer objects", type: "redirect", target: () => "directory/#nova-computers", step: 4, note: "Merged in Step 4; redirect to the Computers folders of the explorer" },
  { pattern: /^computers\/([^/]+)\/$/, family: "Computer objects", type: "redirect", target: (m) => "systems/" + m[1] + "/#computer-account", step: 4, note: "Merged in Step 4; redirect to the machine profile's computer-account row" },
  { pattern: /^directory\/$/, family: "Active Directory", type: "canonical", target: same, step: 4 },
  { pattern: /^directory\/ous\/([^/]+)\/$/, family: "Active Directory", type: "redirect", target: (m) => "directory/#" + m[1], step: 4, note: "Implemented before v2; owner review at Step 4" },
  { pattern: /^people\/([^/]+)\/$/, family: "User accounts", type: "canonical", target: same, step: 4 },
  { pattern: /^groups\/$/, family: "Security groups", type: "canonical", target: same, step: 4, note: "Decided in Step 4: kept as the anchored, searchable group list built from the same data as the tree" },
  { pattern: /^groups\/([^/]+)\/$/, family: "Security groups", type: "canonical", target: same, step: 4 },
  { pattern: /^policies\/$/, family: "Group Policy", type: "canonical", target: same, step: 4 },
  { pattern: /^policies\/([^/]+)\/$/, family: "Group Policy", type: "canonical", target: same, step: 4 },
  { pattern: /^learn\/(active-directory|group-policy)\/$/, family: "Learning pages", type: "redirect", target: (m) => learnTargets[m[1]][0], step: 4, note: "Content merged into the canonical page in Step 4" },
  { pattern: /^services\/(active-directory|group-policy)\/$/, family: "Service explainers", type: "redirect", target: (m) => serviceTargets[m[1]][0], step: 4, note: "Content merged into the canonical page in Step 4" },
  { pattern: /^learn\/(kerberos|powershell|wireguard)\/$/, family: "Learning pages", type: "canonical", target: same, step: 5, note: "Extended technology page (template v2 §5.4)" },
  { pattern: /^learn\/(dns|sysvol|netlogon|ldap|replication|domain-controller|system-state|tcp|acl|firewall|proxmox)\/$/, family: "Learning pages", type: "redirect", target: (m) => learnTargets[m[1]][0], step: 5, note: "Simple term: complete in the glossary; real settings on the machine pages" },
  { pattern: /^services\/(kerberos|dns|replication)\/$/, family: "Service explainers", type: "redirect", target: (m) => serviceTargets[m[1]][0], step: 5, note: "Merged into the glossary or the Kerberos page" },
  { pattern: /^learn\/vlan\/$/, family: "Learning pages", type: "redirect", target: () => "network/#vlans", step: 6, note: "Merged into the network page's VLAN and interface catalogue" },
  { pattern: /^services\/(pfsense-firewall|vlan-segmentation)\/$/, family: "Service explainers", type: "redirect", target: (m) => serviceTargets[m[1]][0], step: 6, note: "pfSense → NOVA-FW01; VLANs → the network catalogue" },
  { pattern: /^learn\/smb\/$/, family: "Learning pages", type: "canonical", target: same, step: 7, note: "Extended SMB technology page" },
  { pattern: /^learn\/(ntfs|dfs|shadow-copy)\/$/, family: "Learning pages", type: "redirect", target: (m) => learnTargets[m[1]][0], step: 7, note: "Merged into the file-service extended pages" },
  { pattern: /^services\/(dfs|shadow-copies|smb-ntfs|windows-server-backup|proxmox-backups)\/$/, family: "Service explainers", type: "redirect", target: (m) => serviceTargets[m[1]][0], step: 7, note: "Merged into the file-service, SMB or NOVA-PROX01 pages" },
  { pattern: /^services\/nested-virtualization\/$/, family: "Service explainers", type: "redirect", target: () => serviceTargets["nested-virtualization"][0], step: 10, note: "Merged into NOVA-PROX01 (physical host and nested virtualization)" },
  { pattern: /^learn\/([^/]+)\/$/, family: "Learning pages", type: "merge", target: (m) => (learnTargets[m[1]] || ["glossary/#" + m[1]])[0], step: 5, decide: true },
  { pattern: /^services\/([^/]+)\/$/, family: "Service explainers", type: "merge", target: (m) => (serviceTargets[m[1]] || ["?"])[0], step: 5, decide: true },
  { pattern: /^network\/$/, family: "Network", type: "canonical", target: same, step: 6, note: "Overview plus one VLAN/interface catalogue" },
  { pattern: /^network\/zones\/([^/]+)\/$/, family: "Network", type: "redirect", target: (m) => "network/#" + m[1], step: 6, note: "Zone records become anchored catalogue entries" },
  { pattern: /^network\/rules\/$/, family: "Firewall rules", type: "canonical", target: same, step: 6 },
  { pattern: /^network\/rules\/([^/]+)\/$/, family: "Firewall rules", type: "redirect", target: (m) => "network/rules/#rule-" + m[1], step: 6 },
  { pattern: /^network\/aliases\/$/, family: "Firewall aliases", type: "canonical", target: same, step: 6 },
  { pattern: /^network\/aliases\/([^/]+)\/$/, family: "Firewall aliases", type: "redirect", target: (m) => "network/aliases/#" + m[1], step: 6 },
  { pattern: /^files\/$/, family: "File services", type: "canonical", target: same, step: 7, note: "Departmental share catalogue" },
  { pattern: /^files\/shares\/([^/]+)\/$/, family: "File services", type: "redirect", target: (m) => "files/#share-" + m[1], step: 7 },
  { pattern: /^files\/(permissions|dfs|shadow-copies|backup)\/$/, family: "File services", type: "canonical", target: same, step: 7, note: "Extended technology page" },
  { pattern: /^files\/permissions\/technical\/$/, family: "File services", type: "canonical", target: same, step: 7, note: "Full saved ACL catalogue" },
  { pattern: /^files\/volumes\/$/, family: "File services", type: "redirect", target: () => "systems/nova-files01/#storage", step: 7 },
  { pattern: /^recovery\/$/, family: "Recovery", type: "canonical", target: same, step: 7, note: "Decided in Step 7: the one central recovery architecture (mechanisms, host boundary, stories, gaps); the recovery capability links here" },
  { pattern: /^incidents\/$/, family: "Home Lab Incidents", type: "canonical", target: same, step: 9 },
  { pattern: /^incidents\/vpn-validation-deferred\/$/, family: "Home Lab Incidents", type: "redirect", target: () => "changes/CR-A/", step: 9 },
  { pattern: /^incidents\/([^/]+)\/$/, family: "Home Lab Incidents", type: "canonical", target: same, step: 9 },
  { pattern: /^case-studies\/(acl|console)\/$/, family: "Case studies", type: "canonical", target: same, step: 9, note: "Only page for this investigation; becomes a full incident page (route kept)" },
  { pattern: /^case-studies\/secure-remote-access\/$/, family: "Case studies", type: "canonical", target: same, step: 6, note: "Kept as a distinct implementation case (recovery, monitoring and signing as well as VPN); links to the one WireGuard page" },
  { pattern: /^changes\/$|^changes\/([^/]+)\/$/, family: "Change history", type: "archive", target: same, step: 10, note: "Formal change register; CR IDs and dates belong here" },
  { pattern: /^journals\/$|^journals\/([^/]+)\/$/, family: "Engineering journals", type: "archive", target: same, step: 10 },
  { pattern: /^journal-archive\/.+\.html$/, family: "Engineering journals", type: "archive", target: same, step: 10, note: "Original illustrated HTML, byte-exact" },
  { pattern: /^reference\/$|^reference\/.+\/$/, family: "Original references", type: "archive", target: same, step: 10 },
];

/** Classify one built route (relative path without leading slash, e.g. "systems/nova-dc01/"). */
export function classifyRoute(route) {
  for (const rule of routeRules) {
    const m = route.match(rule.pattern);
    if (m) {
      const extra = rule.family === "Learning pages" ? learnTargets[m[1]] : rule.family === "Service explainers" ? serviceTargets[m[1]] : null;
      return { route, family: rule.family, type: rule.type, target: rule.target(m), step: extra?.[1] ?? rule.step, note: extra?.[2] ?? rule.note ?? "", decide: !!rule.decide };
    }
  }
  return null;
}

/**
 * Homepage map nodes → the exact canonical destination (§5.3, Step 2 table).
 * `final` is where the node must land once its step is done; `now` is the working route today.
 * Planned nodes never navigate (final/now are null). Step 2 switches nodeHtml from capability anchors to `now`.
 */
export const nodeTargets = {
  // Implemented machines and endpoints.
  fw: { label: "NOVA-FW01 profile", final: "systems/nova-fw01/", now: "systems/nova-fw01/" },
  prox: { label: "NOVA-PROX01 profile", final: "systems/nova-prox01/", now: "systems/nova-prox01/" },
  dc1: { label: "NOVA-DC01 profile", final: "systems/nova-dc01/", now: "systems/nova-dc01/" },
  dc2: { label: "NOVA-DC02 profile", final: "systems/nova-dc02/", now: "systems/nova-dc02/" },
  files: { label: "NOVA-FILES01 profile", final: "systems/nova-files01/", now: "systems/nova-files01/" },
  client: { label: "NOVA-CLIENT profile", final: "systems/nova-client/", now: "systems/nova-client/" },
  staff: { label: "NOVA-LAP01 profile", final: "systems/nova-lap01/", now: "systems/nova-lap01/" },
  // Implemented relationships and services: technology or configuration destinations.
  admin: { label: "administrator VPN record", final: "learn/wireguard/#admin-tunnel", now: "learn/wireguard/#admin-tunnel", note: "Separate administrator tunnel on the WireGuard page (Step 6)" },
  router: { label: "WAN interface record", final: "network/#wan", now: "network/#wan", note: "Upstream home router: WAN interface record (Step 6)" },
  ddns: { label: "DDNS definition", final: "systems/nova-fw01/#ddns", now: "systems/nova-fw01/#ddns", note: "Term in glossary, actual DDNS setting on NOVA-FW01 (Step 6)" },
  external: { label: "independent recovery medium", final: "recovery/#independent-media", now: "recovery/#independent-media", note: "Independent recovery media; confirmed in Step 7" },
  localbackup: { label: "Windows Server Backup page", final: "files/backup/", now: "files/backup/", note: "Windows Server Backup" },
  localmon: { label: "Monitoring & Reliability", final: "capabilities/monitoring/", now: "capabilities/monitoring/", note: "Local checks; machine rows carry the actual configuration" },
  toolkit: { label: "PowerShell administration", final: "learn/powershell/", now: "learn/powershell/", note: "One extended PowerShell administration page (Step 5)" },
  laps: { final: null, now: null, note: "In progress: AD hardening is not built; no navigation until evidence shows it is implemented" },
  // Planned, not built: grey, non-navigating, “This infrastructure has not yet been built.”
  ...Object.fromEntries(["branch", "jira", "entra", "m365", "intune", "ci", "ansible", "mon", "web", "build", "rpt", "db", "ca", "sync", "testpc", "bkp", "customers"].map(id => [id, { final: null, now: null }])),
};

/** Map clusters the owner rejected as standalone sections on the master map (Step 2 removes them). */
export const rejectedMapClusters = ["Identity and trust", "Automation and reliability", "Recovery", "Endpoint management", "Isolated support practice"];

/** Where a generated link to a service explainer should point: its canonical page once the explainer redirects. */
export const serviceHref = (id) => { const c = classifyRoute("services/" + id + "/"); return c && c.type === "redirect" ? c.target : "services/" + id + "/"; };
