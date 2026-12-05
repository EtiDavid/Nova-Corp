# CR-016 — Privileged administrator access and management-plane isolation
**Sanitized implementation summary · 3–4 December 2026 · Conditional closure.**

This is a public summary, not the complete illustrated engineering journal. The implementation and evidence were recorded in the private engineering journal. The full sanitized publication package has been prepared separately; integration of the original public journal and screenshot assets is still pending.

## Why this change was needed
The earlier employee VPN and VLAN foundation gave employees access to approved company services, but administrators needed a distinct management path. Recovery must remain possible if the firewall itself is unavailable. The change also introduced early local health checks and protected privileged automation.

## What was implemented
- A dedicated WireGuard administrator VPN separate from the employee VPN. Approved management services were reached from an external network; direct public management ports were denied in the tested IPv4 scope. An unauthorized peer did not establish the tunnel in the controlled test.
- Proxmox management service path moved to VLAN 10. Its legacy home-network address and default route were retained; scoped host firewall rules isolate administrative service access. This is not a claim that the old address was removed or that every inter-VLAN rule is deny-by-default.
- Dynamic DNS through a DNS-only Cloudflare record, updated by pfSense. A forced update and name resolution were validated; an actual ISP address change and automatic client re-resolution were not tested.
- Independent VMware console recovery: stopping the virtual firewall interrupted normal remote Proxmox access; operator recovered the firewall via local console, and approved management and employee file access were validated. No exact recovery time or physical-host disaster recovery was measured.
- Local health monitoring on DC01, DC02, FILES01 and Proxmox. Signed PowerShell scripts under SYSTEM and Bash/systemd checks report status locally. A synthetic critical alert was tested, and the legacy DC backup monitor detected a genuine stale backup. No central monitoring or offline detection claimed.
- Privileged automation directory ACL remediation and Authenticode signing. Inherited Modify permissions for Authenticated Users created a risk for SYSTEM tasks. Selected paths were protected; only SYSTEM and Administrators retained access in the observed scope. No exploitation or full drive-root hardening claimed.
- Final configuration copy saved on independent recovery media; transferred Proxmox archive SHA-256 matched source. pfSense XML and manifest present. Integrity verification is not a full restore.

## Evidence highlights
| Test | Recorded result |
| --- | --- |
| External authorized admin VPN | Handshake and approved management connections succeeded in tested scope |
| Unauthorized peer | No handshake; management connection failed |
| Firewall outage | Remote Proxmox path unavailable; recovered through independent console |
| Windows scheduled checks | DC01, DC02, FILES01 successful local scheduler executions, Application event 1600 |
| Synthetic Windows/Linux critical alerts | Event 1602 / Linux exit 2 |
| Proxmox storage timer | Actual timer execution returned success |
| DC01 backup health alert | Last successful backup 56.94 hours old; two System State recovery versions at the time |
| DC01 backup recovery | Successful backup event 4 on 4 December 00:14:55; three catalogue versions advertise System State |
| Final off-host Proxmox archive | Destination SHA-256 comparison True |

## Outstanding scope and exceptions
INC-016A (excessive-rule exercise) was owner-deferred to 2027, not passed. DC01 backup depth is 3/7, and retention automation remains disabled pending safe review. The broader Windows root ACL finding and prior admin peer credential replacement verification remain open. Final archive restoration, complete host redundancy, centralized monitoring and comprehensive IPv6 exposure validation have not been demonstrated. The lab remains hosted on one physical computer. CR-017 preflight has begun; its hardening is not represented as implemented.

Related investigations: privileged automation permission risk and independent firewall recovery. Original operational secrets, private configuration and unreviewed evidence are excluded.
