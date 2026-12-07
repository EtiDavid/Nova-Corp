/**
 * User-account profiles (v2 §4.3). One builder for all 20 directory accounts, so every account page has the
 * same sections; account-specific recorded tests are added from the records named beside each fact.
 *
 * Sources: directory inventory snapshot and the public account records (docs/explore/people/**),
 * the account automation journal (bulk onboarding, lockout, offboarding, access analysis), the
 * Group Policy journal (John Shaw's gpresult), the incident journal (Moyo's folder tests) and the
 * sanitized remote-laptop onboarding summary (USB and department-folder tests on NOVA-LAP01).
 * No attribute is shown unless a record states it. Nothing here comes from a fresh lab query.
 */
import { identities, organizationalUnits, type DirectoryIdentity } from "./directory";
import { accessGroups, findGroupByName, groupResources, type AccessGroup } from "./groups";
import { companyPolicies, type CompanyPolicy } from "./policies";
import type { ObjectProfileData, ObjRow, Chain, Story, RelatedItem } from "../components/directory/types";
import type { Check, Link } from "../components/machine/types";

const B = "/";
const a = (href: string, label: string) => `<a href="${B}${href}">${label}</a>`;
const code = (s: string) => `<code>${s}</code>`;

const typeLabel: Record<DirectoryIdentity["category"], string> = {
  "lab-person": "Employee account",
  test: "Test account",
  service: "Service account",
  "built-in": "Built-in account",
};
const departmentOf = (i: DirectoryIdentity): string => {
  if (i.slug === "john-shaw") return "Contractor";
  if (i.slug === "sarah-sales") return "Sales (left; account disabled)";
  const ou = organizationalUnits.find(o => o.slug === i.ou);
  if (ou && ou.parent === "nova-users") return ou.name;
  if (i.category === "service") return "None: service identity";
  if (i.category === "built-in") return "None: built-in Windows account";
  return "None recorded";
};
/** Recorded distinguished names only (never constructed). */
const recordedDn: Record<string, [string, string]> = {
  moyo: ["CN=Moyo Agunbiade,OU=IT,OU=Nova Users,DC=nova,DC=corp", "Moyo’s user policy report"],
  "john-shaw": ["CN=John shaw,OU=Contractors,OU=Nova Users,DC=nova,DC=corp", "Group Policy journal"],
  "sarah-sales": ["CN=Sarah Sales,OU=Nova Disabled Objects,DC=nova,DC=corp", "offboarding validation in the account automation journal"],
};
/** Built-in group memberships recorded in the account records (not company groups). */
export const builtInMemberships: Record<string, string[]> = {
  administrator: ["Administrators", "Domain Admins", "Enterprise Admins", "Schema Admins", "Group Policy Creator Owners"],
  guest: ["Guests"],
};
const sourcePaths: Record<string, string> = {
  "finance-test": "accounts/fin-test", "management-test": "accounts/mgmt-test", "david-it": "DAVID", moyo: "MOYO", "john-shaw": "JOHN_SHAW",
  "alice-finance": "accounts/cr011-fin", "henry-hr": "accounts/cr011-hr", "isaac-it": "accounts/cr011-it", "maria-manager": "accounts/cr011-mgmt",
  "gui-pilot": "accounts/cr011-gui", "sarah-sales": "accounts/cr011-sales",
};
const leads: Record<string, string> = {
  administrator: "The built-in administrator account of the nova.corp domain. It is a Windows system identity, not a member of staff.",
  guest: "Windows’ built-in Guest account. It is disabled, as it should be in a company domain.",
  krbtgt: "The built-in account Active Directory uses to sign Kerberos tickets. It is disabled by design and nobody signs in with it.",
  "test-user": "An enabled test account left in Windows’ default Users container instead of a department OU.",
  "john-shaw": "A contractor test account. It was used to prove that contractors get one extra restriction: no removable storage.",
  "alice-finance": "A Finance account created by the bulk onboarding script.",
  "finance-test": "A Finance test account used to lock an account on purpose, investigate the lockout and unlock it again.",
  "henry-hr": "An HR account created by the bulk onboarding script.",
  "hr-test": "A test account kept in the HR department.",
  "isaac-it": "An IT account created by the bulk onboarding script for the PowerShell administration exercises.",
  "david-it": "David’s IT account from the original directory exercise. David also builds the Nova Corp lab.",
  moyo: "Moyo works in IT. The same account could open the IT folder but not Finance. Her group memberships made the difference.",
  "maria-manager": "A Management account created by the bulk onboarding script. Management also has a broader Finance permission.",
  "management-test": "A Management test account used to check the broader Finance permission that Management receives.",
  "gui-pilot": "A test account from the administration exercises, kept disabled in the disabled-objects OU.",
  "sarah-sales": "A Sales account that went through offboarding: disabled, removed from its group and moved to the disabled-objects OU.",
  "svc-backup": "A service identity created for backup work. No running service is recorded as using it.",
  "svc-fileserver": "A service identity created for file-server work. No running service is recorded as using it.",
  "svc-monitoring": "A service identity created for monitoring work. Central monitoring was not deployed, so nothing uses it yet.",
  "sales-test": "The enabled Sales test account. It is separate from Sarah Sales, whose account was disabled.",
};

// Group Policy that can reach a user object: user-side links on its OU or a parent OU, plus the domain account policy.
const userPolicies = (i: DirectoryIdentity) => {
  const chain: string[] = [];
  let ou = organizationalUnits.find(o => o.slug === i.ou);
  while (ou) { chain.push(ou.slug); ou = organizationalUnits.find(o => o.slug === ou!.parent); }
  const reach = companyPolicies.filter(p => p.link?.ouSlug && chain.includes(p.link.ouSlug) && p.side !== "Computer");
  return reach.map(p => ({ p, how: p.link!.ouSlug === i.ou ? "linked to this account’s OU" : "inherited from " + organizationalUnits.find(o => o.slug === p.link!.ouSlug)!.name }));
};
const domainPolicy = companyPolicies.find(p => p.slug === "domain-password")!;

const shareRows = (groups: AccessGroup[]) => groups.map(g => [
  a("files/#share-" + g.folder, (g.folder ?? "").toUpperCase() + " folder"),
  a("groups/" + g.slug + "/", g.name),
  "SMB " + g.shareRight,
  "NTFS " + g.ntfsRight,
]);

type Extra = {
  intro?: string;
  outcomes?: Chain["outcomes"];
  stories?: Story[];
  accessTests?: string[];
  restrictions?: string[];
  policyNote?: string;
  checks?: Check[];
  related?: RelatedItem[];
  journals?: Link[];
  evidence?: string[];
};

const J = {
  directory: ["Directory accounts, OUs and groups (CR-005)", "reference/Documentation/Change-Requests/Journal-CR-005/"] as Link,
  automation: ["PowerShell user administration (CR-011)", "journals/CR-011_PowerShell_Administration_Toolkit/"] as Link,
  gpo: ["Group Policy management (CR-006)", "journals/CR-006_Group_Policy_Management_Beautified/"] as Link,
  incidents: ["Controlled incidents and folder tests (CR-014)", "journals/Nova_Corp_CR-014_Engineering_Journal_and_Evidence/"] as Link,
  resilience: ["Second domain controller and resilience (CR-013)", "journals/CR-013_Secondary_Domain_Controller_and_AD_Resilience_Journal/"] as Link,
  laptop: ["Remote laptop onboarding (CR-A)", "changes/CR-A/"] as Link,
  dfs: ["DFS and Shadow Copies (CR-010)", "journals/NovaCorp_CR-010_DFS_and_Shadow_Copies_CORRECTED/"] as Link,
};
const onboarding: Story = {
  id: "bulk-onboarding",
  title: "Created by the bulk onboarding script",
  steps: [
    ["A list of new starters", "IT fed a CSV of five new accounts, one per department, to a PowerShell onboarding script."],
    ["First run failed", "The chosen password did not meet the domain rules. The script had already created five disabled accounts and left them half-made."],
    ["Rollback added", "The script was changed to remove any account it could not finish. The failed run was cleaned up."],
    ["Second run", "All five accounts were created, placed in their department OU, added to their department group and validated."],
  ],
  takeaway: "This account came out of the successful second run. Its department group decides which folder it can open.",
  links: [["The half-created accounts investigation", "incidents/bulk-users-partial-rollback/"]],
};
const bulkRelated: RelatedItem = { title: "A bulk onboarding script left half-created accounts.", href: "incidents/bulk-users-partial-rollback/", kind: "Unplanned", outcome: "Rollback and clean five-user onboarding verified." };

const extras: Record<string, Extra> = {
  moyo: {
    intro: `Moyo signs in once with her company account. The domain controllers confirm who she is. The file server then compares her groups with each folder’s permissions. Her OU only organizes the account and sets which linked policies are in scope for it; it opens no folder by itself.`,
    outcomes: [
      { tone: "allow", label: "IT folder · Allowed", text: "Recorded in her session on the office PC and again on the remote laptop.", href: "files/#share-it" },
      { tone: "deny", label: "Finance folder · Denied", text: "None of her groups is on the Finance permissions.", href: "files/#share-finance" },
    ],
    stories: [
      {
        id: "allowed-and-denied",
        title: "One sign-in, one folder allowed, one denied",
        steps: [
          ["Sign in", "Moyo signs in on the office PC. A domain controller checks her password and gives her a Kerberos ticket."],
          ["IT folder", "She opens \\\\nova.corp\\shares\\IT. Her token contains IT_Users and DL_FS_IT_Modify, so the server allows it."],
          ["Finance folder", "The same session tries \\\\nova.corp\\shares\\Finance. No group in her token is on that folder, so the server refuses."],
        ],
        takeaway: "Both answers came from NOVA-FILES01’s permissions. The allowed and the denied result together show the group design works for her.",
        proof: "Recorded: Test-Path returned True for IT and Access is denied for Finance in Moyo’s session. On the remote laptop she later created, changed and deleted a test file on her IT drive, and Finance, HR, Management and Sales were each denied. One account’s results do not prove the same for every account.",
        evidence: ["fileserver-client-baseline", "cra:moyo-it-file-operations", "cra:moyo-four-denied"],
        evidenceLabel: "See the recorded folder tests",
        links: [["IT folder", "files/#share-it"], ["Finance folder", "files/#share-finance"], ["How the permissions are built", "files/permissions/"]],
      },
      {
        id: "deliberate-deny",
        title: "A deliberate deny blocked one subfolder",
        steps: [
          ["Working first", "Moyo created and read a test file inside a disposable IT subfolder."],
          ["Fault injected", "An explicit Deny for Moyo was added to that one subfolder."],
          ["What she saw", "The IT share still opened, but the subfolder showed a permission error."],
          ["Repair", "Only the Deny entry was removed. Her inherited group permission was untouched, and reading and writing worked again."],
        ],
        takeaway: "An explicit Deny on a folder overrides the Allow she gets from her groups. The fix was the single entry, not her group membership.",
        evidence: ["permission-denial-observed", "permission-explicit-deny", "permission-repair-pass"],
        evidenceLabel: "See the fault and the repair",
        links: [["The folder-denial investigation", "incidents/file-permission-denial/"]],
      },
      {
        id: "dc01-offline",
        title: "DC01 went offline and she kept working",
        steps: [
          ["Controller down", "DC01 was switched off on purpose."],
          ["New controller", "Moyo’s computer looked up the domain controllers again and chose DC02."],
          ["Still working", "DC02 authenticated her and served SYSVOL. Her computer then opened the IT share on NOVA-FILES01, which kept serving files."],
        ],
        takeaway: "Her account is held on both controllers, so losing DC01 did not stop her signing in. Her files live on NOVA-FILES01, not on a domain controller.",
        evidence: ["dc02-sysvol-available"],
        links: [["The DC01 outage test", "incidents/dc01-outage/"], ["NOVA-DC02", "systems/nova-dc02/"]],
      },
    ],
    accessTests: [
      "Office PC: IT allowed (Test-Path True), Finance denied (Access is denied).",
      "Remote laptop: IT drive Z: mapped; create, write, read, append and delete all passed. Finance, HR, Management and Sales each denied.",
      "A controlled explicit Deny on one IT subfolder blocked her; removing only that entry restored access.",
      "In another controlled test, her IT_Users membership was removed on purpose and DNS was broken at the same time; both were repaired in turn and access returned.",
    ],
    policyNote: "Recorded on the remote laptop: her user policy report listed the company wallpaper and department drive-mapping policies as applied, and her token contained IT_Users and DL_FS_IT_Modify.",
    restrictions: ["Removable storage is allowed for her: on the remote laptop she could read, create and write a file on a USB drive, while the contractor account was denied the same drive."],
    checks: [
      { id: "check-it-allowed", name: "IT folder in her session", why: "Shows the server allows her own department’s folder.", where: "NOVA-CLIENT, signed in as Moyo", method: 'Test-Path "\\\\nova.corp\\shares\\IT"', expected: "True", observed: "Recorded: True.", interpretation: "Her group path to the IT folder works.", state: "Recorded test", evidence: [["Folder-test screenshot", "#ev-fileserver-client-baseline"]] },
      { id: "check-finance-denied", name: "Finance folder in her session", why: "A negative test: an account must not open another department’s folder.", where: "NOVA-CLIENT, signed in as Moyo", method: 'Test-Path "\\\\nova.corp\\shares\\Finance"', expected: "Access is denied / False", observed: "Recorded: Access is denied.", interpretation: "Her groups give her nothing on Finance. It does not prove every non-Finance account is denied.", state: "Recorded test" },
      { id: "check-token", name: "Groups in her sign-in token", why: "The server decides with the groups in her token, including nested ones.", where: "Moyo’s session", method: "whoami /groups", expected: "IT_Users and DL_FS_IT_Modify are listed.", observed: "Recorded on the remote laptop: both groups were in her token.", interpretation: "Nesting reached her sign-in token as designed.", state: "Recorded test" },
      { id: "check-ticket", name: "File-server ticket", why: "Opening a share needs a Kerberos service ticket for the file server.", where: "Moyo’s session", method: "klist", expected: "A cifs/NOVA-FILES01 ticket is listed after opening the share.", observed: "Recorded during the two-fault test: a cifs/NOVA-FILES01.nova.corp ticket was listed.", interpretation: "Kerberos worked; folder permissions are a separate decision.", state: "Recorded test", evidence: [["Ticket screenshot", "#ev-two-faults-cifs-ticket"]] },
    ],
    related: [
      { title: "The folder was visible, but access was denied.", href: "incidents/file-permission-denial/", kind: "Blind fault injection", outcome: "One explicit child-folder Deny found and removed." },
      { title: "One failed file share hid two separate faults.", href: "incidents/two-faults-one-symptom/", kind: "Blind fault injection", outcome: "DNS and her group membership repaired in turn; access retested." },
      { title: "My access checker denied a user who had access.", href: "incidents/group-acl-name-mismatch/", kind: "Unplanned", outcome: "The checker compared group names wrongly; fixed, and her real result stayed IT allowed, Finance denied." },
      { title: "DC01 went offline. Sign-ins kept working through DC02.", href: "incidents/dc01-outage/", kind: "Planned test", outcome: "DC02 kept her signed in; the IT share on NOVA-FILES01 stayed available." },
      { title: "The employee could sign in, but her departmental drive was missing.", href: "incidents/missing-departmental-drive/", kind: "Unplanned", outcome: "On the remote laptop the drive appeared after a restart; no policy root cause claimed." },
      { title: "The file server looked down. It was DNS.", href: "incidents/dns-client-outage/", kind: "Planned test", outcome: "Wrong client DNS server found and corrected." },
    ],
    journals: [J.directory, J.automation, J.incidents, J.resilience, J.laptop],
    evidence: ["two-faults-group-membership", "two-faults-cifs-ticket"],
  },
  "john-shaw": {
    intro: `John’s account sits in the Contractors OU, inside Nova Users. Policies linked to Nova Users are in scope for him through inheritance; his own policy report shows which ones actually applied. One more policy is linked only to Contractors: it denies removable storage.`,
    stories: [{
      id: "usb-restriction",
      title: "The contractor USB restriction, from setting to drive",
      steps: [
        ["Configured", "The policy denies all removable storage classes and write access to removable disks, under User Configuration."],
        ["Linked", "It is linked to the Contractors OU only, so it is in scope for John and not for Moyo."],
        ["Processed", "gpresult in John’s session lists the contractor restriction and the company wallpaper as applied."],
        ["Tested with a real drive", "On the remote laptop, Moyo could use a USB drive, John was denied the same drive, and Moyo was then allowed again."],
      ],
      takeaway: "The restriction follows the account’s OU, not the computer: the same laptop allowed Moyo and refused John.",
      proof: "Earlier, inside the nested virtual lab, a real USB drive could not be passed through, so only policy processing was recorded. The later laptop test used one USB flash drive; it does not cover every kind of external disk.",
      evidence: ["gpo:03-contractor-user-gpresult.png", "cra:usb-moyo-allowed", "cra:usb-john-denied"],
      evidenceLabel: "See the policy result and the USB test",
      links: [["Contractor removable-storage policy", "policies/contractor-usb/"], ["Contractors in Group Policy", "policies/#gp-contractors"]],
    }],
    accessTests: ["Remote laptop: no department drive was mapped for John, and all five department folders (IT, Finance, HR, Management, Sales) were explicitly denied."],
    restrictions: ["Removable storage is denied by the contractor policy. Recorded on the remote laptop with one USB flash drive: reading Moyo’s test file and creating a new file were both refused."],
    checks: [
      { id: "check-gpresult", name: "Applied user policies", why: "Shows which policies Windows actually processed for John.", where: "A domain computer, signed in as John", method: "gpresult /scope user /r", expected: "NOVA-sec-deny-usb-contractors and the company wallpaper under Applied Group Policy Objects.", observed: "Recorded: both were listed (and the drive-mapping policy on the remote laptop).", interpretation: "Processing is proven. The USB result is the separate test below.", state: "Recorded test", evidence: [["gpresult screenshot", "#ev-03-contractor-user-gpresult"]] },
      { id: "check-usb", name: "Removable drive as John", why: "Proves the setting actually blocks a drive, not just that it was processed.", where: "NOVA-LAP01, signed in as John", method: 'Get-Content "D:\\Nova-USB-Test.txt"\nNew-Item -Path "D:\\John-USB-Test.txt" -ItemType File', expected: "Access is denied for both.", observed: "Recorded: both refused. Moyo was allowed on the same drive before and after.", interpretation: "The restriction works for one USB flash drive on one laptop.", state: "Recorded test", evidence: [["USB test screenshots", "#ev-usb-john-denied"]] },
    ],
    related: [{ title: "Remote laptop onboarding: USB and folder tests", href: "changes/CR-A/", kind: "Change record", outcome: "John denied the USB drive and all five department folders." }],
    journals: [J.directory, J.gpo, J.laptop],
  },
  "finance-test": {
    stories: [{
      id: "lockout",
      title: "Locked out on purpose, then investigated and unlocked",
      steps: [
        ["Wrong passwords", "Repeated sign-ins with a wrong password were made with runas as fin.test."],
        ["Locked", "After the threshold the account locked. Windows reported that the account is currently locked out."],
        ["Investigated", "The lockout event (4740) on NOVA-DC01 showed which account was locked and which computer reported it."],
        ["Unlocked", "Unlock-ADAccount cleared the lock; Search-ADAccount -LockedOut then returned no user. The historical event stayed available."],
      ],
      takeaway: "The domain lockout rule works for this account, and an unlock clears the current state without erasing the history.",
      proof: "The same account was used to test the password-reset script, which also logs what it changed.",
      links: [["Password and lockout policy", "policies/domain-password/"]],
    }],
    restrictions: ["Recorded: the domain lockout rule locked this account after repeated wrong passwords, and it was unlocked with Unlock-ADAccount."],
    checks: [
      { id: "check-lockout", name: "Current lockout state", why: "Shows whether the account is locked now.", where: "Domain controller or management PC with AD tools", method: 'Get-ADUser -Identity "fin.test" -Properties LockedOut,BadPwdCount | Select-Object Name,Enabled,LockedOut,BadPwdCount', expected: "LockedOut True during the test; False after unlocking.", observed: "Recorded: Enabled True, LockedOut True during the test; after Unlock-ADAccount no locked account was returned.", interpretation: "A current False does not mean no lockout happened; the event log keeps the history.", state: "Recorded test" },
      { id: "check-4740", name: "Lockout event", why: "Finds when and where the lockout was recorded.", where: "NOVA-DC01, Security log", method: 'Get-WinEvent -FilterHashtable @{LogName="Security"; Id=4740} -MaxEvents 20', expected: "A 4740 event naming fin.test.", observed: "Recorded: the event named fin.test, reported by NOVA-DC01.", interpretation: "Identifies the lockout; the source of the bad passwords needs its own check in a real case.", state: "Recorded test" },
    ],
    journals: [J.directory, J.automation],
  },
  "management-test": {
    stories: [{
      id: "finance-fullcontrol",
      title: "Why Management can control Finance files",
      steps: [
        ["Member of Management_Users", "The account is a direct member of the Management department group."],
        ["Two resource groups", "Management_Users is nested in DL_FS_Management_Modify and also in DL_FS_Finance_FullControl."],
        ["Analysis", "The access checker matched DL_FS_Finance_FullControl on the Finance share and on the Finance folder permissions."],
      ],
      takeaway: "Management’s broader Finance right comes from a separate resource group, not from naming people on the folder.",
      proof: "This was an administrative permission analysis, not a sign-in as this account. No session test of the Finance folder as Management is recorded.",
      links: [["DL_FS_Finance_FullControl", "groups/dl-fs-finance-fullcontrol/"], ["Finance folder", "files/#share-finance"]],
    }],
    checks: [
      { id: "check-analysis", name: "Finance access analysis", why: "Shows which group grants Management its Finance right.", where: "Administrative PowerShell with AD tools, the Test-UserAccess.ps1 access checker", method: '.\\Test-UserAccess.ps1 -SamAccountName "mgmt.test" -ShareName "Finance"', expected: "DL_FS_Finance_FullControl matched at both SMB and NTFS.", observed: "Recorded: matched at both layers.", interpretation: "Configuration analysis, not a sign-in test as this account.", state: "Recorded test" },
    ],
    related: [{ title: "My access checker denied a user who had access.", href: "incidents/group-acl-name-mismatch/", kind: "Unplanned", outcome: "Group-name comparison fixed; positive and negative checks passed." }],
    journals: [J.directory, J.automation],
  },
  "sarah-sales": {
    stories: [{
      id: "offboarding",
      title: "Offboarded: disabled, removed from groups and moved",
      steps: [
        ["Created", "The account was created as the Sales new starter in the bulk onboarding run."],
        ["Disabled", "The offboarding script disabled it and removed its direct group memberships."],
        ["Moved", "It was moved to Nova Disabled Objects and its description was updated. The script logged each step."],
        ["Checked", "The access checker answered DENY for the Sales share: the account is disabled."],
      ],
      takeaway: "Disabling the account, not only removing the group, is what stops new sign-ins. Ending sessions that were already open is a separate step and was not tested.",
      links: [["Disabled objects OU", "directory/#disabled-objects"]],
    }],
    accessTests: ["Access analysis for the Sales share: DENY, because the account is disabled."],
    restrictions: ["Disabled: the account cannot start a new sign-in. Sessions or tickets that already existed were not tested.", "No company group membership remains after offboarding."],
    checks: [
      { id: "check-offboarded", name: "Disabled and moved", why: "Confirms the offboarding left the account disabled in the right OU.", where: "Domain controller or management PC with AD tools", method: 'Get-ADUser -Identity "cr011.sales" | Select-Object Name,Enabled,DistinguishedName', expected: "Enabled False; DN in Nova Disabled Objects.", observed: "Recorded: Disabled True and CN=Sarah Sales,OU=Nova Disabled Objects,DC=nova,DC=corp.", interpretation: "Offboarding state confirmed.", state: "Recorded test" },
      { id: "check-disabled-access", name: "Access analysis for the Sales share", why: "A disabled account must not be treated as having access.", where: "Administrative PowerShell with AD tools, the Test-UserAccess.ps1 access checker", method: '.\\Test-UserAccess.ps1 -SamAccountName "cr011.sales" -ShareName "Sales"', expected: "DENY", observed: "Recorded: DENY - The AD account is disabled.", interpretation: "The checker accounts for the disabled state.", state: "Recorded test" },
    ],
    related: [bulkRelated],
    journals: [J.directory, J.automation],
  },
  "gui-pilot": {
    restrictions: ["Disabled: the account cannot start a new sign-in."],
    journals: [J.directory, J.automation],
  },
  administrator: {
    accessTests: ["No session test with this account is recorded. The saved share list on NOVA-FILES01 gives BUILTIN\\Administrators full access to the administrative shares."],
    restrictions: ["Highly privileged: member of Domain Admins, Enterprise Admins and Schema Admins.", "The domain lockout setting for the Administrator account is enabled in the saved Default Domain Policy."],
  },
  guest: { restrictions: ["Disabled: no new sign-in as Guest is possible."] },
  krbtgt: { restrictions: ["Disabled by design. Active Directory uses its secret to sign Kerberos tickets; nobody signs in with it."] },
  "svc-backup": { restrictions: ["Not linked to any running service in the records. Before it is used, the service that signs in with it should be checked."] },
  "svc-fileserver": { restrictions: ["Not linked to any running service in the records. The file server’s own service logons are a separate configuration fact."] },
  "svc-monitoring": { restrictions: ["Not used: centralized monitoring was not deployed."] },
};
for (const slug of ["alice-finance", "henry-hr", "isaac-it", "maria-manager"]) extras[slug] = { stories: [onboarding], related: [bulkRelated], journals: [J.directory, J.automation] };
extras["maria-manager"].stories = [onboarding, {
  id: "finance-fullcontrol", title: "Why Management can control Finance files",
  steps: [["Management_Users", "Maria is a direct member of the Management department group."], ["Two resource groups", "Management_Users sits in DL_FS_Management_Modify and in DL_FS_Finance_FullControl."], ["On the folder", "DL_FS_Finance_FullControl, not Maria’s name, is on the Finance share and folder permissions."]],
  takeaway: "A second resource group gives Management a broader Finance right without listing people on the folder.",
  proof: "The broader right was analysed with the Management test account. No sign-in test as Maria is recorded.",
  links: [["DL_FS_Finance_FullControl", "groups/dl-fs-finance-fullcontrol/"], ["Management Test", "people/management-test/"]],
}];

function groupsOf(i: DirectoryIdentity) {
  const direct = i.directGroups.map(n => findGroupByName(n)).filter(Boolean) as AccessGroup[];
  const nested = direct.flatMap(g => groupResources(g.name).map(r => ({ via: g, r })));
  return { direct, nested };
}

export function accountProfile(i: DirectoryIdentity): ObjectProfileData {
  const x = extras[i.slug] ?? {};
  const ou = organizationalUnits.find(o => o.slug === i.ou);
  const { direct, nested } = groupsOf(i);
  const builtIn = builtInMemberships[i.slug] ?? [];
  const type = typeLabel[i.category];
  const status = i.enabled ? "Enabled" : "Disabled";
  const ouHref = ou ? "directory/#" + ou.slug : "directory/#users-container";
  const groupHtml = direct.length ? direct.map(g => a("groups/" + g.slug + "/", g.name)).join(", ") : builtIn.length ? builtIn.join(", ") + " (built-in)" : "None recorded";
  const dn = recordedDn[i.slug];
  const policies = userPolicies(i);
  const src = sourcePaths[i.slug] ?? "accounts/" + i.slug;

  const essentials = [
    { label: "Account type", value: type },
    { label: "Department", value: departmentOf(i) },
    { label: "Domain", value: "nova.corp" },
    { label: ou ? "OU" : "Container", value: i.location.replace(" (CN, not an OU)", ""), href: ouHref },
    { label: "Status", value: status + " at the last directory check" },
    { label: "Direct groups", value: groupHtml },
  ];
  const full = [
    { label: "Display name", value: i.name },
    { label: "Sign-in name (sAMAccountName)", value: code(i.logon) },
    { label: "Sign-in form", value: code("NOVA\\" + i.logon) },
    ...(dn ? [{ label: "Distinguished name", value: code(dn[0]) }] : []),
    { label: "Nested resource groups", value: nested.length ? nested.map(n => a("groups/" + n.r.slug + "/", n.r.name)).join(", ") : "None" },
    { label: "Policies that can reach it", value: [...policies.map(({ p }) => a("policies/" + p.slug + "/", p.technicalName)), a("policies/domain-password/", "Default Domain Policy") + " (account rules)"].join(", ") },
    { label: "Source record", value: a("reference/explore/people/" + src + "/", "Original account record") },
  ];

  // How access works: account → department group → resource group → folder on FILES01.
  const chains: Chain[] = nested.map(({ via, r }, k) => ({
    id: k === 0 ? "access-chain" : "access-chain-" + (k + 1),
    title: k === 0 ? "How " + i.name + " reaches a shared folder" : "A second path: " + r.name,
    steps: [
      { ad: "user", label: i.name, sub: type + " · " + i.logon, current: true, link: "member of" },
      { ad: "group", label: via.name, sub: "Global group · department membership", href: "groups/" + via.slug + "/", link: "nested in" },
      { ad: "group", label: r.name, sub: "Domain local group · resource permission", href: "groups/" + r.slug + "/", link: "SMB " + r.shareRight + " + NTFS " + r.ntfsRight + " on the " + (r.folder ?? "").toUpperCase() + " folder" },
      { node: "files" },
    ],
    outcomes: k === 0 ? x.outcomes : undefined,
    caption: (k === 0 ? "Each arrow is a recorded membership or permission. " : "") + (k === 0 && x.outcomes ? "The two results below were tested in her own session." : "This is the configured path; a sign-in test for this account is " + ((x.accessTests?.length ?? 0) > 0 ? "listed below." : "not recorded.")),
  }));

  const accessItems: string[] = [];
  if (nested.length) accessItems.push("Configured through groups: " + nested.map(n => (n.r.folder ?? "").toUpperCase() + " folder via " + n.via.name + " → " + n.r.name).join("; ") + ".");
  else if (i.enabled && i.category !== "built-in") accessItems.push("No department folder is granted to this account through a company group.");
  (x.accessTests ?? []).forEach(t => accessItems.push("Recorded: " + t));
  if (!(x.accessTests?.length)) accessItems.push(nested.length ? "No recorded access test for this account. The path above is configuration, not a sign-in result." : "No recorded access test for this account.");
  accessItems.push("Share (SMB) and folder (NTFS) permissions are both checked; the stricter one wins. A Deny on a folder overrides an Allow from a group.");

  const policyItems: string[] = [
    ...policies.map(({ p, how }) => a("policies/" + p.slug + "/", p.name) + ` (${code(p.technicalName)}): ${how}. ${p.side} settings.`),
    a("policies/domain-password/", "Passwords and sign-in protection") + " (Default Domain Policy): domain-wide account rules, such as a 12-character minimum and a lockout after 5 failed attempts.",
  ];
  if (!ou) policyItems.push("This account is in a container, not an OU. Group Policy cannot be linked to a container, so only domain-wide policy reaches it.");
  else if (!policies.length) policyItems.push("No user policy is linked to " + ou.name + " or a parent OU.");
  if (!i.enabled) policyItems.push("The account is disabled, so no sign-in processes any user policy for it.");
  policyItems.push(x.policyNote ? "Recorded: " + x.policyNote : "No policy result (gpresult) is recorded for this account.");

  const restrictionItems = [...(x.restrictions ?? [])];
  if (!restrictionItems.length) restrictionItems.push(i.enabled ? "No account-specific restriction is recorded beyond the domain password and lockout rules." : "Disabled: the account cannot start a new sign-in.");

  const inside: ObjRow[] = [
    {
      id: "directory-information", name: "Directory information", icon: "user", purpose: "Where the account lives and what kind of account it is.",
      kv: [
        ["Display name", i.name], ["Sign-in name", code(i.logon)], ["Domain", "nova.corp"],
        [ou ? "Organizational unit" : "Container", a(ouHref.replace(/^\//, ""), i.location.replace(" (CN, not an OU)", "")) + (ou ? "" : " (a container, not an OU)")],
        ...(dn ? [["Distinguished name", code(dn[0]) + " · recorded in the " + dn[1]] as [string, string]] : []),
        ["Account type", type], ["Status", status + " at the last directory check"],
      ],
    },
    {
      id: "group-membership", name: "Group membership", icon: "group", purpose: direct.length ? "Direct groups, and the resource groups they are nested in." : builtIn.length ? "Built-in Windows groups recorded for this account." : "No company group membership recorded.",
      kv: [
        ["Direct (company)", direct.length ? direct.map(g => a("groups/" + g.slug + "/", g.name) + " · " + g.scope).join("<br>") : "None recorded"],
        ["Nested (through a group)", nested.length ? nested.map(n => a("groups/" + n.r.slug + "/", n.r.name) + " · through " + n.via.name).join("<br>") : "None"],
        ...(builtIn.length ? [["Built-in groups", builtIn.join(", ") + ". See " + a("groups/#built-in-groups", "built-in groups") + "."] as [string, string]] : []),
        ["Primary group", "Windows also gives each user a primary group (normally Domain Users). The inventory does not list it as a direct membership."],
      ],
      evidence: x.evidence,
    },
    {
      id: "resource-access", name: "Resource access", icon: "container", purpose: nested.length ? nested.map(n => (n.r.folder ?? "").toUpperCase()).join(" and ") + " folder" + (nested.length > 1 ? "s" : "") + " on NOVA-FILES01" : "No department folder through a company group",
      table: nested.length ? { head: ["Folder", "Granted to", "Share", "Folder permission"], rows: shareRows(nested.map(n => n.r)) } : undefined,
      items: accessItems,
      evidence: i.slug === "john-shaw" ? ["cra:john-five-denied"] : undefined,
    },
    {
      id: "group-policy", name: "Group Policy", icon: "gpo", purpose: policies.length ? policies.map(({ p }) => p.name).join(", ") + ", plus the domain account rules" : "Domain account rules only",
      items: policyItems,
      links: [["Inside Group Policy", "policies/#inside-group-policy"]],
    },
    { id: "restrictions", name: "Restrictions", icon: "ou", purpose: restrictionItems.length === 1 ? restrictionItems[0].replace(/<[^>]+>/g, "").slice(0, 90) + (restrictionItems[0].length > 90 ? "…" : "") : restrictionItems.length + " recorded restrictions", items: restrictionItems },
  ];

  const baseChecks: Check[] = [
    { id: "check-account", name: "Account and location", why: "Confirms the account exists, its state and where it lives.", where: "Domain controller or management PC with AD tools", method: `Get-ADUser -Identity "${i.logon}" -Properties Enabled | Select-Object Name,Enabled,DistinguishedName`, expected: `Enabled ${i.enabled ? "True" : "False"}; location ${i.location.replace(" (CN, not an OU)", "")}.`, observed: `Recorded in the directory inventory: ${status.toLowerCase()}, ${i.location.replace(" (CN, not an OU)", "")}.`, interpretation: "Shows the saved directory state, not whether anyone signed in.", state: "Recorded configuration" },
    { id: "check-groups", name: "Group memberships", why: "Direct groups decide which resource groups the account inherits.", where: "Domain controller or management PC with AD tools", method: `Get-ADPrincipalGroupMembership -Identity "${i.logon}" | Select-Object Name`, expected: direct.length ? direct.map(g => g.name).join(", ") + " (plus Domain Users as the primary group)." : builtIn.length ? builtIn.join(", ") + "." : "Domain Users only (the primary group).", observed: direct.length || builtIn.length ? "Recorded in the directory inventory as direct memberships." : "The inventory records no direct company group.", interpretation: "Nested resource groups appear in the sign-in token, not as direct memberships.", state: "Recorded configuration" },
  ];
  if (nested.length && !x.checks?.some(c => c.id === "check-it-allowed")) baseChecks.push({ id: "check-folder", name: "Department folder in the account’s session", why: "Only a sign-in test proves the configured path works for this account.", where: "A domain computer, signed in as " + i.logon, method: `Test-Path "\\\\nova.corp\\shares\\${nested[0].r.folder === "it" ? "IT" : (nested[0].r.folder ?? "").replace(/^./, c => c.toUpperCase())}"`, expected: "True for the account’s own department folder.", observed: "Not recorded for this account.", interpretation: "Until run, the access path is configuration only.", state: "Suggested check" });
  if (i.category === "service") baseChecks.push({ id: "check-service-use", name: "Which services sign in with it", why: "Shows whether the identity is actually used.", where: "Each server that might use it, elevated PowerShell", method: `Get-CimInstance Win32_Service | Where-Object StartName -like "*${i.logon}*" | Select-Object Name,StartName`, expected: "Lists any service that runs as this account.", observed: "Not recorded.", interpretation: "Until run, the account’s purpose is its creation note only.", state: "Suggested check" });

  return {
    slug: i.slug,
    name: i.name,
    role: type + (i.enabled ? "" : " · disabled"),
    icon: "user",
    lead: leads[i.slug],
    intro: x.intro,
    essentials,
    full,
    fullNote: "Attributes such as e-mail, phone or password data are not published. Only values in the directory records are shown.",
    chains,
    chainsTitle: chains.length ? "How access works" : x.stories?.length ? "How it works" : undefined,
    stories: x.stories ?? [],
    insideTitle: "Inside this account",
    insideIntro: "Open a row for the recorded directory details, memberships, access and policies.",
    inside,
    checksIntro: "Read-only checks. The state says whether a result was recorded or only the expected result is known.",
    checks: [...baseChecks, ...(x.checks ?? [])],
    related: x.related ?? [],
    journals: [["Original account record", "reference/explore/people/" + src + "/"], ...(x.journals ?? [J.directory, J.automation])],
    sources: [["Directory inventory", "reference/explore/DIRECTORY_SNAPSHOT_2026-11-22/"], ["Account source on GitHub", "https://github.com/EtiDavid/Nova-Corp/blob/main/docs/explore/people/" + src + ".md"]],
  };
}

export const accountProfiles = Object.fromEntries(identities.map(i => [i.slug, accountProfile(i)]));
export { accessGroups };
