/**
 * The one departmental share catalogue (v2 §7.1). Single source for /files/#share-<id>, the share rows on
 * people and group pages and the Step 7 tests. Facts come from:
 *  - the saved share/NTFS export (fileAcls.json: 27 SMB + 73 NTFS entries, 11 shares, 14 folder scopes, not recursive)
 *  - docs/explore/files/{SHARES,PERMISSIONS,DFS_PATHS,ADMIN_SHARES,<department>}.md
 *  - the departmental shares journal, the DFS/Shadow Copies journal and the incident journal
 *  - the remote-workstation onboarding record (Moyo IT 8/8; Finance, HR, Management, Sales denied; John denied all five)
 *  - the backup journal (Finance file restore; IT restore after the backup-disk exercise)
 * A result is listed only when a journal records it; a missing result says "Not recorded".
 */
import acl from "./fileAcls.json";
import { shares as baseShares, type Share } from "./fileCentre";
import { findGroupByName, groupPeople } from "./groups";
import type { Link } from "../components/machine/types";

export type AclEntry = { id: string; layer: "SMB" | "NTFS"; scope: string; principal: string; access: string; action: string; inherited?: boolean; inheritance?: string; propagation?: string };
export const aclEntries: AclEntry[] = [
  ...acl.smb.map((a) => ({ id: a.id, layer: "SMB" as const, scope: a.share, principal: a.principal, access: a.access, action: a.action })),
  ...acl.ntfs.map((a) => ({ id: a.id, layer: "NTFS" as const, scope: a.folder, principal: a.principal, access: a.rights, action: a.action, inherited: a.inherited, inheritance: a.inheritance, propagation: a.propagation })),
];
export const aclScope = acl.scope;
export const aclCounts = { smb: acl.smb.length, ntfs: acl.ntfs.length, total: acl.smb.length + acl.ntfs.length, shares: new Set(acl.smb.map((a) => a.share)).size, folders: new Set(acl.ntfs.map((a) => a.folder)).size };
/** Stable anchor for one ACL entry on the permission catalogue. */
export const aceHref = (id: string) => "files/permissions/technical/#ace-" + id;
export const scopeSlug = (scope: string) => "scope-" + scope.toLowerCase().replace(/^[a-z]:\\/, "").replace(/[\\$]+/g, "-").replace(/[^a-z0-9-]+/g, "").replace(/-+$/, "") || "scope-root";

export type ShareResult = { state: "Recorded test" | "Recorded configuration" | "Not recorded"; text: string; evidence?: string[]; links?: Link[] };
export type ShareRow = Omit<Share, "evidence"> & {
  /** Original folder record (GitHub Markdown). */
  record: string;
  anchor: string;
  drive: string;
  volume: string;
  people: { slug: string; name: string }[];
  groupSlug?: string;
  resourceSlug?: string;
  smbEntries: AclEntry[];
  ntfsEntries: AclEntry[];
  childScopes: string[];
  inheritance: string;
  protection: string[];
  results: ShareResult[];
  evidence: string[];
  links: Link[];
};

const protectionAll = [
  'Shadow Copies of D: at 07:00 and 12:00 (<a href="/files/shadow-copies/">Previous Versions</a>)',
  'Windows Server Backup of D: to B: daily at 22:00 (<a href="/files/backup/">file backup</a>)',
];
const moyoOthersDenied: ShareResult = { state: "Recorded test", text: "Moyo, who is not in this department, was denied from the remote laptop.", evidence: ["cra:moyo-four-denied"], links: [["Moyo", "people/moyo/"]] };
const johnDenied: ShareResult = { state: "Recorded test", text: "John Shaw (contractor, no department group) got no mapped drive and was denied.", evidence: ["cra:john-five-denied"], links: [["John Shaw", "people/john-shaw/"]] };
const noMemberTest: ShareResult = { state: "Not recorded", text: "No session test by a member of this department is recorded. The configured group path is shown above; it is not a test." };

const perShare: Record<Share["id"], Pick<ShareRow, "drive" | "results" | "evidence" | "links"> & { protectionExtra?: string[] }> = {
  it: {
    drive: "Z: for Moyo (recorded on the office PC and on NOVA-LAP01)",
    results: [
      { state: "Recorded test", text: "Moyo opened the IT drive on the office PC.", evidence: ["fileserver-client-baseline"], links: [["Moyo", "people/moyo/"]] },
      { state: "Recorded test", text: "From NOVA-LAP01 over the employee VPN, Moyo created, wrote, read, appended to and deleted a test file: 8 of 8 steps passed.", evidence: ["cra:moyo-it-file-operations"], links: [["NOVA-LAP01", "systems/nova-lap01/"]] },
      { state: "Recorded test", text: "In a controlled exercise, one explicit Deny on a single IT child folder blocked Moyo; removing that one entry restored read and write. The saved export no longer contains a Deny.", evidence: ["permission-denial-observed", "permission-explicit-deny", "permission-repair-pass"], links: [["Folder denial investigation", "incidents/file-permission-denial/"]] },
      { state: "Recorded test", text: "A wrong DNS record hid a second fault, missing IT group membership; both were repaired and the folder opened again.", links: [["Two faults, one symptom", "incidents/two-faults-one-symptom/"]] },
      johnDenied,
    ],
    protectionExtra: ["Tested here: an earlier IT file version was read from a Shadow Copy and its SHA-256 matched the original", "Tested here: after the backup disk was taken offline and repaired, a file was restored from Windows Server Backup and its SHA-256 matched"],
    evidence: ["shadow-copy-previous-it", "backup-file-recovery"],
    links: [["Access checker gave a false denial", "incidents/group-acl-name-mismatch/"], ["Drive missing on the laptop", "incidents/missing-departmental-drive/"], ["One DFS target taken offline", "incidents/dfs-single-target-outage/"]],
  },
  finance: {
    drive: "Mapped by the same logon script; the letter is recorded only for Moyo's IT drive",
    results: [
      { state: "Recorded test", text: "Moyo (IT) was denied Finance, both in her office session and from the remote laptop.", evidence: ["cra:moyo-four-denied"], links: [["Moyo", "people/moyo/"]] },
      { state: "Recorded test", text: "After a script comparison bug was fixed, the access checker reported IT allowed and Finance denied for Moyo, matching the real session.", links: [["Access checker investigation", "incidents/group-acl-name-mismatch/"]] },
      johnDenied,
      noMemberTest,
    ],
    protectionExtra: ["Tested here: a deleted Finance file was restored with Windows Server Backup", "Recorded: Previous Versions showed an earlier saved version of a Finance document"],
    evidence: ["vss-previous-versions"],
    links: [["Maria Manager (management path)", "people/maria-manager/"]],
  },
  hr: { drive: "Mapped by the same logon script; the letter is recorded only for Moyo's IT drive", results: [moyoOthersDenied, johnDenied, noMemberTest], evidence: [], links: [] },
  management: { drive: "Mapped by the same logon script; the letter is recorded only for Moyo's IT drive", results: [moyoOthersDenied, johnDenied, noMemberTest], evidence: [], links: [["Management's extra Finance path", "files/#share-finance"]] },
  sales: { drive: "Mapped by the same logon script; the letter is recorded only for Moyo's IT drive", results: [moyoOthersDenied, johnDenied, noMemberTest], evidence: [], links: [] },
};

export const shareRows: ShareRow[] = baseShares.map((s) => {
  const x = perShare[s.id];
  const childScopes = [...new Set(acl.ntfs.map((a) => a.folder).filter((f) => f.startsWith(s.ntfs + "\\")))];
  const { evidence: record, ...rest } = s;
  return {
    ...rest,
    record,
    anchor: "share-" + s.id,
    drive: x.drive,
    volume: "D: (NovaData) on NOVA-FILES01",
    people: groupPeople(s.group).map((p) => ({ slug: p.slug, name: p.name })),
    groupSlug: findGroupByName(s.group)?.slug,
    resourceSlug: findGroupByName(s.resourceGroup)?.slug,
    smbEntries: aclEntries.filter((a) => a.layer === "SMB" && a.scope === s.name),
    ntfsEntries: aclEntries.filter((a) => a.layer === "NTFS" && a.scope === s.ntfs),
    childScopes,
    inheritance: childScopes.length
      ? `Root entries are explicit. The ${childScopes.length} recorded child folders inherit the same three entries.`
      : "Root entries are explicit; child folders inherit unless overridden. Child folders were not scanned.",
    protection: [...protectionAll, ...(x.protectionExtra ?? [])],
    results: x.results,
    evidence: x.evidence,
    links: x.links,
  };
});
export const shareById = (id: string) => shareRows.find((s) => s.id === id);

/** The other six SMB shares on NOVA-FILES01 (11 in total). */
export const otherShares = [
  { anchor: "share-namespace", name: "shares (DFS namespace)", path: "C:\\DFSRoots\\shares", purpose: "Hosts the company namespace \\\\nova.corp\\shares. It holds referrals to the five department shares, not their data.",
    access: "Everyone: Read on the share. Each referral folder has 8 recorded NTFS entries, including numeric inherited masks recorded verbatim.", note: "Namespace Read is not a bypass: the department share and folder still check every request.", link: ["DFS namespace", "files/dfs/"] as Link },
  { anchor: "share-admin", name: "Administrative shares (5)", path: "ADMIN$, B$, C$, D$, IPC$", purpose: "Built-in Windows shares for remote administration and IPC, created by Windows.",
    access: "Each lists BUILTIN\\Administrators, BUILTIN\\Backup Operators and NT AUTHORITY\\INTERACTIVE with Full.", note: "Not departmental folders; their permissions are separate from the business share model.", link: ["Original administrative share record", "reference/explore/files/ADMIN_SHARES/"] as Link },
];
