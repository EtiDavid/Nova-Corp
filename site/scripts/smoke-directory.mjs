// Step 4 (v2): Active Directory explorer, user and group profiles, computer objects and Group Policy.
// Runs against the local production preview. Checks the canonical pages, the tree (expand/collapse, search,
// keyboard, deep links, empty OU, mobile), every account, group and GPO profile, the merged legacy routes,
// and the writing rules (no CR IDs or calendar dates in visitor prose).
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const host = process.env.HOST || "http://127.0.0.1:4321";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ["--no-sandbox"] });
const people = ["administrator", "guest", "krbtgt", "test-user", "john-shaw", "alice-finance", "finance-test", "henry-hr", "hr-test", "isaac-it", "david-it", "moyo", "maria-manager", "management-test", "gui-pilot", "sarah-sales", "svc-backup", "svc-fileserver", "svc-monitoring", "sales-test"];
const groups = ["it-users", "finance-users", "hr-users", "management-users", "sales-users", "dl-fs-it-modify", "dl-fs-finance-modify", "dl-fs-hr-modify", "dl-fs-management-modify", "dl-fs-sales-modify", "dl-fs-finance-fullcontrol"];
const policies = ["domain-password", "domain-controllers", "corporate-wallpaper", "keyboard", "contractor-usb", "workstation-baseline", "drive-mapping"];
const states = ["Recorded test", "Recorded configuration", "Suggested check"];
const errors = [];
let passed = 0;
async function step(name, fn) { try { await fn(); passed++; console.log("PASS " + name); } catch (e) { console.error("FAIL " + name + "\n" + e.stack); errors.push(name); } }
const CR = /\bCR-(\d{3}|A)\b/;
const DATE = /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}\b|\b\d{1,2}\s+(January|February|March|April|May|June|July|August|September|October|November|December)\b|\b20\d\d-\d\d-\d\d\b/;
async function prose(p) {
  return p.locator(".dc-main").evaluateAll((els) => els.map((el) => {
    const c = el.cloneNode(true);
    c.querySelectorAll(".dc-records, figure, pre, code, .mx-links").forEach((x) => x.remove());
    const j = c.querySelector("#journals"); if (j) j.parentElement.remove();
    return c.textContent;
  }).join(" "));
}
async function common(p, path) {
  assert.equal(await p.locator("h1").count(), 1, path + " one H1");
  assert(await p.locator(".dc-title .dc-logo svg").count(), path + " icon beside the H1");
  const facts = await p.locator(".dc-sidebar > .dc-facts > div").count();
  assert(facts >= 5 && facts <= 7, path + " essential facts " + facts);
  for (const s of await p.locator(".mx-checks .mx-state").allInnerTexts()) assert(states.includes(s), path + " state " + s);
  const text = await prose(p);
  assert(!CR.test(text), path + " CR ID in prose: " + (text.match(/.{40}\bCR-(\d{3}|A)\b.{20}/) || [""])[0]);
  assert(!DATE.test(text), path + " calendar date in prose: " + (text.match(DATE) || [""])[0]);
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), path + " overflows");
}

await step("/directory/: five sections in order, map, stories, rail", async () => {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(host + "/directory/", { waitUntil: "networkidle" });
  const ids = await p.locator(".dc-main h2[id]").evaluateAll((h) => h.map((x) => x.id));
  assert.deepEqual(ids, ["ad-what", "where-it-fits", "how-it-works", "ad-inside", "ad-checks", "related", "journals"]);
  assert.deepEqual((await p.locator("#where-it-fits ~ .machine-map .node[data-node]").evaluateAll((n) => n.map((x) => x.dataset.node))).sort(), ["client", "dc1", "dc2", "fw"]);
  assert.equal(await p.locator("#how-it-works ~ .mx-scenario .cap-example").count(), 3);
  assert(await p.locator("#ad-terms").count(), "legacy #ad-terms anchor kept");
  await common(p, "/directory/");
  assert.deepEqual(errs, []);
  await p.close();
});

await step("AD tree: expand/collapse, search, keyboard, deep links, empty OU, computer links", async () => {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto(host + "/directory/", { waitUntil: "networkidle" });
  const tree = p.locator("#ad-inside ~ .ad-explorer");
  await tree.locator("[data-ad-expand]").click();
  assert.equal(await tree.locator("details.ad-folder:not([open])").count(), 0, "expand all");
  await tree.locator("[data-ad-collapse]").click();
  assert.equal(await tree.locator("details.ad-folder[open]").count(), 1, "collapse all leaves the domain open");
  // Search opens the matching folders and hides the rest.
  await tree.locator("[data-ad-search]").fill("moyo");
  assert(await p.locator("#user-moyo").isVisible());
  assert(await p.locator("#it").evaluate((d) => d.open));
  assert(!(await p.locator("#user-david-it").isVisible()));
  assert.match(await tree.locator("[data-ad-status]").innerText(), /1 match/);
  await tree.locator("[data-ad-search]").fill("zzzz");
  assert.match(await tree.locator("[data-ad-status]").innerText(), /Nothing matches/);
  await tree.locator("[data-ad-search]").fill("");
  assert(await p.locator("#security-groups").isVisible());
  // Keyboard: a folder summary toggles with Enter.
  await p.locator("#contractors").evaluate((d) => { d.open = false; d.parentElement.closest("details").open = true; });
  await p.locator("#contractors > summary").focus();
  await p.keyboard.press("Enter");
  assert(await p.locator("#contractors").evaluate((d) => d.open), "Enter opens a folder");
  // Empty OU has an honest note.
  assert.match(await p.locator("#resources .ad-empty").textContent(), /empty/i);
  await p.locator("#resources > summary").click();
  assert(await p.locator("#resources .ad-empty").isVisible(), "empty OU note shows when opened");
  // Computer leaves go to the machine profile's computer account; no /computers/ links.
  for (const c of ["nova-dc01", "nova-dc02", "nova-files01", "nova-client", "nova-lap01"]) assert.equal(await p.locator("#computer-" + c + " a").getAttribute("href"), "/systems/" + c + "/#computer-account");
  assert.equal(await p.locator('.ad-explorer a[href^="/computers/"]').count(), 0);
  // Deep link to an object opens its ancestors.
  await p.goto(host + "/directory/#user-john-shaw", { waitUntil: "networkidle" });
  assert(await p.locator("#contractors").evaluate((d) => d.open) && await p.locator("#nova-users").evaluate((d) => d.open));
  assert(await p.locator("#user-john-shaw").isVisible());
  await p.close();
});

await step("Tree on a phone: nothing clipped, no sideways scroll", async () => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true, colorScheme: "dark" });
  const p = await ctx.newPage();
  await p.goto(host + "/directory/", { waitUntil: "networkidle" });
  await p.locator("[data-ad-expand]").click();
  const clipped = await p.locator(".ad-name").evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
  assert.deepEqual(clipped, []);
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await ctx.close();
});

await step("Legacy routes: learn/services AD+GP, computers and OU pages redirect to exact anchors", async () => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  for (const [from, to] of [["/learn/active-directory/", /\/directory\/$/], ["/services/active-directory/", /\/directory\/$/], ["/learn/group-policy/", /\/policies\/$/], ["/services/group-policy/", /\/policies\/$/], ["/directory/ous/resources/", /\/directory\/#resources$/]]) {
    await p.goto(host + from); await p.waitForURL(to);
  }
  for (const c of ["nova-dc01", "nova-dc02", "nova-files01", "nova-client"]) {
    await p.goto(host + "/computers/" + c + "/"); await p.waitForURL(new RegExp("/systems/" + c + "/#computer-account$")); await p.waitForLoadState("networkidle");
    assert.equal(await p.locator("#computer-account").getAttribute("open"), "", c + " computer account opened");
    const body = await p.locator("#computer-account .mx-body").innerText();
    for (const k of ["Distinguished name", "Enabled", "Group membership", "Roles", "Recorded tests"]) assert(body.includes(k), c + " " + k);
  }
  await p.goto(host + "/computers/"); await p.waitForURL(/\/directory\/#nova-computers$/); await p.waitForLoadState("networkidle");
  assert(await p.locator("#nova-computers").evaluate((d) => d.open));
  await p.close();
});

await step("All 20 account profiles share one template", async () => {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  for (const slug of people) {
    await p.goto(host + "/people/" + slug + "/", { waitUntil: "domcontentloaded" });
    await common(p, "/people/" + slug + "/");
    const ids = await p.locator(".dc-main h2[id]").evaluateAll((h) => h.map((x) => x.id));
    assert.deepEqual(ids.filter((i) => !["how-it-works", "related"].includes(i)), ["inside", "checks", "journals"], slug);
    assert.deepEqual(await p.locator("#inside ~ .mx-table > .mx-row").evaluateAll((r) => r.map((x) => x.id)), ["directory-information", "group-membership", "resource-access", "group-policy", "restrictions"], slug);
    assert.equal(await p.locator(".dc-full").getAttribute("open"), null);
    const access = await p.locator("#resource-access").textContent();
    assert(/Recorded:|No recorded access test/.test(access), slug + " states whether access was tested");
    assert(!/password\s*[:=]|unicodePwd|recovery key/i.test(await p.locator("main").innerText()), slug + " no secret attributes");
  }
  await p.close();
});

await step("Moyo: account → IT_Users → DL_FS_IT_Modify → IT folder on FILES01, allowed and denied", async () => {
  for (const [w, scheme] of [[1440, "light"], [390, "dark"]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, colorScheme: scheme, isMobile: w < 700, hasTouch: w < 700 });
    const p = await ctx.newPage();
    await p.goto(host + "/people/moyo/", { waitUntil: "networkidle" });
    const chain = p.locator("#access-chain");
    assert.equal(await chain.locator('.rc-node[aria-current="page"] .label').innerText(), "Moyo Agunbiade");
    assert(await chain.locator('a[href="/groups/it-users/"]').count() && await chain.locator('a[href="/groups/dl-fs-it-modify/"]').count());
    assert.equal(await chain.locator('.node[data-node="files"]').count(), 1);
    assert.match(await chain.locator(".rc-allow").innerText(), /IT folder · Allowed/);
    assert.match(await chain.locator(".rc-deny").innerText(), /Finance folder · Denied/);
    await chain.locator('a[href="/groups/it-users/"]').click();
    await p.waitForURL(/\/groups\/it-users\/$/);
    await p.locator('#agdlp a[href="/groups/dl-fs-it-modify/"]').click();
    await p.waitForURL(/\/groups\/dl-fs-it-modify\/$/);
    await p.locator("#permissions > summary").click();
    assert.match(await p.locator("#permissions").innerText(), /\\\\NOVA-FILES01\\IT[\s\S]*Allow Change[\s\S]*D:\\NovaData\\IT[\s\S]*Allow Modify/);
    await ctx.close();
  }
});

await step("All 11 group profiles: AGDLP chain, members, ACLs (SMB vs NTFS), policy relationship", async () => {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  for (const slug of groups) {
    await p.goto(host + "/groups/" + slug + "/", { waitUntil: "domcontentloaded" });
    await common(p, "/groups/" + slug + "/");
    assert.equal(await p.locator('#agdlp .rc-node[aria-current="page"]').count(), 1, slug + " current group in the chain");
    assert.deepEqual(await p.locator("#inside ~ .mx-table > .mx-row").evaluateAll((r) => r.map((x) => x.id)), ["direct-members", "memberships", "permissions", "group-policy"], slug);
    const acl = await p.locator("#permissions").textContent();
    if (slug.startsWith("dl-")) assert(/Share \(SMB\)/.test(acl) && /Folder \(NTFS\)/.test(acl), slug + " both ACL layers");
  }
  await p.goto(host + "/groups/#dl-fs-finance-fullcontrol", { waitUntil: "networkidle" });
  assert.equal(await p.locator("#dl-fs-finance-fullcontrol").getAttribute("open"), "", "group index anchor opens");
  await p.locator("[data-group-filter]").fill("finance");
  const visible = await p.locator("[data-filter-row]:visible").count();
  assert(visible >= 3 && visible < 20, "group filter " + visible);
  assert(await p.locator("#built-in-groups").count());
  await p.close();
});

await step("/policies/: sections, GPMC tree, every link opens one canonical GPO page", async () => {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto(host + "/policies/", { waitUntil: "networkidle" });
  const ids = await p.locator(".dc-main h2[id]").evaluateAll((h) => h.map((x) => x.id));
  assert.deepEqual(ids, ["group-policy", "where-it-fits", "how-it-works", "inside-group-policy", "checks", "related", "journals"]);
  await common(p, "/policies/");
  for (const f of ["gp-domain", "gp-domain-controllers", "gp-nova-users", "gp-nova-computers", "gp-objects"]) assert(await p.locator("#" + f).count(), f);
  assert.equal(await p.locator("#gp-objects li").count(), 7, "all seven GPOs, including the unlinked one");
  const hrefs = await p.locator("#inside-group-policy ~ .ad-explorer a.ad-object").evaluateAll((a) => a.map((x) => x.getAttribute("href")));
  for (const h of hrefs) assert(policies.some((s) => h === "/policies/" + s + "/"), "tree link " + h);
  // OU → GPO → setting → check.
  await p.goto(host + "/policies/#gp-contractors", { waitUntil: "networkidle" });
  assert(await p.locator("#gp-contractors").evaluate((d) => d.open));
  await p.locator("#gp-contractors a.ad-object").first().click();
  await p.waitForURL(/\/policies\/contractor-usb\/$/);
  const row = p.locator("[data-filter-row]").first();
  await row.locator("summary").click();
  assert.match(await row.innerText(), /Purpose[\s\S]*Scope[\s\S]*Effect/);
  await p.locator("#check-gpresult > summary").click();
  assert.match(await p.locator("#check-gpresult").innerText(), /gpresult \/scope user \/r/);
  await p.close();
});

await step("All 7 GPO profiles: settings by configuration side, configured vs applied, safe checks", async () => {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  for (const slug of policies) {
    await p.goto(host + "/policies/" + slug + "/", { waitUntil: "domcontentloaded" });
    await common(p, "/policies/" + slug + "/");
    const sides = await p.locator(".ox-side").allInnerTexts();
    assert(sides.some((s) => /configuration|Policy object/.test(s)), slug + " grouped settings");
    assert(await p.locator("#configured-vs-applied").count(), slug + " configured vs applied");
    const refresh = p.locator(".mx-checks .mx-row").filter({ hasText: "gpupdate /force" });
    assert.equal(await refresh.locator(".mx-state").innerText(), "Suggested check", slug + " gpupdate is never a recorded action here");
  }
  await p.goto(host + "/policies/workstation-baseline/", { waitUntil: "networkidle" });
  const all = await p.locator("[data-filter-row]").count();
  await p.locator("[data-setting-filter]").fill("smb1");
  assert.equal(await p.locator("[data-filter-row]:visible").count(), 1);
  assert(all > 1);
  await p.close();
});

await step("Final correction ID-01–ID-05: identity, routing and file access stay separate; group locations are honest", async () => {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  // textContent: collapsed disclosures count too, since a reader can open them.
  const text = async (path) => { await p.goto(host + path, { waitUntil: "networkidle" }); return p.locator("main").evaluate((m) => m.textContent.replace(/\s+/g, " ")); };
  // ID-01: a domain controller authenticates and serves SYSVOL; files come from NOVA-FILES01.
  const misleading = [/(folder|share|files?)[^.]{0,40}through DC02/i, /Only directory services are allowed into INFRA/, /DC02 takes over/];
  for (const path of ["/directory/", "/systems/nova-dc01/", "/systems/nova-dc02/", "/systems/nova-client/", "/people/moyo/", "/capabilities/identity/", "/recovery/", "/learn/kerberos/"]) {
    const t = await text(path);
    for (const re of misleading) assert(!re.test(t), path + " still says " + (t.match(re) || [""])[0]);
  }
  assert.match(await text("/directory/"), /DC02 authenticated Moyo and served SYSVOL\. Her workstation then opened the IT share on NOVA-FILES01/);
  // ID-02: no universal group claims; office and remote denials are scoped to their records.
  for (const path of ["/directory/", "/capabilities/identity/", "/capabilities/security/", "/capabilities/files/", "/groups/it-users/"]) {
    const t = await text(path);
    for (const re of [/never to one person/i, /only group on/i, /only the resource group appears/i, /No Finance group, no Finance access/, /four departments denied, on the office PC/]) assert(!re.test(t), path + " still says " + re);
  }
  assert.match(await text("/capabilities/identity/"), /Office PC: IT allowed, Finance denied\. Remote laptop: IT allowed; Finance, HR, Management and Sales each denied\./);
  // ID-03: only recorded group locations are drawn in the OU; the rest are a separate list, still linked.
  await p.goto(host + "/directory/", { waitUntil: "networkidle" });
  const inOu = await p.locator("#security-groups li[id^='group-']").evaluateAll((l) => l.map((x) => x.id));
  assert.deepEqual(inOu.sort(), ["group-dl-fs-finance-fullcontrol", "group-dl-fs-management-modify", "group-finance-users", "group-hr-users", "group-it-users", "group-management-users", "group-sales-users"]);
  const unplaced = p.locator("#unverified-groups");
  assert.match(await unplaced.locator("> summary").innerText(), /OU location not verified[\s\S]*Not an OU/);
  assert.deepEqual((await unplaced.locator("li[id^='group-']").evaluateAll((l) => l.map((x) => x.id))).sort(), ["group-dl-fs-finance-modify", "group-dl-fs-hr-modify", "group-dl-fs-it-modify", "group-dl-fs-sales-modify"]);
  await p.goto(host + "/directory/#group-dl-fs-it-modify", { waitUntil: "networkidle" });
  assert(await p.locator("#unverified-groups").evaluate((d) => d.open) && await p.locator("#group-dl-fs-it-modify").isVisible(), "deep link opens the unverified list");
  await p.locator("#group-dl-fs-it-modify a").click(); await p.waitForURL(/\/groups\/dl-fs-it-modify\/$/);
  assert.match(await p.locator(".dc-sidebar").innerText(), /Location not verified/);
  await p.goto(host + "/groups/it-users/", { waitUntil: "networkidle" });
  assert.match(await p.locator(".dc-sidebar").innerText(), /Nova Security groups/);
  for (const [c, folder] of [["nova-dc01", "domain-controllers"], ["nova-dc02", "domain-controllers"], ["nova-files01", "servers"], ["nova-client", "workstations"], ["nova-lap01", "workstations"]]) {
    await p.goto(host + "/directory/#computer-" + c, { waitUntil: "networkidle" });
    assert(await p.locator("#" + folder).evaluate((d) => d.open) && await p.locator(`#${folder} #computer-${c}`).isVisible(), c + " under " + folder);
  }
  // ID-04: replicas converge; the recorded FSMO transfer is not erased.
  const dc2 = await text("/systems/nova-dc02/");
  assert(!/identical/i.test(dc2) && !/No role transfer or seizure has been performed/.test(dc2));
  assert.match(dc2, /controlled transfer/);
  assert(!/identical, writable|DC01 and DC02 identical/.test(await text("/systems/nova-dc01/")));
  // ID-05: linked is not applied; disabled accounts block new sign-ins only.
  assert(!/reach him like every employee/.test(await text("/people/john-shaw/")));
  assert.match(await text("/people/sarah-sales/"), /cannot start a new sign-in/);
  assert(!/every employee workstation gets/.test(await text("/policies/workstation-baseline/")));
  await p.close();
});

await browser.close();
if (errors.length) { console.error("DIRECTORY QA FAILED: " + errors.join(", ")); process.exit(1); }
console.log(`All directory, account, group and Group Policy checks PASS (${passed} steps; 20 accounts, 11 groups, 7 GPOs). Automated; a person still needs to read each page.`);
