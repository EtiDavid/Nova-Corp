export const policySnapshot = "22 November 2026 Phase 2 snapshot";
export const laterPolicyDate = "3–4 December 2026";
export const firewallJournal = "journal-archive/cr-016/Journal-CR-016.html";
export const administratorZone = {
  slug: "vpn_admin",
  name: "VPN_ADMIN",
  kind: "WireGuard tunnel",
  purpose: "Separate tunnel for approved administrators to reach management services."
};

type Decision = {
  interfaces: string[];
  action: "Allow" | "Block" | "Test";
  connection: string;
  explanation: string;
  chapter: number;
};

const guiFloating = ["wan", "lan", "mgmt", "app", "client", "dmz", "vpn_remote"];
export const laterDecisions: Decision[] = [
  { interfaces: ["wan"], action: "Allow", connection: "UDP 51820 to the pfSense WAN address", explanation: "The employee VPN kept its original port. WireGuard checks the laptop’s key before accepting a connection.", chapter: 9 },
  { interfaces: ["wan"], action: "Allow", connection: "UDP 51821 to the pfSense WAN address", explanation: "The administrator VPN already accepted local requests. A new rule allows and logs IPv4 requests from outside the home network. Once the tunnel opens, VPN_ADMIN checks each request inside it.", chapter: 9 },
  { interfaces: guiFloating, action: "Block", connection: "TCP 80 and 443 to pfSense itself, IPv4 and IPv6", explanation: "This shared rule runs before the normal list. It stops attempts to open the firewall settings. It leaves secure websites elsewhere and incoming VPN connections alone.", chapter: 7 },
  { interfaces: ["infra"], action: "Block", connection: "TCP 80 and 443 to pfSense itself", explanation: "A separate rule stops servers from opening the firewall settings and logs the attempt.", chapter: 7 },
  { interfaces: ["vpn_remote"], action: "Test", connection: "What employees could reach over the VPN", explanation: "Staff tests recorded a Proxmox management denial and TCP 3389 failures to all three Windows servers. The approved IT share still worked and Finance was denied.", chapter: 8 },
  { interfaces: ["vpn_admin"], action: "Allow", connection: "ICMP echo to the administrator tunnel gateway", explanation: "Approved peers can check the tunnel gateway with ping.", chapter: 5 },
  { interfaces: ["vpn_admin"], action: "Allow", connection: "TCP 443 to the pfSense management interface", explanation: "Approved peers can open the firewall’s HTTPS management page. The shared block on other networks excludes this tunnel.", chapter: 7 },
  { interfaces: ["vpn_admin"], action: "Allow", connection: "TCP 22 and 8006 to Proxmox on MGMT", explanation: "The approved path carries SSH and the Proxmox web UI. The Proxmox host firewall checks access as well.", chapter: 6 },
  { interfaces: ["vpn_admin"], action: "Allow", connection: "TCP 3389 to DC01, DC02 and FILES01", explanation: "The scoped Windows rules accept Remote Desktop from approved administrator peer addresses. The main administrator laptop reached all three in the TCP test.", chapter: 8 },
  { interfaces: ["vpn_admin"], action: "Block", connection: "Other traffic at the logged final block", explanation: "The final block is recorded for IPv4 and IPv6 on VPN_ADMIN. UDP 3389 was outside the approved RDP transport.", chapter: 5 }
];

// Examples illustrate the saved match criteria. Only journalled checks are labelled as tests.
export const ruleExamples: Record<string, [string, string]> = {
  "1785021391": ["Start an employee VPN connection", "The upstream router forwards UDP 51820 to pfSense. This rule lets WireGuard receive the request. The laptop still needs a recognised key before it can send traffic through the tunnel."],
  "0100000101": ["Let legacy devices start IPv4 connections", "A device on the original LAN could request a website or an internal service. This entry placed no limit on the destination or port."],
  "0100000102": ["Let legacy devices start IPv6 connections", "An IPv6 request from the old LAN matched this broad rule. It still needed a working IPv6 route to reach its destination."],
  "1782219128": ["Reach the management gateway", "A request arriving on MGMT for its own gateway, 10.10.10.1, matched this entry regardless of the source address. Later restrictions protect the firewall’s web page."],
  "1782218985": ["Let devices on MGMT reach other networks", "A management device could start an IPv4 connection to a server. An employee workstation starts on CLIENT, so its request is checked against a different list."],
  "1782219676": ["Let servers start outbound connections", "A server on INFRA could request an update across the firewall. A workstation opening a file starts on CLIENT and follows the CLIENT rules instead."],
  "1782219739": ["Allow traffic from the application network", "A future application server could contact other networks on any IPv4 port. This network was set aside for applications and had no documented workload."],
  "1795199640": ["Keep employees out of the firewall settings", "When an employee opens the firewall’s own web page, this rule stops the request on TCP 80 or 443. Visiting an ordinary HTTPS website has a different destination."],
  "1795195682": ["Keep workstations off the management network", "A request from NOVA-CLIENT to the Proxmox web page on VLAN 10 stops here, before the general allow rule can apply."],
  "1782219813": ["Let other workstation traffic through", "A request for files on NOVA-FILES01 uses TCP 445 on VLAN 20. It passes the two earlier checks. The file server then checks which folders the employee may open."],
  "1782219839": ["Allow connections from the reserved DMZ", "A future server in this area could start an IPv4 connection to any destination. This outgoing permission does not publish a website on the internet."],
  "1785000680": ["Check that the employee tunnel responds", "A laptop connected by VPN can ping 10.10.60.1. A reply tells the employee that the gateway is reachable. File access needs a separate check."],
  "1785002175": ["Reach directory services over TCP", "An employee laptop can contact either directory server on the listed TCP ports. For example, TCP 389 lets it look up directory information. The destination list excludes the file server."],
  "1785019484": ["Find company services over UDP", "A laptop can ask DC01 or DC02 for the address of the file server using UDP 53. The reply gives the laptop an address. Opening a file is a separate request."],
  "1785019750": ["Check whether the directory servers respond", "A remote employee can ping DC01 and DC02. A reply shows that the server is reachable, but it does not tell the employee whether sign-in will work."],
  "1785020072": ["Stop other employee VPN traffic to INFRA", "The earlier exceptions cover the directory servers. In this November list, a request to FILES01 would stop here. Later tests show file sharing worked after changes to remote access."],
  "1785020180": ["Keep remote employees off protected networks", "The protected list includes management, applications, workstations, the DMZ, the old LAN and the upstream home network. A request to the Proxmox management address matches this block."]
};
