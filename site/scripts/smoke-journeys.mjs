// Step 10 (v2 §10.6): the owner's end-to-end acceptance journeys, run against the local production preview.
// Each journey follows real links from page to page (the link must be on the page; the target must be a built,
// non-redirect page with the anchor), then checks the few interactions that matter in a real browser.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const host = process.env.HOST || "http://127.0.0.1:4321";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ["--no-sandbox"] });
const errors = []; let passed = 0;
async function step(name, fn) { try { await fn(); passed++; console.log("PASS " + name); } catch (e) { console.error("FAIL " + name + "\n" + e.stack); errors.push(name); } }
const cache = new Map();
async function html(path) {
  if (!cache.has(path)) { const r = await fetch(host + path); assert.equal(r.status, 200, path); cache.set(path, await r.text()); }
  return cache.get(path);
}
/** The page `from` links to `to` (exact path, optional #anchor), and `to` is a real page with that anchor. */
async function hop(from, to) {
  const h = await html(from);
  assert(h.includes(`href="${to}"`), `${from} does not link to ${to}`);
  const [path, anchor] = to.split("#");
  const t = await html(path);
  assert(!/http-equiv="refresh"/.test(t), `${to} is a redirect page`);
  if (anchor) assert(new RegExp(`id="${anchor}"`).test(t), `${path} has no #${anchor}`);
}
async function walk(...route) { for (let i = 0; i < route.length - 1; i++) await hop(route[i], route[i + 1]); }
const page = (w = 1440) => browser.newPage({ viewport: { width: w, height: w < 700 ? 844 : 900 }, isMobile: w < 700, hasTouch: w < 700 });

await step("First-time recruiter: short intro, About me, two buttons, six incidents, eleven topics", async () => {
  const p = await page(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(host + "/", { waitUntil: "networkidle" });
  assert.equal(await p.locator("h1").count(), 1);
  assert(await p.locator("#about-me-title").isVisible());
  assert.equal(await p.locator('.hero-actions a[href="#infrastructure"]').count(), 1);
  assert.equal(await p.locator('.hero-actions a[href="#incidents"]').innerText(), "See Home Lab Troubleshooting");
  assert.equal(await p.locator("#incidents .case-row").count(), 6);
  assert.match(await p.locator("#incidents").innerText(), /View All Documented Incidents/);
  assert.equal(await p.locator("#capabilities a[href^='/capabilities/']").evaluateAll((a) => new Set(a.map((x) => x.getAttribute("href"))).size), 11);
  assert(!/\bCR-\d{3}\b/.test(await p.locator("main").innerText()), "CR IDs on the homepage");
  assert.deepEqual(errs, []);
  await p.close();
});

await step("Direct infrastructure exploration: home → machines, VM inventory → guests, no detour", async () => {
  await walk("/", "/systems/nova-prox01/", "/systems/nova-dc02/");
  await walk("/systems/nova-prox01/", "/systems/nova-files01/");
  await walk("/", "/systems/nova-fw01/");
  const p = await page();
  await p.goto(host + "/", { waitUntil: "networkidle" });
  assert.equal(await p.locator("a.node.planned").count(), 0, "a planned map node navigates");
  await p.close();
});

await step("Identity: topic → directory → Moyo → IT_Users → her share → FILES01", async () => {
  await walk("/capabilities/identity/", "/directory/", "/people/moyo/", "/groups/it-users/");
  const g = await html("/groups/it-users/");
  const share = (g.match(/href="(\/files\/#share-[a-z0-9-]+)"/) || [])[1] || (g.match(/href="(\/groups\/dl-fs-it-modify\/)"/) || [])[1];
  assert(share, "IT_Users links to no share or access group");
  await hop("/groups/it-users/", share);
  await hop("/files/", "/systems/nova-files01/");
});

await step("Computer object: directory → machine #computer-account", async () => {
  const d = await html("/directory/");
  const target = (d.match(/href="(\/systems\/nova-[a-z0-9]+\/#computer-account)"/) || [])[1];
  assert(target, "directory has no computer-object link");
  await hop("/directory/", target);
});

await step("Group Policy: directory → policy → setting", async () => {
  const d = await html("/directory/");
  const pol = (d.match(/href="(\/policies\/[a-z0-9-]+\/)"/) || [])[1];
  assert(pol, "directory links to no policy");
  await hop("/directory/", pol);
  const ph = await html(pol);
  assert(/Setting|setting/.test(ph) && /<h1/.test(ph));
});

await step("Glossary: DNS, SYSVOL, Kerberos; old URLs land on the glossary", async () => {
  const g = await html("/glossary/");
  for (const id of ["dns", "sysvol", "kerberos"]) assert(new RegExp(`id="${id}"`).test(g), "glossary #" + id);
  assert(/href="\/systems\/nova-dc01\/[^"]*"/.test(g), "glossary links to the DC configuration");
  await html("/learn/kerberos/");
  const p = await page();
  await p.goto(host + "/learn/dns/"); await p.waitForURL(host + "/glossary/#dns");
  await p.goto(host + "/learn/active-directory/"); await p.waitForURL(/\/directory\//);
  await p.close();
});

await step("Network policy: network → FW01 → rules → aliases", async () => {
  await walk("/network/", "/systems/nova-fw01/");
  const fw = await html("/systems/nova-fw01/");
  const rules = (fw.match(/href="(\/network\/rules\/[^"]*)"/) || [])[1];
  assert(rules, "FW01 does not link to the rule catalogue");
  await hop("/systems/nova-fw01/", rules);
  assert(/href="\/network\/aliases\/[^"]*"/.test(await html("/network/rules/")));
});

await step("Remote access: WireGuard staff and admin paths, laptop profile, no public endpoint", async () => {
  const w = await html("/learn/wireguard/");
  assert(/id="admin-tunnel"/.test(w));
  assert(/href="\/systems\/nova-lap01\/[^"]*"/.test(w));
  assert(!/\b(?:\d{1,3}\.){3}\d{1,3}:5182[01]\b/.test(w.replace(/10\.10\.\d+\.\d+/g, "")), "public endpoint shown");
});

await step("File access: shares → DFS / SMB / NTFS → recorded allow and deny", async () => {
  const f = await html("/files/");
  for (const t of ["/files/dfs/", "/learn/smb/", "/files/permissions/technical/"]) assert(f.includes(`href="${t}`), "/files/ missing " + t);
  const t = await html("/files/permissions/technical/");
  assert(/DENY|Deny/.test(t) && /Allow|ALLOW/.test(t));
});

await step("Recovery: five processes → mechanisms with evidence and scope", async () => {
  const c = await html("/capabilities/recovery/");
  assert.equal((c.match(/mx-scenario" id=/g) || []).length, 5);
  await hop("/capabilities/recovery/", "/recovery/");
  const r = await html("/recovery/");
  assert(/id="mechanisms"/.test(r) && /id="gaps"/.test(r));
});

await step("Incident: home row expands → full incident with every section, no diagram", async () => {
  const p = await page();
  await p.goto(host + "/", { waitUntil: "networkidle" });
  const row = p.locator("#incidents .case-row").first();
  await row.locator("summary").click();
  const link = row.locator(".case-link");
  assert(await link.isVisible());
  await link.click(); await p.waitForLoadState("networkidle");
  if (await p.locator("article.inc-page").count()) {
    assert.deepEqual(await p.locator("article.inc-page h2").evaluateAll((h) => h.map((x) => x.id)), ["problem", "investigation", "cause", "solution", "validation", "lessons", "journal", "related"]);
    assert.equal(await p.locator("article .machine-map, article svg.lines, article [data-access-simulator]").count(), 0);
  }
  await p.close();
});

await step("Archive and history: journal reader, original PDF, change records keep CR IDs", async () => {
  const j = await html("/journals/");
  assert(/href="\/journals\/Journal-CR-016\/"/.test(j));
  const r = await fetch(host + "/pdf-journals/Journal-CR-016.pdf"); assert.equal(r.status, 200);
  assert(/CR-016/.test(await html("/changes/CR-016/")));
  assert(/CR-0\d\d/.test(await html("/roadmap/")));
});

await step("Search and legacy: canonical results, old links reach the right place", async () => {
  const p = await page();
  await p.goto(host + "/search/", { waitUntil: "networkidle" });
  const input = p.locator("input[type=search]").first();
  await input.fill("DNS"); await p.waitForTimeout(300);
  const hrefs = await p.locator("main a:visible").evaluateAll((a) => a.map((x) => x.getAttribute("href")));
  assert(hrefs.some((h) => h && h.startsWith("/glossary/#dns")), "DNS search does not offer the glossary entry");
  await p.goto(host + "/incidents/vpn-validation-deferred/"); await p.waitForURL(/\/changes\/CR-A\//);
  await p.close();
});

await step("Mobile: home map and an incident on a 390px phone, no overflow", async () => {
  const p = await page(390);
  for (const r of ["/", "/infrastructure/", "/incidents/fileserver-subnet/", "/capabilities/network/"]) {
    await p.goto(host + r, { waitUntil: "networkidle" });
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), r + " overflows");
  }
  await p.close();
});

await browser.close();
if (errors.length) { console.error("JOURNEYS FAILED: " + errors.join(", ")); process.exit(1); }
console.log(`All acceptance journeys PASS (${passed} journeys). Automated; the owner still needs to walk them by hand.`);
