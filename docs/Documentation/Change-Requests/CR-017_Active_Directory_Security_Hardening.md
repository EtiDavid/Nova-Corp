# CR-017 — Active Directory security hardening (in progress)

9 December 2026 — hands-on enterprise lab checkpoint, not a closed change.

## Why this matters
A workstation administrator should not automatically have access to server or domain-controller credentials. Separate administrative tiers limit the impact of a compromised account. Windows LAPS manages unique local administrator credentials on member computers, encrypting them in Active Directory and delegating retrieval by role.

## What was implemented and tested
- Separate domain, server and workstation administrative roles and logon isolation.
- Windows LAPS on one member server and two workstations. Forced rotation on a server and workstation generated successful directory and local account update events.
- Nine tested password retrieval outcomes matched the intended tier access matrix; standard user received no passwords.
- Domain controller authentication policies retain NTLMv2 compatibility while requiring LDAP signing and enabling channel binding when supported.
- Advanced audit policies record authentication, account changes, directory access and process creation. An initial audit regression was found by comparing effective before/after settings and corrected on both controllers.
- Both controllers passed secure LDAP connectivity and replication checks; an employee retained access to their department share and was denied another department's share. Named administrator access remained working (operator reported).

## How the evidence was validated
Group Policy reports and applied-policy summaries establish delivery; effective registry and audit policy queries establish configuration. Windows event logs establish observed outcomes. These are complementary checks, not interchangeable.
`auditpol /get /category:*` displays active audit policy; `gpresult /scope computer /r` lists applied policies; `repadmin /replsummary` summarizes AD replication. Successful logons and failed logons are both worth recording, while a completed process creation or directory change is usually a success-only event. Directory object auditing also depends on object auditing permissions (SACLs).

## Assessment and limitations
The 9 December PingCastle assessment confirmed modern LAPS on three member computers and LDAP signing on both domain controllers. However, the aggregate risk score increased from 50 to 60 out of 100; maturity stayed at 2/5. Privileged-account findings dominate the current score. This is not a successful final risk-reduction assessment. Targeted remediation and reassessment remain open; fresh local recovery evidence, keyboard standardization, temporary diagnostic cleanup, and final backup/closure are pending. Incident simulations are deferred, not passed.

Raw security assessment files, internal identifiers and credential-related screenshots are not published. This is a sanitized checkpoint, not the complete private engineering journal.
