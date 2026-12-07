/**
 * Derived view of the one authoritative glossary (src/data/glossary.mjs), kept for the old
 * /learn/<slug>/ routes, search and automatic term links. Do not add definitions here.
 */
import { glossary, glossaryById, termHref } from "./glossary.mjs";
export type Term = { slug: string; word: string; brief: string; example: string; related: string[]; aliases: string[]; href: string; category: "Simple" | "Extended" };
/** Every learning route that has ever existed, plus the new PowerShell page. Each one still resolves. */
export const learnSlugs = ["active-directory", "domain-controller", "dns", "ldap", "kerberos", "netlogon", "sysvol", "group-policy", "smb", "acl", "ntfs", "dfs", "vlan", "firewall", "proxmox", "wireguard", "replication", "shadow-copy", "system-state", "tcp", "powershell"];
const toTerm = (g: any): Term => ({
  slug: g.id, word: g.term, brief: g.meaning, example: g.example, aliases: [g.term, ...g.aliases], href: termHref(g), category: g.category,
  related: g.related.map(([, h]: [string, string]) => h.match(/^systems\/([^/#]+)/)?.[1]).filter(Boolean),
});
/** The terms that have (or had) a learning page. */
export const techTerms: Term[] = learnSlugs.map((s) => toTerm(glossaryById(s)));
/** All glossary terms, for search and autolinks. */
export const allTerms: Term[] = glossary.map(toTerm);
