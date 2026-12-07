/**
 * "Inside Group Policy": the nova.corp domain as Group Policy Management shows it.
 * Links come only from the saved GPO reports (companyPolicies[].link); inheritance notes are derived
 * from the same OU tree. Every link opens the one canonical GPO page (policies/<slug>/).
 */
import { organizationalUnits } from "./directory";
import { companyPolicies } from "./policies";
import { treeAncestors, type TreeFolder, type TreeObject } from "./directory-tree";

const linkObj = (ou: string, p: (typeof companyPolicies)[number]): TreeObject => ({
  id: "gp-link-" + ou + "-" + p.slug,
  name: p.technicalName,
  type: "gpo",
  href: "policies/" + p.slug + "/",
  detail: p.name + " · link enabled, not enforced",
});
const linksOn = (ou: string) => companyPolicies.filter(p => p.link?.ouSlug === ou).map(p => linkObj(ou, p));
const inherited = (ou: string): string[] => {
  const out: string[] = [];
  let parent = organizationalUnits.find(o => o.slug === ou)?.parent;
  while (parent) {
    const p = parent;
    companyPolicies.filter(x => x.link?.ouSlug === p).forEach(x => out.push(x.technicalName + " (from " + organizationalUnits.find(o => o.slug === p)?.name + ")"));
    parent = organizationalUnits.find(o => o.slug === p)?.parent;
  }
  return out;
};
const ouFolder = (slug: string, purpose: string, children: TreeFolder[] = []): TreeFolder => {
  const ou = organizationalUnits.find(o => o.slug === slug);
  if (!ou) throw new Error("Unknown OU " + slug);
  const objects = linksOn(slug);
  const inh = inherited(slug);
  return {
    id: "gp-" + slug,
    name: ou.name,
    kind: slug === "domain-controllers" ? "Built-in OU" : "OU",
    purpose,
    objects,
    children,
    policies: [],
    note: inh.length ? "Also inherited from above: " + inh.join(", ") + ", plus the Default Domain Policy from the domain." : undefined,
    empty: !objects.length && !children.length && !inh.length ? "No Group Policy is linked here. Only the domain-wide Default Domain Policy is in scope for objects in this OU." : undefined,
  };
};

const domainPolicy = companyPolicies.find(p => p.link && !p.link.ouSlug)!;

export const policyTree: TreeFolder = {
  id: "gp-domain",
  name: "nova.corp",
  kind: "Domain",
  purpose: "Policies linked to the domain itself put every user and computer in it in scope.",
  objects: [{ ...linkObj("domain", domainPolicy), id: "gp-link-domain-" + domainPolicy.slug }],
  policies: [],
  children: [
    ouFolder("domain-controllers", "The two domain controllers get their own, stricter policy."),
    ouFolder("nova-users", "User settings linked here are inherited by every department OU below it; a policy report shows whether they actually applied.", [
      ouFolder("it", "IT accounts, including Moyo."),
      ouFolder("finance", "Finance accounts."),
      ouFolder("hr", "HR accounts."),
      ouFolder("management", "Management accounts."),
      ouFolder("sales", "Sales accounts."),
      ouFolder("contractors", "Contractor accounts get one extra restriction."),
    ]),
    ouFolder("nova-computers", "Member servers and workstations. Nothing is linked to this parent OU.", [
      ouFolder("servers", "Member servers such as NOVA-FILES01."),
      ouFolder("workstations", "Employee computers get the workstation security baseline."),
    ]),
    ouFolder("service-accounts", "Service identities."),
    ouFolder("disabled-objects", "Disabled accounts."),
    ouFolder("security-groups", "Company security groups. Group objects do not process Group Policy."),
    ouFolder("administrative-accounts", "Set aside for administrator accounts."),
    ouFolder("resources", "Set aside for company resources."),
    {
      id: "gp-objects",
      name: "Group Policy Objects",
      kind: "Container",
      purpose: "Every policy object in the domain, linked or not. A policy only takes effect where it is linked.",
      objects: companyPolicies.map(p => ({
        id: "gpo-" + p.slug,
        name: p.technicalName,
        type: "gpo" as const,
        href: "policies/" + p.slug + "/",
        detail: p.link ? p.name + " · linked to " + p.link.path : p.name + " · not linked anywhere",
      })),
      children: [],
      policies: [],
    },
  ],
};
export const policyAncestors = treeAncestors(policyTree);
