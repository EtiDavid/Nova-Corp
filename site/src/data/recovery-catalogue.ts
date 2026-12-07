/**
 * Central recovery architecture (v2 §7.3–7.4). One source for /recovery/ and the Step 7 tests.
 * Facts come from: the backup journal (CR-012), the AD resilience journal (CR-013), the DFS/Shadow Copies
 * journal (CR-010), docs/explore/virtualization/{BACKUPS,storages/nova-backup,snapshots/100}.md,
 * docs/explore/files/{VSS,SHADOW_COPY_RECOVERY,VOLUMES}.md, the incident journal (CR-014) and the
 * administrator-VPN journal (CR-016 chapters 3 and 11) with its sanitized summary.
 * Later verified evidence wins for the affected fact only (e.g. seven archive entries after the fresh
 * firewall archive, retention automation later disabled). "Not recorded" is never filled in.
 * No backup, restore or snapshot was run for this website.
 */
import type { Check, Link, MachineMap } from "../components/machine/types";
import type { Story } from "../components/directory/types";

export type Mechanism = {
  id: string; name: string; kind: string;
  source: string; protects: string; target: string; frequency: string; retention: string;
  method: string; observed: string; limit: string;
  state: "Recorded test" | "Recorded configuration" | "Not tested";
  links: Link[]; evidence?: string[];
};

export const mechanisms: Mechanism[] = [
  { id: "shadow-copies", name: "Shadow Copies (Previous Versions)", kind: "Snapshot · same volume",
    source: "NOVA-FILES01", protects: "D: (NovaData), the five department folders", target: "Shadow storage on the same server and storage",
    frequency: "Daily at 07:00 and 12:00", retention: "Not recorded as a setting. 30 snapshot objects were listed across two volume identifiers, 9 of them client-accessible",
    method: "Previous Versions tab on the file or folder, or read the copy from a temporary read-only mount",
    observed: "An earlier IT file version was read back and its SHA-256 matched the original; Previous Versions showed an earlier Finance document",
    limit: "Same server and storage: if the volume is lost, the copies may be lost with it. 30 objects are not 30 tested restores",
    state: "Recorded test", links: [["Shadow Copies", "files/shadow-copies/"], ["FILES01 Shadow Copies", "systems/nova-files01/#shadow-copies"]], evidence: ["shadow-copy-previous-it", "vss-previous-versions"] },
  { id: "wsb-files", name: "Windows Server Backup · company files", kind: "Backup · separate virtual disk",
    source: "NOVA-FILES01", protects: "D:\\NovaData (file and volume data only)", target: "B: NovaBackup, a 100 GiB virtual disk stored on the Proxmox nova-backup storage",
    frequency: "Daily at 22:00 (VSS Copy Backup)", retention: "Monitored against a target of at least 7 recovery versions; no automatic pruning task on this server",
    method: "Restore a file or folder from a chosen version to an alternate path, then compare it before returning it",
    observed: "A deleted Finance file was restored. A naturally scheduled run completed. After the backup disk was taken offline and repaired, a restored IT file's SHA-256 matched the original",
    limit: "No System State or bare-metal backup of FILES01. A file restore is not a server restore. B: is on the same physical host",
    state: "Recorded test", links: [["Windows Server Backup", "files/backup/"], ["Backup disk offline", "incidents/backup-target-unavailable/"]], evidence: ["fileserver-scheduled-backup-pass", "backup-sha256-match"] },
  { id: "wsb-system-state", name: "Windows Server Backup · DC01 System State", kind: "Backup · separate virtual disk",
    source: "NOVA-DC01", protects: "System State: the directory database, SYSVOL, registry and boot files", target: "B: NovaDCBackup, a 60 GiB virtual disk stored on the Proxmox nova-backup storage",
    frequency: "Daily at 23:00; the task catches up when the VM was off", retention: "Keep-7 automation was built with a safety gate, then disabled pending a safe review. Catalogue depth at the last recorded check: 3 of 7",
    method: "System State recovery of the domain controller (directory-aware); not attempted",
    observed: "An earlier health check reported a 48.82-hour stale backup after the VM had been powered off. A later check found a separate 56.94-hour gap. A subsequent backup succeeded and the catalogue listed three versions that include System State, against a target of seven",
    limit: "No System State or directory restore has been tested. A successful backup is not a recovered domain controller",
    state: "Recorded test", links: [["DC01 System State", "systems/nova-dc01/#system-state"], ["Stale backup investigation (earlier alert)", "incidents/dc-backup-stale/"], ["Later alert and recovery (journal, pp. 42–45)", "journals/Journal-CR-016/#page-42"]], evidence: ["dc-backup-health-failed"] },
  { id: "proxmox-snapshots", name: "Proxmox snapshots", kind: "Rollback point · same storage",
    source: "NOVA-PROX01", protects: "One VM disk state at a point in time", target: "The same local-lvm thin pool as the running VM",
    frequency: "Taken before risky changes", retention: "One retained: the known-good pfSense snapshot. 20 obsolete snapshots were removed when the thin pool reached 86.73% (52.88% after cleanup)",
    method: "Roll the VM back to the snapshot after checking the recovery runbook",
    observed: "The snapshot exists; no rollback is recorded",
    limit: "Not an archive: it depends on the same storage and host. Rolling a domain controller back can bring back old directory data, so the journals rely on System State and replication for the directory, not snapshot rollback",
    state: "Recorded configuration", links: [["PROX01 snapshots", "systems/nova-prox01/#snapshots"], ["Snapshot storage pressure", "incidents/proxmox-storage-pressure/"]] },
  { id: "proxmox-archives", name: "Proxmox VM archives (vzdump)", kind: "Archive · separate Proxmox disk",
    source: "NOVA-PROX01", protects: "Whole VMs: VM 100 (pfSense) and VM 101 (DC01)", target: "nova-backup: a directory store at /mnt/nova-backup on its own disk inside Proxmox",
    frequency: "One monthly job for VMs 100 and 101, plus archives taken before changes", retention: "keep-last=30 on the job. Seven archive entries after a fresh firewall archive: five of VM 100, two of VM 101",
    method: "Restore the archive to a VM",
    observed: "The fresh firewall archive was created in snapshot mode with all older archives kept and its SHA-256 recorded. No VM restore was performed",
    limit: "Same physical host. The DC01 archives date from before the current directory and are stale. No archive of VMs 102, 103, 104 or 201. Crash-consistent, not proof of application consistency",
    state: "Recorded configuration", links: [["PROX01 VM archives", "systems/nova-prox01/#vm-backups"], ["Original archive inventory", "reference/explore/virtualization/BACKUPS/"]] },
  { id: "pfsense-config", name: "pfSense configuration export", kind: "Configuration copy",
    source: "NOVA-FW01", protects: "The firewall configuration (interfaces, rules, VPNs)", target: "The encrypted recovery medium; never published",
    frequency: "Before major changes", retention: "Not recorded",
    method: "Import the XML into a pfSense installation",
    observed: "The XML and its manifest are present on the recovery medium",
    limit: "Raw XML can contain credentials and keys, so it is never published. Native encryption of every earlier export was not established. A configuration import is not a full host recovery",
    state: "Recorded configuration", links: [["FW01 configuration backup", "systems/nova-fw01/#config-backup"]] },
  { id: "gpo-toolkit", name: "Group Policy and toolkit copies", kind: "Configuration copy",
    source: "NOVA-DC01 and the PowerShell toolkit", protects: "Group Policy backup files and the administration scripts", target: "The encrypted recovery medium",
    frequency: "Before major changes", retention: "Not recorded",
    method: "Extract to an administrator-only folder, check hashes against the manifest, then import or run deliberately",
    observed: "27 Group Policy file hashes and 8 script hashes matched their manifests. A disposable restore of the toolkit on a separate laptop matched (11 files); no script was run and no policy was imported",
    limit: "Not all of the directory and not the policy links. The disposable restore folder was readable by a standard user until it was removed: restore into an administrator-only folder first. A matching hash is not a working restore",
    state: "Recorded test", links: [["PowerShell administration", "learn/powershell/"], ["Group Policy", "policies/"]] },
  { id: "independent-media", name: "Independent recovery medium", kind: "Copy · outside the host",
    source: "Copies from PROX01, FW01, DC01 and the toolkit", protects: "The fresh firewall VM archive, the pfSense configuration export, Group Policy and toolkit archives", target: "NOVA-RECOVERY: a 100 GiB encrypted VHDX container on an external USB disk, BitLocker XTS-AES 128, auto-unlock off",
    frequency: "Copied before the privileged-access change; connected only when needed", retention: "Not recorded",
    method: "Unlock, copy back, verify the hash, then restore through the matching mechanism",
    observed: "Locked: the test file could not be read; unlocked: readable. The copied firewall archive's SHA-256 matched the source",
    limit: "A matching hash proves the bytes were copied intact, not that the archive restores. The final archive has not been restored. Recovery keys are kept separately and are not published",
    state: "Recorded test", links: [["Configuration copy verification", "changes/CR-016/#backup-copy"], ["Administrator VPN journal, chapter 3", "journal-archive/cr-016/Journal-CR-016.html#chapter-3"], ["PROX01 off-host copy", "systems/nova-prox01/#vm-backups"]] },
  { id: "ad-replication", name: "Active Directory replication", kind: "Replication · continuity",
    source: "NOVA-DC01 ↔ NOVA-DC02", protects: "Sign-in, DNS and the directory if one controller is down", target: "The other domain controller",
    frequency: "Continuous", retention: "None: changes and deletions replicate too",
    method: "The surviving controller keeps serving; the returning one catches up",
    observed: "With DC01 down, DC02 carried sign-in and Moyo's IT share stayed reachable; divergent objects converged after DC01 returned",
    limit: "Not a backup: a mistaken deletion is copied to both. Both controllers run on the same physical host",
    state: "Recorded test", links: [["DC01 outage", "incidents/dc01-outage/"], ["Replication divergence", "incidents/replication-divergence/"], ["NOVA-DC02", "systems/nova-dc02/"]], evidence: ["dc01-recovery-gpupdate"] },
  { id: "ad-recycle-bin", name: "Active Directory Recycle Bin", kind: "Object recovery",
    source: "The nova.corp forest", protects: "Recently deleted directory objects with their attributes", target: "The directory itself",
    frequency: "Always on once enabled (forest-wide, irreversible)", retention: "The forest's deleted-object lifetime; the value is not recorded",
    method: "Restore the deleted object",
    observed: "Disposable objects were deleted and restored; their identity was compared, not just the display name",
    limit: "Covers deleted objects only, not a damaged directory or a lost controller",
    state: "Recorded test", links: [["NOVA-DC01", "systems/nova-dc01/"], ["AD resilience journal", "journals/CR-013_Secondary_Domain_Controller_and_AD_Resilience_Journal/"]] },
  { id: "console", name: "Independent console", kind: "Access path · not a copy",
    source: "The physical host's local VMware console", protects: "Administrator access when the firewall VM, and with it the admin VPN, is down", target: "NOVA-PROX01 directly",
    frequency: "On demand", retention: "Not applicable",
    method: "Use the local console to start or repair the firewall VM, then test management and business access",
    observed: "With the firewall VM stopped, remote Proxmox management failed; it was recovered from the console, then pfSense 443 and Proxmox 8006 worked and the employee file check passed",
    limit: "Not a backup. It depends on the physical host. No recovery time was measured and there is no second firewall",
    state: "Recorded test", links: [["Console recovery case", "case-studies/console/"], ["FW01 console recovery", "systems/nova-fw01/#console-recovery"]], evidence: ["cr16:12-firewall-stop.png", "cr16:13-management-outage.png", "cr16:14-management-recovery.png"] },
];

export const architectureMap: MachineMap = {
  title: "Where each copy lives",
  outside: [
    { zone: "outside", kicker: ["Outside the physical host", "Independent recovery medium"], nodes: ["external"], note: "Encrypted NOVA-RECOVERY container on an external USB disk: firewall VM archive, firewall configuration export, Group Policy and toolkit copies. Connected only when needed." },
    { link: "Copy: SHA-256 matched · restoring the final archive is not tested", kind: "backup" },
  ],
  host: {
    label: 'Single physical Windows host · VMware Workstation · <a href="/systems/nova-prox01/">NOVA-PROX01</a>',
    rows: [
      { node: "prox" },
      { link: "Snapshots stay on local-lvm · VM archives of VMs 100 and 101 go to nova-backup, a separate Proxmox disk", kind: "backup" },
      { zone: "infra", kicker: ["VLAN 20", "Protected servers"], nodes: ["dc1", "dc2", "files"], wide: true, note: "FILES01: Shadow Copies on D:, file backup D: → B: at 22:00. DC01: System State → B: at 23:00. DC01 ↔ DC02: replication (continuity, not a backup)." },
      { link: "Each B: drive is a virtual disk stored on nova-backup", kind: "backup" },
      { node: "localbackup" },
      { zone: "mgmt", kicker: ["Firewall", "Rollback points"], nodes: ["fw"], note: "One retained known-good snapshot, five VM archives and a configuration export." },
    ],
  },
  after: [{ text: "Not in the lab: no separate backup server, NAS, offsite replica or second site. A dedicated backup server is only on the roadmap." }],
  caption: "Everything except the external medium runs on one physical computer. Dotted lines are copies; they are not proof that a restore works.",
};

export const recoveryKinds: [string, string][] = [
  ["Snapshot", "A point in time on the <strong>same storage</strong>: quick to roll back to, lost if that storage is lost. Shadow Copies and Proxmox snapshots."],
  ["Backup", "A copy on a <strong>different disk</strong>, restorable on its own. Windows Server Backup to each B: drive. Here the disk is still on the same physical host."],
  ["Archive", "A self-contained copy of a <strong>whole VM</strong>. Proxmox vzdump archives on nova-backup."],
  ["Independent copy", "A copy <strong>outside the physical host</strong>. The encrypted recovery medium."],
  ["Replication", "<strong>Continuity</strong>, not history: the second domain controller keeps working, but deletions replicate too."],
  ["Restore", "The only proof that a copy is usable. Tested here: files and earlier versions, directory objects, the firewall service from the console. Not tested: a whole VM, a domain controller, the physical host."],
];

const docMap: MachineMap = { title: "Getting a document back", host: { label: "Inside the lab", rows: [{ zone: "client", kicker: ["VLAN 40", "Employee"], nodes: ["client"] }, { link: "Previous Versions over the same share" }, { node: "files" }, { link: "If no suitable version: IT restores from B:", kind: "backup" }, { node: "localbackup" }] }, caption: "Two independent paths back to the same file." };
const vmMap: MachineMap = { title: "Two ways back for a VM", host: { label: "NOVA-PROX01", rows: [{ node: "prox" }, { link: "Snapshot: same thin pool · Archive: nova-backup", kind: "backup" }, { zone: "mgmt", kicker: ["VM 100", "Firewall"], nodes: ["fw"], note: "One retained snapshot and five archives; no restore recorded." }] }, caption: "A snapshot is a rollback point; an archive can be restored on its own." };
const hostMap: MachineMap = { title: "If the physical host is lost", outside: [{ zone: "outside", kicker: ["Survives", "Recovery medium"], nodes: ["external"], note: "Firewall archive and configuration copies." }], host: { label: "Lost together: one physical host", rows: [{ zone: "infra", kicker: ["All VMs", "and every B: drive"], nodes: ["fw", "dc1", "dc2", "files"], wide: true }] }, caption: "Two domain controllers on one host do not survive host loss." };

export const recoveryStories: Story[] = [
  { id: "recover-document", title: "Recover a document",
    steps: [["Try Previous Versions", "The employee opens the folder's Previous Versions tab and picks a copy from 07:00 or 12:00 before the mistake."], ["Check it", "Open the earlier copy, confirm it is the right one, then copy back only that file."], ["Fall back to the backup", "If no suitable version exists, IT restores the file from the nightly backup on B: to an alternate path and compares it."]],
    takeaway: "Previous Versions is the quick path on the same volume; the backup on B: is the separate one.",
    status: "Recorded test", proof: "An earlier IT file version matched the original SHA-256 while the live file had changed. Limit: Shadow Copies are lost if the volume is lost.",
    evidence: ["shadow-copy-previous-it", "vss-previous-versions"], evidenceLabel: "See Previous Versions", map: docMap,
    links: [["Shadow Copies", "files/shadow-copies/"], ["Recorded comparison", "reference/explore/files/SHADOW_COPY_RECOVERY/"]] },
  { id: "recover-from-backup", title: "Recover from the server backup",
    steps: [["Choose a version", "wbadmin lists the versions in the backup catalogue on B:."], ["Restore elsewhere", "The file is restored to an alternate path, so the live folder is not overwritten."], ["Verify", "Its SHA-256 is compared with the original before it is returned."]],
    takeaway: "File backup and System State are separate coverage: FILES01 has file backup only, DC01 has System State only.",
    status: "Recorded test", proof: "After the backup disk was taken offline, the job failed for real; once repaired, a fresh backup ran and the restored file matched byte for byte. No System State or directory restore has been tested.",
    evidence: ["backup-disk-offline", "backup-file-recovery", "backup-sha256-match"], evidenceLabel: "See the failure and the restore",
    links: [["Windows Server Backup", "files/backup/"], ["Backup disk offline", "incidents/backup-target-unavailable/"], ["DC01 System State", "systems/nova-dc01/#system-state"]] },
  { id: "recover-vm", title: "Recover a virtual machine",
    steps: [["Snapshot for a bad change", "Roll back to a snapshot taken just before the change. One known-good firewall snapshot is kept."], ["Archive for a lost disk", "Restore a vzdump archive from nova-backup when the VM's own storage is damaged."], ["Not for domain controllers", "A rolled-back controller can bring old directory data back; the directory relies on System State and the second controller instead."]],
    takeaway: "Snapshots and archives are different tools. Neither has been used to restore a VM here.",
    status: "Not tested", proof: "Seven archive entries exist (five firewall, two DC01) and one snapshot. No VM restore is recorded, and FILES01, DC02 and the client have no VM archive.", map: vmMap,
    links: [["PROX01 snapshots", "systems/nova-prox01/#snapshots"], ["PROX01 VM archives", "systems/nova-prox01/#vm-backups"]] },
  { id: "recover-config-access", title: "Recover configuration and management access",
    steps: [["The loop", "The firewall routes the admin VPN; if the firewall stops, the VPN cannot be used to fix it."], ["Break it locally", "The independent console reaches Proxmox directly and starts or repairs the firewall VM."], ["Restore settings if needed", "The pfSense configuration export, Group Policy and toolkit copies on the recovery medium bring settings back."], ["Check both sides", "Test management through the admin VPN and an ordinary employee file path."]],
    takeaway: "The console is an access path, not a backup; the configuration copies are backups, not an access path.",
    status: "Recorded test", proof: "With the firewall stopped, Proxmox 8006 failed; after console recovery pfSense 443 and Proxmox 8006 worked again, the file server name resolved, the IT share opened and management stayed blocked for the workstation. No recovery time was measured.",
    evidence: ["cr16:12-firewall-stop.png", "cr16:13-management-outage.png", "cr16:14-management-recovery.png", "cr16:15-business-regression.png"], evidenceLabel: "See the outage and recovery",
    links: [["Console recovery case", "case-studies/console/"], ["FW01 recovery", "systems/nova-fw01/#console-recovery"]] },
  { id: "host-loss", title: "Recover after losing the physical host",
    steps: [["What is lost", "Every VM, both domain controllers, every B: drive, nova-backup and all snapshots share one physical computer."], ["What survives", "The encrypted recovery medium: the firewall archive and the configuration, Group Policy and toolkit copies."], ["What rebuilding needs", "New hardware, Proxmox, the firewall from its archive, then the domain and file server rebuilt: there is no off-host copy of DC01's System State or of the company files."]],
    takeaway: "Two domain controllers on one host give continuity, not protection from losing that host.",
    status: "Not tested", proof: "The copy to the recovery medium was verified by hash. Rebuilding from it end to end has not been attempted, and no recovery time is claimed.", map: hostMap,
    links: [["Independent recovery medium", "#independent-media"], ["Gaps", "#gaps"]] },
];

export const recoveryGaps: string[] = [
  "No whole-VM restore has been recorded, from a snapshot or an archive.",
  "No System State or domain controller restore has been tested.",
  "The final archive on the recovery medium has been verified by hash only, not restored.",
  "No VM archive exists for DC02, the client, FILES01 or VM 201; the DC01 archives are stale.",
  "There is no off-host copy of the company files or of DC01's System State.",
  "DC01 backup depth is 3 of the 7 targeted, and retention automation is disabled pending review.",
  "Retention of Shadow Copies and of the recovery medium is not recorded.",
  "Everything except the recovery medium runs on one physical computer; there is no second site.",
  "No RTO or RPO has been measured. The daily schedule implies about 24 hours; the 26-hour alert is a warning threshold, not an RPO.",
  "Health checks are local; there is no central monitoring.",
];

export const recoveryChecks: Check[] = [
  { id: "check-wb-versions", name: "List file backup versions", why: "Shows which recovery points the catalogue on B: holds.", where: "NOVA-FILES01, elevated PowerShell", method: "wbadmin get versions -backupTarget:B:", expected: "A valid catalogue with dated versions.", observed: "Recorded: at first it correctly reported no backup; after the first runs, versions were listed.", interpretation: "Versions exist; it does not prove a restore will work.", state: "Recorded test" },
  { id: "check-wb-job", name: "Last backup job", why: "Shows whether the most recent job succeeded.", where: "NOVA-FILES01 or NOVA-DC01", method: "Get-WBJob -Previous 1", expected: "The last job with its result and end time.", observed: "Not run for this page.", interpretation: "A succeeded job is not a tested restore.", state: "Suggested check" },
  { id: "check-wb-event", name: "Backup completion events", why: "Windows records start and success of each backup.", where: "NOVA-FILES01 and NOVA-DC01", method: "Get-WinEvent -LogName Microsoft-Windows-Backup -MaxEvents 10", expected: "Events 1 (started), 4 (succeeded) and 14 (completed).", observed: "Recorded: FILES01 events 1, 4 and 14 on the naturally scheduled run; DC01 event 4 after the stale-backup alert.", interpretation: "Shows the job ran; freshness and depth are separate.", state: "Recorded test" },
  { id: "check-vss", name: "Shadow Copies on D:", why: "Lists the snapshot objects that Previous Versions can use.", where: "NOVA-FILES01, elevated terminal", method: "vssadmin list shadows /for=D:", expected: "Snapshots for D:, created at the 07:00 and 12:00 triggers.", observed: "Not run for this page; the recorded inventory lists 30 objects across two volume identifiers.", interpretation: "An object is not a tested restore; client-accessible versions need a separate check.", state: "Suggested check" },
  { id: "check-hash", name: "Compare a restored file", why: "Proves the recovered bytes equal the original.", where: "NOVA-FILES01", method: "Get-FileHash <original>, <restored> -Algorithm SHA256", expected: "Identical hashes.", observed: "Recorded: identical for the backup restore and for the Shadow Copy version; the modified live file differed.", interpretation: "Content recovered for that file; not a whole-server restore.", state: "Recorded test" },
  { id: "check-archives", name: "List VM archives", why: "Shows the whole-VM archives on nova-backup.", where: "NOVA-PROX01 shell", method: "pvesm list nova-backup --content backup", expected: "The archive entries for VMs 100 and 101.", observed: "Recorded: seven archive entries after the fresh firewall archive.", interpretation: "Archives exist; none has been restored.", state: "Recorded test" },
  { id: "check-snapshot", name: "List the firewall snapshot", why: "Confirms the retained rollback point.", where: "NOVA-PROX01 shell", method: "qm listsnapshot 100", expected: "The known-good pfSense snapshot.", observed: "Recorded: present, older than later employee VPN changes.", interpretation: "A rollback point on the same storage, not a backup.", state: "Recorded test" },
  { id: "check-copy-hash", name: "Verify the off-host copy", why: "Shows the archive was copied intact.", where: "NOVA-PROX01 and the unlocked recovery medium", method: "sha256sum <archive> (source and destination)", expected: "The same digest on both sides.", observed: "Recorded: the destination comparison returned True.", interpretation: "Transfer integrity only; not a restore.", state: "Recorded test" },
  { id: "check-bitlocker", name: "Recovery medium encryption", why: "The medium carries configuration that must not leak.", where: "The workstation with the medium attached", method: "Get-BitLockerVolume -MountPoint R:", expected: "Fully encrypted, protection On.", observed: "Recorded: 100% encrypted, protection On, XTS-AES 128, auto-unlock off; unreadable while locked.", interpretation: "Protects data at rest; once unlocked, folder permissions decide access.", state: "Recorded test" },
  { id: "check-console", name: "Firewall VM state from the console", why: "Works even when the admin VPN is down.", where: "NOVA-PROX01 local console", method: "qm status 100", expected: "running (after recovery).", observed: "Recorded: stopped during the exercise; after recovery pfSense 443 and Proxmox 8006 answered again. The first attempt without a VM ID failed with 400 not enough arguments.", interpretation: "Service recovered; no recovery time measured.", state: "Recorded test" },
];
