/**
 * Security-group profiles (v2 §4.4). One builder for the 11 company-created groups.
 * Membership comes from the directory inventory; SMB and NTFS entries come from the saved file-server ACL
 * export (fileAcls.json, root and first-level folders, not recursive). Built-in groups have no profile of their
 * own: only the names in the account records and the saved share list are published (see builtInGroups).
 */
import { identities } from "./directory";
import { accessGroups, findGroupByName, groupPeople, groupResources, accessSources, type AccessGroup } from "./groups";
import acls from "./fileAcls.json";
/** Recorded OU placement (ID-03): the same list the directory tree uses, so a profile and the tree never disagree. */
import { placedGroupNames as recordedOu, groupOuSource } from "./directory-tree";
import type { ObjectProfileData, ObjRow, Chain, RelatedItem } from "../components/directory/types";
import type { Check, Link } from "../components/machine/types";

const a = (href: string, label: string) => `<a href="/${href}">${label}</a>`;
const code = (s: string) => `<code>${s}</code>`;
const folderName = (f?: string) => (f === "it" ? "IT" : f === "hr" ? "HR" : (f ?? "").replace(/^./, c => c.toUpperCase()));

export const builtInGroups: { name: string; where: string; members: string }[] = [
  { name: "Administrators", where: "Administrator’s recorded memberships; also BUILTIN\\Administrators on every saved NOVA-FILES01 share", members: "Administrator (direct)" },
  { name: "Domain Admins", where: "Administrator’s recorded memberships", members: "Administrator (direct)" },
  { name: "Enterprise Admins", where: "Administrator’s recorded memberships", members: "Administrator (direct)" },
  { name: "Schema Admins", where: "Administrator’s recorded memberships", members: "Administrator (direct)" },
  { name: "Group Policy Creator Owners", where: "Administrator’s recorded memberships", members: "Administrator (direct)" },
  { name: "Guests", where: "Guest’s recorded memberships", members: "Guest (direct, disabled)" },
  { name: "Backup Operators", where: "BUILTIN\\Backup Operators on the administrative shares of NOVA-FILES01", members: "Not recorded" },
  { name: "Domain Users", where: "Primary group of user accounts; seen in Moyo’s sign-in token", members: "Not exported as direct memberships" },
  { name: "Domain Computers", where: "Seen in NOVA-LAP01’s computer policy report", members: "Not exported as direct memberships" },
];

const related: Record<string, RelatedItem[]> = {
  "it-users": [
    { title: "One failed file share hid two separate faults.", href: "incidents/two-faults-one-symptom/", kind: "Blind fault injection", outcome: "Moyo was removed from IT_Users on purpose (with a DNS fault); both repaired and access retested." },
    { title: "The folder was visible, but access was denied.", href: "incidents/file-permission-denial/", kind: "Blind fault injection", outcome: "An explicit Deny beat the group’s Allow on one subfolder; removed." },
  ],
  "dl-fs-it-modify": [
    { title: "My access checker denied a user who had access.", href: "incidents/group-acl-name-mismatch/", kind: "Unplanned", outcome: "DL_FS_IT_Modify was compared with NOVA\\DL_FS_IT_Modify as two names; fixed." },
    { title: "The folder was visible, but access was denied.", href: "incidents/file-permission-denial/", kind: "Blind fault injection", outcome: "The group’s inherited Modify stayed; only the explicit Deny was removed." },
  ],
  "dl-fs-finance-fullcontrol": [
    { title: "My access checker denied a user who had access.", href: "incidents/group-acl-name-mismatch/", kind: "Unplanned", outcome: "After the fix, the Management test matched this group at SMB and NTFS." },
  ],
};

function aclRows(g: AccessGroup) {
  const principal = "NOVA\\" + g.name;
  const smb = acls.smb.filter(r => r.principal === principal).map(r => ["Share (SMB)", code("\\\\NOVA-FILES01\\" + r.share), r.action + " " + r.access, "—"]);
  const ntfs = acls.ntfs.filter((r: any) => r.principal === principal).map((r: any) => ["Folder (NTFS)", code(r.folder), r.action + " " + r.rights, r.inherited ? "Inherited" : "Set here"]);
  return [...smb, ...ntfs];
}

export function groupProfile(g: AccessGroup): ObjectProfileData {
  const people = groupPeople(g.name);
  const memberGroups = g.directMemberGroups.map(n => findGroupByName(n)!).filter(Boolean);
  const memberOf = groupResources(g.name);
  const global = g.scope === "Global";
  const folder = folderName(g.folder);
  const rows = global ? [] : aclRows(g);
  const enabled = people.filter(p => p.enabled).length;

  const essentials = [
    { label: "Scope", value: g.scope },
    { label: "Type", value: "Security group" },
    { label: "Purpose", value: g.kind },
    { label: "OU", value: recordedOu.has(g.name) ? "Nova Security groups (" + (groupOuSource[g.name] ?? "created there, per the directory build journal") + ")" : "Location not verified: no saved record shows its OU", href: recordedOu.has(g.name) ? "directory/#security-groups" : "directory/#unverified-groups" },
    { label: global ? "Direct members" : "Member groups", value: global ? `${people.length} account${people.length === 1 ? "" : "s"}` : memberGroups.map(m => a("groups/" + m.slug + "/", m.name)).join(", ") },
    { label: global ? "Leads to" : "Assigned resource", value: global ? memberOf.map(r => a("groups/" + r.slug + "/", r.name)).join(", ") : a("files/#share-" + g.folder, folder + " folder") + " on NOVA-FILES01" },
  ];
  const full = [
    { label: "Name", value: code(g.name) },
    { label: "Domain form", value: code("NOVA\\" + g.name) },
    { label: "Description", value: g.description },
    ...(global ? [] : [{ label: "Share right", value: "SMB " + g.shareRight }, { label: "Folder right", value: "NTFS " + g.ntfsRight }]),
    { label: "Group Policy", value: "No policy is filtered to this group. Every saved GPO applies to Authenticated Users." },
    { label: "Sources", value: `<a href="${accessSources.membership}">Directory inventory</a> · <a href="${accessSources.permissions}">Saved folder permissions</a>` },
  ];

  // AGDLP chain, drawn once per resource path, with this group highlighted.
  const accountsLabel = (list: typeof people) => list.length ? list.map(p => p.name).join(", ") : "No direct accounts";
  const chains: Chain[] = global
    ? memberOf.map((r, k) => ({
      id: k === 0 ? "agdlp" : "agdlp-" + (k + 1),
      title: k === 0 ? "Accounts → Global → Domain Local → Permission" : "A second resource path: " + r.name,
      steps: [
        { ad: "user", label: accountsLabel(people), sub: "Direct members", link: "member of" },
        { ad: "group", label: g.name, sub: "Global · this group", current: true, link: "nested in" },
        { ad: "group", label: r.name, sub: "Domain local · on the folder permissions", href: "groups/" + r.slug + "/", link: "SMB " + r.shareRight + " + NTFS " + r.ntfsRight + " on the " + folderName(r.folder) + " folder" },
        { node: "files" },
      ],
      caption: k === 0 ? "This is the AGDLP pattern: people join a department group; the department group joins a resource group; the resource group, not each person, appears on the share and folder permissions, alongside the administrative and SYSTEM entries." : "The same department group is also nested in this second resource group.",
    }))
    : [{
      id: "agdlp",
      title: "Accounts → Global → Domain Local → Permission",
      steps: [
        { ad: "user", label: memberGroups.flatMap(m => groupPeople(m.name)).map(p => p.name).join(", ") || "No direct accounts", sub: "Accounts in the member group" + (memberGroups.length > 1 ? "s" : ""), link: "member of" },
        ...memberGroups.map(m => ({ ad: "group" as const, label: m.name, sub: "Global · department membership", href: "groups/" + m.slug + "/", link: "nested in" })),
        { ad: "group", label: g.name, sub: "Domain local · this group", current: true, link: "SMB " + g.shareRight + " + NTFS " + g.ntfsRight + " on the " + folder + " folder" },
        { node: "files" },
      ],
      caption: "Only this resource group appears on the " + folder + " folder’s permissions. Adding a person to the department group gives them the folder without touching the folder.",
    }];

  const inside: ObjRow[] = [
    {
      id: "direct-members", name: "Direct members", icon: "user", purpose: global ? (people.length ? `${people.length} account${people.length === 1 ? "" : "s"}, ${enabled} enabled` : "No direct accounts") : memberGroups.map(m => m.name).join(", "),
      table: global && people.length ? { head: ["Account", "Type", "Status", "Sign-in"], rows: people.map(p => [a("people/" + p.slug + "/", p.name), p.category === "test" ? "Test account" : "Employee account", p.enabled ? "Enabled" : "Disabled", code(p.logon)]) } : undefined,
      items: global ? ["Direct memberships from the directory inventory. Recursive (nested) membership is a separate question."] : ["This group’s members are groups, not people: " + memberGroups.map(m => a("groups/" + m.slug + "/", m.name) + " (" + groupPeople(m.name).length + " accounts)").join(", ") + ".", "Nobody is added to a domain local resource group directly."],
    },
    {
      id: "memberships", name: "Memberships", icon: "group", purpose: global ? "Nested in " + memberOf.map(r => r.name).join(" and ") : "Not nested in another company group",
      items: global ? memberOf.map(r => a("groups/" + r.slug + "/", r.name) + " · domain local · gives the " + folderName(r.folder) + " folder (SMB " + r.shareRight + ", NTFS " + r.ntfsRight + ")") : ["No membership in another company group is recorded."],
    },
    {
      id: "permissions", name: "Folder permissions (ACLs)", icon: "container", purpose: global ? "None directly: rights come through the resource group" : `SMB ${g.shareRight} and NTFS ${g.ntfsRight} on the ${folder} folder`,
      table: rows.length ? { caption: "Saved entries on NOVA-FILES01 that name this group", head: ["Layer", "Path", "Right", "Where set"], rows } : undefined,
      items: global
        ? ["This group is not named on any saved share or folder entry. That is the design: only resource groups appear on folders."]
        : ["The share (SMB) and the folder (NTFS) are checked separately; the stricter one wins. SMB Change lets members create, change and delete through the share; NTFS Modify does the same on the folder but not change permissions." + (g.ntfsRight === "FullControl" ? " FullControl also allows changing permissions and taking ownership." : ""), "The export covers root and first-level folders only, not every file."],
      links: global ? [["Permission matrix", "files/permissions/"]] : [["The " + folder + " folder", "files/#share-" + g.folder], ["Full saved ACL catalogue", "files/permissions/technical/"]],
    },
    {
      id: "group-policy", name: "Group Policy", icon: "gpo", purpose: "No recorded relationship",
      items: ["No policy is security-filtered to this group: every saved GPO applies to Authenticated Users. Policies follow an account’s OU, not its groups."],
      links: [["Inside Group Policy", "policies/#inside-group-policy"]],
    },
  ];

  const checks: Check[] = [
    { id: "check-members", name: "Direct members", why: "Shows who or what is in the group now.", where: "Domain controller or management PC with AD tools", method: `Get-ADGroupMember -Identity "${g.name}" | Select-Object Name,objectClass`, expected: global ? (people.map(p => p.name).join(", ") || "No accounts") : memberGroups.map(m => m.name + " (group)").join(", "), observed: "Recorded in the directory inventory.", interpretation: "Direct membership only; add -Recursive to expand nested groups.", state: "Recorded configuration" },
    { id: "check-scope", name: "Scope and type", why: "AGDLP depends on department groups being Global and resource groups Domain Local.", where: "Domain controller or management PC with AD tools", method: `Get-ADGroup -Identity "${g.name}" | Select-Object Name,GroupScope,GroupCategory,DistinguishedName`, expected: `GroupScope ${g.scope === "Global" ? "Global" : "DomainLocal"}; GroupCategory Security.`, observed: "Scope recorded in the group inventory; the DistinguishedName is recorded only for two resource groups.", interpretation: "Confirms the design and shows the OU for the groups whose location is not yet recorded.", state: "Suggested check" },
  ];
  if (!global) checks.push(
    { id: "check-smb", name: "Share permission", why: "The share is the first permission check over the network.", where: "NOVA-FILES01", method: `Get-SmbShareAccess -Name ${folder}`, expected: `NOVA\\${g.name} Allow ${g.shareRight === "Full" ? "Full" : "Change"}.`, observed: "Recorded in the saved share export.", interpretation: "Share and folder permissions are separate checks.", state: "Recorded configuration" },
    { id: "check-ntfs", name: "Folder permission", why: "The folder ACL is the second check.", where: "NOVA-FILES01", method: `icacls "D:\\NovaData\\${folder}"`, expected: `NOVA\\${g.name} with ${g.ntfsRight === "FullControl" ? "(OI)(CI)(F)" : "(OI)(CI)(M)"}.`, observed: "Recorded in the saved folder export.", interpretation: "An explicit Deny elsewhere would still win; check child folders too.", state: "Recorded configuration" },
  );
  if (g.slug === "it-users" || g.slug === "dl-fs-it-modify") checks.push({ id: "check-session", name: "A member’s real folder test", why: "Only a sign-in proves the chain works end to end.", where: "NOVA-CLIENT, signed in as Moyo", method: 'Test-Path "\\\\nova.corp\\shares\\IT"', expected: "True; Finance denied.", observed: "Recorded: IT True, Finance Access is denied.", interpretation: "Proven for Moyo; other members were not tested in a session.", state: "Recorded test", evidence: [["Moyo’s profile", "people/moyo/#allowed-and-denied"]] });
  if (g.slug === "dl-fs-finance-fullcontrol" || g.slug === "management-users") checks.push({ id: "check-analysis", name: "Management access analysis", why: "Shows which group grants Management its Finance right.", where: "Administrative PowerShell with AD tools, the Test-UserAccess.ps1 access checker", method: '.\\Test-UserAccess.ps1 -SamAccountName "mgmt.test" -ShareName "Finance"', expected: "DL_FS_Finance_FullControl matched at SMB and NTFS.", observed: "Recorded: matched at both layers.", interpretation: "Permission analysis, not a sign-in test.", state: "Recorded test", evidence: [["Management Test", "people/management-test/"]] });

  const journals: Link[] = [
    ["Original group inventory", "reference/explore/GROUPS/"],
    ["Directory accounts, OUs and groups (CR-005)", "reference/Documentation/Change-Requests/Journal-CR-005/"],
    ["PowerShell user administration (CR-011)", "journals/CR-011_PowerShell_Administration_Toolkit/"],
    ...(!global ? [["File server deployment (CR-008)", "journals/NovaCorp_CR-008_File_Server_Deployment_Journal/"] as Link] : []),
  ];

  return {
    slug: g.slug, name: g.name, role: g.scope + " security group · " + g.kind.toLowerCase(), icon: "group",
    lead: global ? `The ${g.name.replace("_Users", "")} department group. It collects the department’s accounts and passes them into the resource group${memberOf.length > 1 ? "s" : ""} that ${memberOf.length > 1 ? "are" : "is"} on the folder permissions.` : `A resource group on the ${folder} folder’s permissions. Department groups are nested inside it; in the recorded inventory no person is a direct member.`,
    essentials, full,
    fullNote: "Membership comes from the directory inventory; share and folder rights come from the file-server export. Together they describe the configured path, not a sign-in result.",
    chains, chainsTitle: "How access works", stories: [],
    insideTitle: "Inside this group",
    insideIntro: "Open a row for the recorded members, nesting, folder permissions and policy relationship.",
    inside, checksIntro: "Read-only checks. The state says whether a result was recorded or only the expected result is known.",
    checks, related: related[g.slug] ?? [], journals,
    sources: [["Directory source", accessSources.membership], ["Folder ACL source", accessSources.permissions]],
  };
}
export const groupProfiles = Object.fromEntries(accessGroups.map(g => [g.slug, groupProfile(g)]));
export { identities };
