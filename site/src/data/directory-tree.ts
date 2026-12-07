/**
 * The nova.corp Active Directory tree, as an ADUC-style explorer.
 * Built from the existing directory, group, computer and policy records so no fact is copied twice.
 *
 * Sources:
 *  - Directory inventory snapshot (16 OUs, 20 users, 62 groups, 4 computers): docs/explore/DIRECTORY_SNAPSHOT_2026-11-22.md
 *  - NOVA-LAP01 computer object, CN=NOVA-LAP01,OU=Workstations,OU=Nova-Computers,DC=nova,DC=corp,
 *    verified with Get-ADComputer and gpresult during the external workstation onboarding (private CR-A journal, CP-A05).
 *  - Group OU (final correction ID-03): only recorded locations are drawn in the tree.
 *      · CN=DL_FS_Finance_FullControl and CN=DL_FS_Management_Modify,OU=Nova Security groups — ACL evidence (CR-009 journal).
 *      · IT_Users, HR_Users, Finance_Users, Sales_Users, Management_Users — "created inside Nova Security Groups" (CR-005 journal, p.14).
 *    No public or private record gives the location of DL_FS_IT_Modify, DL_FS_Finance_Modify, DL_FS_HR_Modify or
 *    DL_FS_Sales_Modify; they are listed separately as "location not verified", never inside an OU.
 */
import { organizationalUnits, identities } from "./directory";
import { accessGroups } from "./groups";
import { computerObjects } from "./computers";
import { companyPolicies } from "./policies";

export type TreeObjectType = "user" | "group" | "computer" | "domain-controller" | "gpo";
export type TreeObject = {
  id: string;            // anchor id of the object row, e.g. user-moyo; deep links open its folders
  name: string;
  type: TreeObjectType;
  href: string;
  detail: string;
  disabled?: boolean;
};
export type TreeFolder = {
  id: string;            // anchor id, also the legacy /directory/ous/<slug>/ target
  name: string;
  kind: "OU" | "Container" | "Built-in OU" | "Domain" | "Unplaced";
  purpose: string;
  objects: TreeObject[];
  children: TreeFolder[];
  policies: { name: string; slug: string }[];
  note?: string;
  empty?: string;
};

const userTypeLabel: Record<string, string> = {
  "lab-person": "Employee account",
  test: "Test account",
  service: "Service account",
  "built-in": "Built-in account",
};

const usersIn = (ou: string): TreeObject[] =>
  identities.filter(i => i.ou === ou).map(i => ({
    id: "user-" + i.slug,
    name: i.name,
    type: "user",
    href: "people/" + i.slug + "/",
    detail: userTypeLabel[i.category] + " · " + i.logon,
    disabled: !i.enabled,
  }));

const computersIn = (ou: string): TreeObject[] =>
  computerObjects.filter(c => c.ouSlug === ou).map(c => ({
    id: "computer-" + c.slug,
    name: c.name,
    type: ou === "domain-controllers" ? "domain-controller" : "computer",
    // The computer account lives on its machine profile; there is no separate computer-object page.
    href: "systems/" + c.systemSlug + "/#computer-account",
    detail: c.purpose,
  }));

const policiesOn = (ou: string) =>
  companyPolicies.filter(p => p.link?.ouSlug === ou).map(p => ({ name: p.technicalName, slug: p.slug }));

const ouMeta = (slug: string) => {
  const ou = organizationalUnits.find(o => o.slug === slug);
  if (!ou) throw new Error("Unknown OU in directory tree: " + slug);
  return ou;
};

const folder = (slug: string, purpose: string, extra: Partial<TreeFolder> = {}): TreeFolder => ({
  id: slug,
  name: ouMeta(slug).name,
  kind: "OU",
  purpose,
  objects: [],
  children: [],
  policies: policiesOn(slug),
  ...extra,
});

const department = (slug: string, team: string) =>
  folder(slug, `${team} staff and test accounts. Their department group gives them the ${team} shared folder.`, { objects: usersIn(slug) });

// NOVA-LAP01 joined the domain after the inventory snapshot, so it is added from the onboarding record.
const laterWorkstations: TreeObject[] = [{
  id: "computer-nova-lap01",
  name: "NOVA-LAP01",
  type: "computer",
  href: "systems/nova-lap01/#computer-account",
  detail: "Physical remote laptop, joined over the staff VPN after the directory inventory.",
}];

const groupObject = (g: (typeof accessGroups)[number]): TreeObject => ({
  id: "group-" + g.slug,
  name: g.name,
  type: "group",
  href: "groups/" + g.slug + "/",
  detail: g.scope === "Global" ? "Global group · collects a department’s accounts" : "Domain local group · granted access on a shared folder",
});
// Groups whose OU is recorded: the five department groups were created in Nova Security Groups (CR-005 journal),
// and the ACL evidence gives the full distinguished names of two resource groups (CR-009 journal).
export const groupOuSource: Record<string, string> = {
  DL_FS_Finance_FullControl: "distinguished name in the access evidence",
  DL_FS_Management_Modify: "distinguished name in the access evidence",
};
export const placedGroupNames = new Set(["IT_Users", "HR_Users", "Finance_Users", "Sales_Users", "Management_Users", "DL_FS_Finance_FullControl", "DL_FS_Management_Modify"]);
const companyGroups: TreeObject[] = accessGroups.filter(g => placedGroupNames.has(g.name)).map(groupObject);

/** Company groups with no recorded OU. Shown beside the tree, never inside an invented OU. */
export const unplacedGroups: TreeFolder = {
  id: "unverified-groups",
  name: "Other documented groups — OU location not verified",
  kind: "Unplaced",
  purpose: "These company groups exist and are used on the folder permissions, but no saved record shows which OU holds them. This is a list, not a folder in Active Directory.",
  objects: accessGroups.filter(g => !placedGroupNames.has(g.name)).map(groupObject),
  children: [],
  policies: [],
};

export const directoryTree: TreeFolder = {
  id: "nova-corp",
  name: "nova.corp",
  kind: "Domain",
  purpose: "The company domain. Every account, computer and group below belongs to it.",
  objects: [],
  policies: [{ name: "Default Domain Policy", slug: "domain-password" }],
  children: [
    folder("domain-controllers", "The two servers that run Active Directory. Windows creates this OU and keeps domain controllers here.", {
      kind: "Built-in OU",
      objects: computersIn("domain-controllers"),
    }),
    folder("nova-computers", "Company computers that are not domain controllers, split into servers and workstations.", {
      children: [
        folder("servers", "Member servers that provide company services.", { objects: computersIn("servers") }),
        folder("workstations", "Computers that employees sign in to. The workstation security baseline is linked here.", {
          objects: [...computersIn("workstations"), ...laterWorkstations],
        }),
      ],
    }),
    folder("nova-users", "Company people, grouped by department. Wallpaper and drive-mapping policies are linked here and inherited by every department OU below.", {
      children: [
        department("it", "IT"),
        department("finance", "Finance"),
        department("hr", "HR"),
        department("management", "Management"),
        department("sales", "Sales"),
        folder("contractors", "External contractors. A policy linked here blocks removable storage for them.", { objects: usersIn("contractors") }),
      ],
    }),
    folder("security-groups", "The company-created groups that connect people to shared folders.", {
      objects: companyGroups,
      note: "Shown here only where a record gives the location: the five department groups were created in this OU, and the access evidence records DL_FS_Finance_FullControl and DL_FS_Management_Modify here. Where the other four company groups are stored is not recorded; they are listed below the tree. The remaining 51 of the domain’s 62 groups are Windows built-in groups.",
    }),
    folder("service-accounts", "Accounts created for services rather than people. An account existing here does not prove a service signs in with it.", {
      objects: usersIn("service-accounts"),
    }),
    folder("disabled-objects", "Accounts switched off and moved here when someone leaves or a test ends, so they are kept but cannot start new sign-ins.", {
      objects: usersIn("disabled-objects"),
    }),
    folder("administrative-accounts", "An OU set aside for administrator accounts, kept apart from everyday staff accounts.", {
      empty: "No objects are listed here in the directory inventory.",
    }),
    folder("resources", "An OU set aside for company resources.", {
      empty: "This OU is empty. The directory inventory lists no objects here, so nothing is shown rather than guessed.",
    }),
    {
      id: "users-container",
      name: "Users",
      kind: "Container",
      purpose: "Windows’ default container for accounts created with the domain. It is a container, not an OU, so Group Policy cannot be linked to it directly.",
      objects: identities.filter(i => !i.ou).map(i => ({
        id: "user-" + i.slug,
        name: i.name,
        type: "user" as const,
        href: "people/" + i.slug + "/",
        detail: userTypeLabel[i.category] + " · " + i.logon,
        disabled: !i.enabled,
      })),
      children: [],
      policies: [],
    },
  ],
};

/** Every folder and object id with its ancestor folder ids, for deep links and legacy OU redirects. */
export const treeAncestors = (tree: TreeFolder) => {
  const map: Record<string, string[]> = {};
  const walk = (f: TreeFolder, trail: string[]) => {
    map[f.id] = trail;
    f.objects.forEach(o => (map[o.id] = [...trail, f.id]));
    f.children.forEach(c => walk(c, [...trail, f.id]));
  };
  walk(tree, []);
  return map;
};
export const folderAncestors = { ...treeAncestors(directoryTree), ...treeAncestors(unplacedGroups) };

export const unlinkedPolicies = companyPolicies.filter(p => !p.link).map(p => ({ name: p.technicalName, slug: p.slug }));
