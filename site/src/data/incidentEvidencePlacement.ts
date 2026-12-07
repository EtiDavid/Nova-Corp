// Where each original-journal screenshot goes in an incident: right after the numbered step whose result it shows.
// Keys are the step numbers in the public incident source. Every id must exist in approvedPdfEvidence.json (the build fails if not).
export const evidenceAfterStep: Record<string, Record<string, string[]>> = {
  // "0" places a screenshot in the Problem section: the state before or at the start of the incident.
  "dns-client-outage": { "1": ["dns-timeout"] },
  "file-permission-denial": { "0": ["permission-positive-baseline", "permission-injector-blocked", "permission-unblocked"], "2": ["permission-denial-observed"], "3": ["file-permission-isolation"], "6": ["permission-explicit-deny"], "7": ["permission-repair-pass"] },
  "dc01-outage": { "4": ["dc02-sysvol-available"], "7": ["dc01-recovery-gpupdate"] },
  "backup-target-unavailable": { "2": ["backup-disk-offline"], "6": ["backup-file-recovery"], "7": ["backup-sha256-match"] },
  "gpo-link-disabled": { "1": ["gpo-disabled-link"] },
  "replication-divergence": { "5": ["replication-rejected-8457"], "6": ["replication-restored"] },
  "two-faults-one-symptom": { "6": ["two-faults-group-membership"], "7": ["two-faults-cifs-ticket"], "8": ["two-faults-share-opens"] }
};
