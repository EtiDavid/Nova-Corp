// Step 6 (v2 §6): the network overview and its interface/VLAN catalogue, the one firewall rule catalogue,
// the alias catalogue, NOVA-FW01's compact view of the same rules and the one WireGuard page.
// Runs against the local production preview. Checks every saved rule and the later changes by interface,
// search and filters, deep links that open under a filter, a rule → alias → system path, allowed and
// denied scenarios with their recorded status, every old zone/rule/alias/learning/service URL landing on its
// exact entry, phone use, and that no built page still links through a redirected network page.
// Set SHOTS=<dir> to save interaction screenshots for the owner review.
import assert from "node:assert/strict";
import { readdirSync, readFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { classifyRoute } from "../src/data/canonical-registry.mjs";
const host = process.env.HOST || "http://127.0.0.1:4321";
const dist = new URL("../dist/", import.meta.url).pathname;
const shots = process.env.SHOTS; if (shots) mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ["--no-sandbox"] });
const errors = []; let passed = 0;
async function step(name, fn) { try { await fn(); passed++; console.log("PASS " + name); } catch (e) { console.error("FAIL " + name + "\n" + e.stack); errors.push(name); } }
const page = (w = 1440, scheme = "light") => browser.newPage({ viewport: { width: w, height: w < 700 ? 844 : 900 }, colorScheme: scheme, isMobile: w < 700, hasTouch: w < 700 });
const shot = async (p, name, loc) => { if (!shots) return; await (loc ?? p).screenshot({ path: join(shots, name + ".png"), ...(loc ? {} : { fullPage: false }) }); };
const noOverflow = async (p, label) => assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), label + " overflows");
const isOpen = (p, sel) => p.locator(sel).evaluate((e) => e.open === true);
// Visible text without code, links to journals and literal recorded names: no CR IDs or calendar dates.
const prose = (p) => p.evaluate(() => { const m = document.querySelector("main").cloneNode(true); m.querySelectorAll("code,pre,script,style,.dc-records,.mx-links a").forEach((e) => e.remove()); return m.textContent; });
const CR = /\bCR-(\d{3}|A)\b/;
const DATE = /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}\b|\b\d{1,2}\s+(January|February|March|April|May|June|July|August|September|October|November|December)\b/;
const zones = ["wan", "lan", "mgmt", "infra", "app", "client", "dmz", "vpn_remote", "vpn_admin"];
const saved = ["1785021391", "0100000101", "0100000102", "1782219128", "1782218985", "1782219676", "1782219739", "1795199640", "1795195682", "1782219813", "1782219839", "1785000680", "1785002175", "1785019484", "1785019750", "1785020072", "1785020180"];
const aliases = ["nova-domain-controllers", "nova-ad-tcp-ports", "nova-ad-udp-ports", "nova-protected-networks", "nova-pfsense-gui-port"];

await step("Network overview: map, four paths, nine typed interfaces, settings, boundaries, checks", async () => {
  const p = await page(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(host + "/network/", { waitUntil: "networkidle" });
  assert.equal(await p.locator("h1").count(), 1);
  assert(await p.locator("#where-it-fits ~ .machine-map .node[data-node]").count() >= 7, "focused network map");
  for (const id of ["employee-file", "employee-management", "same-vlan", "rule-alias-system"]) assert(await p.locator("#" + id + " .machine-map").count(), id + " map");
  assert.deepEqual(await p.locator("[data-net-row]").evaluateAll((r) => r.map((x) => x.id)), zones);
  assert.equal(await p.locator('[data-net-row][data-type="VLAN"]').count(), 5, "five VLANs");
  assert.equal(await p.locator('[data-net-row][data-type="WireGuard tunnel"]').count(), 2, "two tunnels, not VLANs");
  for (const id of ["bridges", "gateways", "nat", "dhcp", "dns-resolver", "ddns"]) assert(await p.locator("#services ~ .mx-table #" + id).count(), id);
  const main = await p.locator("main").innerText();
  for (const t of ["does not reach pfSense", "No recovery time was measured", "complete current rule export has not been verified", "they are not VLANs"]) assert(main.includes(t), t);
  assert(!CR.test(await prose(p)) && !DATE.test(await prose(p)), "no CR IDs or dates in visitor prose");
  await shot(p, "01-network-overview");
  await p.locator("#client > summary").click();
  const client = p.locator("#client");
  assert.equal(await client.locator('a[href^="/network/rules/#rule-"]').count(), 4, "CLIENT lists its floating block and three rules");
  await client.scrollIntoViewIfNeeded(); await shot(p, "02-client-interface-expanded", client);
  assert.deepEqual(errs, []);
  await p.close();
});

await step("Allowed and denied scenarios carry their recorded status", async () => {
  const p = await page();
  await p.goto(host + "/network/#employee-management", { waitUntil: "networkidle" });
  assert.equal((await p.locator("#employee-file .mx-state").innerText()).trim(), "Recorded test");
  assert.equal((await p.locator("#employee-management .mx-state").innerText()).trim(), "Recorded test");
  assert.equal((await p.locator("#same-vlan .mx-state").innerText()).trim(), "Recorded configuration");
  await p.locator("#employee-management .mx-proof > summary").click();
  const img = p.locator('#employee-management img[src*="15-business-regression"]');
  await img.scrollIntoViewIfNeeded(); assert(await img.evaluate((i) => i.complete && i.naturalWidth > 0));
  await shot(p, "03-denied-scenario-with-evidence", p.locator("#employee-management"));
  await p.close();
});

await step("Rule catalogue: all saved rules and later changes, grouped by interface incl. Floating, WAN and both VPNs", async () => {
  const p = await page(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(host + "/network/rules/", { waitUntil: "networkidle" });
  assert.deepEqual(await p.locator("[data-rc-group]").evaluateAll((g) => g.map((x) => x.id)), ["floating", ...zones]);
  assert.deepEqual((await p.locator("[data-saved-rule]").evaluateAll((r) => r.map((x) => x.dataset.savedRule))).sort(), [...saved].sort());
  assert.equal(await p.locator("[data-rc-row]").count(), 28);
  assert.equal(await p.locator('#vpn_admin [data-rc-row]').count(), 5);
  assert.equal(await p.locator('#wan [data-rc-row]').count(), 4);
  // Saved order is preserved inside each interface.
  assert.deepEqual(await p.locator("#client [data-saved-rule]").evaluateAll((r) => r.map((x) => x.dataset.savedRule)), ["1795199640", "1795195682", "1782219813"]);
  assert.deepEqual(await p.locator("#vpn_remote [data-rc-row]").evaluateAll((r) => r.map((x) => x.id)), ["rule-1785000680", "rule-1785002175", "rule-1785019484", "rule-1785019750", "rule-lap01-smb", "rule-1785020072", "rule-1785020180"]);
  assert((await p.locator("main").innerText()).includes("a complete current rule export has not been verified"));
  for (const id of ["rule-1795195682", "rule-lap01-smb", "rule-admin-proxmox"]) {
    await p.locator("#" + id + " > summary").click();
    const t = await p.locator("#" + id).innerText();
    for (const k of ["What it does", "Match", "How it relates", "Recorded tests", "Source"]) assert(t.includes(k), id + " " + k);
  }
  await p.locator("#rule-lap01-smb").scrollIntoViewIfNeeded(); await shot(p, "04-rule-expanded-lap01", p.locator("#rule-lap01-smb"));
  assert(!CR.test(await prose(p)) && !DATE.test(await prose(p)), "no CR IDs or dates in visitor prose");
  assert.deepEqual(errs, []);
  await p.close();
});

await step("Rule search and filters; deep link opens under a filter; empty state", async () => {
  const p = await page();
  await p.goto(host + "/network/rules/", { waitUntil: "networkidle" });
  const vis = p.locator("[data-rc-row]:not([hidden])");
  await p.fill("[data-rc-search]", "445");
  for (const t of await vis.evaluateAll((r) => r.map((x) => x.dataset.text))) assert(t.includes("445"));
  assert(await vis.count() >= 2); await shot(p, "05-rule-search-445");
  await p.fill("[data-rc-search]", "");
  await p.selectOption("[data-rc-iface]", "vpn_admin");
  assert.equal(await vis.count(), 5);
  await p.click('[data-rc-action="Block"]');
  assert.equal(await vis.count(), 1); assert.equal(await vis.first().getAttribute("id"), "rule-admin-final-block");
  assert.match(await p.locator("[data-rc-count]").innerText(), /^1 of 28/); await shot(p, "06-filter-vpn-admin-block");
  await p.selectOption("[data-rc-iface]", "all"); await p.click('[data-rc-action="all"]'); await p.click('[data-rc-layer="Later"]');
  for (const l of await vis.evaluateAll((r) => r.map((x) => x.dataset.layer))) assert.equal(l, "Later");
  await p.fill("[data-rc-search]", "zzz-none");
  assert(await p.locator("[data-rc-empty]").isVisible()); await p.click("[data-rc-reset]");
  assert.equal(await vis.count(), 28);
  await p.click('[data-rc-layer="Saved"]');
  await p.evaluate(() => { location.hash = "#rule-lap01-smb"; });
  await p.waitForFunction(() => document.getElementById("rule-lap01-smb")?.open === true);
  assert(await p.locator("#rule-lap01-smb").isVisible(), "deep link resets the filter"); await shot(p, "07-deeplink-opens-under-filter");
  await p.close();
});

await step("Rule → alias → system path", async () => {
  const p = await page();
  await p.goto(host + "/network/rules/#rule-1785002175", { waitUntil: "networkidle" });
  assert(await isOpen(p, "#rule-1785002175"));
  await p.locator("#rule-1785002175").getByRole("link", { name: "NOVA_DOMAIN_CONTROLLERS" }).first().click();
  await p.waitForURL(/\/network\/aliases\/#nova-domain-controllers$/);
  await p.waitForFunction(() => document.getElementById("nova-domain-controllers")?.open === true);
  const row = p.locator("#nova-domain-controllers");
  assert.match(await row.innerText(), /10\.10\.20\.10[\s\S]*10\.10\.20\.11/);
  await shot(p, "08-alias-from-rule", row);
  await row.getByRole("link", { name: "NOVA-DC01" }).click();
  await p.waitForURL(/\/systems\/nova-dc01\/$/);
  await p.close();
});

await step("Alias catalogue: five saved and three later aliases, search", async () => {
  const p = await page();
  await p.goto(host + "/network/aliases/", { waitUntil: "networkidle" });
  const ids = await p.locator("[data-al-row]").evaluateAll((r) => r.map((x) => x.id));
  assert.equal(ids.length, 8); for (const a of aliases) assert(ids.includes(a), a);
  await p.fill("[data-al-search]", "3268");
  assert.deepEqual(await p.locator("[data-al-row]:not([hidden])").evaluateAll((r) => r.map((x) => x.id)), ["nova-ad-tcp-ports"]);
  await p.close();
});

await step("NOVA-FW01 shows the same rules (compact view of the one catalogue)", async () => {
  const p = await page();
  await p.goto(host + "/systems/nova-fw01/#rules", { waitUntil: "networkidle" });
  await p.locator("#rules .mx-embed > summary").click();
  assert.deepEqual((await p.locator("#rules [data-saved-rule]").evaluateAll((r) => r.map((x) => x.dataset.savedRule))).sort(), [...saved].sort());
  assert.equal(await p.locator("#rules [data-later-rule]").count(), 11);
  for (const h of await p.locator("#rules .rule-summary a").evaluateAll((a) => a.map((x) => x.getAttribute("href")))) assert(/^\/network\/rules\/#/.test(h), h);
  await shot(p, "09-fw01-same-shared-rules", p.locator("#rules"));
  await p.close();
});

await step("WireGuard: one extended page, employee and administrator maps, recorded status, simulator", async () => {
  const p = await page(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(host + "/learn/wireguard/#admin-tunnel", { waitUntil: "networkidle" });
  for (const id of ["employee-tunnel", "employee-denied", "admin-tunnel"]) {
    assert(await p.locator("#" + id + " .machine-map").count(), id + " map");
    assert.equal((await p.locator("#" + id + " .mx-state").innerText()).trim(), "Recorded test");
  }
  const main = await p.locator("main").innerText();
  for (const t of ["Not a VLAN", "51820", "51821", "was not tested", "employee access never becomes administrator access"]) assert(main.includes(t), t);
  assert(await p.locator("[data-access-simulator]").count(), "shared simulator reused");
  await shot(p, "10-wireguard-admin-map", p.locator("#admin-tunnel"));
  await p.locator("#employee-tunnel").scrollIntoViewIfNeeded(); await shot(p, "11-wireguard-employee-map", p.locator("#employee-tunnel"));
  assert(!CR.test(await prose(p)) && !DATE.test(await prose(p)), "no CR IDs or dates in visitor prose");
  assert.deepEqual(errs, []);
  await p.close();
});

await step("Every old zone, rule, alias, learning and service URL lands on its exact entry", async () => {
  const p = await page();
  const cases = [...zones.map((z) => ["network/zones/" + z + "/", "#" + z]), ...saved.map((r) => ["network/rules/" + r + "/", "#rule-" + r]), ...aliases.map((a) => ["network/aliases/" + a + "/", "#" + a]),
    ["learn/vlan/", "#vlans"], ["services/vlan-segmentation/", "#vlans"], ["services/pfsense-firewall/", null]];
  for (const [from, sel] of cases) {
    const c = classifyRoute(from); assert.equal(c.type, "redirect", from);
    await p.goto(host + "/" + from, { waitUntil: "networkidle" });
    await p.waitForURL((u) => u.pathname + u.hash === "/" + c.target);
    if (sel && sel !== "#vlans") await p.waitForFunction((s) => document.querySelector(s)?.open === true, sel);
    if (sel === "#vlans") assert(await p.locator("#vlans").isVisible());
  }
  await p.goto(host + "/network/zones/vpn_admin/", { waitUntil: "networkidle" }); await p.waitForURL(/\/network\/#vpn_admin$/);
  await p.goto(host + "/learn/vlan/", { waitUntil: "networkidle" }); await p.waitForURL(/\/network\/#vlans$/); await shot(p, "12-old-learn-vlan-lands-on-catalogue");
  await p.goto(host + "/network/rules/1795199640/", { waitUntil: "networkidle" }); await p.waitForURL(/#rule-1795199640$/);
  await p.waitForFunction(() => document.getElementById("rule-1795199640")?.open === true); await shot(p, "13-old-rule-url-lands-on-entry");
  assert.equal(classifyRoute("learn/wireguard/").type, "canonical");
  await p.close();
});

await step("Map nodes and glossary point at the canonical network pages", async () => {
  const p = await page();
  await p.goto(host + "/", { waitUntil: "networkidle" });
  for (const [node, href] of [["admin", "/learn/wireguard/#admin-tunnel"], ["router", "/network/#wan"], ["ddns", "/systems/nova-fw01/#ddns"]]) {
    const hrefs = await p.locator(`a.node[data-node="${node}"]`).evaluateAll((a) => a.map((x) => x.getAttribute("href")));
    assert(hrefs.length && hrefs.every((h) => h === href), node + " " + hrefs.join());
  }
  await p.goto(host + "/glossary/#vlan", { waitUntil: "networkidle" });
  assert.equal(await p.locator("#vlan .gl-explore a").getAttribute("href"), "/network/#vlans");
  await p.close();
});

await step("Phone: 390 light and 360 dark, catalogue rows and filters usable, no overflow", async () => {
  for (const [w, s] of [[390, "light"], [360, "dark"]]) {
    const p = await page(w, s);
    for (const path of ["/network/", "/network/rules/", "/network/aliases/", "/learn/wireguard/", "/systems/nova-fw01/"]) { await p.goto(host + path, { waitUntil: "networkidle" }); await noOverflow(p, path + " " + w); }
    await p.goto(host + "/network/rules/", { waitUntil: "networkidle" });
    await p.selectOption("[data-rc-iface]", "client");
    assert.equal(await p.locator("[data-rc-row]:not([hidden])").count(), 3);
    await p.locator("#rule-1795199640 > summary").tap(); assert(await isOpen(p, "#rule-1795199640"));
    await noOverflow(p, "rules expanded " + w);
    if (s === "dark") await shot(p, "14-phone-dark-rule-filter");
    await p.goto(host + "/network/#vpn_remote", { waitUntil: "networkidle" });
    assert(await isOpen(p, "#vpn_remote")); await noOverflow(p, "vpn_remote " + w);
    if (s === "dark") await shot(p, "15-phone-dark-vpn-remote");
    else await shot(p, "16-phone-light-vpn-remote");
    await p.close();
  }
});

await step("No built page links through a redirected network page", async () => {
  const gone = /href="\/(network\/zones\/[^"]+|network\/rules\/\d+\/|network\/aliases\/[a-z-]+\/|learn\/vlan\/|services\/(vlan-segmentation|pfsense-firewall)\/)"/;
  const bad = [];
  const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const f = join(d, e.name);
    if (e.isDirectory()) { if (!/^(reference|journals|pdf-journals|journal-archive)$/.test(e.name) || d !== dist) walk(f); }
    else if (e.name === "index.html") { const h = readFileSync(f, "utf8"); if (/http-equiv="refresh"/.test(h)) continue; const m = h.replace(/<script[\s\S]*?<\/script>/g, "").match(gone); if (m) bad.push(f.replace(dist, "/") + " → " + m[0]); } } };
  walk(dist);
  assert.deepEqual(bad, []);
});

await step("Final correction NET-01–NET-03: tested scopes, VLAN routing wording, public checks", async () => {
  const text = (r) => readFileSync(join(dist, r, "index.html"), "utf8").replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/&#39;|&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
  const wg = text("learn/wireguard");
  for (const s of ["Direct public management port checks", "All five TCP tests False; ICMP ping answered.", "not an all-port, all-protocol or IPv6 audit", "A TCP result is not a sign-in test", "logged block rule for IPv4 and IPv6"]) assert(wg.includes(s), "WireGuard: " + s);
  assert(text("capabilities/network").includes("Traffic inside one VLAN does not cross pfSense"));
  assert(text("systems/nova-fw01").includes("traffic inside one VLAN does not"));
  assert(text("capabilities/identity").includes("Pre-logon tunnel availability was not tested"));
  // The absolute claims are gone everywhere.
  const bad = [];
  const walk = (d) => { for (const f of readdirSync(d, { withFileTypes: true })) { const x = join(d, f.name); if (f.isDirectory()) { if (!/journal|reference|pdf-/.test(f.name)) walk(x); } else if (f.name === "index.html") { const t = readFileSync(x, "utf8"); if (/Every connection between these networks passes through pfSense|Only directory services are allowed into INFRA/.test(t)) bad.push(x.slice(dist.length)); } } };
  walk(dist);
  assert.deepEqual(bad, []);
});

await browser.close();
if (errors.length) { console.error("NETWORK QA FAILED: " + errors.join(", ")); process.exit(1); }
console.log(`All network, firewall and WireGuard checks PASS (${passed} steps; 9 interfaces, 28 rules: 17 saved, 10 later, 1 automatic; 8 aliases). Automated; a person still needs to read each entry.`);
