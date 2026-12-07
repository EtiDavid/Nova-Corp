---
title: "The VPN packets arrived, but no handshake completed."
summary: "Incoming WireGuard packets reached the firewall, yet the peer didn't authenticate until its client key pair was corrected."
date: "November 2026"
outcome: "Authenticated tunnel restored in historical test"
status: "tested"
systems: ["nova-fw01", "nova-client", "nova-dc01"]
sourceUrl: "https://github.com/EtiDavid/Nova-Corp/blob/main/docs/explore/incidents/wireguard-handshake.md"
type: "real"
cr: "CR-007"
services: []
lines: ["network"]
segment: null
pin: null
shortTitle: "The VPN packets arrived, but no handshake completed."
saw: "The laptop showed the VPN as active, but no data came back."
cause: "The key stored on the firewall did not match the laptop’s key, so WireGuard could not recognise the laptop."
fix: "The laptop received a new pair of keys. Registering its new public key on pfSense restored the connection."
proof: "The tunnel passed traffic in both directions and the approved domain controller tests passed."
limits: "This repair showed that the two devices could recognise each other. The later hotspot test checked whether a laptop could also connect from outside the home network."
copyStatus: "rewritten"
---
