---
title: "The employee could sign in, but her departmental drive was missing."
summary: "On the physical laptop over the VPN, Moyo signed in but had no Z: drive. First the firewall blocked SMB by design. After a narrow rule, the drive still needed a restart."
date: "2026"
outcome: "Drive mapped after a restart; no policy root cause claimed"
status: "tested"
systems: ["nova-lap01", "nova-files01", "nova-fw01"]
sourceUrl: "https://github.com/EtiDavid/Nova-Corp/blob/main/docs/Documentation/Change-Requests/CR-A_Remote_Workstation_Onboarding.md"
type: "real"
cr: "CR-A"
services: ["dfs", "group-policy", "smb-ntfs"]
lines: ["files"]
segment: null
pin: { col: 30.5, row: 66 }
featured: 3
shortTitle: "The employee could sign in, but her departmental drive was missing"
saw: "Moyo signed in on the laptop over the VPN, but there was no Z: drive."
cause: "The firewall initially blocked file sharing. After the approved file connection was allowed, the folder could be opened directly, but the drive still did not appear at sign-in."
fix: "The lab allowed file sharing from the laptop to FILES01. The drive appeared after a restart, without a manual mapping or further policy edit."
proof: "Moyo opened the IT drive and created, edited and deleted a test file. Other department folders were denied. The contractor test account received no drive, and remote administration remained blocked."
limits: "How the mapping was applied after the restart was not inspected, so no policy root cause is claimed. A gpupdate /force does not prove every logon operation reruns. The test used one synthetic file."
copyStatus: "rewritten"
---

## How I worked it out

### 1. Stage one: the firewall

**Actual:** with the original VPN rules, direct SMB to FILES01 was denied. The firewall counter showed blocked traffic, and the INFRA rule was blocking TCP 445. Access to the domain controllers still passed.

**Interpretation:** that was the design: the staff VPN did not allow file servers.

{{evidence:smb-before-445-fails}}

{{evidence:smb-block-logs}}


### 2. A narrow rule

**Method:** I added one rule, above the INFRA block: pass TCP 445 from 10.10.60.11 to 10.10.20.20, logged.

**Actual:** after it, FILES01 on TCP 445 was True, while 3389 and 5985 were False, and domain controller ports 53 and 88 and the locator still worked, 6 of 6.

{{evidence:smb-rule-position-5}}

{{evidence:smb-rdp-winrm-matrix}}


### 3. Stage two: the drive

**Actual:** after a user policy refresh the user policy completed, but the laptop still had only C: and no connections listed. The name resolved and TCP worked. Browsing the DFS namespace directly showed the same five folders.

**Interpretation:** DFS itself worked. The drive was still missing.

{{evidence:drive-gpupdate-no-mapping}}


### 4. Restart

**Method:** I did not map the drive by hand or change any policy, and restarted the laptop.

**Actual:** after the restart, Z: appeared automatically, pointing to the IT share.

{{evidence:drive-z-after-restart}}


### 5. What Moyo and John could do

**Actual:** Moyo created, wrote, read, appended to and deleted a synthetic test file on Z: (8 of 8 steps), and the file was gone after cleanup. Finance, HR, Management and Sales were each denied. John, in the Contractors OU, had no mapped drive and was denied all five department folders, 7 of 7 checks including his identity.

{{evidence:moyo-it-file-operations}}

{{evidence:moyo-four-denied}}

{{evidence:john-five-denied}}


### 6. Check the firewall again

**Actual:** new logs showed RDP and WinRM attempts blocked and SMB allowed.

{{evidence:rdp-winrm-blocked-logs}}

{{evidence:smb-before-after-logs}}

 The staff VPN is not a privileged administrator VPN.
