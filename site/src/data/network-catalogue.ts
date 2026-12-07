/**
 * Step 6 (v2 §6): the one source for the network overview, the interface/VLAN catalogue, the firewall rule
 * catalogue, the alias catalogue and the NOVA-FW01 rule summary. Nothing here is a live firewall reading.
 *
 * Two layers are kept apart on purpose:
 *   saved — the 17 explicit filter rules and 5 aliases of the earlier saved pfSense configuration (network.ts);
 *   later — changes recorded afterwards in the change journals and their screenshots (remote laptop onboarding,
 *           administrator VPN and management isolation). A complete current ordered rule export has not been verified.
 * Visitor prose avoids change IDs and dates; journal links and literal recorded object names keep them.
 */
import { rules as savedRules, aliases as savedAliases, zones, type Rule } from "./network";
import { ruleExamples } from "./firewall-policy";
import type { Check, Link } from "../components/machine/types";

export const cr016Journal = "journal-archive/cr-016/Journal-CR-016.html";
export const craJournal = "https://github.com/EtiDavid/Nova-Corp/blob/main/docs/Documentation/Change-Requests/CR-A_Remote_Workstation_Onboarding.md";
const ch = (n: number) => cr016Journal + "#chapter-" + n;

export const coverageCaveat = "The earlier saved configuration and later verified changes are shown separately; a complete current rule export has not been verified.";

/* ------------------------------------------------------------------ interfaces */

export type InterfaceType = "VLAN" | "WAN" | "Legacy LAN" | "WireGuard tunnel";
export type NetInterface = {
  slug: string; name: string; type: InterfaceType; vlan?: number; state: string;
  iface: string; device: string; subnet: string; gateway: string; addressing: string;
  purpose: string; systems: Link[]; entry: string; scope: string; notes?: string[];
  rules: string[]; aliases: string[]; records: Link[]; source: Link; evidence?: string[];
};

const zoneDoc = (slug: string): Link => ["Original " + slug.toUpperCase() + " record", "reference/explore/network/zones/" + slug.toUpperCase() + "/"];

export const interfaces: NetInterface[] = [
  {
    slug: "wan", name: "WAN", type: "WAN", state: "In use",
    iface: "wan", device: "vtnet0 on the Proxmox bridge vmbr0", subnet: "Address from the home router by DHCP (last recorded 192.168.178.71)", gateway: "WAN_DHCP, the home router",
    addressing: "No pfSense DHCP scope; the home router assigns the WAN address",
    purpose: "The firewall's outside interface. It connects Nova Corp to the home router and the internet. It is not a management network.",
    systems: [["NOVA-FW01", "systems/nova-fw01/"]],
    entry: "Outbound traffic leaves through automatic outbound NAT. Inbound, the home router forwards only the two WireGuard ports, UDP 51820 (employees) and UDP 51821 (administrators), to this address.",
    scope: "WAN rules let the two WireGuard listeners receive packets; everything inside a tunnel is checked again on that tunnel's own interface. The shared floating rule blocks the firewall's web admin from WAN. Direct public TCP probes to 8006, 22, 3389, 445 and 443 all failed in the recorded test.",
    notes: ["The upstream router's port forwarding is separate from pfSense NAT; there are no port-forward rules in pfSense.", "A later screenshot also shows the automatic “Block bogon networks” rule at the top of WAN."],
    rules: ["wan-bogon", "1785021391", "wan-admin-local", "wan-admin-external", "floating-gui-block"], aliases: ["NOVA_ADMIN_LOCAL_ENDPOINTS"],
    records: [["The VPN failed on a mobile hotspot", "incidents/vpn-hotspot-endpoint/"], ["Packets arrived but no handshake", "incidents/wireguard-handshake/"]],
    source: zoneDoc("wan"), evidence: ["cr16:02-router-forwarding.png"],
  },
  {
    slug: "lan", name: "LAN (legacy)", type: "Legacy LAN", state: "Retained from the first build",
    iface: "lan", device: "vtnet1, untagged", subnet: "10.99.99.0/24", gateway: "10.99.99.1",
    addressing: "DHCP pool 10.99.99.100–10.99.99.199",
    purpose: "The original untagged network from the first pfSense build. It is not one of the five VLANs. Removing it is still an open item.",
    systems: [["NOVA-FW01", "systems/nova-fw01/"]],
    entry: "Untagged frames on the trunk arrive here. No current lab system is documented on this network.",
    scope: "Two broad allow rules (IPv4 and IPv6). The automatic anti-lockout exception, which also allowed management from LAN, was found in the loaded rules and disabled; the shared floating rule now blocks the firewall's web admin from LAN.",
    notes: ["IPv6 gateway entries are disabled, so the saved IPv6 allow rule does not show that IPv6 works."],
    rules: ["floating-gui-block", "0100000101", "0100000102"], aliases: [],
    records: [], source: zoneDoc("lan"),
  },
  {
    slug: "mgmt", name: "MGMT", type: "VLAN", vlan: 10, state: "In use",
    iface: "opt1", device: "vtnet1.10 · VLAN 10", subnet: "10.10.10.0/24", gateway: "10.10.10.1 (pfSense)",
    addressing: "DHCP pool 10.10.10.100–10.10.10.199; Proxmox uses the fixed address 10.10.10.2 on vmbr1.10",
    purpose: "The management network. It gives approved administrators a separate route to the Proxmox and firewall management services.",
    systems: [["NOVA-PROX01 management (10.10.10.2)", "systems/nova-prox01/#management"], ["NOVA-FW01 (10.10.10.1)", "systems/nova-fw01/"]],
    entry: "Administrator VPN requests are checked on VPN_ADMIN when they arrive, then routed into VLAN 10. The MGMT rules below apply only to traffic that starts on VLAN 10. Proxmox's own host firewall checks each connection again.",
    scope: "Employees are kept out: CLIENT blocks the whole MGMT network and the employee VPN blocks it through the protected-networks list. The administrator VPN may reach pfSense HTTPS, Proxmox SSH and the Proxmox web UI.",
    notes: ["Proxmox keeps its legacy home-network address and default route; only the management service path moved to VLAN 10."],
    rules: ["floating-gui-block", "1782219128", "1782218985"], aliases: [],
    records: [["Employee PC could reach firewall admin", "incidents/firewall-management-exposure/"], ["Proxmox web UI outage", "incidents/proxmox-webgui-outage/"]],
    source: zoneDoc("mgmt"),
  },
  {
    slug: "infra", name: "INFRA", type: "VLAN", vlan: 20, state: "In use",
    iface: "opt2", device: "vtnet1.20 · VLAN 20", subnet: "10.10.20.0/24", gateway: "10.10.20.1",
    addressing: "DHCP pool 10.10.20.100–10.10.20.199; the three servers use fixed addresses",
    purpose: "The server network. Both domain controllers and the file server live here, so staff reach shared services through the firewall.",
    systems: [["NOVA-DC01 · 10.10.20.10", "systems/nova-dc01/"], ["NOVA-DC02 · 10.10.20.11", "systems/nova-dc02/"], ["NOVA-FILES01 · 10.10.20.20", "systems/nova-files01/"]],
    entry: "Requests from CLIENT and the two VPNs are routed in by pfSense. Traffic between two servers on VLAN 20 is switched on the Proxmox bridge and never reaches pfSense.",
    scope: "One broad IPv4 allow lets the servers start connections anywhere. A later logged rule blocks the firewall's own web admin from INFRA.",
    rules: ["infra-gui-block", "1782219676"], aliases: ["NOVA_DOMAIN_CONTROLLERS", "Approved RDP servers"],
    records: [["Three servers, one subnet", "incidents/fileserver-subnet/"], ["DC01 lost its route after the move to VLAN 20", "incidents/dc01-vlan-migration/"], ["DC02 could not reach DC01", "incidents/dc02-cannot-reach-dc01/"]],
    source: zoneDoc("infra"),
  },
  {
    slug: "app", name: "APP", type: "VLAN", vlan: 30, state: "Configured · no workload",
    iface: "opt3", device: "vtnet1.30 · VLAN 30", subnet: "10.10.30.0/24", gateway: "10.10.30.1",
    addressing: "DHCP pool 10.10.30.100–10.10.30.199",
    purpose: "Reserved for future application servers. Nothing is deployed in it yet.",
    systems: [["NOVA-FW01", "systems/nova-fw01/"]],
    entry: "Nothing currently sends traffic from this network.",
    scope: "Its one IPv4 allow-to-any rule is broad. Restricting it is future work. The employee VPN cannot enter it (protected-networks list).",
    rules: ["floating-gui-block", "1782219739"], aliases: ["NOVA_PROTECTED_NETWORKS"], records: [], source: zoneDoc("app"),
  },
  {
    slug: "client", name: "CLIENT", type: "VLAN", vlan: 40, state: "In use",
    iface: "opt4", device: "vtnet1.40 · VLAN 40", subnet: "10.10.40.0/24", gateway: "10.10.40.1",
    addressing: "DHCP pool 10.10.40.100–10.10.40.199; NOVA-CLIENT is 10.10.40.100",
    purpose: "The employee network. The office PC needs company files and sign-in while the management tools stay out of reach.",
    systems: [["NOVA-CLIENT · 10.10.40.100", "systems/nova-client/"]],
    entry: "The PC's virtual adapter sits on vmbr1 with VLAN tag 40, so its traffic reaches pfSense on VLAN 40 and is routed from there.",
    scope: "The first two CLIENT rules block the firewall's web admin ports and the whole MGMT network; the third allows the remaining IPv4 traffic. After the change the PC still found servers by name, signed in, opened shared files and used the internet.",
    rules: ["floating-gui-block", "1795199640", "1795195682", "1782219813"], aliases: ["NOVA_PFSENSE_GUI_PORT"],
    records: [["Employee PC could reach firewall admin", "incidents/firewall-management-exposure/"], ["The firewall recovery exercise", "case-studies/console/"]],
    source: zoneDoc("client"), evidence: ["subnet-vlan40-positive"],
  },
  {
    slug: "dmz", name: "DMZ", type: "VLAN", vlan: 50, state: "Configured · no workload",
    iface: "opt5", device: "vtnet1.50 · VLAN 50", subnet: "10.10.50.0/24", gateway: "10.10.50.1",
    addressing: "DHCP pool 10.10.50.100–10.10.50.199",
    purpose: "Reserved for future services that face the internet. Nothing is deployed in it yet, and nothing is published.",
    systems: [["NOVA-FW01", "systems/nova-fw01/"]],
    entry: "Nothing currently sends traffic from this network; there are no port forwards to it.",
    scope: "Its IPv4 allow-to-any rule is broad. Tighter rules, and testing a public-facing service, are future work.",
    rules: ["floating-gui-block", "1782219839"], aliases: ["NOVA_PROTECTED_NETWORKS"], records: [], source: zoneDoc("dmz"),
  },
  {
    slug: "vpn_remote", name: "VPN_REMOTE", type: "WireGuard tunnel", state: "In use",
    iface: "opt6", device: "tun_wg0 · WireGuard, not a VLAN", subnet: "10.10.60.0/24", gateway: "10.10.60.1",
    addressing: "No DHCP; each peer has a fixed tunnel address: 10.10.60.10 (first test laptop) and 10.10.60.11 (NOVA-LAP01)",
    purpose: "The employee VPN. A remote laptop uses this encrypted tunnel to sign in and open company files from outside the lab.",
    systems: [["NOVA-LAP01 · 10.10.60.11", "systems/nova-lap01/"], ["NOVA-FW01", "systems/nova-fw01/"]],
    entry: "Outer UDP 51820 arrives on WAN. After WireGuard accepts the peer's key, the inner packets are checked here.",
    scope: "Allowed: ping to the tunnel gateway, directory and DNS services on both domain controllers, and SMB from NOVA-LAP01 to FILES01 only. Blocked: other INFRA traffic (RDP and WinRM included) and every protected network, including management.",
    notes: ["A later screenshot shows the full seven-rule order on this interface, with the NOVA-LAP01 file rule fifth, above the two blocks."],
    rules: ["floating-gui-block", "1785000680", "1785002175", "1785019484", "1785019750", "lap01-smb", "1785020072", "1785020180"],
    aliases: ["NOVA_DOMAIN_CONTROLLERS", "NOVA_AD_TCP_PORTS", "NOVA_AD_UDP_PORTS", "NOVA_PROTECTED_NETWORKS"],
    records: [["WireGuard: the employee tunnel", "learn/wireguard/#employee-tunnel"], ["Remote laptop onboarding", "changes/CR-A/"], ["The VPN failed on a mobile hotspot", "incidents/vpn-hotspot-endpoint/"]],
    source: zoneDoc("vpn_remote"), evidence: ["cra:smb-rule-position-5"],
  },
  {
    slug: "vpn_admin", name: "VPN_ADMIN", type: "WireGuard tunnel", state: "In use",
    iface: "Assigned tunnel interface (identifier not recorded)", device: "tun_wg1 · WireGuard, not a VLAN", subnet: "10.10.70.0/24", gateway: "10.10.70.1",
    addressing: "No DHCP; two administrator peers: 10.10.70.10 (local administrator peer) and 10.10.70.11 (main administrator laptop)",
    purpose: "The administrator VPN, separate from the employee VPN. It is the only tested path to the management services.",
    systems: [["NOVA-PROX01 management", "systems/nova-prox01/#management"], ["NOVA-FW01", "systems/nova-fw01/"], ["NOVA-DC01", "systems/nova-dc01/"], ["NOVA-DC02", "systems/nova-dc02/"], ["NOVA-FILES01", "systems/nova-files01/"]],
    entry: "Outer UDP 51821 arrives on WAN. After WireGuard accepts the peer's key, the inner packets are checked here, then routed to MGMT or INFRA.",
    scope: "Allowed: ping to the tunnel gateway, pfSense HTTPS, Proxmox SSH and web UI, and RDP to the three Windows servers. Everything else hits a logged final block. Each server and Proxmox also check the connection with their own host firewall.",
    notes: ["The shared floating block of the firewall's web admin deliberately excludes this interface."],
    rules: ["admin-ping", "admin-pfsense-https", "admin-proxmox", "admin-rdp", "admin-final-block"], aliases: ["Administrator peers", "Approved RDP servers"],
    records: [["WireGuard: the administrator tunnel", "learn/wireguard/#admin-tunnel"], ["Securing remote access", "case-studies/secure-remote-access/"]],
    source: ["Administrator VPN in the engineering journal", ch(5)], evidence: ["cr16:diagram-01-network.png"],
  },
];
export const interfaceBySlug = (slug: string) => interfaces.find((i) => i.slug === slug);

/* ------------------------------------------------------------------ network services (actual FW01 settings) */

export type ServiceRow = { id: string; name: string; purpose: string; items: string[]; links: Link[]; evidence?: string[] };
export const networkServices: ServiceRow[] = [
  { id: "bridges", name: "Bridges, trunk and tags", purpose: "How the VLANs exist inside one computer.",
    items: ["Physical Windows host → VMware Workstation → NOVA-PROX01 (Proxmox) → the lab's virtual machines", "<code>vmbr0</code>: the outside bridge on <code>nic0</code>; it carries the pfSense WAN adapter. Proxmox's legacy home-network address and default route are still on this bridge.", "<code>vmbr1</code>: an internal VLAN-aware bridge with no physical NIC. pfSense's <code>vtnet1</code> is the trunk; each guest adapter is tagged for one VLAN (DC01, DC02 and FILES01 tag 20, NOVA-CLIENT tag 40).", "<code>vmbr1.10</code>: the Proxmox management address 10.10.10.2 on VLAN 10. It is an address on the host, not a second router.", "A VLAN is a layer-2 boundary and a subnet is a layer-3 boundary; matching numbers (VLAN 40, 10.10.40.0/24) are a convention."],
    links: [["Virtual bridge in the glossary", "glossary/#virtual-bridge"], ["NOVA-PROX01 bridges", "systems/nova-prox01/#bridges"], ["Every VLAN went silent: double tagging", "incidents/vlan-double-tagging/"]] },
  { id: "gateways", name: "Gateways and routing", purpose: "Where each network sends traffic it cannot deliver itself.",
    items: ["Each internal network uses pfSense's .1 address as its gateway.", "<code>WAN_DHCP</code> is the enabled IPv4 gateway; <code>WAN_DHCP6</code> and <code>LAN_DHCP6</code> are disabled.", "The WAN default gateway stayed explicit when the VPN interfaces were added, so a tunnel never became the default route.", "Proxmox has a specific return route to the administrator VPN (10.10.70.0/24) through pfSense instead of a changed default gateway."],
    links: [["Subnet and gateway in the glossary", "glossary/#subnet"], ["Original NAT and gateway record", "reference/explore/network/NAT_AND_GATEWAYS/"]] },
  { id: "nat", name: "NAT and port forwarding", purpose: "How addresses are translated at each edge.",
    items: ["pfSense: automatic outbound NAT, no manual outbound entries and no port-forward rules.", "The home router holds the public IPv4 and forwards exactly two UDP ports to the pfSense WAN: 51820 (employee VPN) and 51821 (administrator VPN). Independent port sharing is off.", "No management or file service is forwarded. Direct public TCP 8006, 22, 3389, 445 and 443 probes failed.", "A successful handshake from a mobile network showed the forwarded UDP path was reachable; NAT itself is not authentication."],
    links: [["NAT in the glossary", "glossary/#nat"], ["NOVA-FW01 NAT", "systems/nova-fw01/#nat"]], evidence: ["cr16:02-router-forwarding.png"] },
  { id: "dhcp", name: "DHCP", purpose: "Address pools handed out by pfSense.",
    items: ["Six enabled pools, .100–.199 on LAN, MGMT, INFRA, APP, CLIENT and DMZ.", "The servers and Proxmox use fixed addresses; NOVA-CLIENT is 10.10.40.100.", "The two WireGuard tunnels have no DHCP; each peer has a fixed /32 tunnel address.", "A configured pool does not mean the pool currently has clients."],
    links: [["DHCP in the glossary", "glossary/#dhcp"], ["Original DHCP record", "reference/explore/network/DHCP/"]] },
  { id: "dns-resolver", name: "DNS resolver", purpose: "How names are answered on the lab networks.",
    items: ["pfSense runs the Unbound resolver.", "Domain override: <code>nova.corp</code> → NOVA-DC01 (10.10.20.10). DC02 is not a second override target.", "The resolver access list allows the employee VPN (10.10.60.0/24).", "Domain members ask the domain controllers directly; their DNS settings are on each machine page."],
    links: [["DNS in the glossary", "glossary/#dns"], ["DNS on NOVA-DC01", "systems/nova-dc01/#dns"], ["NOVA-CLIENT DNS settings", "systems/nova-client/#dns-client"]] },
  { id: "ddns", name: "Dynamic DNS", purpose: "Keeps the VPN name pointing at the home connection.",
    items: ["pfSense's built-in Cloudflare client updates one A record on WAN, using automatic check-IP mode because the WAN address is private.", "DNS only: Cloudflare does not proxy the WireGuard traffic, which goes straight to the home router.", "TTL 300 seconds. The API token is limited to one zone with DNS edit and zone read rights. The hostname and token are not published.", "A forced update returned success and the name resolved to the observed public address. A real change of the provider's address was not tested."],
    links: [["DDNS in the glossary", "glossary/#ddns"], ["NOVA-FW01 Dynamic DNS", "systems/nova-fw01/#ddns"]], evidence: ["cr16:diagram-03-ddns.png"] },
];

/* ------------------------------------------------------------------ firewall rules */

export type RuleTest = { state: "Recorded test" | "Recorded configuration" | "Configured; connection not verified"; text: string; links?: Link[] };
export type CatalogueRule = {
  id: string; iface: string; layer: "Saved" | "Later" | "Automatic";
  position: string; action: "Pass" | "Block"; family: string; protocol: string;
  source: string; destination: string; ports: string; aliases: string[]; logging: string;
  title: string; purpose: string; example: string; relation: string;
  tests: RuleTest[]; evidence?: string[]; links: Link[]; sources: Link[]; recordedName?: string; trackerId?: string;
};

const savedSource = (r: Rule): Link[] => [["Original saved rule record", "reference/explore/network/rules/" + r.id + "/"], ["Complete saved rule inventory", "reference/explore/network/RULES/"]];
const configured = (text = "Saved in the configuration; no connection through this rule was recorded on its own."): RuleTest => ({ state: "Configured; connection not verified", text });

type SavedDetail = { purpose: string; relation: string; tests: RuleTest[]; evidence?: string[]; links?: Link[] };
const savedDetail: Record<string, SavedDetail> = {
  "1785021391": {
    purpose: "Lets employee WireGuard packets reach the firewall's tunnel listener on UDP 51820. It opens the listener only; WireGuard still needs a registered key.",
    relation: "The home router forwards UDP 51820 to the WAN address first; that forwarding lives on the router, not in pfSense NAT. Two later rules for the administrator port 51821 sit below this one.",
    tests: [{ state: "Recorded test", text: "From a phone hotspot, NOVA-LAP01 completed a handshake through the router's public address on UDP 51820 once its endpoint was corrected. No rule changed.", links: [["Hotspot investigation", "incidents/vpn-hotspot-endpoint/"]] }, { state: "Recorded test", text: "Earlier, packets reached pfSense on this port but no handshake completed until the stored peer key was corrected.", links: [["Handshake investigation", "incidents/wireguard-handshake/"]] }],
    evidence: ["cr16:01-wan-rules.png"],
  },
  "0100000101": { purpose: "Lets any device on the original untagged LAN start IPv4 connections to anywhere. It places no limit on destination or port.", relation: "Nothing above it on LAN except the later shared block of the firewall's web admin. The automatic anti-lockout exception was disabled after the administrator path was proven.", tests: [configured("No LAN device is documented, so no connection through this rule was recorded.")] },
  "0100000102": { purpose: "The IPv6 twin of the legacy LAN allow rule.", relation: "IPv6 gateway entries are disabled, so this saved rule does not show that IPv6 routing works.", tests: [configured("IPv6 exposure has not been fully validated.")] },
  "1782219128": { purpose: "Lets devices on MGMT reach the gateway address 10.10.10.1 on any port.", relation: "Applies only to traffic that starts on MGMT; administrator VPN traffic is checked on VPN_ADMIN instead. The later shared floating rule blocks TCP 80 and 443 to the firewall itself before this rule is read.", tests: [configured()] },
  "1782218985": { purpose: "Lets devices on MGMT start IPv4 connections to any network.", relation: "Proxmox's management address is on MGMT. Replies to an administrator session return through the existing state, so they do not need this rule.", tests: [configured()] },
  "1782219676": { purpose: "Lets the servers on INFRA start IPv4 connections to any network, for example an update download.", relation: "A workstation opening a file starts on CLIENT and is checked there. Traffic between two servers on VLAN 20 never reaches this rule. A later logged rule blocks the firewall's web admin from INFRA.", tests: [configured("Before an INFRA allow rule existed, DC01 lost its route after moving to VLAN 20.")], links: [["DC01 VLAN move investigation", "incidents/dc01-vlan-migration/"]] },
  "1782219739": { purpose: "Lets a future application server contact any network on any port.", relation: "No workload is deployed on APP; the rule is broad and restricting it is future work.", tests: [configured("No application workload exists on this network.")] },
  "1795199640": {
    purpose: "Stops employee PCs opening the firewall's own web admin on TCP 80 or 443. Ordinary HTTPS websites have a different destination and still work.",
    relation: "First on CLIENT, so it is read before the general CLIENT allow. A later shared floating rule now covers the same ports on most interfaces.",
    tests: [{ state: "Recorded test", text: "From NOVA-CLIENT, Test-NetConnection 10.10.40.1 -Port 443 returned False after the rule order was corrected; sign-in, DNS, files and the internet still worked.", links: [["Management exposure investigation", "incidents/firewall-management-exposure/"]] }],
  },
  "1795195682": {
    purpose: "Keeps workstations off the whole management network, VLAN 10.",
    relation: "Second on CLIENT, ahead of the general allow, so a request from NOVA-CLIENT to Proxmox stops here.",
    tests: [{ state: "Recorded test", text: "After the firewall recovery exercise, Proxmox port 8006 was denied from 10.10.40.100 while DNS and the IT share worked.", links: [["Firewall recovery exercise", "case-studies/console/"]] }],
    evidence: ["cr16:15-business-regression.png"],
  },
  "1782219813": {
    purpose: "Lets the remaining workstation traffic through: DNS, sign-in, file sharing and the internet.",
    relation: "Only reached after the two blocks above. The file server then checks which folders the employee may open.",
    tests: [{ state: "Recorded test", text: "After the management fix, NOVA-CLIENT still reached FILES01 on TCP 445, signed in and resolved names. After the recovery exercise, nova-files01.nova.corp resolved to 10.10.20.20 and the IT share opened.", links: [["Management exposure investigation", "incidents/firewall-management-exposure/"], ["Moyo's folder results", "people/moyo/"]] }],
  },
  "1782219839": { purpose: "Lets a future DMZ server start connections to any destination.", relation: "Outbound permission only; it does not publish anything to the internet, and there are no port forwards to the DMZ.", tests: [configured("No DMZ workload exists.")] },
  "1785000680": { purpose: "Lets a connected employee laptop ping its tunnel gateway, 10.10.60.1.", relation: "A reply shows the tunnel carries traffic; it says nothing about which services are allowed.", tests: [{ state: "Recorded test", text: "From the home network, NOVA-LAP01 had a handshake and 4 of 4 gateway pings through the tunnel.", links: [["Remote laptop onboarding", "changes/CR-A/"]] }] },
  "1785002175": {
    purpose: "Lets the employee VPN reach the directory services on both domain controllers over the listed TCP ports.",
    relation: "Destination and ports come from two aliases. FILES01 is not in the destination list, which is why file sharing needed its own later rule.",
    tests: [{ state: "Recorded test", text: "From a phone hotspot, ports 53, 88, 135, 389, 445, 464 and 3268 were reachable on both controllers, 14 of 14. Firewall logs show TCP 445 to DC02 passing under this rule. The alias port list itself was not re-enumerated.", links: [["Remote laptop", "systems/nova-lap01/"]] }],
    evidence: ["cra:hotspot-14-of-14-tcp", "cra:smb-block-logs"],
  },
  "1785019484": { purpose: "Lets the employee VPN ask both domain controllers for DNS, Kerberos, time and LDAP over UDP.", relation: "Pairs with the TCP rule above; both use the same destination alias.", tests: [configured("Sign-in and time sync were checked from outside the lab, but the records do not separate which UDP requests matched this rule.")] },
  "1785019750": { purpose: "Lets a remote employee ping DC01 and DC02.", relation: "A reply shows the server is reachable, not that sign-in will work.", tests: [configured()] },
  "1785020072": {
    purpose: "Blocks every other employee-VPN request to the server network once the directory exceptions above have been read.",
    relation: "Fifth in the saved list. The later NOVA-LAP01 file rule was placed directly above it so SMB to FILES01 matches first.",
    tests: [{ state: "Recorded test", text: "Before the file rule, TCP 445 from 10.10.60.11 to FILES01 was blocked by this rule in the logs. RDP (3389) and WinRM (5985) attempts were blocked here too. Later, employee TCP 3389 to all three servers failed with 15 drops logged on VPN_REMOTE.", links: [["Remote laptop", "systems/nova-lap01/"]] }],
    evidence: ["cra:smb-block-logs", "cra:rdp-winrm-blocked-logs"],
  },
  "1785020180": {
    purpose: "Keeps remote employees off the protected networks: management, applications, workstations, the DMZ, the legacy LAN and the home network.",
    relation: "Last on VPN_REMOTE. A request to Proxmox management from the employee tunnel matches here.",
    tests: [{ state: "Recorded test", text: "In a controlled test, 10.10.10.1/32 was briefly routed into the employee tunnel. The TCP 443 test from 10.10.60.11 failed and pfSense logged SYN drops matching this rule. The temporary route was then removed.", links: [["WireGuard: employee denied", "learn/wireguard/#employee-denied"]] }],
  },
};

const toCatalogue = (r: Rule): CatalogueRule => {
  const d = savedDetail[r.id];
  const count = savedRules.filter((x) => x.zone === r.zone).length;
  return {
    id: r.id, iface: r.zone, layer: "Saved", position: `${r.order} of ${count} in the saved list`,
    action: r.action === "BLOCK" ? "Block" : "Pass", family: r.family, protocol: r.protocol,
    source: r.source, destination: r.destination, ports: r.ports, aliases: r.aliases, logging: "Not recorded in the saved export",
    title: ruleExamples[r.id][0], purpose: d.purpose, example: ruleExamples[r.id][1], relation: d.relation,
    tests: d.tests, evidence: d.evidence, links: [["Interface record", "network/#" + r.zone], ...(d.links ?? [])], sources: savedSource(r), trackerId: r.id,
  };
};

const later: CatalogueRule[] = [
  {
    id: "floating-gui-block", iface: "floating", layer: "Later", position: "Floating, quick: read before each interface's own list",
    action: "Block", family: "IPv4 and IPv6", protocol: "TCP", source: "Any source arriving on WAN, LAN, MGMT, APP, CLIENT, DMZ or VPN_REMOTE", destination: "This firewall (self)", ports: "80, 443", aliases: [], logging: "Not stated",
    title: "Keep the firewall's web admin off every ordinary network", purpose: "Blocks the firewall's own web admin from every interface except the administrator VPN, whichever pfSense address is targeted.",
    example: "An employee on the hotspot VPN types the firewall's address into a browser. The request stops here before VPN_REMOTE's own rules are read.",
    relation: "VPN_ADMIN is excluded so its HTTPS permit works; INFRA keeps its own dedicated block. It does not touch ordinary HTTPS websites, DNS or the WireGuard ports.",
    tests: [{ state: "Recorded test", text: "From the administrator laptop: pfSense 10.10.10.1:443 and Proxmox 8006 and 22 were True through the tunnel; the firewall's WAN address on TCP 443 over Wi-Fi was False. The firewall log for that one probe was not captured." }, { state: "Recorded test", text: "After the anti-lockout exception was disabled, the loaded rules showed the new blocks and no anti-lockout match." }],
    links: [["NOVA-FW01 management isolation", "systems/nova-fw01/#management"]], sources: [["Management isolation in the journal", ch(7)]], recordedName: "CR-016 floating web-admin block",
  },
  {
    id: "wan-bogon", iface: "wan", layer: "Automatic", position: "1 of 4 in the later WAN screenshot",
    action: "Block", family: "IPv4", protocol: "Any", source: "Reserved / not assigned by IANA", destination: "Any", ports: "Any", aliases: [], logging: "Not stated",
    title: "Drop traffic from unassigned address ranges", purpose: "An automatic rule created by the WAN interface's bogon option. It drops packets claiming to come from address ranges that are not assigned on the internet.",
    example: "A packet arriving on WAN from an unassigned range is dropped before any WireGuard rule is read.",
    relation: "Generated by an interface setting, which is why it was not among the 17 explicit rules of the saved export.",
    tests: [{ state: "Recorded configuration", text: "Shown at the top of the WAN rule list in the later screenshot." }], evidence: ["cr16:01-wan-rules.png"],
    links: [], sources: [["WAN rules in the journal", ch(9)]], recordedName: "Block bogon networks",
  },
  {
    id: "wan-admin-local", iface: "wan", layer: "Later", position: "3 of 4 in the later WAN screenshot",
    action: "Pass", family: "IPv4", protocol: "UDP", source: "NOVA_ADMIN_LOCAL_ENDPOINTS", destination: "WAN address", ports: "51821", aliases: ["NOVA_ADMIN_LOCAL_ENDPOINTS"], logging: "Logged",
    title: "Let approved local devices start the administrator VPN", purpose: "Lets the administrator WireGuard listener receive packets from the approved local endpoints only.",
    example: "The administrator laptop at home connects to the private WAN address on UDP 51821.",
    relation: "The original, local-only entrance to the administrator tunnel. The external rule below was added later; the employee rule on 51820 is unchanged.",
    tests: [{ state: "Recorded test", text: "The main administrator peer (10.10.70.11) had a recent handshake, 4 of 4 gateway pings and HTTPS to pfSense through the tunnel; ordinary internet stayed on Wi-Fi. The local peer 10.10.70.10 also worked." }],
    evidence: ["cr16:01-wan-rules.png"], links: [["WireGuard: administrator tunnel", "learn/wireguard/#admin-tunnel"]], sources: [["Administrator tunnel in the journal", ch(5)]], recordedName: "CR-016 Allow inbound admin WireGuard",
  },
  {
    id: "wan-admin-external", iface: "wan", layer: "Later", position: "4 of 4 in the later WAN screenshot",
    action: "Pass", family: "IPv4", protocol: "UDP", source: "Any address outside the home network (inverted match; subnet withheld)", destination: "WAN address", ports: "51821", aliases: [], logging: "Logged",
    title: "Let the administrator VPN connect from outside", purpose: "Lets the administrator WireGuard listener receive packets that come from outside the home network.",
    example: "On a mobile hotspot, the administrator laptop sends UDP 51821 to the home router, which forwards it to pfSense.",
    relation: "Matching “not the home network” is not an identity check; WireGuard keys remain mandatory. Once the tunnel is up, every inner request is checked on VPN_ADMIN.",
    tests: [{ state: "Recorded test", text: "From a mobile hotspot: a fresh handshake, traffic both ways, and pfSense 443, Proxmox 8006 and Proxmox 22 all True from 10.10.70.11." }, { state: "Recorded test", text: "An unregistered key claiming the same tunnel address got no handshake and could not reach TCP 443." }],
    evidence: ["cr16:03-external-handshake.png", "cr16:04-external-management.png"], links: [["WireGuard: administrator tunnel", "learn/wireguard/#admin-tunnel"]], sources: [["External access in the journal", ch(9)]], recordedName: "CR-016 Allow external admin WireGuard",
  },
  {
    id: "infra-gui-block", iface: "infra", layer: "Later", position: "Position relative to the INFRA allow rule not recorded",
    action: "Block", family: "Not stated", protocol: "TCP", source: "INFRA", destination: "This firewall (self)", ports: "80, 443", aliases: [], logging: "Logged",
    title: "Keep servers out of the firewall's web admin", purpose: "Stops the servers on VLAN 20 from opening the firewall's own web admin, and logs the attempt.",
    example: "A request from a domain controller to the firewall's web page is logged and refused.",
    relation: "INFRA keeps this dedicated rule instead of the shared floating block.",
    tests: [configured("No connection from a server to the web admin was recorded.")],
    links: [], sources: [["Management isolation in the journal", ch(7)]],
  },
  {
    id: "lap01-smb", iface: "vpn_remote", layer: "Later", position: "5 of 7 in the later VPN_REMOTE screenshot, above the two blocks",
    action: "Pass", family: "IPv4", protocol: "TCP", source: "10.10.60.11 (NOVA-LAP01)", destination: "10.10.20.20 (FILES01)", ports: "445", aliases: [], logging: "Logged",
    title: "Let the remote laptop open company files", purpose: "One narrow exception: SMB from NOVA-LAP01 to the file server only.",
    example: "Moyo, working remotely on NOVA-LAP01, opens her IT drive. SMB to FILES01 matches here before the INFRA block below.",
    relation: "Placed directly above the INFRA block. RDP and WinRM to the same server still hit that block. The file server then checks her share and folder permissions.",
    tests: [{ state: "Recorded test", text: "SMB to FILES01 went from blocked to allowed in the logs; from the laptop, port 445 was True while 3389 and 5985 stayed False. Moyo then read and wrote in her IT folder, and four other departments were denied.", links: [["Moyo's folder results", "people/moyo/"], ["Remote laptop", "systems/nova-lap01/"]] }],
    evidence: ["cra:smb-rule-position-5", "cra:smb-before-after-logs", "cra:smb-rdp-winrm-matrix"], links: [], sources: [["Remote laptop onboarding journal", craJournal]], recordedName: "CR-A allow Nova-Lap01 to Files01",
  },
  {
    id: "admin-ping", iface: "vpn_admin", layer: "Later", position: "Order not exported",
    action: "Pass", family: "IPv4", protocol: "ICMP echo", source: "VPN_ADMIN peers", destination: "10.10.70.1 (tunnel gateway)", ports: "—", aliases: [], logging: "Not stated",
    title: "Let administrators check the tunnel gateway", purpose: "Approved peers can ping the administrator tunnel gateway.",
    example: "The administrator pings 10.10.70.1 to see that the tunnel carries traffic.", relation: "A reply proves the tunnel, not access to any service.",
    tests: [{ state: "Recorded test", text: "Four replies, 0% loss, from the main administrator peer." }], links: [], sources: [["Rule staging in the journal", ch(5)]],
  },
  {
    id: "admin-pfsense-https", iface: "vpn_admin", layer: "Later", position: "Order not exported",
    action: "Pass", family: "IPv4", protocol: "TCP", source: "VPN_ADMIN peers", destination: "pfSense management address 10.10.10.1", ports: "443", aliases: [], logging: "Not stated",
    title: "Let administrators open the firewall's web admin", purpose: "The approved path to the firewall's HTTPS management page.",
    example: "The administrator opens pfSense from a hotspot through the tunnel.",
    relation: "The first staged rule was too broad at the port level and was narrowed to 443. The shared floating block excludes this interface.",
    tests: [{ state: "Recorded test", text: "True through the tunnel at home and from a mobile hotspot; TCP 80 was denied and matching drops were logged. A TCP result is not a sign-in." }],
    evidence: ["cr16:04-external-management.png"], links: [], sources: [["Rule staging in the journal", ch(5)]],
  },
  {
    id: "admin-proxmox", iface: "vpn_admin", layer: "Later", position: "Order not exported",
    action: "Pass", family: "IPv4", protocol: "TCP", source: "VPN_ADMIN peers", destination: "Proxmox 10.10.10.2 on MGMT", ports: "22, 8006", aliases: [], logging: "Not stated",
    title: "Let administrators manage Proxmox", purpose: "SSH and the Proxmox web UI over the administrator tunnel.",
    example: "The administrator opens the Proxmox web UI on 10.10.10.2:8006.", relation: "Proxmox's own host firewall must also allow the connection.",
    tests: [{ state: "Recorded test", text: "Both ports True from a mobile hotspot via 10.10.70.11. During the firewall outage exercise 8006 failed, then worked again after recovery." }],
    evidence: ["cr16:04-external-management.png"], links: [["NOVA-PROX01 management", "systems/nova-prox01/#management"]], sources: [["Proxmox management in the journal", ch(6)]],
  },
  {
    id: "admin-rdp", iface: "vpn_admin", layer: "Later", position: "Order not exported",
    action: "Pass", family: "IPv4", protocol: "TCP", source: "VPN_ADMIN peers", destination: "Approved RDP servers: DC01, DC02, FILES01", ports: "3389", aliases: ["Approved RDP servers"], logging: "Not stated",
    title: "Let administrators use Remote Desktop", purpose: "Remote Desktop to the three Windows servers from the administrator tunnel only.",
    example: "The administrator opens Remote Desktop to NOVA-DC02.",
    relation: "Each server also has an inbound rule limited to the two administrator peer addresses, with Network Level Authentication on. UDP 3389 is not allowed.",
    tests: [{ state: "Recorded test", text: "3 of 3 True from 10.10.70.11; from the employee VPN, 3 of 3 False with drops logged." }],
    links: [["NOVA-DC01", "systems/nova-dc01/"], ["NOVA-DC02", "systems/nova-dc02/"], ["NOVA-FILES01", "systems/nova-files01/"]], sources: [["Windows administrative access in the journal", ch(8)]],
  },
  {
    id: "admin-final-block", iface: "vpn_admin", layer: "Later", position: "Last on VPN_ADMIN",
    action: "Block", family: "IPv4 and IPv6", protocol: "Any", source: "VPN_ADMIN peers", destination: "Any", ports: "Any", aliases: [], logging: "Logged",
    title: "Block everything else from the administrator VPN", purpose: "Anything the permits above do not cover is refused and logged.",
    example: "An administrator peer tries TCP 80 on the firewall: refused and logged.", relation: "Makes the administrator tunnel a list of named services, not unrestricted access.",
    tests: [{ state: "Recorded test", text: "TCP 80 was denied with matching drops in the log; optional UDP 3389 probes were denied." }], links: [], sources: [["Rule staging in the journal", ch(5)]],
  },
];

export const ruleInterfaces: { slug: string; name: string; note: string }[] = [
  { slug: "floating", name: "Floating", note: "Shared rules read before an interface's own list." },
  ...zones.map((z) => ({ slug: z.slug, name: z.name, note: z.purpose })),
  { slug: "vpn_admin", name: "VPN_ADMIN", note: "Separate tunnel for approved administrators to reach management services." },
];

export const catalogueRules: CatalogueRule[] = (() => {
  const saved = savedRules.map(toCatalogue);
  const order: Record<string, string[]> = { wan: ["wan-bogon", "1785021391", "wan-admin-local", "wan-admin-external"], vpn_remote: ["1785000680", "1785002175", "1785019484", "1785019750", "lap01-smb", "1785020072", "1785020180"], infra: ["1782219676", "infra-gui-block"] };
  const all = [...saved, ...later];
  const out: CatalogueRule[] = [];
  for (const f of ruleInterfaces) {
    const mine = all.filter((r) => r.iface === f.slug);
    const o = order[f.slug];
    out.push(...(o ? o.map((id) => mine.find((r) => r.id === id)!) : mine));
  }
  return out;
})();
export const ruleById = (id: string) => catalogueRules.find((r) => r.id === id);
export const ruleAnchor = (id: string) => "rule-" + id;
export const ruleHref = (id: string) => "network/rules/#" + ruleAnchor(id);

export const ruleCoverage = {
  saved: savedRules.length, savedPass: savedRules.filter((r) => r.action === "PASS").length, savedBlock: savedRules.filter((r) => r.action === "BLOCK").length,
  savedInterfaces: new Set(savedRules.map((r) => r.zone)).size,
  later: later.filter((r) => r.layer === "Later").length, automatic: later.filter((r) => r.layer === "Automatic").length,
  laterBy: Object.fromEntries(ruleInterfaces.map((f) => [f.slug, later.filter((r) => r.iface === f.slug && r.layer === "Later").length]).filter(([, n]) => n)),
};

/* ------------------------------------------------------------------ aliases */

export type CatalogueAlias = { slug: string; name: string; kind: string; layer: "Saved" | "Later"; members: string[]; purpose: string; memberLinks: Link[]; rules: string[]; source: Link; note?: string };
const memberLink: Record<string, Link> = { "10.10.20.10": ["NOVA-DC01", "systems/nova-dc01/"], "10.10.20.11": ["NOVA-DC02", "systems/nova-dc02/"], "10.10.20.20": ["NOVA-FILES01", "systems/nova-files01/"] };
const netLink: Record<string, Link> = { "10.10.10.0/24": ["MGMT", "network/#mgmt"], "10.10.30.0/24": ["APP", "network/#app"], "10.10.40.0/24": ["CLIENT", "network/#client"], "10.10.50.0/24": ["DMZ", "network/#dmz"], "10.99.99.0/24": ["Legacy LAN", "network/#lan"], "192.168.178.0/24": ["Home network (outside WAN)", "network/#wan"] };
const usedBy = (name: string) => catalogueRules.filter((r) => r.aliases.includes(name)).map((r) => r.id);
export const catalogueAliases: CatalogueAlias[] = [
  ...savedAliases.map((a): CatalogueAlias => ({
    slug: a.slug, name: a.name, kind: a.kind, layer: "Saved", members: a.members, purpose: a.description,
    memberLinks: a.members.map((m) => memberLink[m] ?? netLink[m]).filter(Boolean) as Link[], rules: usedBy(a.name),
    source: ["Original alias record", "reference/explore/network/aliases/" + a.name + "/"],
  })),
  { slug: "nova-admin-local-endpoints", name: "NOVA_ADMIN_LOCAL_ENDPOINTS", kind: "Host (type not shown)", layer: "Later", members: ["Withheld: the approved administrator devices' home-network addresses"], purpose: "The local devices allowed to start the administrator VPN on WAN.", memberLinks: [], rules: usedBy("NOVA_ADMIN_LOCAL_ENDPOINTS"), source: ["WAN rules in the journal", ch(9)], note: "The name is visible in the later WAN screenshot; its members are not published." },
  { slug: "administrator-peers", name: "Administrator peers", kind: "Host", layer: "Later", members: ["10.10.70.10", "10.10.70.11"], purpose: "The two approved administrator tunnel addresses (/32 each).", memberLinks: [["VPN_ADMIN", "network/#vpn_admin"]], rules: [], source: ["Administrator tunnel in the journal", ch(5)], note: "The journal describes this alias but does not publish its name or list the rules that reference it." },
  { slug: "approved-rdp-servers", name: "Approved RDP servers", kind: "Host", layer: "Later", members: ["10.10.20.10", "10.10.20.11", "10.10.20.20"], purpose: "The three Windows servers that accept Remote Desktop from the administrator VPN.", memberLinks: [memberLink["10.10.20.10"], memberLink["10.10.20.11"], memberLink["10.10.20.20"]], rules: usedBy("Approved RDP servers"), source: ["Windows administrative access in the journal", ch(8)], note: "Described in the journal; its pfSense name is not published." },
];
export const aliasByName = (name: string) => catalogueAliases.find((a) => a.name === name);
export const aliasHref = (name: string) => { const a = aliasByName(name); return a ? "network/aliases/#" + a.slug : "network/aliases/"; };

/* ------------------------------------------------------------------ checks on the network page */

export const networkChecks: Check[] = [
  { id: "check-interfaces", name: "Interface addresses", why: "Confirms each network has its pfSense gateway.", where: "pfSense shell", method: "ifconfig", expected: "WAN, LAN, the five VLAN interfaces (vtnet1.10–.50) and the WireGuard tunnels with their .1 addresses.", observed: "The earlier saved configuration recorded eight interfaces; the administrator tunnel came later.", interpretation: "Saved configuration, not a runtime reading.", state: "Recorded configuration" },
  { id: "check-loaded-rules", name: "Loaded firewall rules", why: "A saved GUI rule does not prove what pf enforces.", where: "pfSense shell", method: "pfctl -sr", expected: "The intended rules on each interface, in order.", observed: "Read during the administrator-VPN work; the new rules were loaded and no anti-lockout rule remained.", interpretation: "A complete sanitized export of this output has not been published.", state: "Recorded test", evidence: [["Management isolation in the journal", ch(7)]] },
  { id: "check-routes", name: "Routing table", why: "Confirms connected networks and the default route.", where: "pfSense shell", method: "netstat -rn -f inet", expected: "Every internal network connected, and the default route via WAN.", observed: "Inspected during discovery; the output is not published.", interpretation: "Routes alone do not show what is allowed.", state: "Suggested check" },
  { id: "check-bridges", name: "Bridge VLAN membership", why: "Shows which VLAN each guest adapter is tagged for.", where: "NOVA-PROX01 shell", method: "bridge -compressvlans vlan show", expected: "pfSense on the trunk; DC01 on vmbr1 with tag 20.", observed: "VM 100 was on both bridges and DC01 on vmbr1 with tag 20.", interpretation: "Configuration on the bridge, not a traffic test. The -c option is colour, not compression.", state: "Recorded test", evidence: [["Discovery in the journal", ch(2)]] },
  { id: "check-client-tag", name: "Workstation VLAN tag", why: "Confirms NOVA-CLIENT is placed on VLAN 40.", where: "NOVA-PROX01 shell", method: "qm config 103", expected: "net0 on vmbr1 with tag=40.", observed: "Recorded as a VirtIO adapter on vmbr1 with VLAN tag 40.", interpretation: "Placement only; firewall rules decide what it can reach.", state: "Recorded configuration", evidence: [["NOVA-CLIENT", "systems/nova-client/"]] },
  { id: "check-client-ip", name: "Workstation addressing", why: "Confirms the PC's address and gateway on CLIENT.", where: "NOVA-CLIENT", method: "ipconfig /all", expected: "10.10.40.100/24 with gateway 10.10.40.1.", observed: "Recorded as 10.10.40.100/24 with gateway 10.10.40.1.", interpretation: "Shows the address, not what the firewall allows.", state: "Recorded configuration", evidence: [["NOVA-CLIENT network settings", "systems/nova-client/"]] },
  { id: "check-business", name: "Permitted business path", why: "Employees must still reach the file server.", where: "NOVA-CLIENT", method: "Test-NetConnection 10.10.20.20 -Port 445", expected: "TcpTestSucceeded: True.", observed: "True in the regression checks after the management fix.", interpretation: "Network path only; folder permissions are checked on the file server.", state: "Recorded test", evidence: [["CLIENT allow rule", ruleHref("1782219813")]] },
  { id: "check-management-denied", name: "Management stays blocked", why: "Employees must not reach Proxmox or the firewall admin.", where: "NOVA-CLIENT", method: "Test-NetConnection 10.10.10.2 -Port 8006", expected: "TcpTestSucceeded: False.", observed: "False from 10.10.40.100 after the firewall recovery exercise.", interpretation: "Covers the tested paths only.", state: "Recorded test", evidence: [["CLIENT block rule", ruleHref("1795195682")]] },
];
