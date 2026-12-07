/**
 * Step 9: links on incident pages that are not in the incident Markdown.
 * incidentProofPages — exact pages of the original journal where the proof sits (shown under "Engineering journal").
 * incidentFollowups — the canonical page that shows the setting the incident changed (shown under "Related").
 */
const cr008 = "pdf-journals/NovaCorp_CR-008_File_Server_Deployment_Journal.pdf#page=";
export const incidentProofPages: Record<string, [string, string][]> = {
  "fileserver-subnet": [
    ["Subnet investigation, journal page 15", cr008 + "15"],
    ["Packet-capture interpretation, page 16", cr008 + "16"],
    ["Workstation-to-DC02 test (Figure 6), page 17", cr008 + "17"],
    ["Domain trust verification, page 18", cr008 + "18"],
    ["Domain controller to file server validation, page 22", cr008 + "22"],
  ],
};
export const incidentFollowups: Record<string, [string, string][]> = {
  "wireguard-handshake": [["How the laptop connected over a phone hotspot", "changes/CR-A/"]],
  "firewall-management-exposure": [["The CLIENT firewall rules today", "network/rules/#client"]],
  "vpn-hotspot-endpoint": [["The two VPN ports on the internet side", "network/rules/#wan"]],
  "dc01-vlan-migration": [["How the server network rules changed", "network/rules/#infra"]],
  "vlan-double-tagging": [["All five VLANs in the lab", "network/"]],
  "proxmox-default-gateway": [["How the lab reaches its upstream router", "network/#wan"]],
  "dc02-cannot-reach-dc01": [["Where the directory servers sit on VLAN 20", "network/#infra"]],
  "fileserver-subnet": [["Why traffic between these servers stays on VLAN 20", "network/#infra"]],
  "file-permission-denial": [["Every recorded permission entry", "files/permissions/technical/"]],
  "missing-departmental-drive": [["How the departmental drive is delivered", "files/"]],
  "backup-target-unavailable": [["Backup and recovery", "recovery/"]],
};
