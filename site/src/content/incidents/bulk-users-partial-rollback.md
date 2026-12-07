---
title: "A bulk onboarding script left half-created accounts."
summary: "The first onboarding run failed password policy checks after creating five disabled accounts. The script was repaired to roll back incomplete users."
date: "Engineering journal"
outcome: "Rollback and clean five-user onboarding verified"
status: "tested"
systems: ["nova-dc01", "nova-dc02"]
sourceUrl: "https://github.com/EtiDavid/Nova-Corp/blob/main/docs/explore/incidents/bulk-users-partial-rollback.md"
type: "real"
cr: "CR-011"
services: ["active-directory"]
lines: ["identity"]
segment: null
pin: null
shortTitle: "A bulk onboarding script left half-created accounts."
saw: "A bulk account setup reported a password error and left incomplete, disabled accounts in Active Directory."
cause: "The tool created the accounts before checking whether the new passwords could be set. A failure left the accounts behind."
fix: "The tool was changed to clean up incomplete accounts when a later step failed. The weak-password test was repeated."
proof: "A valid import created five accounts in the intended department and group. Repeating the import skipped the accounts already created."
limits: "This covers the bulk-user script only. The other scripts have their own failure records in the toolkit journal."
copyStatus: "rewritten"
---
