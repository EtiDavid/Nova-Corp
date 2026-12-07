---
title: "An employee PC could reach firewall admin."
summary: "A controlled security check found a management path exposed to the employee network. More specific blocks were placed before a broad allow."
date: "November 2026"
outcome: "Management path blocked; business access retained"
status: "tested"
systems: ["nova-client", "nova-fw01", "nova-dc01", "nova-files01"]
sourceUrl: "https://github.com/EtiDavid/Nova-Corp/blob/main/docs/explore/incidents/pfsense-management-exposure.md"
type: "real"
cr: "CR-015"
services: ["pfsense-firewall"]
lines: ["network"]
segment: null
pin: { col: 33, row: 24.4 }
shortTitle: "An employee PC could reach firewall admin."
saw: "A normal employee PC could open firewall management pages it should not reach."
cause: "A broad rule let office computers reach the page used to change firewall settings."
fix: "The settings page moved to HTTPS. Two rules now block access to the settings page and management network before the general rule allows other traffic."
proof: "The office PC could still find servers, sign in, open shared files and browse the internet. It could no longer open the management pages."
limits: "This exercise covered the office PC. A later change tested a separate administrator VPN and confirmed that the employee VPN could not reach Proxmox management."
copyStatus: "rewritten"
---
