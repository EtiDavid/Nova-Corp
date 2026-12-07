---
title: "DC01 went offline. Sign-ins kept working through DC02."
summary: "A controlled outage tested whether the second Domain Controller could keep company sign-ins and resources available."
date: "November 2026"
outcome: "Directory continuity verified"
status: "tested"
systems: ["nova-dc01", "nova-dc02", "nova-client"]
sourceUrl: "https://github.com/EtiDavid/Nova-Corp/blob/main/docs/explore/incidents/domain-controller-outage.md"
type: "controlled"
cr: "CR-013"
services: ["active-directory", "dns", "kerberos"]
lines: ["identity"]
segment: null
pin: { col: 70.8, row: 10.8 }
shortTitle: "DC01 went offline. Sign-ins kept working through DC02."
saw: "The lab deliberately stopped DC01 to test sign-in continuity."
cause: "The exercise checked whether a work computer could find DC02 when DC01 was unavailable."
fix: "The workstation found DC02 and continued to sign in."
proof: "After DC01 returned, the lab checked the services and all five directory replication partitions."
limits: "Signing in through DC02 is not a server restore. A complete System State restore of a domain controller has not been demonstrated."
copyStatus: "rewritten"
---
