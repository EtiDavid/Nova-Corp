/**
 * Group Policy Object profiles (v2 §4.7). One builder for the seven saved GPOs.
 * Settings, links, GUIDs and security filtering come from the saved GPO reports (policies.ts).
 * "Configured" (saved in the policy), "linked" (who could get it) and "applied" (a recorded result) are kept apart.
 * Purpose text explains what a Windows setting does in general; effect text states only what was recorded.
 */
import { companyPolicies, type CompanyPolicy } from "./policies";
import { identities, organizationalUnits } from "./directory";
import type { ObjectProfileData, ObjRow, Chain, Story, SettingGroup, RelatedItem, ChainStep } from "../components/directory/types";
import type { Check, Link } from "../components/machine/types";

const a = (href: string, label: string) => `<a href="/${href}">${label}</a>`;
const code = (s: string) => `<code>${s}</code>`;
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** General purpose of each saved setting (what Windows does with it). */
const purpose: Record<string, string> = {
  "Minimum password length": "The shortest password an account may set.",
  "Complexity requirements": "Passwords must mix character types and must not contain the account name.",
  "Maximum password age": "How long a password lasts before Windows asks for a new one.",
  "Minimum password age": "Stops a user cycling through new passwords to reuse an old one at once.",
  "Remembered passwords": "How many previous passwords cannot be reused.",
  "Reversible password storage": "Whether passwords are stored in a form that can be decrypted. Disabled is the safe value.",
  NoLMHash: "Stops Windows storing the weak LAN Manager hash of new passwords.",
  "Lockout threshold": "Failed sign-ins allowed before the account locks.",
  Duration: "How long a locked account stays locked before unlocking itself.",
  "Counter reset": "How long after a failed sign-in the failure counter resets.",
  "Administrator account lockout": "Whether the built-in Administrator account can be locked out too.",
  "User ticket lifetime": "How long a Kerberos sign-in ticket (TGT) stays valid.",
  "User ticket renewal window": "How long a ticket can be renewed without signing in again.",
  "Service ticket lifetime": "How long a ticket for one service, such as the file server, stays valid.",
  "Maximum clock skew": "How far a computer’s clock may differ from the controller’s before Kerberos refuses it.",
  "Validate client": "The controller checks that the user may still sign in each time a ticket is requested.",
  "SMB server signing required": "File-sharing traffic to the controller must be signed, so it cannot be altered in transit.",
  "Secure-channel sign or seal": "Traffic between a domain member and the controller must be signed or encrypted.",
  "LDAP server signing requirement": "Whether directory (LDAP) connections must be signed.",
  "User-right assignments": "Who may do sensitive things on the controller, such as sign in locally or back up files.",
  "HKCU\\Keyboard Layout\\Preload\\1": "A user registry preference that sets the first keyboard layout.",
  "HKCU\\Keyboard Layout\\Preload\\2": "A user registry preference that removes a second keyboard layout.",
  "Desktop Wallpaper": "Turns on a fixed desktop wallpaper for the user.",
  "Wallpaper source": "The file the wallpaper is loaded from, on the domain’s SYSVOL share.",
  "Display style": "How the picture fits the screen.",
  "User-side settings": "Settings under User Configuration.",
  "Computer-side settings": "Settings under Computer Configuration.",
  "OU/domain links": "Where the policy is linked.",
  "Where keyboard preferences actually appear": "Where the keyboard registry preferences were found instead.",
  "All Removable Storage classes: Deny all access": "Configured to deny reading and writing on all removable storage classes. The recorded test used one USB flash drive.",
  "Removable Disks: Deny write access": "Configured to deny writing to removable disks such as USB drives.",
  "Domain profile": "Windows Defender Firewall when the computer is on the company network.",
  "Private profile": "Windows Defender Firewall on a network marked private.",
  "Public profile": "Windows Defender Firewall on a public network.",
  "Turn off AutoPlay": "Stops Windows automatically opening or running content from inserted drives.",
  "SMB1 (HKLM\\SYSTEM\\CurrentControlSet\\Services\\LanmanServer\\Parameters\\SMB1)": "Turns off the old SMBv1 file-sharing protocol on the computer.",
  Program: "The program the logon script runs.",
  Arguments: "What the program is told to run: the drive-mapping script on NETLOGON.",
  "Script type and order": "When the script runs (at user logon) and its position among logon scripts.",
};

type Extra = { effect: (setting: string) => string; chain?: ChainStep[]; chainCaption?: string; story?: Story; related?: RelatedItem[]; checks?: Check[]; evidence?: string[]; tested: string };
const usersUnder = (ous: string[]) => identities.filter(i => i.ou && ous.includes(i.ou));
const deptOus = ["it", "finance", "hr", "management", "sales", "contractors"];

const extras: Record<string, Extra> = {
  "domain-password": {
    tested: "Lockout, unlock and password reset tested with one account",
    effect: (s) => /Lockout threshold|Duration|Counter reset/.test(s) ? "Recorded: the Finance test account locked after repeated wrong passwords and was unlocked. Effective values for every account were not audited." : /Minimum password length|Complexity/.test(s) ? "Recorded: the first bulk onboarding run failed because its password did not meet the domain rules." : "Configured in the saved report. Not separately tested.",
    chain: [
      { ad: "gpo", label: "Default Domain Policy", sub: "Passwords, lockout and Kerberos", current: true, link: "linked to (enabled, not enforced)" },
      { ad: "ou", label: "nova.corp", sub: "The whole domain", href: "policies/#gp-domain", link: "reaches" },
      { ad: "user", label: "Every domain account", sub: "20 user accounts and all computers", href: "directory/#nova-corp" },
    ],
    chainCaption: "Password and lockout rules only take effect from a policy linked at the domain, so this one sets the rules for domain accounts. No fine-grained password policy is recorded.",
    story: {
      id: "lockout", title: "Five wrong passwords, then a locked account",
      steps: [["Configured", "Lockout after 5 failed attempts, for 15 minutes."], ["Linked", "At the domain, so it covers every account."], ["Tested", "Wrong passwords were entered for the Finance test account until it locked."], ["Investigated", "The lockout event on NOVA-DC01 named the account; Unlock-ADAccount cleared it."]],
      takeaway: "The saved lockout rule worked for the account that was tested.",
      links: [["Finance Test account", "people/finance-test/#lockout"]],
    },
    related: [{ title: "A bulk onboarding script left half-created accounts.", href: "incidents/bulk-users-partial-rollback/", kind: "Unplanned", outcome: "The password rule stopped the first run; rollback added." }],
  },
  "domain-controllers": {
    tested: "Configuration only",
    effect: (s) => /LDAP/.test(s) ? "Configured as None. The effective signing state on DC01 and DC02 was not verified." : /Keyboard/.test(s) ? "These are user preferences in a policy linked to the controllers, so they do not reach employee workstations." : "Configured in the saved report. Not separately tested.",
    chain: [
      { ad: "gpo", label: "Default Domain Controllers Policy", sub: "Controller security", current: true, link: "linked to (enabled, not enforced)" },
      { ad: "ou", label: "Domain Controllers", sub: "Built-in OU", href: "policies/#gp-domain-controllers", link: "applies to" },
      { node: "dc1" }, { node: "dc2" },
    ],
    chainCaption: "Windows keeps every domain controller in this OU, so both are in scope for the policy.",
  },
  "corporate-wallpaper": {
    tested: "Processed for two accounts; removed and restored in a test",
    effect: () => "Recorded: listed as applied for John Shaw and for Moyo; Moyo’s wallpaper was confirmed on the remote laptop. A controlled test disabled the link and the wallpaper stopped applying.",
    chain: [
      { ad: "gpo", label: "Nova Corp - Coperate wallpaper", sub: "User configuration", current: true, link: "linked to (enabled, not enforced)" },
      { ad: "ou", label: "Nova Users", sub: "Parent of the department OUs", href: "policies/#gp-nova-users", link: "inherited by" },
      { ad: "user", label: "IT, Finance, HR, Management, Sales, Contractors", sub: usersUnder(deptOus).length + " accounts in the department OUs", href: "directory/#nova-users" },
    ],
    chainCaption: "Linked once at the parent OU, the policy is inherited by every department OU below.",
    story: {
      id: "link-disabled", title: "The link was switched off, and the wallpaper vanished",
      steps: [["Working", "The wallpaper policy reached users through its link to Nova Users."], ["Fault", "The link was disabled. The policy itself and SYSVOL were untouched."], ["Symptom", "gpresult listed the wallpaper policy as not applied: Disabled (Link). Other policies kept applying."], ["Fix", "The same link was enabled again and policy processing was verified."]],
      takeaway: "A policy only works where its link is enabled. One switched-off link affects one policy, not the whole domain.",
      evidence: ["gpo-disabled-link"],
      links: [["The disabled-link investigation", "incidents/gpo-link-disabled/"]],
    },
    related: [{ title: "The company wallpaper vanished because its GPO link was disabled.", href: "incidents/gpo-link-disabled/", kind: "Blind fault injection", outcome: "Policy link re-enabled; processing verified." }],
    evidence: ["gpo:03-contractor-user-gpresult.png"],
  },
  keyboard: {
    tested: "No effect: never linked",
    effect: () => "No effect: the policy has no settings and no link.",
  },
  "contractor-usb": {
    tested: "Processed, then tested with a real USB drive",
    effect: () => "Recorded: processed in John Shaw’s gpresult. On the remote laptop John was denied a USB flash drive that Moyo could use. One drive was tested.",
    chain: [
      { ad: "gpo", label: "NOVA-sec-deny-usb-contractors", sub: "User configuration", current: true, link: "linked to (enabled, not enforced)" },
      { ad: "ou", label: "Contractors", sub: "Inside Nova Users", href: "policies/#gp-contractors", link: "applies to" },
      { ad: "user", label: "John shaw", sub: "Contractor test account", href: "people/john-shaw/" },
    ],
    chainCaption: "Only accounts in the Contractors OU receive it. Moyo, in the IT OU, does not.",
    story: {
      id: "usb-test", title: "From setting to a refused USB drive",
      steps: [["Configured", "Deny all removable storage, plus deny write to removable disks."], ["Linked", "To the Contractors OU only."], ["Processed", "gpresult in John’s session listed it as applied."], ["Behaviour", "On the remote laptop, John was refused the same USB drive that Moyo used before and after."]],
      takeaway: "Configured, linked, processed and working are four different proofs. All four are recorded for this policy, for one drive.",
      proof: "Inside the nested virtual lab a USB drive could not be passed through, so the behaviour test waited for the physical laptop.",
      evidence: ["gpo:01-contractor-usb-gpo-link.png", "gpo:02-usb-deny-all-removable-storage-enabled.png", "gpo:03-contractor-user-gpresult.png", "cra:usb-moyo-allowed", "cra:usb-john-denied"],
      evidenceLabel: "See the link, setting, result and USB test",
      links: [["John Shaw", "people/john-shaw/#usb-restriction"]],
    },
    related: [{ title: "Remote laptop onboarding: USB and folder tests", href: "changes/CR-A/", kind: "Change record", outcome: "Moyo allowed, John denied, Moyo allowed again on one USB drive." }],
  },
  "workstation-baseline": {
    tested: "Earlier workstation check recorded",
    effect: (s) => /SMB1|profile/.test(s) ? "Recorded earlier on a workstation: SMBv1 disabled, SMBv2 enabled and Windows Firewall behaving as set." : "Configured in the saved report. Not separately tested.",
    chain: [
      { ad: "gpo", label: "NOVA-SEC-Workstation-Baseline", sub: "Computer configuration", current: true, link: "linked to (enabled, not enforced)" },
      { ad: "ou", label: "Workstations", sub: "Inside Nova-Computers", href: "policies/#gp-workstations", link: "applies to" },
      { node: "client" }, { node: "staff" },
    ],
    chainCaption: "Both workstation computer accounts sit in the Workstations OU, so both are in scope.",
    evidence: ["gpo:04-workstation-baseline-gpo-link.png", "gpo:05-firewall-gpo-configuration.png"],
  },
  "drive-mapping": {
    tested: "Applied for Moyo; mapping recorded",
    effect: () => "Recorded: listed as applied for Moyo and John. Moyo’s Z: drive mapped to the IT folder; John, with no department folder, got no drive.",
    chain: [
      { ad: "gpo", label: "NOVA-USER-Department-Drive-Mapping", sub: "User logon script", current: true, link: "linked to (enabled, not enforced)" },
      { ad: "ou", label: "Nova Users", sub: "Parent of the department OUs", href: "policies/#gp-nova-users", link: "runs at logon for" },
      { ad: "user", label: "Department accounts", sub: "The script maps the department’s folder", href: "directory/#nova-users", link: "maps a drive to" },
      { node: "files" },
    ],
    chainCaption: "The policy only starts the script. The file server still decides what the drive can open.",
    story: {
      id: "drive-appears", title: "Sign in, and the department drive appears",
      steps: [["Logon", "At sign-in, the policy runs the drive-mapping script from NETLOGON."], ["Mapping", "The script maps the department address on \\\\nova.corp\\shares."], ["Permission", "NOVA-FILES01 checks the user’s groups before showing any file."]],
      takeaway: "Moyo’s Z: drive opened the IT folder. On the remote laptop the drive appeared only after a restart; why was not inspected, so no policy fault is claimed.",
      evidence: ["dfs-client-mapped-drive", "cra:drive-z-after-restart"],
      links: [["The missing-drive investigation", "incidents/missing-departmental-drive/"], ["DFS namespace", "files/dfs/"]],
    },
    related: [{ title: "The employee could sign in, but her departmental drive was missing.", href: "incidents/missing-departmental-drive/", kind: "Unplanned", outcome: "Drive mapped after a restart; no policy root cause claimed." }],
  },
};

const sideOf = (p: CompanyPolicy, heading: string) =>
  p.slug === "keyboard" ? "Policy object" : /keyboard/i.test(heading) || /^User/.test(heading) || p.side === "User" ? "User configuration" : "Computer configuration";

function scopeText(p: CompanyPolicy) {
  if (!p.link) return "Nowhere: the policy is not linked.";
  if (!p.link.ouSlug) return "Every account and computer in nova.corp (domain link).";
  const ou = organizationalUnits.find(o => o.slug === p.link!.ouSlug)!;
  return ou.name + (organizationalUnits.some(o => o.parent === ou.slug) ? " and every OU below it" : "") + ".";
}

export function policyProfile(p: CompanyPolicy): ObjectProfileData {
  const x = extras[p.slug];
  const ou = organizationalUnits.find(o => o.slug === p.link?.ouSlug);
  const groups = new Map<string, SettingGroup>();
  for (const sec of p.sections) {
    const side = sideOf(p, sec.heading);
    if (!groups.has(side)) groups.set(side, { side, rows: [] });
    for (const st of sec.settings) groups.get(side)!.rows.push({
      id: "setting-" + slugify(st.name).slice(0, 40), name: st.name, value: st.value,
      purpose: (purpose[st.name] ?? "") + (st.explanation ? " " + st.explanation : ""),
      scope: /Keyboard/.test(st.name) && p.slug === "domain-controllers" ? "Users signing in to a domain controller (Domain Controllers OU)." : scopeText(p),
      effect: x.effect(st.name),
    });
  }
  const order = ["Computer configuration", "User configuration", "Policy object"];
  const settings = [...groups.values()].sort((a, b) => order.indexOf(a.side) - order.indexOf(b.side));
  const count = p.sections.reduce((n, s) => n + s.settings.length, 0);

  const essentials = [
    { label: "GPO name", value: code(p.technicalName) },
    { label: "Configures", value: p.side === "Both (separate settings)" ? "Computer and user settings" : p.side + " settings" },
    { label: "Linked to", value: p.link ? p.link.label : "Not linked", href: p.link ? (ou ? "policies/#gp-" + ou.slug : "policies/#gp-domain") : "policies/#gp-objects" },
    { label: "Link", value: p.link ? "Enabled · not enforced" : "None" },
    { label: "Security filtering", value: "Authenticated Users" },
    { label: "Recorded result", value: x.tested },
  ];
  const full = [
    { label: "Plain name", value: p.name },
    { label: "GPO ID", value: code(p.guid) },
    { label: "Link path", value: p.link?.path ?? "None" },
    { label: "WMI filter", value: "None reported" },
    { label: "Settings in the saved report", value: String(count) + " featured" },
    { label: "Source", value: `<a href="${p.sourceUrl}">Saved policy record</a>` },
  ];

  const chains: Chain[] = x.chain ? [{ id: "scope-chain", title: "Where this policy applies", steps: x.chain, caption: x.chainCaption ?? "" }] : [];
  const stories: Story[] = [];
  stories.push({
    id: "configured-vs-applied", title: "Configured, linked, applied: three different proofs",
    steps: [
      ["Configured", count + " setting" + (count === 1 ? "" : "s") + " saved in the policy" + (p.link ? "." : ", none of them active.")],
      ["Linked", p.link ? "To " + p.link.path + ", enabled and not enforced. That is who could receive it." : "Not linked anywhere, so nobody receives it."],
      ["Applied", p.observations.map(o => o.text).join(" ")],
    ],
    takeaway: p.link ? "A link shows who could get the policy. Only gpresult or a behaviour test shows who did." : "A policy that exists in Group Policy Management but has no link changes nothing.",
    evidence: x.evidence,
  });
  if (x.story) stories.push(x.story);

  const scoped = ou ? usersUnder([ou.slug, ...organizationalUnits.filter(o => o.parent === ou.slug).map(o => o.slug)]) : [];
  const inside: ObjRow[] = [
    {
      id: "links", name: "Links and scope", icon: "ou", purpose: p.link ? p.link.path + " · enabled, not enforced" : "Not linked",
      items: [
        p.link ? "Linked to " + (ou ? a("policies/#gp-" + ou.slug, p.link.path) : a("policies/#gp-domain", "the nova.corp domain")) + ". The link is enabled and not enforced, so a lower OU could block inheritance; none is recorded as doing so." : "No link. A GPO only takes effect where it is linked to the domain or an OU.",
        ...(scoped.length ? ["Accounts inside that location (not a list of proven recipients): " + scoped.map(i => a("people/" + i.slug + "/", i.name)).join(", ") + "."] : []),
        ...(p.slug === "keyboard" ? ["The keyboard registry preferences were found in the " + a("policies/domain-controllers/", "Default Domain Controllers Policy") + " instead."] : []),
      ],
    },
    {
      id: "filtering", name: "Security filtering and WMI", icon: "group", purpose: "Authenticated Users · no WMI filter",
      items: ["Authenticated Users may read and apply it, so every account or computer in scope qualifies. No company group narrows it.", "No WMI filter is reported."],
    },
    {
      id: "limits", name: "What this does not prove", icon: "gpo", purpose: p.limitations.length + " recorded limit" + (p.limitations.length === 1 ? "" : "s"),
      items: p.limitations,
    },
  ];
  if (p.slug === "workstation-baseline") inside[2].items!.push("On the remote laptop, the recorded computer policy report listed the Default Domain Policy as applied but not this baseline. Why was not investigated, so the baseline is not claimed as applied there.");
  if (p.slug === "contractor-usb") inside[2].items = ["gpresult shows processing; the separate laptop test shows the block, for one USB flash drive only.", "It targets the Contractors OU only, not every user.", "Other kinds of external disk were not tested."];

  const checks: Check[] = [
    { id: "check-gpo", name: "The policy object", why: "Confirms the object and its ID.", where: "Domain controller or management PC with the GroupPolicy module", method: `Get-GPO -Name "${p.technicalName}"`, expected: "Name and ID " + p.guid + ".", observed: "Recorded in the saved policy report.", interpretation: "Proves the object exists, not where it applies.", state: "Recorded configuration" },
    { id: "check-report", name: "Saved settings and links", why: "Shows exactly what is configured and where it is linked.", where: "Domain controller or management PC with the GroupPolicy module", method: `Get-GPOReport -Name "${p.technicalName}" -ReportType Html -Path .\\${slugify(p.name)}.html`, expected: p.link ? "The settings listed here and one enabled link to " + p.link.path + "." : "No settings and no links.", observed: "Recorded: the saved report is the source of this page.", interpretation: "Configuration, not a result on any computer.", state: "Recorded configuration" },
  ];
  if (p.link) checks.push({ id: "check-gpresult", name: "Applied in a session", why: "Shows whether a real user or computer processed the policy.", where: p.side === "User" ? "A domain computer, signed in as an account in scope" : p.slug === "domain-controllers" ? "NOVA-DC01 or NOVA-DC02, elevated" : "A domain computer in scope, elevated", method: p.side === "User" ? "gpresult /scope user /r" : "gpresult /scope computer /r", expected: `"${p.technicalName}" under Applied Group Policy Objects.`, observed: /wallpaper|contractor|drive-mapping/.test(p.slug) ? "Recorded: listed as applied (see How it works)." : p.slug === "domain-password" ? "Recorded on the remote laptop: the computer policy report listed the Default Domain Policy as applied." : p.slug === "workstation-baseline" ? "Not recorded as applied. The remote laptop’s computer report listed only the Default Domain Policy." : "Not recorded for this policy.", interpretation: "Processing is not the same as the setting doing its job; that needs a behaviour test.", state: /wallpaper|contractor|drive-mapping|domain-password/.test(p.slug) ? "Recorded test" : "Suggested check" });
  if (p.slug === "domain-controllers") checks.push({ id: "check-ldap", name: "Effective LDAP signing", why: "The saved value is None; the running controllers may differ.", where: "NOVA-DC01 and NOVA-DC02, elevated", method: 'Get-ItemProperty "HKLM:\\SYSTEM\\CurrentControlSet\\Services\\NTDS\\Parameters" -Name LDAPServerIntegrity', expected: "The value actually in force on each controller.", observed: "Not recorded.", interpretation: "Needed before stating the effective LDAP signing state.", state: "Suggested check" });
  checks.push({ id: "check-refresh", name: "Policy refresh is a change, not a check", why: "gpupdate /force re-applies policy and can change settings, so it belongs in an approved test or change, not routine diagnosis.", where: "Only in an approved test on a lab computer", method: "gpupdate /force", expected: "Policy processing completes.", observed: "Used in recorded tests (for example after the DC01 recovery); not run for this page.", interpretation: "Use gpresult to inspect; use gpupdate only when a change is approved.", state: "Suggested check" });

  const journals: Link[] = [
    ["Complete original Group Policy explanation", "reference/explore/policies/" + p.sourceUrl.split("/policies/")[1].replace(/\.md$/, "") + "/"],
    ["Group Policy management (CR-006)", "journals/CR-006_Group_Policy_Management_Beautified/"],
    ...(p.slug === "corporate-wallpaper" ? [["Controlled incidents (CR-014)", "journals/Nova_Corp_CR-014_Engineering_Journal_and_Evidence/"] as Link] : []),
    ...(p.slug === "contractor-usb" || p.slug === "drive-mapping" ? [["Remote laptop onboarding (CR-A)", "changes/CR-A/"] as Link] : []),
    ...(p.slug === "domain-password" ? [["PowerShell user administration (CR-011)", "journals/CR-011_PowerShell_Administration_Toolkit/"] as Link] : []),
    ...(p.slug === "drive-mapping" ? [["Departmental shares and drive mapping (CR-009)", "journals/NovaCorp_CR-009_Departmental_Shares_and_Drive_Mapping/"] as Link] : []),
  ];

  return {
    slug: p.slug, name: p.name, role: "Group Policy Object · " + (p.link ? "linked" : "not linked"), icon: "gpo",
    lead: p.summary + " " + p.why,
    essentials, full,
    fullNote: "From the saved GPO report. Every current link is enabled and not enforced.",
    chains, chainsTitle: "How it works", stories,
    insideTitle: "Inside this policy",
    insideIntro: count ? "Every featured setting, grouped as Group Policy Management groups them. Open a row for its purpose, scope and recorded effect." : "The policy holds no settings.",
    inside, settings,
    checksIntro: "Read-only checks first. gpupdate /force is listed last because it changes the computer; it is not run against the lab for this site.",
    checks, related: x.related ?? [], journals,
    sources: [["Saved policy record on GitHub", p.sourceUrl], ["All saved GPO reports", "https://github.com/EtiDavid/Nova-Corp/blob/main/docs/explore/POLICIES.md"]],
  };
}
export const policyProfiles = Object.fromEntries(companyPolicies.map(p => [p.slug, policyProfile(p)]));
