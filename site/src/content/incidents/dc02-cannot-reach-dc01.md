---
title: "DC02 could not reach DC01, but ping worked."
summary: "DC02 could ping the first domain controller, but required services did not connect. Restoring snapshots recovered the deployment. The original cause remains unproven."
date: "Date not recorded"
outcome: "Recovered by restoring snapshots; cause not proven"
status: "tested"
systems: ["nova-dc01", "nova-dc02", "nova-prox01"]
sourceUrl: "https://github.com/EtiDavid/Nova-Corp/blob/main/docs/Documentation/Change-Requests/Journal-CR-004.md"
type: "real"
cr: "CR-004"
services: ["replication", "vlan-segmentation"]
lines: ["identity", "network"]
segment: { from: "nova-dc01", to: "nova-dc02", line: "identity" }
pin: { col: 67, row: 23.5 }
shortTitle: "DC02 could not reach DC01, but ping worked."
saw: "DC02 could not open SMB or RPC connections to DC01, so I could not join it to the domain or promote it. Ping worked both ways."
cause: "The cause remains unproven. The later file server investigation confirmed a subnet mismatch in a separate incident with similar symptoms."
fix: "Both controllers were restored from their pre-change snapshots and the deployment was repeated."
proof: "On the clean baseline, ports 445 and 135 connected at once, the domain join and promotion worked, and replication was healthy."
copyStatus: "rewritten"
---

## How I worked it out

DC02 had just moved to [[VLAN]] 20. I was joining it to the domain and promoting it. From DC01, [[SMB]] (port 445) and RPC (port 135) reached DC02. From DC02, both failed. Ping worked in both directions the whole time. I tested one layer at a time.

### 1. Does basic IP work?

```powershell
ping 10.10.20.10
ping 10.10.20.11
```

**Expected:** both directions succeed. **Actual:** both did, in under 1 ms. ICMP worked, so basic reachability was fine. That did not rule out a TCP-level problem or asymmetric routing.

### 2. Does SMB connect?

```powershell
Test-NetConnection 10.10.20.10 -Port 445
```

**Expected:** `TcpTestSucceeded : True`. **Actual:** `False` from DC02, `True` from DC01 to DC02. The failure only went one way, and port 135 failed the same way.

### 3. Is Windows Firewall blocking it?

**Method:** I checked the Active Directory, File and Printer Sharing and RPC rule groups on DC01, then turned the firewall off completely.

**Expected:** if Windows Firewall were blocking the traffic, turning it off would let 445 and 135 connect.

**Actual:** all three rule groups were enabled, the network profile was `DomainAuthenticated`, and there were no block rules. With the firewall off: **same result.**

**Interpretation:** not the firewall.

### 4. Is it DNS?

```powershell
nslookup nova.corp
Resolve-DnsName nova.corp
```

**Expected:** if DNS were the problem, the domain name or its service records would not resolve.

**Actual:** I asked [[DNS]] for both names. Both resolved, and the LDAP and Kerberos SRV records were there.

**Interpretation:** not DNS.

<details>
<summary>Show the other 5 steps</summary>

### 5. What does the handshake look like?

**Method:** a capture on DC02 with Wireshark.

**Expected:** a complete TCP handshake: SYN, SYN-ACK, ACK.

**Actual:** DC02 sent a SYN, DC01 answered with a SYN-ACK, but DC02 never received it. DC02 kept resending the SYN until DC01 reset the connection.

**Interpretation:** a working ping had told me nothing about whether TCP would connect.

### 6. Is the Windows network stack dropping it?

```
pktmon start --etw -m real-time
```

**Expected:** if Windows on DC01 were dropping the reply, the SYN-ACK would never leave.

**Actual:** on DC01, the SYN arrived and the SYN-ACK left. Now and then a `land attack` drop showed up.

**Interpretation:** later captures with clean SYN packets failed the same way, so that was not the cause.

### 7. Is the virtual switch dropping it?

```bash
tcpdump -i vmbr1 -nn host 10.10.20.10 or host 10.10.20.11
```

**Expected:** if the bridge were at fault, some packets would arrive without being forwarded.

**Actual:** the Proxmox bridge saw the SYN, the SYN-ACK and every retransmission, and it forwarded all of them. ARP was fine.

**Interpretation:** this was the most useful test: it put the problem below Windows on DC01 and the bridge, and showed the bridge was not at fault.

### 8. Is pfSense involved?

**Why:** two hosts on the same VLAN are switched at the bridge, so this traffic never reaches pfSense.

**Method:** the VLAN 20 firewall rules and the bridge capture (exact screens not recorded).

**Expected:** no pfSense involvement in traffic between two hosts on VLAN 20.

**Actual:** I checked the VLAN 20 rules anyway, and the capture agreed.

### 9. Is DC02 itself broken?

**Method:** I built a fresh Windows Server, promoted it in a separate temporary domain, and connected to it from DC02 on 445 and 135.

**Expected:** if DC02 itself were broken, these connections would fail too.

**Actual:** both worked at once.

**Interpretation:** DC02 could make these connections; only DC01 and DC02 could not.

</details>

## Solution

After about 24 hours I stopped investigating. Nothing I could prove pointed to a fix, so I used the snapshots I had taken before the change. I restored DC01 and DC02, removed the temporary test environment, and ran the deployment again from checkpoint 1.

## Validation

All validation tests passed, and the problem did not come back.

## Finding: a similar failure was explained later

During the file server build I hit the same kind of failure: ping worked, but TCP connections to a domain controller failed. This time a capture on the Proxmox bridge showed FILES01 sending its traffic straight to the domain controller, while the domain controller sent its replies through pfSense. The cause was a mismatch: DC01 and DC02 were configured with a `/32` prefix and FILES01 with `/24`. I put all three servers on `/24` and it worked. The full case is [Same network, two subnet masks](/incidents/fileserver-subnet/).

I think the same setting was behind this failure, but I cannot prove it. This journal does not record the prefix lengths, and the rollback removed the evidence.

## Lessons

- A working ping proves very little. Test the real port, in both directions.
- Capture on the bridge, below the guests, before blaming a guest.
- A rollback can remove a symptom without explaining it. Take a baseline capture and check prefix lengths and routes before a big change.

## What this doesn't prove

I never proved the cause of this failure. The journal's best guess is a corrupted network state on DC02, but restoring the snapshots stopped me from testing it, and the subnet idea above is a suspicion, not a result.
