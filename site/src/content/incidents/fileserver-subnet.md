---
title: "The same network, two different subnet masks."
summary: "NOVA-FILES01 used /24 while the domain controllers used /32. Investigation identified the inconsistent return path."
date: "2026"
outcome: "Consistent subnet configuration restored"
status: "tested"
systems: ["nova-files01", "nova-dc01", "nova-dc02"]
sourceUrl: "https://github.com/EtiDavid/Nova-Corp/blob/main/docs/Documentation/Change-Requests/NovaCorp_CR-008_File_Server_Deployment_Journal.pdf"
type: "real"
cr: "CR-008"
services: ["vlan-segmentation"]
lines: ["files", "network"]
segment: null
pin: { col: 50, row: 43.6 }
featured: 2
shortTitle: "Same network, two subnet masks"
saw: "The new file server could sometimes reach the domain controllers, but TCP 53 to a domain controller could fail. Some ping and name tests worked."
cause: "The two domain controllers were set to /32 and the file server to /24. The controllers sent their replies to the router instead of straight back, so the traffic took two different roads."
fix: "I restored all three servers on VLAN 20 to the intended /24."
proof: "After the domain join and restart, the secure channel test returned True, and both domain controllers resolved FILES01 and reached TCP 445."
limits: "The exact corrective command is not printed in the journal, so none is shown. A working TCP 445 test is not proof the file server is healthy, only that this path works."
copyStatus: "migrated"
---

## How I worked it out

While deploying NOVA-FILES01, some ping and name-resolution tests worked, yet TCP 53 to a domain controller could fail. A file service depends on reliable identity and DNS, so the baseline could not be accepted until the network was consistent.

### 1. Check whether the domain services can be found

**Why:** a domain join needs DNS service discovery as well as simple IP reachability.

```powershell
Test-Connection 10.10.20.10 -Count 4
Test-Connection 10.10.20.11 -Count 4
Resolve-DnsName _ldap._tcp.dc._msdcs.nova.corp -Type SRV
```

**Expected:** both controllers reachable and LDAP SRV records returned.

**Actual:** the SRV lookup returned both DCs. ICMP could succeed while TCP 53 failed.

**Interpretation:** a successful ping or DNS lookup did not explain the inconsistent TCP behavior.

### 2. Inspect the actual network configuration

**Why:** the server and the DCs should agree on which addresses are local.

```powershell
Get-NetIPAddress -InterfaceAlias "Ethernet" -AddressFamily IPv4 |
  Format-Table IPAddress,PrefixLength,InterfaceAlias
Get-NetRoute -AddressFamily IPv4 |
  Sort-Object DestinationPrefix |
  Format-Table DestinationPrefix,NextHop,InterfaceAlias,RouteMetric
```

**Expected:** all three servers use /24 with a connected 10.10.20.0/24 route.

**Actual:** DC01 and DC02 had /32 and lacked the connected /24 route; FILES01 had /24.

**Interpretation:** the endpoints disagreed on how to reach each other.

### 3. Observe packets instead of guessing

**Why:** confirm whether a DNS service is unresponsive or its response takes an unexpected path.

```bash
tcpdump -eni vmbr1 'host 10.10.20.20 and host 10.10.20.11 and tcp port 53'
bridge fdb show br vmbr1 | grep -iE '48:1c:07|fc:06:57|4d:46:68'
```

**Expected:** SYN and SYN-ACK travel directly between hosts on the same VLAN.

**Actual:** SYN went directly to DC02; SYN-ACK was addressed to the pfSense MAC. Repeated retransmissions preceded a reset.

**Interpretation:** the service was responding. The return path was wrong.

### 4. Test the hypothesis

**Why:** determine whether consistent subnet assumptions restore connectivity.

**Method:** a temporary configuration change on FILES01. The journal does not print a separate command for it.

**Expected:** a temporary matching /32 configuration should route both directions consistently through the gateway.

**Actual:** temporarily changing FILES01 to /32 made the connection work.

**Interpretation:** this strengthened the diagnosis. It was an experiment, not the desired configuration.

### 5. Verify the final repair

**Why:** confirm that correcting the addressing restores several directory service ports, not only ping.

```powershell
Test-NetConnection 10.10.20.10 -Port 53
Test-NetConnection 10.10.20.11 -Port 53
Test-NetConnection 10.10.20.10 -Port 88
Test-NetConnection 10.10.20.10 -Port 389
Test-NetConnection 10.10.20.10 -Port 445
```

**Expected:** TCP connections succeed after the /24 correction.

**Actual:** the journal records successful application-port connectivity after the correction (recorded summary).

**Interpretation:** the intended direct same-subnet path was restored.

## Finding: why the workstation could still work

VLAN 40 traffic was routed through pfSense in both directions, so it never depended on the controllers' wrong idea of what was local. The journal records a successful client-to-DC02 TCP 53 test even while the same-VLAN servers had inconsistent subnet settings.

{{evidence:subnet-vlan40-positive}}

## Finding: how this differs from the earlier DC02 failure

Earlier, DC02 could ping DC01 but could not use its services. Rolling back recovered that build, and its cause remains unproven. The subnet mismatch was confirmed here, in a separate investigation. [Read the earlier investigation](/incidents/dc02-cannot-reach-dc01/).

## Validation commands

```powershell
Test-ComputerSecureChannel -Verbose
Resolve-DnsName nova-files01
Test-NetConnection nova-files01 -Port 445
```
