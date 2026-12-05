# CR-016 — Privileged administrative VPN and management-plane firewall isolation

**Nova Corp Enterprise Lab | Engineering journal | Public technical edition**  
**Execution:** 30 November–3 December 2026 · **Recovery follow-up:** 4 December 2026  
**Status:** Conditional implementation closure · Locked roadmap v4, SEC-016  
**Environment:** Simulated enterprise infrastructure, not an employer production network.

## Reading guide

This journal is both a change record and a study guide. It explains the problem, the design, the implementation, the meaningful tests, failures, recovery procedures and limitations. The private chronological engineering journal remains the detailed source of truth. This public edition preserves technical decisions and results while withholding live public addresses, DNS names, key material, account identifiers and sensitive configuration exports. Screenshots are actual lab captures, cropped or permanently masked for publication; architecture diagrams are explanatory, not additional test evidence. Internal isolated lab addresses are retained to make routing and firewall examples understandable. Commands marked **planned**, **illustrative** or **future** must not be interpreted as executed tests. No credentials or raw configuration backups are included.

### Contents

1. Executive summary and business objective
2. Starting environment and network architecture
3. Recovery readiness and independent backup
4. Management-plane design and access policy
5. Dedicated administrator WireGuard tunnel
6. Proxmox management interface and host firewall
7. pfSense management-plane firewall isolation
8. Windows administrative access and RDP
9. External VPN access, NAT and public exposure
10. Dynamic DNS with Cloudflare
11. Independent console recovery and incident exercises
12. Windows infrastructure monitoring and troubleshooting
13. Authenticode signing and privileged NTFS security
14. Scheduled Windows monitoring and Linux storage monitoring
15. Legacy backup automation and actual DC01 recovery
16. Final configuration archive and recovery evidence
17. Validation, remaining risk and acceptance
18. Operator runbook, command reference and glossary
19. Lessons learned, final state and conclusion

## 1. Executive summary and business objective

Nova Corp already had Active Directory, DNS, a secondary DC, departmental file shares, Windows Server Backup, employee WireGuard access and network segmentation. The management network, however, was not yet isolated to an approved privileged path. Proxmox administrative services were reachable on the home-facing network, and existing broad firewall policy did not sufficiently distinguish staff traffic from management traffic. Remote employees and administrators have different business needs: employees need authentication and files; administrators need infrastructure consoles, SSH and controlled server administration.

CR-016 established the dedicated administrator tunnel and protected management path, demonstrated access from outside the home network, and added a recovery and local monitoring foundation. The design intentionally retains independent physical console access so a firewall outage cannot permanently lock the operator out of the hypervisor that runs that firewall.

| Outcome | Evidence-based result |
|---|---|
| Dedicated privileged path | Separate WireGuard network and keys; authorized TCP management tests passed. |
| Segmented administration | Proxmox host filtering, pfSense GUI restrictions and Windows RDP source restrictions validated within tested scope. |
| Internet access | Remote administrator handshake and protected service reachability; five direct public TCP probes failed as intended. |
| Stable endpoint | DNS-only hostname with automatic pfSense Cloudflare DDNS; successful API update and resolution. |
| Recovery | Encrypted independent media, file-level restore, firewall outage recovery, final off-host Proxmox archive hash equality. |
| Early monitoring | Signed PowerShell tasks on three Windows servers; Proxmox systemd timer; real and simulated alerts recorded. |
| Closure | Conditional. Several risks and deferred exercises remain; no production security certification or full disaster-recovery claim. |

**Business value:** staff business access continues, administrative access is narrower and traceable, and operators can detect health problems rather than discovering them only when users complain. CR-016 is a prerequisite for later hardening, Linux administration and automation. It is not the final centralized observability (CR-029) or full disaster recovery (CR-030) implementation.

## 2. Starting environment and network architecture

### 2.1 Physical and virtual layers

The lab runs nested virtualization. A physical Windows workstation runs VMware Workstation; inside VMware, the Proxmox host `nova-prox01` runs the pfSense firewall and enterprise VMs. The home router provides internet connectivity. pfSense is a guest, not a separate physical firewall. This is central to understanding both the packet path and the recovery design.

![Complete logical and virtual network topology](assets/diagram-01-network.png)

*Diagram 1 — As-built logical topology. The home-facing Proxmox address and default route were retained; the administrative service path moved to VLAN 10. The APP/DMZ zones indicate network roles, not proof that future workloads are deployed.*

| Layer / component | Role |
|---|---|
| Physical Windows host | VMware underlay and independent local recovery console. |
| `nic0`, `vmbr0` | Proxmox uplink and external Layer 2 bridge. Connects the pfSense WAN guest NIC to the home LAN. Legacy host IP/default gateway retained during CR-016. |
| `vmbr1` | Isolated VLAN-aware bridge. No physical NIC enslaved; VM interfaces attach to it. |
| `vtnet0`, `vtnet1` | pfSense WAN and internal VLAN trunk respectively. |
| `vmbr1.10` | Proxmox host VLAN subinterface; IP `10.10.10.2/24`. |
| VM 100 | `nova-fw01`, pfSense gateway/firewall, WireGuard. |
| VM 101 / 102 / 104 | DC01, DC02 and FILES01 in INFRA VLAN 20. |
| VM 103 | Domain workstation, NOVA-CLIENT in VLAN 40. |

### 2.2 Network addressing

| Zone | Subnet | Gateway / principal hosts |
|---|---|---|
| MGMT (VLAN 10) | `10.10.10.0/24` | pfSense `.1`; Proxmox `.2` |
| INFRA (VLAN 20) | `10.10.20.0/24` | gateway `.1`; DC01 `.10`; DC02 `.11`; FILES01 `.20` |
| APP (VLAN 30) | `10.10.30.0/24` | gateway `.1` |
| CLIENT (VLAN 40) | `10.10.40.0/24` | gateway `.1`; client `.100` |
| DMZ (VLAN 50) | `10.10.50.0/24` | gateway `.1` |
| VPN_REMOTE | `10.10.60.0/24` | tunnel `.1`; staff peers `.10`, `.11` |
| VPN_ADMIN | `10.10.70.0/24` | tunnel `.1`; administrator peers `.10`, `.11` |
| Native / legacy LAN | `10.99.99.0/24` | existing pfSense native LAN |

A VLAN is a Layer 2 broadcast boundary; a subnet is a Layer 3 addressing and routing boundary. The matching numbers are a design convention, not a protocol requirement. A trunk carries multiple VLAN tags; an access-style guest port associates one VLAN and strips the tag on delivery. A PVID assigns incoming untagged traffic to a VLAN. The Proxmox subinterface `vmbr1.10` is itself an IP endpoint on VLAN 10, not a second router. pfSense routes traffic between subnets and enforces ingress policy. Same-subnet traffic can be exchanged without traversing pfSense, so a host firewall is required for defense in depth.

### 2.3 Initial discovery and meaningful results

On Proxmox, the following read-only checks established current runtime and persistent state. They were not attempts to change the live network.

```bash
hostname -f
cat /etc/network/interfaces
cat /etc/hosts /etc/resolv.conf
ip -br addr
ip route
bridge vlan show
ss -lntp
ss -lnup
qm config 100 | grep '^net'
qm config 101 | grep '^net'
pve-firewall status
qm list
ip -6 addr show scope global
ip -6 route
```

| Check | Expected / reason | Observed and interpretation |
|---|---|---|
| Host and bridges | Identify live node and network file | `nova-prox01.nova.local`; `vmbr0` had home LAN address/default gateway; `vmbr1` VLAN-aware, no host IPv4 initially. |
| Bridge membership | Confirm trunk versus access guest ports | VM100 on both bridges; DC01 on `vmbr1` with tag 20. |
| Routes | Determine return path before new subnet | Home default gateway, no admin VPN route initially. |
| Listeners | Identify attack surface | SSH 22, web/API 8006, RPC 111 and console proxy 3128 among listeners. Listening is not the same as permitted remote access. |
| Host firewall | Determine enforcement | `disabled/running` initially; running process did not mean enabled filtering. |
| IPv6 | Check bypass paths | No global IPv6 shown, link-local remained. Same-link IPv6 still required consideration. |
| Cluster | Avoid unsafe clustered readdress | No Corosync configuration; single-node assumption supported. |

`bridge -c vlan show` was tried as a compact display but `-c` is color, not compression in this tool. `bridge -compressvlans vlan show` was used for focused output. This is a useful command-reading lesson: confirm option semantics rather than infer them from the letter.

On pfSense, the Interfaces, VLAN, WireGuard, Firewall and routing pages were inspected, and the active PF rules were read:

```sh
pfctl -s info
pfctl -sr
netstat -rn -f inet
```

PF was enabled. The native LAN anti-lockout rule, broad permits on several source interfaces and employee-specific rules were identified. The journal observed TCP/UDP AD requirements and protected-network blocks. `pfctl -sr` matters because a saved GUI rule does not prove that the loaded filter implements the intended source, destination, protocol or port.

## 3. Recovery readiness and independent backup (CP-016-01)

### 3.1 Why backup comes before network changes

A router or hypervisor firewall change can disconnect every administration path. Before applying it, we must know how to reach the physical console and how to recover configuration and important data. A snapshot provides quick rollback on the same storage; a VM backup is an archive; an independent backup survives loss of that host if the external medium is safe. These are complementary, not interchangeable.

The initial external USB disk was approximately 596 GiB and unencrypted. Rather than alter existing data partitions, a dedicated 100 GiB dynamically expanding VHDX was created on that disk and mounted as `NOVA-RECOVERY`. This allowed BitLocker protection of the recovery container without repartitioning the personal data volume.

### 3.2 Inventory and fresh firewall archive

```bash
pvesm status
ls -lh /var/lib/vz/dump/
du -sh /var/lib/vz/dump/
cat /etc/pve/storage.cfg
pvesm list nova-backup --content backup
findmnt --target /mnt/nova-backup
lsblk -o NAME,SIZE,TYPE,FSTYPE,MOUNTPOINT
qm listsnapshot 100
qm config 100
```

The default dump directory was empty. That did **not** mean all backups were missing: `nova-backup` was a separate directory storage mounted at `/mnt/nova-backup` on `/dev/sda1` (ext4). Six existing archive entries were found, four for VM100 and two for VM101. The prior firewall snapshot `pre-cr016-known-good-20261120` existed, but its state predated later staff VPN changes. VM101 images dated June were also stale relative to current directory services. The same-host backup disk was not independent physical recovery.

A new firewall archive was created without pruning old versions:

```bash
vzdump 100 --storage nova-backup --mode snapshot \
  --compress zstd --prune-backups keep-all=1
pvesm list nova-backup --content backup
head -n 15 /mnt/nova-backup/dump/vzdump-qemu-100-2026_11_30-15_22_47.log
tail -n 25 /mnt/nova-backup/dump/vzdump-qemu-100-2026_11_30-15_22_47.log
sha256sum /mnt/nova-backup/dump/vzdump-qemu-100-2026_11_30-15_22_47.vma.zst
```

**Expected:** running firewall VM, successful snapshot-mode backup, all prior archives retained, source hash recorded. **Actual:** new 1,530,949,418-byte archive; seven total archive entries; VM100 16 GiB disk processed in 4m25s; archive about 1.43 GiB. Backup log confirmed snapshot mode and that guest freeze was skipped. Treat this as crash-consistent, not proof of application consistency. No production VM restore was performed.

### 3.3 Encryption, transfer and restore tests

Windows inventory used `Get-Disk`, `Get-Partition`, `Get-Volume`, `Get-DiskImage` and `Get-BitLockerVolume`. The first VHD wizard had fixed VHD selected; this was corrected to dynamically expanding VHDX before creation. `Get-DiskImage | Get-Disk` failed because the reported disk number was null; the observed device path was then checked against `Get-Disk -Number 2`. Only the verified new virtual disk was initialized, partitioned and formatted.

The encrypted VHDX mounted as `R:` on the lab laptop and as `H:` on another physical workstation. `Get-BitLockerVolume` showed fully encrypted, 100%, protection On, XTS-AES128, auto-unlock False. A test file demonstrated readable → inaccessible while locked → readable after authorized unlock. Independent recovery material was reported stored separately; it is not included in this journal.

```powershell
Get-BitLockerVolume -MountPoint "R:" |
    Select-Object MountPoint,VolumeStatus,EncryptionPercentage,
        ProtectionStatus,EncryptionMethod,LockStatus,AutoUnlockEnabled
"Nova Corp CR-016 Recovery Validation" | Set-Content R:\Recovery-Test.txt
Get-Content R:\Recovery-Test.txt
Lock-BitLocker -MountPoint "R:"
Get-Content R:\Recovery-Test.txt
```

The failed read while locked was the intended negative result, not a deleted file. After authorized unlock, the test file was readable. Copying the firewall archive over the existing authenticated SSH path produced an identical SHA-256 digest on the encrypted destination. The source-to-destination match proves the bytes were copied intact; it does not prove the VM boots after restore. A pfSense configuration export and GPO/toolkit archives were also copied to the encrypted volume. Native XML encryption was not independently established for every earlier export.

### 3.4 Unexpected directory-service incident during recovery preparation

`Get-GPO -All` failed with COM error `0x8007054B` (domain not found/contacted). AD DS, DNS, Netlogon, KDC and ADWS were running. Domain controller discovery succeeded against DC01. The explicit `Get-GPO -All -Domain nova.corp -Server NOVA-DC01.nova.corp` returned seven GPOs. Starting DC02 restored default queries on both controllers. `netdom query fsmo` showed all five FSMO roles on DC02, including the PDC emulator, which strongly explained the default GPO-query failure while it was offline. The exact DNS contribution was not established.

```powershell
Get-Service NTDS,DNS,Netlogon,KDC,ADWS
Get-DnsClientServerAddress -AddressFamily IPv4
nltest /dsgetdc:nova.corp /force
Get-GPO -All -Domain nova.corp -Server NOVA-DC01.nova.corp
netdom query fsmo
repadmin /replsummary
repadmin /showrepl NOVA-DC01
repadmin /showrepl NOVA-DC02
```

Replication summary had failures (1908 and 1722) with stale replication attempts; the journal preserved the initial results and later healthy state. No unsupported FSMO seizure or unverified DNS change was claimed. A later successful replication check does not retroactively erase the initial incident.

The GPO and toolkit transfer also exposed a path-selection lesson: staff tunnel TCP445 to DC01 was reachable, whereas the physical host's direct SMB/RDP probes failed. A QEMU guest agent query returned no agent configured. We did not open a broad firewall rule just to transfer a file. The operator eventually supplied the archives; the precise transfer method was not independently recorded. After extraction into the encrypted volume, **27 GPO file hashes and eight toolkit script hashes matched** their manifests.

### 3.5 Disposable restore and lesson about access control

A separate lab laptop was checked for encryption before extracting the toolkit to a temporary directory on its protected OS volume. Eleven files were present; the restored manifest matched and all eight script hashes matched. No scripts were executed, no GPO import and no production VM restore were performed. The laptop initially had encryption converted but protection Off; TPM and recovery-password protectors were added and BitLocker resumed. The final status showed protection On.

A subsequent check showed a standard domain user could read the restored toolkit from the temporary directory. This was an ACL flaw, even though the disk was encrypted. BitLocker protects data **at rest**; once unlocked, NTFS controls file access. The temporary restore directory was removed, `Test-Path` returned False, the recovery volume was locked, and the operator reported physically disconnecting the drive. Future restores must establish an administrator-only directory ACL before extraction. No evidence that the original locked recovery backup was read by that user.

**Disposition:** CP-016-01 scoped PASS for encrypted copy, integrity and disposable artifact recovery. Full firewall VM boot restore and full estate DR remain untested. Earlier source captures are referenced in the private chronological journal; they are not all available as transferable image files in this public package.

## 4. Management-plane design and access policy (CP-016-02)

The key design decision was to separate the **management plane** (administrative interfaces and privileged services) from the **business data plane** (employee access, application traffic and file sharing). A staff VPN must not become an administrative VPN merely because both use encryption.

| Source | Intended path | Policy |
|---|---|---|
| Approved admin peer | VPN_ADMIN → pfSense HTTPS | Allow TCP443 only for approved management path. |
| Approved admin peer | VPN_ADMIN → Proxmox MGMT | Allow TCP22 and TCP8006, subject to host firewall. |
| Approved admin peer | VPN_ADMIN → approved Windows servers | Allow TCP3389, with NLA and scoped Windows inbound rule. |
| Employee VPN | DNS / AD / approved SMB | Preserve established business access. |
| Employee VPN / CLIENT | Management ports | Deny; verify actual ingress path and corresponding filter where captured. |
| Home network | Old Proxmox management IP / firewall WAN GUI | Deny direct management service access. |
| Internet | Public router UDP51820 and 51821 | Allow only the WireGuard transport endpoints; authenticate peer before inner access. |
| Internet | TCP22, 443, 445, 3389, 8006 | No direct public management/file-service forwarding. |

pfSense interfaces match rules on incoming traffic. A rule on MGMT is not a universal rule for all traffic destined for MGMT. A packet from CLIENT or VPN_REMOTE must be evaluated on that ingress interface (or an applicable floating quick rule). Use explicit source and destination aliases to avoid repeated edits and unintended any-to-any permissions. At the endpoint, use host-level filtering for direct Layer 2 and local-network paths that may bypass the router.

### Rollback preparation

A root-only timestamped directory preserved the Proxmox network interfaces, interface snippets, hosts file, resolver content, runtime addresses and route tables before any risky deployment. SHA-256 comparisons verified copied files. Example of the safe staging pattern used:

```bash
(
set -e
umask 077
ROLLBACK=$(mktemp -d /root/cr016-network-rollback.XXXXXX)
cp -a /etc/network/interfaces "$ROLLBACK/"
cp -a /etc/network/interfaces.d "$ROLLBACK/"
cp -a /etc/hosts "$ROLLBACK/"
cp -L /etc/resolv.conf "$ROLLBACK/resolv.conf"
ip addr > "$ROLLBACK/ip-addresses.txt"
ip route > "$ROLLBACK/ip-routes.txt"
ip -6 route > "$ROLLBACK/ipv6-routes.txt"
sha256sum "$ROLLBACK/interfaces" /etc/network/interfaces
sha256sum "$ROLLBACK/hosts" /etc/hosts
)
```

`mktemp` avoids overwriting an older rollback directory. `umask 077` limits permissions on newly created files; it is not a retroactive ACL change, and `cp -a` preserves source modes. `cp -L` copies symlink target contents, not the original symlink. Restore the correct resolver mechanism rather than blindly overwriting a symlink. The independent physical VMware console is the primary lockout rescue mechanism.

## 5. Dedicated administrator WireGuard tunnel (CP-016-03)

### 5.1 WireGuard concepts and design

WireGuard establishes an encrypted Layer 3 tunnel between peers identified by public/private key pairs. Unlike a password login, the peer proves possession of its private key through a cryptographic handshake. The public key can be registered on the server. Each administrator endpoint has its own key and its own /32 tunnel IP. Reusing an employee key would destroy separation; two peers with the same assigned address would create ambiguous ownership.

The existing employee tunnel `tun_wg0` (VPN_REMOTE, UDP51820) was preserved. A second tunnel `tun_wg1` (VPN_ADMIN, UDP51821) was assigned a separate subnet `10.10.70.0/24`. pfSense's explicit WAN default gateway remained in place, rather than allowing a newly assigned VPN interface to become the default route. The administrator alias contains the two authorized /32 addresses; the server's peer AllowedIPs constrain the inner source associated with each registered key.

**Client configuration illustration (redacted, based on the actual working main-admin profile):**

```ini
[Interface]
PrivateKey = <keep-on-client>
Address = 10.10.70.11/32
MTU = 1420

[Peer]
PublicKey = <server-public-key>
AllowedIPs = 10.10.10.0/24, 10.10.70.1/32, 10.10.20.10/32, 10.10.20.11/32, 10.10.20.20/32
Endpoint = <approved-vpn-hostname>:51821
PersistentKeepalive = 25
```

The initial endpoint was the private pfSense WAN address, for local testing only. The three server /32 routes were added later for RDP. The host peer did not receive the later RDP expansion as part of this change. A /32 refers to exactly one address. AllowedIPs selects traffic routed into the client tunnel and on the server restricts source addresses accepted from a peer. It does **not** define service authorization, which is enforced separately by firewall and application policy. Keepalive helps preserve a NAT mapping; a green Active status alone only means the local interface is up. A recent handshake and bidirectional transfer provide better authentication evidence.

### 5.2 Rule staging and troubleshooting

The first staged VPN_ADMIN TCP rule was too broad at the port level. The rule was corrected to explicit HTTPS destination port 443, with ICMP echo allowed to the tunnel gateway and a logged final block for IPv4/IPv6. `pfctl -sr | grep tun_wg1` verified the actual loaded policy. The approved local source restrictions on WAN UDP51821 were initially maintained; direct public exposure was not enabled until later.

On the two administrator endpoints, WireGuard status and TCP connectivity showed the correct tunnel IPs. The main laptop's tunnel display name was the same as the host's; the hostname and source tunnel IP distinguished them. We verified route selection explicitly:

```powershell
hostname
ping 10.10.70.1
Test-NetConnection 10.10.10.1 -Port 443
Find-NetRoute -RemoteIPAddress 10.10.10.1
Find-NetRoute -RemoteIPAddress 1.1.1.1
```

**Expected:** management traffic follows the admin tunnel; internet traffic follows Wi-Fi. **Actual:** main peer `.70.11` had a recent handshake, four ICMP replies (0% loss), HTTPS True via NOVA-ADMIN-HOST and specific management prefix via WireGuard. Ordinary internet remained on Wi-Fi. TCP80 was denied and matching pfSense logs confirmed drops. A separate local peer `.70.10` was also functional. TCP success is transport evidence, not proof of valid user credentials or browser certificate trust.

### 5.3 Controlled employee denial and route restoration

An earlier employee management probe failed on Wi-Fi because no tunnel route existed. That did not demonstrate VPN firewall enforcement. An administrator temporarily added only `10.10.10.1/32` to the employee client's AllowedIPs, leaving employee permissions and firewall rules unchanged.

```powershell
Find-NetRoute -RemoteIPAddress 10.10.10.1
Test-NetConnection 10.10.10.1 -Port 443
```

Now the selected route was NOVA-STAFF, source `10.10.60.11`. The TCP test failed and pfSense logged SYN drops on VPN_REMOTE matching the protected-networks deny. The temporary route was rolled back and business access checked. The longest prefix (/32) won over the default route (/0); metrics decide between comparable routes. A timeout alone cannot identify the device that blocked a packet. The combination of selected route, source IP, destination/port and matching server-side log is much stronger evidence.

The standard employee desktop could not open the WireGuard management UI; the existing local administrator desktop was used for the controlled test. Employee privileges were not expanded. An attempted connection from another internet network using the private WAN endpoint failed as expected: RFC1918 addresses are not internet-routable and the local WAN rule also restricted source networks.

### 5.4 Credential and endpoint risk

One early administrator-client private key was inadvertently shown in a configuration screenshot. The journal explicitly requires revocation and replacement; no verified evidence of rotation was located in the chronological record. No key or screenshot containing it appears in this edition. Before further privileged use, verify trusted records that the old key was revoked and replaced, or perform the replacement using an independent approved access path. Deactivating a client does not revoke a key on the server. A later valid handshake or wrong-key negative test cannot prove a previously registered key was revoked.

The physical host's OS volume was verified fully encrypted with protection On; the frequently used administrator laptop had a documented temporary at-rest/servicing exception. No claim is made that the endpoint is a hardened privileged access workstation or that the complete VM datastore is encrypted. Avoid high-privilege domain credentials on an inadequately protected endpoint. These are explicit remaining risks, not reasons to repeat all networking tests.

## 6. Proxmox management interface and host firewall (CP-016-04)

### 6.1 Staged management network

The old host IP and home default gateway were retained while adding the management subinterface and a specific route for the administrator tunnel. This allowed testing the new management path without breaking the existing pfSense WAN bridge or prematurely changing egress routing.

The live temporary address was `10.10.10.2/24` on `vmbr1.10` (802.1Q VLAN ID 10). A specific route to `10.10.70.0/24` via `10.10.10.1` established a return path. These representative commands describe the staged change; the live validation below is what established success:

```bash
ip -br addr
ip -d link show vmbr1.10
ip route
ping -I 10.10.10.2 -c 3 10.10.10.1
ip route get 10.10.70.10 from 10.10.10.2
ip route get 10.10.70.11 from 10.10.10.2
```

The gateway ping returned 3/3 replies, 0% loss, about 0.447 ms average. Both return-route queries used the new management VLAN. A rule error initially reversed the SSH destination relationship; the explicit admin-to-Proxmox TCP22 and TCP8006 passes corrected it, with active PF output confirming both. Positive browser and authenticated SSH tests then succeeded for the main admin peer; `SSH_CONNECTION` distinguished the actual management path from the previous home address. The newly contacted address used the previously known host key; independent console fingerprint comparison was not separately captured.

Live `ip` changes are lost on reboot unless persisted. The initial `interfaces` file lacked the new VLAN stanza despite the live address. An offline candidate was created, compared against the original using `diff -u`, parsed using `ifquery -i <candidate> -a`, then installed once the independent console was available. The final verified design is a **dual-address host with management services isolated by host firewall**, not a claim that the old underlay address was deleted or the default gateway moved. The lab retained the home default gateway and the specific return route to VPN_ADMIN.

### 6.2 Why Proxmox needs its own firewall

Both the home client and legacy host IP share the upstream Layer 2 segment. pfSense cannot block packets it never sees. Discovery also showed Proxmox auto-detected the home network as its `local_network`; implicit management rules could trust that network even with an intended default DROP. The legacy iptables backend had INPUT/FORWARD/OUTPUT policies ACCEPT before enabling the reviewed host configuration. All six per-VM firewall files were absent; a VM NIC flag alone did not establish enabled guest filtering.

```bash
pve-firewall localnet
iptables -V
iptables -S
ip6tables -S
```

The candidate host policy used a default input DROP, output ACCEPT, explicit admin source/port/interface rules for the new management IP, and an unconditional drop ahead of implicit local management trust. Established/related, loopback and necessary control traffic were accounted for. The candidate was compiled offline and inspected in both IPv4 and IPv6, including callers, `PVEFW-HOST-IN`, `PVEFW-HOST-OUT` and guest forwarding chains. A jump to a user-defined chain is like a function call; `RETURN` resumes at the caller, while DROP terminates packet processing. This explained why rule order and automatically generated exceptions mattered.

### 6.3 Safe activation and rollback timer

On the independently reachable local VMware console, the verified persistent network candidate and firewall files were checked against their approved hashes. A rollback script restored only the previous node firewall file and removed the previously absent cluster file. A transient systemd timer was armed before copying the approved node and cluster candidate into `/etc/pve`.

```bash
# Recorded deployment mechanism; <stage> is the private staging directory.
# Do not blindly replay this block on an already changed firewall.
systemd-run --unit=cr016-fw-rollback --on-active=20min \
  /bin/bash <stage>/rollback.sh
systemctl is-active cr016-fw-rollback.timer
pve-firewall status
iptables -S INPUT
iptables -S PVEFW-HOST-IN
ip6tables -S PVEFW-HOST-IN
```

Candidate hashes matched, the timer was created, and the firewall became `enabled/running`. The post-change access matrix on the host administrator peer showed the new management path succeeded, while direct legacy/home management probes were denied within the tested scope. After review, the timer was cancelled:

```bash
pve-firewall status
systemctl list-timers --all cr016-fw-rollback.timer
systemctl stop cr016-fw-rollback.timer
pve-firewall status
systemctl is-active cr016-fw-rollback.timer
```

**Actual:** enabled/running before and after, pending timer then inactive. The timer never needed to execute. The earlier rollback mechanism and local console remained available. A transient timer does not survive a host reboot and is not a substitute for independent console access or a tested recovery image. Full reboot persistence and complete IPv6 exposure audit remain bounded evidence limitations.

## 7. pfSense management-plane firewall isolation

The next layer restricted access to the firewall's own GUI, irrespective of the targeted pfSense interface address. A logged block rule on INFRA covered GUI ports TCP80/443 to `This Firewall (self)`. A common floating quick rule then covered WAN, LAN, MGMT, APP, CLIENT, DMZ and VPN_REMOTE. VPN_ADMIN was excluded so its explicit management permit continued to work; INFRA retained its earlier dedicated block. Both IPv4 and IPv6 were selected for this GUI policy.

This policy does not block ordinary internet HTTPS from staff: its destination is the firewall itself, not arbitrary websites. It also does not deny WireGuard UDP51820/51821, DNS or other non-GUI services. Stateful reply packets generally use existing state; test fresh connections when examining a changed rule.

A particularly important discovery was the automatic LAN anti-lockout exception. It appeared in the loaded PF rules and could override the intended management boundary. After independent console and administrator path validation, the anti-lockout setting was disabled and the active rules inspected:

```sh
pfctl -sr | grep 'CR-016'
pfctl -sr | grep -i 'anti-lockout'
```

**Expected:** intended quick GUI restrictions loaded; no anti-lockout match. **Actual:** matching CR-016 rules and empty anti-lockout output after removal. Blank output proves only no matching displayed rule; it does not independently prove GUI redirect or SSH service settings.

The subsequent four-target TCP matrix from the main admin laptop produced True for pfSense `10.10.10.1:443`, Proxmox `10.10.10.2:8006` and `:22`, and False for direct pfSense WAN TCP443 via Wi-Fi. The latter was not a VPN test. The matching log for that specific direct-WAN probe was not captured in the same batch. This is a scoped positive and negative validation rather than an unrestricted audit of every firewall interface.

## 8. Windows administrative access and RDP

Remote Desktop services on the three Windows servers were initially disabled. The desired design enabled approved administrator connectivity without permitting staff RDP. Before changes, effective Windows firewall profiles and Group Policy conflict conditions were inspected. The server-side implementation used a custom inbound TCP3389 rule whose remote addresses were exactly the two VPN_ADMIN peer addresses. Broad built-in Remote Desktop rules were disabled. Network Level Authentication (NLA) was enabled; ordinary staff and server business permissions remained unchanged. The pfSense VPN_ADMIN rule allowed TCP3389 to an alias of three approved server IPs, and the main admin profile received corresponding /32 routes.

```powershell
# Important configuration element used on each approved server.
New-NetFirewallRule -Name 'NOVA-CR016-Admin-RDP' `
    -DisplayName 'CR-016 Allow Admin VPN RDP' `
    -Direction Inbound -Protocol TCP -LocalPort 3389 `
    -RemoteAddress 10.10.70.10,10.10.70.11 -Profile Any -Action Allow
```

Validation was based on effective policy, not solely the configuration dialog:

```powershell
Get-Service TermService | Format-Table Name,Status,StartType
Get-NetTCPConnection -LocalPort 3389 -State Listen
Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Terminal Server\WinStations\RDP-Tcp' |
    Select-Object UserAuthentication
Get-NetFirewallRule -PolicyStore ActiveStore -Name 'NOVA-CR016-Admin-RDP' |
    Get-NetFirewallAddressFilter
Get-NetFirewallRule -PolicyStore ActiveStore -Name 'RemoteDesktop*' |
    Format-Table Name,Enabled
```

| Test | Expected | Actual |
|---|---|---|
| DC01/DC02/FILES01 TermService | Running | Running, Manual; all three listening on TCP3389 IPv4/IPv6. |
| NLA | Enabled | `UserAuthentication = 1` on all three. |
| Effective remote scope | Two admin IPs only | Exact two addresses; five broad built-in rules disabled. |
| Main admin TCP3389 | True on all three | 3/3 True, source `.70.11`; corresponding admin VPN pass. |
| Employee TCP3389 | False on all three | 3/3 False via NOVA-STAFF `.60.11`; 15 matching drop log entries including retries. |
| Employee DNS / approved IT share | Continue working | DNS correct, IT share accessible, Finance denied. |

TCP3389 was explicitly allowed; optional UDP3389 RDP transport probes were denied. RDP can operate over TCP; we did not expand UDP merely because the logs contained blocks. A wildcard listener is not an all-network permission if effective host filtering restricts it. NLA is not multi-factor authentication or evidence of an actual successful login. The operator confirmed GUI and RDP access later, but one FILES01 screenshot showed `Console`, not a fresh authenticated `RDP-Tcp` session. The host administrator's RDP client setup was deferred. Preserve these limits and do not claim independent interactive proof for every server.

## 9. External VPN access, NAT and public exposure

### 9.1 The problem: private endpoint versus public transport

A local WireGuard peer had `Endpoint = <private-pfSense-WAN>:51821`. That works at home, but an unrelated mobile or external network cannot ordinarily route to that private address. The outer FRITZ!Box router holds the public IPv4; pfSense lives behind it with a private WAN. Thus we need a public endpoint, a single specific UDP destination NAT mapping and appropriate firewall permits. We do **not** need public access to the administrative applications.

**NAT terminology:** SNAT changes the source address (commonly private-to-public for outbound traffic). DNAT changes the destination address/port (port forwarding). NAT state handles reverse translation. CGNAT is provider-operated address sharing beyond the home router; if present, ordinary home router forwarding may not be sufficient. NAT is not authentication. A matching external address and home router WAN IPv4 provided evidence against additional carrier NAT at the time; the subsequent external WireGuard handshake was stronger proof of reachable transport. Hairpin/NAT reflection at home would not prove external access.

### 9.2 Configuration steps

Home public IPv4 discovery:

```powershell
curl.exe -4 https://api.ipify.org
```

The returned IPv4 matched the FRITZ!Box internet connection IPv4. Both are intentionally withheld. Existing employee forwarding UDP51820 was already configured. On pfSense **Firewall → Rules → WAN**, the existing employee pass and local admin alias pass were retained. A logged IPv4 UDP allow from outside the home subnet to WAN port 51821 was added. Inverting the home network matches sources outside that network; it is not a cryptographic identity test. WireGuard keys remain mandatory.

![Loaded WAN rule table showing both tunnel ports and added admin pass](assets/01-wan-rules.png)

*Figure 1 — WAN rules after Apply Changes. Employee port 51820 is retained; administrator port 51821 has its existing local allow plus an external-source rule. Home subnet masked.*

In FRITZ!Box **Internet → Permit Access → Port Sharing**, the new `Nova Admin WireGuard` share mapped external UDP51821 to the pfSense private WAN and same internal port. The employee share remained in place. Independent port sharing remained disabled. The overview establishes the external IPv4 port assignments; actual protocol/inner mapping is supported by the successful UDP tunnel handshake, not fully displayed in this overview.

![Router port-sharing overview](assets/02-router-forwarding.png)

*Figure 2 — Two intentionally exposed transport ports. IPv4 assignments 51820 and 51821 are enabled. Router-side private WAN and interface identifier are masked.*

### 9.3 Packet journey from remote administrator to Proxmox

![Layer-by-layer external management packet path](assets/diagram-02-packet.png)

*Diagram 2 — Inner TCP packet and outer encrypted UDP packet are different layers. Every service access still passes authorization controls after decryption.*

1. The admin opens Proxmox at `10.10.10.2:8006`. Windows chooses the WireGuard route because the destination matches AllowedIPs.
2. The inner TCP SYN has source `10.10.70.11`. WireGuard encrypts and encapsulates it in an outer UDP datagram to the home public endpoint on 51821.
3. The home router DNATs the outer destination to the pfSense WAN. The WAN rule permits the UDP listener, not TCP8006.
4. WireGuard authenticates/decrypts the registered peer, checks its allowed inner source, and hands the inner packet to VPN_ADMIN. The ingress rule permits the selected management service.
5. pfSense routes via VLAN 10 to `vmbr1.10`; Proxmox host input policy and pveproxy listener must both permit the connection.
6. The SYN-ACK returns via the specific route to `10.10.70.0/24` through pfSense. WireGuard encrypts the reply and the outer NAT mapping reverses the translation.

This explains why the PowerShell TCP result identifies the VPN source IP rather than the public mobile address. TLS and SSH/RDP application authentication are further independent layers. A VPN handshake is not a Proxmox login or universal network permission.

### 9.4 External authorized validation

The administrator laptop switched to a mobile hotspot with phone Wi-Fi off. `curl.exe -4 https://api.ipify.org` returned a different public address than the home router. The endpoint was changed to the home public IPv4 on UDP51821. The tunnel showed a fresh handshake (30 seconds old) and bidirectional transfer (95.74 KiB received, 93.35 KiB sent). The lab also maintained ordinary internet via the mobile route rather than sending all internet traffic through Nova Corp.

![Authorized remote WireGuard handshake and routes](assets/03-external-handshake.png)

*Figure 3 — Active authorized peer, assigned `.70.11`, recent handshake and bidirectional traffic. Key strings and endpoint withheld.*

```powershell
Test-NetConnection 10.10.10.1 -Port 443
Test-NetConnection 10.10.10.2 -Port 8006
Test-NetConnection 10.10.10.2 -Port 22
curl.exe -4 https://api.ipify.org
```

All three TCP tests returned True with interface NOVA-ADMIN-HOST and source `10.10.70.11`; the public internet address remained the mobile network. The operator additionally confirmed opening the pfSense/Proxmox interfaces and server RDP. This is a genuine external-network test, not a hairpin test from the home LAN.

![Three successful management TCP tests over admin tunnel](assets/04-external-management.png)

*Figure 4 — Authorized external admin path. Both GUI ports and SSH reachability pass via the WireGuard interface; the output is TCP proof, not a screenshot of each application login.*

### 9.5 External direct-access denial

With the administrative tunnel deactivated, direct TCP attempts targeted the public home address, not internal management addresses. The actual address is replaced by a placeholder in this public command listing.

```powershell
$PublicIP = '<redacted-home-public-ip>'
8006,22,3389,445,443 | ForEach-Object {
    Test-NetConnection $PublicIP -Port $_
}
```

The original commands were run individually; the loop above is an equivalent compact study example. All five returned `TcpTestSucceeded = False`, using Wi-Fi from the mobile hotspot; ICMP ping returned True. A ping reply means an ICMP endpoint responded, not that any TCP application is exposed. We did not infer the exact upstream drop device from the timeout, nor a comprehensive IPv6 or all-port audit.

| Direct public service | Result |
|---|---|
| Proxmox TCP8006 | Denied |
| SSH TCP22 | Denied |
| RDP TCP3389 | Denied |
| SMB TCP445 | Denied |
| HTTPS TCP443 | Denied |

![Direct public TCP443 test result excerpt](assets/05-public-port-denials.png)

*Figure 5 — Example of direct public denial: ICMP True but TCP443 False on Wi-Fi. The public address and unrelated rows have been cropped; the table records the complete five-port test matrix.*

### 9.6 Unknown-key negative test

An unregistered WireGuard peer was created for a controlled denial test. It claimed the same internal address `.70.11` but generated a different private/public key and was not registered on pfSense. The legitimate admin tunnel was deactivated during the test. The temporary interface showed Active locally, but zero bytes received and no authenticated handshake. A TCP443 probe failed through `NOVA-UNAUTHORIZED-TEST`.

![Unregistered peer using the same claimed address](assets/06-unregistered-peer.png)

*Figure 6 — The temporary client interface was Active but had no received tunnel traffic; key and endpoint rows are masked. An active interface does not establish authentication.*

![Wrong-key management denial](assets/07-wrong-key-denial.png)

*Figure 7 — The claimed source IP alone is insufficient. The unknown-key tunnel cannot establish TCP443 access.*

The first submitted log was dated the previous day and showed an authorized local endpoint retry, not this external experiment. It was rejected as proof. Correct logs then showed retries through try 19, termination of the unauthorized tunnel, authorized restart, handshake response at 16:45:54, and subsequent successful rekeys at 16:47:55 and 16:49:57. The authorized path recovered. This validates rejection of an unknown key and successful reauthentication, not revocation of any previously enrolled exposed key. Removal of the temporary client profile was not separately evidenced.

## 10. Dynamic DNS with Cloudflare

### 10.1 What DNS and DDNS mean

DNS translates names to resource records. An A record maps a name to an IPv4 address. A home internet service may change its public address, so a hardcoded WireGuard endpoint can become stale and disconnect administrators. **Dynamic DNS (DDNS)** updates the DNS record when the address changes, allowing a stable hostname to be used in the client configuration. TTL is the time a resolver may cache an answer; a five-minute TTL is not a promise of instantaneous updates or automatic re-resolution in an already running client.

![DNS update path versus encrypted VPN traffic path](assets/diagram-03-ddns.png)

*Diagram 3 — pfSense uses Cloudflare's HTTPS API to update the DNS record. The WireGuard traffic travels directly to the home router and pfSense; it is not proxied through ordinary Cloudflare HTTP proxying.*

DDNS is not a VPN, a port forward or a CGNAT workaround. Even a perfectly resolving hostname cannot reach a blocked UDP listener. Conversely, successful internet UDP reachability does not prove DNS updates will follow future ISP address changes. These are separate tests.

### 10.2 How pfSense simplified the implementation

Instead of building and maintaining a separate script to detect the external IP, poll it, authenticate to an API, update a DNS record and log errors, we used pfSense's built-in Dynamic DNS client. The private pfSense WAN address must not be published as the public endpoint. Automatic Check IP Mode detects that the interface IP is private and uses an external address discovery service. The client tracks the cached IP and calls the provider API when needed or when an update is forced.

Configuration completed in Cloudflare and pfSense:

| Parameter | Value / reason |
|---|---|
| DNS record | A record, actual operational hostname withheld; initially pointed to current router public IPv4. |
| TTL | 300 seconds (5 minutes). |
| Proxy | DNS only; ordinary Cloudflare HTTP proxy not used for raw WireGuard UDP. |
| API token | Specific DNS zone, DNS Edit + Zone Read; no IP restriction or expiration configured. |
| pfSense service | Cloudflare, WAN, Automatic Check IP Mode. |
| Hostname fields | Host label and zone name entered separately (initial full-name entry corrected). |
| Username / password | Token-mode username blank; API token in password field. No token published. |
| Logging | Temporarily verbose for diagnosis and API success evidence; later disablement not independently shown. |

Zone-level scope is narrower than a global API key but still authorizes editing other records in that zone. Rotation, secure secret storage and least-privilege token design remain necessary. The absence of an IP filter was selected to avoid preventing updates after an ISP address change; this is a trade-off, not best practice for every environment.

![pfSense Dynamic DNS green cache state](assets/08-ddns-green.png)

*Figure 8 — pfSense Cloudflare client reports green cached public IP status. Hostname and public IP are permanently masked.*

### 10.3 Validation and limitations

The A record initially resolved through an explicit external resolver. The following commands preserve the method while redacting the actual hostname:

```powershell
Resolve-DnsName <vpn-hostname> -Type A -Server 1.1.1.1
Resolve-DnsName <vpn-hostname> -Type A
Test-NetConnection 10.10.10.2 -Port 8006
```

`Save & Force Update` in pfSense at 17:22 on 3 December produced a Cloudflare API response with `success: true`, no errors, `proxied: false`, the expected A record and TTL300; the cached public IP was updated. The resulting DNS response matched the observed public IP and Proxmox TCP8006 succeeded over `.70.11`. The later resolver displayed TTL377; this does not independently prove the authoritative TTL setting changed. The actual saved hostname endpoint/handshake was not separately captured in the final regression. An actual ISP IP change and active-client re-resolution were not forced; reconnecting the client may be necessary if it caches an old endpoint.

![Successful DDNS-related management regression](assets/10-ddns-vpn-regression.png)

*Figure 9 — TCP8006 remains reachable via the admin tunnel after the DDNS configuration work. The DNS query itself is described above; the real operational name is not published.*

**Disposition:** successful provider update, DNS resolution and scoped service regression. Do not claim measured failover time after an actual address change. No further DNS repetition was necessary for this implementation.

## 11. Independent console recovery and incident exercises

### 11.1 The circular dependency

The pfSense router is a VM inside the same hypervisor whose normal management access is routed through it. If pfSense stops, the administrator VPN and its management return path may fail even though Proxmox itself is running. Therefore recovery cannot depend on the VPN being repaired first.

![Independent console recovery path](assets/diagram-04-recovery.png)

*Diagram 4 — Local physical console breaks the dependency loop. It is independent of the pfSense guest, not of physical host failure. A real enterprise might use a dedicated BMC or an independent management network.*

### 11.2 INC-016B — controlled firewall VM outage

The physical VMware console was used to reach `nova-prox01`. Read-only inventory confirmed VM100 running. `qm status` without a VMID produced `400 not enough arguments`; the corrected command was `qm status 100`.

![Proxmox inventory and corrected qm command](assets/11-proxmox-inventory.png)

*Figure 10 — VM inventory plus a failed command and correction. `qm status` needs the target VM ID.*

The firewall VM was stopped gracefully rather than abruptly cut off. The intended recovery used the same independent console.

```bash
hostname
qm list
qm status 100
date
qm shutdown 100
qm status 100
# Recovery procedure used via independent console:
qm start 100
qm status 100
```

At 18:49:13 CET the pre-shutdown timestamp was recorded and VM100 subsequently showed `stopped`. Proxmox TCP8006 over the admin VPN failed as expected. After the local recovery operation, pfSense HTTPS and Proxmox TCP8006 were True again from the same authorized `.70.10` peer. Actual `qm start` terminal output and a precise recovery time were not captured; recovered service tests established the outcome.

![Graceful firewall VM shutdown](assets/12-firewall-stop.png)

*Figure 11 — VM100 stopped intentionally in the controlled failure exercise.*

![Management TCP fails during firewall outage](assets/13-management-outage.png)

*Figure 12 — Normal admin TCP8006 failed while the firewall was stopped. The local console remained the recovery route.*

![Management TCP restored after VM recovery](assets/14-management-recovery.png)

*Figure 13 — pfSense TCP443 and Proxmox TCP8006 recovered through the admin VPN.*

Post-recovery business regression, using a standard domain workstation:

```powershell
Resolve-DnsName nova-files01.nova.corp
Test-Path '\\nova-files01\IT'
Test-NetConnection 10.10.10.2 -Port 8006
```

The DNS record returned `10.10.20.20`, IT share access returned True, and the management port was denied from `10.10.40.100`. **PASS** for service recovery and preserved business/management boundary within tested scope. No exact RTO or full host resilience claim.

![Client DNS, IT share access and management denial](assets/15-business-regression.png)

*Figure 14 — Business functionality survives recovery without granting client management access. User-specific prompt details are removed.*

### 11.3 INC-016A — owner-deferred excessive-rule exercise

A second exercise had been planned to safely add and remove a deliberately excessive rule for a harmless temporary TCP endpoint, then verify denial and staff business regression. The operator explicitly deferred it to the 2027 operational practice backlog to focus on completing the lab build. It was **not executed**, and no PASS is claimed. No temporary rule or test listener was required for the implemented state. The earlier controlled staff route denial and wrong-key test remain valid but do not replace this exercise.

## 12. Windows infrastructure monitoring and troubleshooting (CP-016-09)

### 12.1 Monitoring objectives

The goal is lightweight automated checks before the future centralized observability platform. Each run should produce a timestamped result, an exit code and a persistent local report. This helps differentiate a healthy service, a warning, a critical problem and a detector failure. It also catches genuine backup problems independently of a successful VM boot or functioning VPN.

| Check | DCs | File server |
|---|---|---|
| DNS | Resolve FILES01 against local DNS | Not a DC-specific check |
| AD replication | All five expected partitions and partner | Not applicable |
| Role services | DNS, Kdc, Netlogon, NTDS, W32Time, DFSR | LanmanServer, Netlogon, W32Time |
| Fixed disks | Capacity for each mounted fixed disk | Capacity for each mounted fixed disk |
| Output | CSV report + Windows Application event + exit code | Same |

Thresholds used: disk ≥80% Warning and ≥90% Critical; replication failures Critical, last replication success older than three hours Warning, missing metadata Critical. A lab powered off for days may intentionally produce stale alerts. A monitor does not repair AD or automatically delete backups. Centralized notification and offline-host detection are later scope.

The existing FILES01 backup monitor was also discovered and reviewed, rather than creating duplicate jobs. Its initial manual output showed B: healthy, 97.91% free, last success on 2 December at 22:00:28 and 25 versions against target seven.

![Existing file backup health result](assets/16-backup-before.png)

*Figure 15 — Prior backup monitor already provides freshness and version-depth checks. Preserve rather than duplicate useful automation.*

### 12.2 Baseline checks and monitoring v1.0

```powershell
Resolve-DnsName nova-files01.nova.corp -Server 10.10.20.10 -Type A
Resolve-DnsName nova-files01.nova.corp -Server 10.10.20.11 -Type A
Get-ADReplicationPartnerMetadata -Target NOVA-DC01,NOVA-DC02 `
    -Partition * -PartnerType Inbound |
    Select-Object Server,Partition,LastReplicationSuccess,
        LastReplicationResult,ConsecutiveReplicationFailures
Get-Service DNS,Kdc,Netlogon,NTDS,W32Time,DFSR |
    Select-Object Name,Status,StartType
Get-CimInstance Win32_LogicalDisk -Filter 'DriveType = 3'
```

Both DNS servers returned `10.10.20.20`. All six displayed replication entries (domain/configuration/schema for each DC) had zero consecutive failures. All role services were Running/Automatic. DC01 B: was 50.21% used and C: about 39.6%. The wildcard AD cmdlet query did not show the two DNS application partitions.

The first monitoring script `C:\NovaAdmin\Monitoring\Test-NovaInfrastructureHealth.ps1` used this cmdlet to compare actual metadata against five expected partitions. When executed on DC01, it reported 12 PASS and two CRITICAL results for missing `DomainDnsZones` and `ForestDnsZones` metadata. This was an unexpected result, not an excuse to suppress those checks.

![First monitoring script false critical results](assets/17-replication-false-alarm.png)

*Figure 16 — v1.0 reports two critical missing-metadata conditions. A missing result can represent a collector limitation rather than an actual replication failure.*

### 12.3 Diagnose the detector before repairing the service

```powershell
repadmin /showrepl NOVA-DC01
repadmin /showrepl NOVA-DC02
(Get-ADRootDSE -Server NOVA-DC01).namingContexts
(Get-ADRootDSE -Server NOVA-DC02).namingContexts
Get-WinEvent -FilterHashtable @{
    LogName='Application'; ProviderName='NovaInfrastructureHealth'; Id=1602
} -MaxEvents 1 | Format-List TimeCreated,Id,LevelDisplayName,Message
```

Both DCs returned all five naming contexts (domain, configuration, schema, DomainDnsZones, ForestDnsZones), with successful inbound replication attempts for all ten expected partition/partner combinations. The error event matched the two missing results. This showed the detector's collection method was incomplete in the observed environment. The exact reason the PowerShell cmdlet omitted the DNS partitions was not proven. No replication repair or forced synchronization was justified by this particular alarm.

![Independent replication confirmation for DNS partitions](assets/18-repadmin-dns-partitions.png)

*Figure 17 — `repadmin` shows successful inbound DNS application-partition replication; unique identifiers masked. Independent evidence contradicted the detector's missing-data result.*

The domain partition holds domain objects, the configuration and schema partitions define forest-wide configuration and object structure, while the two DNS application partitions carry AD-integrated DNS information according to replication scope. Checking only the three visible partitions would hide a real DNS replication problem in the future.

### 12.4 v1.1 corrected collection, events and simulation

The original script was preserved as a v1.0 backup. The replication block was replaced with `repadmin.exe /showrepl <server> /csv`. The corrected logic checks the native process exit status, required CSV columns, expected partner and all five naming contexts. It parses failure counts and success timestamps, treats missing/invalid data as critical and distinguishes stale data from actual errors. English output headers and time format were assumed for this observed lab; localization would require testing. Do not use a loose text match that silently reports success when the underlying query failed.

The monitoring script emits timestamped CSV reports, creates/uses an Application event source `NovaInfrastructureHealth`, and returns a severity exit code. The run is launched through a separate PowerShell process so script `exit` does not close the operator's shell.

```powershell
$Script = 'C:\NovaAdmin\Monitoring\Test-NovaInfrastructureHealth.ps1'
powershell.exe -NoProfile -File $Script
$LASTEXITCODE
powershell.exe -NoProfile -File $Script -TestAlert
$LASTEXITCODE
```

| Severity | Event ID | Exit code | Meaning |
|---|---:|---:|---|
| Healthy | 1600 | 0 | All monitored checks pass |
| Warning | 1601 | 1 | One or more noncritical warnings |
| Critical | 1602 | 2 | One or more critical problems |

Actual normal DC01 run at 19:59 produced 14/14 PASS, zero critical/warnings, exit0, new CSV and event1600. The synthetic `-TestAlert` run at 20:01 added one explicitly labeled simulated critical result while all real checks remained healthy; exit2 and event1602 recorded. No genuine service or storage failure was injected to test alerting. The warning branch was not separately exercised.

![Corrected DC01 monitor returns healthy](assets/19-corrected-health.png)

*Figure 18 — v1.1 checks all five partitions successfully, with exit0. Fix the data collector, not a healthy service.*

![Windows real event records for test alert and healthy baseline](assets/20-simulated-alert.png)

*Figure 19 — Application event1602 is explicitly synthetic; event1600 records the healthy run. Local logging is proven, external notification is not.*

## 13. Authenticode signing and privileged NTFS security

### 13.1 Why the deployment failed on DC02

A copy of the corrected script matched the observed SHA-256 source fingerprint, but executing it on DC02 returned a digitally unsigned-file error and `UnauthorizedAccess`; `$LASTEXITCODE` was 1. The effective execution policy was RemoteSigned (LocalMachine), with other scopes Undefined. The copied file's origin stream was not inspected, so the exact reason it was classified as remote was not established. We did not lower the execution policy to make it work.

```powershell
Get-ExecutionPolicy -List
Get-ExecutionPolicy
Get-FileHash $Script -Algorithm SHA256
Get-AuthenticodeSignature $Script
```

![Unsigned script launch rejection](assets/21-signing-rejection.png)

*Figure 20 — PowerShell refuses to load the unsigned transferred script. This is an execution-policy failure before health checks run, not an infrastructure-monitor warning.*

### 13.2 Signed release workflow

The existing administrator signing workstation created a dedicated temporary lab self-signed code-signing certificate. The private key was requested non-exportable and remained in the signing user's personal certificate store. Code-signing EKU distinguishes purpose; a certificate is not an authorization to run arbitrary code. Only the public certificate was distributed to the servers. The self-signed certificate is a scoped lab trust decision, not a managed enterprise CA; CR-022 remains the planned enterprise PKI work.

![Signed script distribution and trust boundary](assets/diagram-06-signing.png)

*Diagram 5 — Hash verification, publisher trust, filesystem integrity and task execution are complementary controls. The signing key does not travel to the servers.*

The actual certificate creation and signing pattern:

```powershell
$Cert = New-SelfSignedCertificate `
    -Subject 'CN=Nova Corp Lab Code Signing' `
    -Type CodeSigningCert `
    -CertStoreLocation 'Cert:\CurrentUser\My' `
    -HashAlgorithm SHA256 -KeyLength 2048 `
    -KeyExportPolicy NonExportable `
    -NotAfter (Get-Date).AddYears(1)
Export-Certificate -Cert $Cert -FilePath $PublicCert
Import-Certificate -FilePath $PublicCert `
    -CertStoreLocation 'Cert:\CurrentUser\Root'
Set-AuthenticodeSignature -FilePath $Script -Certificate $Cert -HashAlgorithm SHA256
Get-AuthenticodeSignature $Script
Get-FileHash $Script -Algorithm SHA256
```

On approved servers the public certificate was placed in both machine-level Root and TrustedPublisher stores, following fingerprint verification. Root trust establishes the chain for the self-signed certificate; TrustedPublisher establishes publisher approval. LocalMachine stores allow the SYSTEM task to see the trust material. Certificate expiration is 3 December 2027; no trusted timestamp was established, so renewal and re-signing need planning. No certificate private key or recovery password is exported here.

```powershell
Import-Certificate -FilePath $PublicCert `
    -CertStoreLocation 'Cert:\LocalMachine\Root'
Import-Certificate -FilePath $PublicCert `
    -CertStoreLocation 'Cert:\LocalMachine\TrustedPublisher'
Get-AuthenticodeSignature $Script | Format-List Status,StatusMessage
```

The unsigned source hash matched on DC01/DC02 and the signing workstation. Signing appended the Authenticode block, so the new SHA-256 was expected to differ. The resulting signed release hash was:

```text
E60E7EE3F317321EC5C0FC5802E51E1D4D3EBE332067A13E5BB4E06D5012149C
```

![Signed release verification](assets/22-code-signing-valid.png)

*Figure 21 — Authenticode status Valid, signature verified. The public lab signing subject is retained; certificate-specific identifiers are omitted.*

DC02 signed manual execution returned 13/13 PASS; FILES01 6/6 PASS. The later scheduler gate checked the pinned hash, approved signer and both machine-level trust stores on all three servers. AllSigned was selected for the task action, without changing the server-wide RemoteSigned policy. PowerShell execution policy is not a complete application control security boundary; locally written or replaced files and writable directories still matter.

### 13.3 Security finding CR016-SEC-ACL-001

Inspection revealed `NT AUTHORITY\Authenticated Users:(M)` on `C:\NovaAdmin`, the monitoring directory and the script, inherited or explicitly copied. All three Windows servers inherited excessive access from the C: root. Modify includes writing and deleting. The proposed monitoring job was designed to execute as SYSTEM; an ordinary user able to change its executable path could potentially turn scheduled automation into a privilege escalation. No evidence of actual exploitation was found.

```powershell
icacls 'C:\'
icacls 'C:\NovaAdmin'
icacls 'C:\NovaAdmin\Monitoring'
icacls 'C:\NovaAdmin\Monitoring\Test-NovaInfrastructureHealth.ps1'
Get-Acl 'C:\NovaAdmin' | Select-Object Owner,AreAccessRulesProtected
```

![Excessive permissions before remediation](assets/23-acl-before.png)

*Figure 22 — Ordinary authenticated users have Modify on privileged automation paths. A valid signature alone does not remove this exposure.*

NTFS inheritance markers: `(I)` inherited, `(OI)` object inherit, `(CI)` container inherit, `(IO)` inherit only, `(F)` Full Control, `(M)` Modify and `(RX)` Read/Execute. The directory ACL and its ancestors matter, not merely the file ACL. A parent directory's delete-child permission can allow deletion of a protected child despite its own DACL. The owner can change a DACL, so ownership was checked separately.

### 13.4 Containment, inventory and scoped remediation

Existing SYSTEM tasks directly referencing NovaAdmin were identified with a scheduled-task action filter. DC01 had `Nova DC Backup Health Monitor` and `Nova DC Backup Retention`; FILES01 had `Nova Backup Health Monitor`; DC02 had no matching direct references. All three legacy tasks used `-ExecutionPolicy Bypass`. FILES01's actual backup-health script inherited Modify. The two DC01 tasks were visibly disabled; FILES01 disablement was instructed and the later restore batch explicitly disabled its task before changing it. The actual Windows Server Backup jobs were not deliberately disabled. Disabling a task prevents future scheduled launches but does not necessarily terminate an instance already running.

Before altering ACLs, the administrator recursively inventoried path, owner, inheritance state and SDDL, rejecting reparse points in the remediation traversal. DC01 reported 193 inventoried objects; DC02 8; FILES01 earlier inventory 66. All reported objects were Administrators-owned. Original security descriptors were exported as CSV. SDDL is a text representation of security descriptors suitable for audit and controlled reconstruction; a CSV is not automatically a tested rollback.

The remediation intentionally targeted only the administrative root, Scripts and Monitoring subtrees: remove inherited and unexpected explicit access rules, set owner to Administrators, grant SYSTEM and Administrators Full Control, preserve object/container inheritance on protected directories for new children. The script iterated over the exact target set and verified every resulting owner and allowed identity. This is the core API pattern, not a standalone instruction to reset a whole system volume:

```powershell
$Acl.SetAccessRuleProtection($true, $false)
# Remove old ACEs on the selected object, set Administrators owner,
# add SYSTEM and Administrators FullControl rules, then:
Set-Acl -LiteralPath $Item.FullName -AclObject $Acl
```

| Server | Scoped objects verified | Script signature |
|---|---:|---|
| DC01 | 13 | Valid |
| DC02 | 6 | Valid |
| FILES01 | 8 | Valid |
| Total | 27 | All verified |

![Scoped post-remediation ACL result](assets/24-acl-after.png)

*Figure 23 — DC01 shows the protected administrative root, Monitoring and script with only SYSTEM and Administrators Full Control. The other two servers also passed their scoped batches.*

The initial batch's hash output was not displayed due to mixed PowerShell object formatting, so the next scheduling gate printed and compared it explicitly. The root C: volume's excessive permissions remain a separate unresolved issue. The narrow parent delete-child guard passed for the new task, but no ordinary-user effective-access negative test or full host security audit was completed. Do not recursively reset `C:\`; this could disrupt Windows, AD or installed applications. Scoped remediation and full host hardening are different outcomes.

## 14. Scheduled Windows monitoring and Linux storage monitoring

![Local monitoring architecture across Windows and Proxmox](assets/diagram-05-monitoring.png)

*Diagram 6 — Separate OS-native schedulers execute health checks and preserve local reports. Centralized collection and notification remain future work.*

### 14.1 Windows scheduled monitoring

Each new task checked the expected signed SHA-256 and signer, machine Root/TrustedPublisher trust and a narrow parent deletion-rights guard. The action uses the absolute Windows PowerShell executable, no profile, noninteractive mode, task-specific AllSigned, secured working directory and SYSTEM service account. The task repeats every 30 minutes, starts when available, ignores overlap, and has a five-minute execution limit. A missed or long-running check should not spawn many overlapping SYSTEM instances.

```powershell
$Action = New-ScheduledTaskAction `
    -Execute "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" `
    -Argument "-NoProfile -NonInteractive -ExecutionPolicy AllSigned -File `"$Script`"" `
    -WorkingDirectory 'C:\NovaAdmin\Monitoring'
$Trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(30) `
    -RepetitionInterval (New-TimeSpan -Minutes 30)
$Principal = New-ScheduledTaskPrincipal -UserId SYSTEM `
    -LogonType ServiceAccount -RunLevel Highest
$Settings = New-ScheduledTaskSettingsSet -StartWhenAvailable `
    -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 5)
Register-ScheduledTask -TaskName 'Nova Infrastructure Health Monitor' `
    -Action $Action -Trigger $Trigger -Principal $Principal -Settings $Settings
Start-ScheduledTask -TaskName 'Nova Infrastructure Health Monitor'
Get-ScheduledTaskInfo -TaskName 'Nova Infrastructure Health Monitor'
```

The actual deployment batch polled until the task finished or timed out, checked a fresh CSV after the recorded start time, and queried the new Application event. This prevents an old successful result being misread as the new execution.

| Host | First triggered task run (3 Dec) | Result | Next time | New event |
|---|---|---:|---|---|
| DC01 | 22:17:02 | 0 | 22:47:01 | 1600, 22:17:04 |
| DC02 | 22:18:07 | 0 | 22:48:07 | 1600, 22:18:10 |
| FILES01 | 22:18:43 | 0 | 22:48:43 | 1600, 22:18:44 |

All three had the same signed hash and valid signature, zero missed runs, zero critical and warnings, and timestamped CSV files. These runs were invoked through Task Scheduler manually, not independently observed unattended time-triggered executions. The configured next times and successful task mechanism are evidenced. No reason to repeat the manual execution purely for another screenshot. At 48 runs/day/server, report retention needs a bounded policy; local alerts cannot notify an external observer of total host loss.

![DC01 scheduled infrastructure task](assets/25-windows-scheduled.png)

*Figure 24 — DC01 task exit0, signed hash, new CSV and information event1600.*

![DC02 scheduled infrastructure task](assets/26-windows-second-dc.png)

*Figure 25 — DC02 equivalent result and next scheduled execution.*

![FILES01 scheduled infrastructure task](assets/27-windows-files.png)

*Figure 26 — FILES01 equivalent result, no warnings or critical checks.*

### 14.2 Proxmox storage and LVM baseline

The storage monitor addresses a different set of infrastructure risks. Proxmox uses a directory storage, an LVM thin pool and a separate backup filesystem. Thin provisioning gives guests logical disk capacity without allocating every block in advance. LVM data capacity measures allocated blocks and metadata tracks their mapping; either data or metadata exhaustion can disrupt writes. `df` reports filesystem usage, which differs from `pvesm` storage accounting and may include reserved blocks or rounding. The backup mount must exist before interpreting its capacity, otherwise `df /mnt/nova-backup` may silently report the root filesystem.

```bash
pvesm status
lvs -o lv_name,lv_size,data_percent,metadata_percent,lv_attr
df -h /
df -h /mnt/nova-backup
```

At 22:07 on 3 December, all three Proxmox storage entries were active. The thin pool was approximately 371.41 GiB. Baseline values:

| Metric | Observed | Threshold |
|---|---:|---|
| Proxmox `local` | 63.20% | Active; filesystem below warning |
| `local-lvm` / thin data | 54.61% | Warning ≥80%, critical ≥90% |
| Thin metadata | 2.11% | Same configured thresholds |
| `nova-backup` | 22.24% | Active |
| Root filesystem | 67% | Below warning |
| Backup filesystem | 24% | Mounted, below warning |

### 14.3 Bash monitor and controlled critical result

The root-owned script `/usr/local/sbin/nova-storage-health` was created with mode750, checked using `bash -n`, and run manually. It sets `LC_ALL=C` for predictable numeric/output parsing; validates numeric metrics before comparing thresholds with awk; checks `mountpoint -q` before reading backup capacity; collects both `data_percent` and `metadata_percent`; and checks each storage name in `pvesm status`. It uses ISO timestamps, stdout and `logger` with daemon severity. Exit code 0 = healthy, 1 = warning, 2 = critical. The script explicitly checks missing metrics; it is a read-only health checker, not automatic disk cleanup.

Key implementation extracts (from the issued script):

```bash
mountpoint -q /mnt/nova-backup
lvs --noheadings --separator '|' \
    -o data_percent,metadata_percent pve/data
pvesm status
# Numeric threshold comparison pattern:
awk -v x="$value" 'BEGIN {exit !(x >= 90)}'
logger -t nova-storage-health -p "daemon.$priority" -- "$line"
```

```bash
/usr/local/sbin/nova-storage-health
echo "Exit code: $?"
/usr/local/sbin/nova-storage-health --test-alert
echo "Exit code: $?"
journalctl -t nova-storage-health -n 12 --no-pager
```

**Actual:** eight PASS results at 22:20:00–01, exit0; then eight PASS plus one clearly labeled `SIMULATED TEST ALERT - no actual storage fault` at 22:21:32, exit2. The red critical message appeared in the local journal. No disk filling or unmounting was needed to prove the alert path.

![Eight storage checks and exit zero](assets/28-linux-storage.png)

*Figure 27 — Mounted backup filesystem, healthy data/metadata and all storage entries active.*

![Linux synthetic alert and journal entry](assets/29-linux-alert.png)

*Figure 28 — Controlled critical alert produced exit2 and was recorded by the local journal. It does not represent a real storage failure.*

### 14.4 systemd timer versus Cron

A `Type=oneshot` service runs the script and exits. A timer starts the service after activation, then repeats without a continuously running custom daemon. systemd was selected because its timer, service result, resource accounting and journal can be inspected together. Cron could also schedule the script but would require separate output and lifecycle conventions.

`/etc/systemd/system/nova-storage-health.service`:

```ini
[Unit]
Description=Nova Corp infrastructure storage health check
[Service]
Type=oneshot
ExecStart=/usr/local/sbin/nova-storage-health
TimeoutStartSec=120
```

`/etc/systemd/system/nova-storage-health.timer`:

```ini
[Unit]
Description=Run Nova storage health checks every 30 minutes
[Timer]
OnActiveSec=10s
OnUnitActiveSec=30min
AccuracySec=1s
[Install]
WantedBy=timers.target
```

```bash
systemctl daemon-reload
systemctl enable --now nova-storage-health.timer
sleep 15
systemctl list-timers nova-storage-health.timer --all
systemctl status nova-storage-health.service --no-pager
journalctl -u nova-storage-health.service -n 20 --no-pager
```

The actual timer-triggered service started 22:24:02, finished 22:24:03, status `0/SUCCESS`, CPU451ms, peak memory78M. The service became `inactive (dead)`, which is normal after successful completion of a oneshot. The timer is the persistent scheduling unit. `OnUnitActiveSec` measures from unit activation; these checks are not replayed for periods the host was off. Local journal persistence after reboot was not separately verified. A warning exit may mark a service run failed even though the timer continues; this distinction should be included in future alert rules. Duplicate journal rows are explained by both stdout capture and explicit logger writes.

![Actual timer-triggered service and its successful exit](assets/30-linux-timer.png)

*Figure 29 — TriggeredBy the timer, main process status0/SUCCESS and completed oneshot. Inactive service state here is expected, not a monitoring outage.*

## 15. Legacy backup automation and actual DC01 recovery

### 15.1 Source review: security and failure handling

The existing privileged backup scripts were reviewed from the operator's displayed `Get-Content` output. Independent pre-exposure byte-for-byte copies were not located in the repositories, so the signed replacements were treated as newly reviewed releases, not as evidence that old scripts had never been altered. No unexpected payloads or credentials were visible in the reviewed source. The three scripts and their original business policies are:

| Script | Function / policy | Decision |
|---|---|---|
| `Test-NovaDCBackupHealth.ps1` | B: available, healthy, ≥20% free; last successful event ≤26h; target ≥7 System State versions | Correct query failure handling, sign and restore health task. |
| `Test-NovaBackupHealth.ps1` | Same health/capacity/freshness policy; ≥7 recovery versions | Correct, sign and restore. |
| `Invoke-NovaDCBackupRetention.ps1` | After successful backup ≤4h old, retain seven newest System State versions | Keep disabled pending independent safe release and validated deletion policy. |

All three original scripts called `wbadmin get versions` and counted English output text without checking the native process exit status immediately. If the catalogue query failed, it could count zero versions and generate a misleading warning or even a success result. The retention script could misreport that no pruning was required. The monitor patch therefore used an absolute executable and checked the native process result before counting versions. The following excerpt shows the actual DC monitor correction; FILES01 uses event 4101 instead of 4201.

```powershell
$VersionOutput = & "$env:SystemRoot\System32\wbadmin.exe" get versions -backupTarget:B: 2>&1
$QueryExitCode = $LASTEXITCODE
if ($QueryExitCode -ne 0) {
    Write-EventLog -LogName $LogName -Source $EventSource `
        -EventId 4201 -EntryType Error `
        -Message "Backup catalogue query failed. Exit code: $QueryExitCode"
    exit 1
}
```

The legacy health scripts preserve their historical warning exit code 0; a scheduler result of 0 therefore cannot distinguish warning from healthy. Inspect event severity and IDs. A backup success event by itself also does not prove that the correct target/catalogue/version contains a recoverable image. Cross-check both event and catalogue. The old retention script used `wbadmin delete systemstatebackup -keepVersions:7 ... -quiet`, a destructive command by design; it was not run or re-enabled during this recovery work. The native deletion command, target checks and recovery prerequisites must be reviewed before restoring automated pruning.

### 15.2 Restoring health monitoring without weakening controls

On the signing workstation, each submitted health script was hash-checked, the original preserved, the correction applied and the resulting script signed with the existing lab certificate. On the destination servers, the restoration batch verified expected signer and operator-entered signed hash, reset the script ACL from the secured Scripts parent, checked allowed identities, exported the previous task definition and changed the action to the absolute PowerShell executable with AllSigned and noninteractive mode. The original task schedule and SYSTEM identity were retained; the tasks were enabled and manually triggered through Task Scheduler. No additional duplicate monitor was created.

| Server | Healthy event | Warning event | Error event |
|---|---:|---:|---:|
| DC01 (`NovaDCBackupMonitor`) | 4200 | 4202 | 4201 |
| FILES01 (`NovaBackupMonitor`) | 4100 | 4102 | 4101 |

### 15.3 A real alert — not a monitoring deployment failure

DC01's restored monitor ran at 23:08:09 on 3 December and returned exit1. Event4201 at 23:08:17 reported the last successful backup was **56.94 hours old** and only **two** System State versions were available. Expected policy was ≤26h and seven versions. The task itself ran as intended; the health result correctly failed. The script ACL was now SYSTEM and Administrators only.

![DC01 real stale-backup alert](assets/31-dc-backup-alert.png)

*Figure 30 — Genuine backup health error, unlike the earlier synthetic monitoring test. The restored task detects stale recovery data.*

FILES01's restored monitor at 23:12:50 returned 0; event4100 reported B: Healthy, 97.89% free, last successful backup at 22:00:40 on 3 December, 26 available recovery versions and target seven. The task and backup health both passed. The backup policy states a minimum of seven, not an instruction to delete all extra file-server versions.

![FILES01 restored health monitor passing](assets/32-file-backup-pass.png)

*Figure 31 — FILES01 backup monitoring restored, current successful backup and sufficient recovery depth.*

On DC01 a read-only catalogue query displayed two prior versions, dated 27 November and 1 December, both System State capable. The query returned exit0. `wbadmin get status` showed file discovery progress, so a backup was already running. The correct action was to allow it to finish, not launch a second backup or prune historical versions. The actual Windows backup job was not deliberately disabled.

### 15.4 Successful completion on 4 December

```powershell
wbadmin get versions -backupTarget:B: -machine:nova-dc01
Get-WinEvent -FilterHashtable @{
    LogName = 'Microsoft-Windows-Backup'
    Id = 4
} -MaxEvents 1 | Select-Object TimeCreated,Id
```

**Expected:** new successful backup event and an additional System State-capable recovery version. **Actual:** event4 at **4 December 2026, 00:14:55 CET**. The new catalogue entry had local backup time 3 December 23:00 and version identifier `12/03/2026-22:00`; all three entries advertise recovery of volumes, files, applications and System State. The freshness issue recovered. Depth is now **3/7** and cannot be fixed immediately by claiming seven copies. Keep retention disabled pending safe review and continue accumulating real backups. A new task health event after this completion is not independently captured; no actual restore of the newest DC backup has been performed. The reason for the earlier gaps still needs investigation.

![Latest DC01 recovery catalogue and successful event](assets/35-dc-backup-recovered.png)

*Figure 32 — The post-closure backup completed successfully. Three catalogue entries and a new event4 support freshness recovery. Snapshot IDs are masked.*

## 16. Final configuration archive and recovery evidence

### 16.1 Final local Proxmox configuration export

The initial off-host VM backup was a recovery prerequisite, not a backup of all new CR-016 network and monitoring changes. At closure we created a new scoped configuration archive, after completing the implementation. It includes the host's network files, storage settings, firewall policy, firewall VM configuration and Linux health-monitoring script and unit files. `tar -czf` compresses the files; gzip is not encryption. A root-only temporary directory and umask protect the source staging files, and the archive was moved to the encrypted external recovery volume.

```bash
(
set -e
umask 077
DIR=$(mktemp -d /root/cr016-final.XXXXXX)
tar -czf "$DIR/proxmox-config.tar.gz" -C / \
    etc/network/interfaces \
    etc/network/interfaces.d \
    etc/hosts \
    etc/pve/storage.cfg \
    etc/pve/firewall/cluster.fw \
    etc/pve/nodes/nova-prox01/host.fw \
    etc/pve/nodes/nova-prox01/qemu-server/100.conf \
    usr/local/sbin/nova-storage-health \
    etc/systemd/system/nova-storage-health.service \
    etc/systemd/system/nova-storage-health.timer
tar -tzf "$DIR/proxmox-config.tar.gz"
sha256sum "$DIR/proxmox-config.tar.gz"
)
```

The actual listing contained all requested paths, including the `interfaces.d/sdn` entry, and the source SHA-256 was produced. Listing an archive verifies it can be read/listed, not that applying its contents will restore a functioning host. It does not contain all VM disks or a complete PVE/AD configuration image. The source fingerprint is useful for independent byte verification, not a replacement for a signature or recovery test.

### 16.2 Independent destination integrity and pfSense export

The operator copied the archive via the authorized management path. The destination drive was `R:`, not `H:` on this machine. The following command compared the independent destination's hash with the source hash.

```powershell
$Final = 'R:\NovaCorp\CR-016\Final'
$Expected = '6653f45c2b81f36632d7e71e1615bcfd8bc637586955447631913a6bab4c267c'
$Actual = (Get-FileHash "$Final\proxmox-config.tar.gz" -Algorithm SHA256).Hash
$Actual -eq $Expected
```

**Actual:** True. The operator also saved the final pfSense configuration through Diagnostics → Backup & Restore, following the instructed encrypted export settings (all configuration, include packages, omit RRD data, encryption enabled), and created a SHA-256 manifest. The screenshot confirms the file presence; the native XML encryption selection, decryption/restore and its independently compared checksum were not separately captured. The external recovery volume was previously verified BitLocker-protected; final lock/disconnect was requested but not independently shown. No raw configuration or recovery credentials are included here.

![Destination hash comparison returns true](assets/33-offhost-hash.png)

*Figure 33 — Final Proxmox configuration transfer verified byte-for-byte against the source digest.*

![Final external recovery files](assets/34-recovery-artifacts.png)

*Figure 34 — Final recovery folder contains the pfSense XML, Proxmox configuration archive and manifest.*

| Artifact | Length | Verified outcome |
|---|---:|---|
| `proxmox-config.tar.gz` | 2,981 bytes | Source and destination SHA-256 matched. |
| `pfsense_cr-016_final_backup.xml` | 75,737 bytes | File present; encrypted export operator-confirmed, restore not tested. |
| `SHA256-Manifest.csv` | 288 bytes | File present; manifest contents not independently displayed. |

## 17. Validation, remaining risk and acceptance

### 17.1 Consolidated acceptance matrix

The table is deliberately scoped: a PASS is tied to the described test, not to an unlimited security claim. A conditional closure preserves open gates without artificially extending implementation time or hiding operational risk.

| Gate / test | Expected | Actual / disposition |
|---|---|---|
| Initial independent recovery | Encrypted off-host archive, matching hashes, disposable restore | Scoped PASS; firewall VM boot restore not tested. |
| VPN_ADMIN identity / route | Separate keys and /32s; correct source and selected route | Functional PASS; exposed earlier key revocation evidence still open. |
| Staff route negative | Packet through staff tunnel, policy denies | PASS; selected route and matching drop log. |
| Proxmox management | Correct VLAN10 return path and authorized access | PASS in observed scope; legacy IP/default retained, host policy enforces isolation. |
| Proxmox host filtering | Reviewed active host rules, direct legacy access denied | Scoped PASS; rollback timer cancelled after validation. |
| pfSense GUI | Protected management allowed; direct WAN GUI denied | Scoped PASS; automatic anti-lockout rule removed. |
| RDP | Approved admin TCP succeeds, staff TCP denied, NLA | 3/3 positive and 3/3 negative; user confirmed access, individual interactive proof limited. |
| External admin transport | Hotspot, handshake, protected ports | PASS from tested mobile network. |
| Public service exposure | Direct TCP22/443/445/3389/8006 fail | 5/5 expected denials; not exhaustive port/IPv6 assessment. |
| Unknown key | No authentication / service access; authorized recovery | PASS; not proof of revoking previously authorized key. |
| Cloudflare DDNS | Successful update and correct DNS answer | Scoped PASS; real address change and live re-resolution not tested. |
| INC-016B | Firewall stop causes loss; local recovery restores business | Scoped PASS; exact RTO unavailable. |
| INC-016A | Excessive rule simulation and correction | Deferred by owner to 2027; not executed. |
| Windows monitor | All role checks; healthy event and synthetic alert | PASS; initial collector defect corrected. |
| Signed release / ACL | Valid, pinned hash; protected executable path | Scoped PASS all three; broader root ACL open. |
| Windows scheduler | New task execution, reports, events | 3/3 PASS on manual task invocation; unattended repetition not separately captured. |
| Proxmox monitor | Healthy check, synthetic alert, timer-triggered run | 8/8 PASS, test exit2 and timer exit0. |
| Legacy health tasks | Restore reviewed signed monitors | Both restored; DC01 genuine error and later backup recovery. |
| Final recovery copies | Configuration archive present, hash matched | Proxmox PASS; pfSense presence shown, native encryption/restore evidence limited. |

### 17.2 Operational exceptions and follow-up register

| Priority / finding | Remaining action |
|---|---|
| Credential security — open gate | Verify previous administrator-client key revocation/replacement from trusted records; if not done, revoke and replace via independent console before further privileged use. Never publish the exposed key. |
| Privileged endpoint security | Resolve accepted lab-only at-rest/servicing exception for main admin endpoint and protect datastore; avoid domain-admin credentials on inadequately protected endpoints. |
| Root C: permissions | Scope and remediate broader excessive NTFS access after impact review. Do not blanket-reset system volume. Audit other privileged executables and owners. |
| DC01 backup health | Freshness recovered 4 Dec, depth 3/7. Verify next monitor result and recurring backups; investigate missed schedule. Retention remains disabled pending signed safe release. |
| Recovery | Verify latest encrypted configuration and lock/disconnect; test actual recovery at later DR gate. Maintain recovery-key access separately. |
| INC-016A | Owner-deferred 2027 incident exercise. Not a completed acceptance test. |
| Network evidence | RDP interactive proof limits, host peer RDP deferred, wider IPv6 exposure, actual ISP IP change and client re-resolution not established. |
| Monitoring | Central notification/offline detection, CSV retention, reboot persistence and warning-branch testing remain later work. |

**Conditional closure:** implementation was accepted on 3 December with recorded exceptions. The new successful DC01 backup on 4 December removes the observed freshness blocker, not all backup or credential risks. The next candidate is CR-017; before risky identity changes, confirm emergency access and current recovery, and close the credential gate. No new CR-017 deployment is implied by this record.

## 18. Operator runbook, command reference and glossary

### 18.1 First response to a symptom

| Symptom | Smallest useful check | Interpretation / next action |
|---|---|---|
| VPN active but nothing works | WireGuard latest handshake/transfer, `Find-NetRoute` | Interface state is not authentication; distinguish stale endpoint, outer transport and inner routing. |
| Handshake works, GUI fails | `Test-NetConnection` with source/interface, relevant PF/host logs | Check intended port, ingress source and return route, then application authentication. |
| Staff cannot reach admin GUI | Selected route plus pfSense block log | If expected denial, do not broaden access. Verify staff business resource if needed. |
| pfSense unavailable | Physical VMware console, `qm status 100` | Use independent console; if guest stopped unexpectedly, inspect reason then authorized startup. |
| AD replication alert | `repadmin /showrepl` on both DCs and namingContexts | Distinguish missing collector data from actual replication failure. |
| PowerShell script blocked | `Get-ExecutionPolicy -List`, `Get-AuthenticodeSignature`, `Get-FileHash` | Verify release and publisher; don't switch to Bypass to conceal signature failure. |
| Health task reports error | Recent task result, new event and report | A nonzero exit can be a genuine detected fault, not a broken scheduler. |
| Linux service says inactive | Timer next run, service `Result`, journal | Successful oneshot is normally inactive after it exits. |
| Backup stale | Backup event4, `wbadmin get versions`, `wbadmin get status` | Check active job before launching anything. No deletion until recovery gate is satisfied. |

### 18.2 Operational command reference

These commands were used in this change or are the documented read-only operational checks. Run only on the correct host under authorized identity; do not make a configuration change simply because a probe fails.

```powershell
# Windows route and service validation
Find-NetRoute -RemoteIPAddress 10.10.10.2
Test-NetConnection 10.10.10.2 -Port 8006
Resolve-DnsName nova-files01.nova.corp -Server 10.10.20.10
# Monitoring and local events
Get-ScheduledTaskInfo -TaskName 'Nova Infrastructure Health Monitor'
Get-WinEvent -FilterHashtable @{
    LogName='Application'; ProviderName='NovaInfrastructureHealth'
} -MaxEvents 1 | Format-List TimeCreated,Id,LevelDisplayName,Message
# Backup status and permissions
wbadmin get versions -backupTarget:B: -machine:nova-dc01
icacls 'C:\NovaAdmin\Scripts'
Get-AuthenticodeSignature 'C:\NovaAdmin\Monitoring\Test-NovaInfrastructureHealth.ps1'
```

```bash
# Proxmox routing / firewall inspection
ip -br addr
ip route
pve-firewall status
iptables -S PVEFW-HOST-IN
ip6tables -S PVEFW-HOST-IN
qm status 100
# Storage and scheduled health
pvesm status
lvs -o lv_name,lv_size,data_percent,metadata_percent,lv_attr
systemctl list-timers nova-storage-health.timer --all
journalctl -u nova-storage-health.service -n 20 --no-pager
```

```sh
# pfSense Diagnostics command prompt: read-only PF inspection
pfctl -s info
pfctl -sr
netstat -rn -f inet
```

### 18.3 Glossary

| Term | Plain-language meaning |
|---|---|
| Management plane | Administrative interfaces and services used to operate infrastructure. |
| Underlay / overlay | Actual network carrying packets / logical VPN network built above it. |
| Bridge, VLAN, trunk | Virtual Ethernet switch, separate broadcast segment, link carrying multiple tagged segments. |
| Ingress | Interface on which a packet arrives; crucial for pfSense rule placement. |
| PF state | Recorded connection relationship used to allow legitimate reply traffic. |
| Quick rule | PF rule that stops further evaluation when matched. |
| AllowedIPs | WireGuard routing/peer-selection and accepted inner-source constraint. |
| DNAT / SNAT | Destination/source address translation. Port forwarding is a form of DNAT. |
| CGNAT | ISP-controlled NAT that may prevent ordinary home-router inbound forwarding. |
| DDNS / TTL | Automated DNS-record updates / resolver cache lifetime. |
| NLA | RDP authentication before full remote desktop session establishment. |
| SHA-256 | A byte fingerprint; equality verifies copied content, not successful recovery or authorized origin by itself. |
| Authenticode | Windows digital code signature used to verify integrity and trusted publisher. |
| DACL / ACE / SDDL | Access control list, individual access entry, text representation of security descriptor. |
| SYSTEM | Highly privileged local Windows service identity; executable paths must be protected. |
| Thin pool | LVM storage whose physical blocks are allocated as needed; data and metadata capacity both matter. |
| Oneshot / timer | Unit that runs and exits; separate unit schedules activation. |
| RTO / RPO | Recovery time objective / acceptable data loss; neither is established by archive presence alone. |

## 19. Lessons learned, final state and conclusion

The biggest architectural lesson is that segmentation is not simply creating VLANs or installing a VPN. It requires a working underlay, correct routes in both directions, key-based peer authentication, narrowly scoped ingress firewall rules, host protection where traffic bypasses the router, and application authorization. Each layer has its own evidence. The negative tests mattered because they demonstrated intentional denials through the correct path rather than relying on missing routes.

Recovery and monitoring provided equally important lessons. A backup on the same host is not independent recovery; a matching hash is not a successful VM restore; an encrypted volume is not an ACL; a successful monitor run is not necessarily a healthy system; an unhealthy monitor result is not necessarily a real service fault. The v1.0 replication incident, unsigned script rejection, excessive NTFS permissions and genuine stale-backup alert illustrate why we must diagnose evidence before changing the infrastructure.

The lab now has a dedicated administrator path, protected management services, external VPN access with DDNS, independent console recovery, signed Windows monitoring and a Proxmox storage timer. The final configuration copy is available off-host and the latest DC01 backup completed. The owner selected conditional closure, with meaningful exceptions retained rather than falsely completed. This is a more useful foundation for operating a simulated enterprise than adding more repeated tests of already validated functionality.

**Next working approach:** target at most two build days per CR; group related implementation and verification steps; repeat a test only when the relevant configuration or failure changes; preserve detailed journals and evidence; defer optional incident simulations explicitly to the 2027 operations backlog. Security-critical or destructive prerequisites are not waived by a time target. CR-017 is next for planning and execution after the recovery and credential preflight. The locked roadmap and CR IDs are unchanged.

### Evidence and publication notes

This edition contains selected actual captures from 3 December and the post-midnight backup confirmation, along with six original explanatory diagrams. Earlier recovery and management-stage captures are described from the private chronological engineering journal; they are not all available as transferable originals in this public package. Some screen captures were cropped to the relevant result and masked for privacy; they do not prove facts outside the visible fields. The private evidence archive retains the available original December 3 captures and their SHA-256 manifest. Raw images, public endpoint details, keys, configuration archives and sensitive identifiers must remain private. Any exposed-key screenshot must not be published or mirrored as an unredacted artifact. The public journal does not contain full live script bytes or private task XML exports; code extracts are labeled and described in context. The source of exact historical commands and evidence remains the private engineering journal.

### References for further study

The following documentation sources are also recorded in the working journal. They explain technologies and command semantics; they are not proof of any lab result.

- Netgate: WireGuard interface assignment and rules — https://docs.netgate.com/pfsense/en/latest/vpn/wireguard/assign.html and https://docs.netgate.com/pfsense/en/latest/vpn/wireguard/rules.html
- Netgate: pfSense configuration backup — https://docs.netgate.com/pfsense/en/latest/backup/configuration.html
- Microsoft: Find-NetRoute — https://learn.microsoft.com/en-us/powershell/module/nettcpip/find-netroute
- Microsoft: backup versions and System State retention — https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/wbadmin-get-versions and https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/wbadmin-delete-systemstatebackup
- Proxmox firewall documentation — https://github.com/proxmox/pve-docs/blob/master/pve-firewall.adoc
- WireGuard Windows enterprise management — https://github.com/WireGuard/wireguard-windows/blob/master/docs/enterprise.md

**End of CR-016 public engineering journal.**
