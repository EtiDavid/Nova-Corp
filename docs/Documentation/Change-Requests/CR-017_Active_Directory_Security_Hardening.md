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

## Final assessment and limitations
The final 9 December assessment reduced the aggregate risk score from 50 at baseline (60 intermediate) to 30/100, with maturity unchanged at 2/5. Targeted remediation removed unnecessary schema privileges, prevented privileged credential delegation, restricted default computer provisioning, registered the server subnet and added DPAPI auditing. Both controllers passed connectivity, advertising, replication and service checks. All 16 GPOs were backed up. A workstation pilot verified explicit UNC mutual authentication and integrity requirements without disrupting policy share access. A user keyboard preference issue was corrected without changing regional culture.

Implementation passed within tested scope; conditional handoff is recommended. Residual authentication and audit findings, recovery coverage, broader UNC validation, independent evidence gaps and deferred incident simulations remain recorded privately. A scheduled post-change backup has not yet been verified. No raw security reports, account identifiers or credentials are published.
