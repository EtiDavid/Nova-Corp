// Step 5 (v2): the glossary as the one dictionary, the simple/extended split, and the extended technology
// template (Kerberos, PowerShell). Runs against the local production preview. Checks search (name, acronym,
// alias, meaning), category filters, A–Z, deep links that open even under a filter, keyboard and phone use,
// every legacy simple-term URL landing on its exact entry, actual configuration still on the machine pages,
// canonical AD/GPO/Proxmox/pfSense links, and that no page still sends visitors through a redirected term page.
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { glossary, glossaryLegacy, termHref } from "../src/data/glossary.mjs";
import { classifyRoute } from "../src/data/canonical-registry.mjs";
const host = process.env.HOST || "http://127.0.0.1:4321";
const dist = new URL("../dist/", import.meta.url).pathname;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ["--no-sandbox"] });
const states = ["Recorded test", "Recorded configuration", "Suggested check"];
const simple = glossary.filter((g) => g.category === "Simple");
const extended = glossary.filter((g) => g.category === "Extended");
const errors = [];
let passed = 0;
async function step(name, fn) { try { await fn(); passed++; console.log("PASS " + name); } catch (e) { console.error("FAIL " + name + "\n" + e.stack); errors.push(name); } }
const CR = /\bCR-(\d{3}|A)\b/;
const DATE = /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}\b|\b\d{1,2}\s+(January|February|March|April|May|June|July|August|September|October|November|December)\b|\b20\d\d-\d\d-\d\d\b/;
const page = (w = 1440, scheme = "light") => browser.newPage({ viewport: { width: w, height: w < 700 ? 844 : 900 }, colorScheme: scheme, isMobile: w < 700, hasTouch: w < 700 });
const visibleRows = (p) => p.locator("[data-gl-row]:not([hidden])");
const noOverflow = async (p, label) => assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), label + " overflows");

await step("Glossary: one row per term, categories, definitions, no CR IDs or dates", async () => {
  const p = await page(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(host + "/glossary/", { waitUntil: "networkidle" });
  assert.equal(await p.locator("h1").count(), 1);
  assert.equal(await p.locator("[data-gl-row]").count(), glossary.length);
  for (const g of glossary) {
    const row = p.locator("#" + g.id);
    assert.equal(await row.locator(".mx-kind").innerText().then((t) => t.split(" ·")[0]), g.category, g.id + " category");
    const text = await row.textContent();
    assert(text.includes("What is it?") && text.includes("In Nova Corp"), g.id + " has meaning and example");
    assert(!CR.test(g.meaning + g.example) && !DATE.test(g.meaning + g.example), g.id + " no CR ID or date");
    const explore = await row.locator(".gl-explore a").count();
    if (g.category === "Extended") { assert.equal(explore, 1, g.id + " Explore link"); assert.equal(await row.locator(".gl-explore a").getAttribute("href"), "/" + g.explore[1]); }
    else assert.equal(explore, 0, g.id + " simple entry is complete, no explainer link");
    for (const href of await row.locator("a").evaluateAll((a) => a.map((x) => x.getAttribute("href"))))
      assert(!/\/learn\/(dns|sysvol|netlogon|ldap|replication|domain-controller|system-state|tcp|acl|firewall|proxmox)\//.test(href), g.id + " links an obsolete term page " + href);
  }
  assert.deepEqual(errs, []);
  await p.close();
});

await step("Search: full name, acronym, alias and meaning; count and empty state", async () => {
  const p = await page();
  await p.goto(host + "/glossary/", { waitUntil: "networkidle" });
  const search = p.locator("[data-gl-search]");
  for (const [q, id] of [["DNS", "dns"], ["Domain Name System", "dns"], ["Access Control List", "acl"], ["ACE", "acl"], ["SPN", "kerberos-tickets"], ["ticket-granting", "kerberos-tickets"], ["pfSense", "firewall"], ["VSS", "shadow-copy"], ["PDC Emulator", "fsmo"]]) {
    await search.fill(q);
    assert(await p.locator("#" + id).isVisible(), q + " finds " + id);
    const n = await visibleRows(p).count();
    assert.match(await p.locator("[data-gl-count]").innerText(), new RegExp("^" + n + " term"), q + " count");
  }
  await search.fill("zzzz");
  assert.equal(await visibleRows(p).count(), 0);
  assert(await p.locator("[data-gl-empty]").isVisible());
  await p.locator("[data-gl-reset]").click();
  assert.equal(await visibleRows(p).count(), glossary.length);
  assert.equal(await search.inputValue(), "");
  await p.close();
});

await step("Category filters and A–Z; a deep link opens its term even when filtered out", async () => {
  const p = await page();
  await p.goto(host + "/glossary/", { waitUntil: "networkidle" });
  await p.locator('[data-gl-cat="Simple"]').click();
  assert.equal(await p.locator('[data-gl-cat="Simple"]').getAttribute("aria-pressed"), "true");
  assert.equal(await visibleRows(p).count(), simple.length);
  assert.deepEqual([...new Set(await visibleRows(p).evaluateAll((r) => r.map((x) => x.dataset.cat)))], ["Simple"]);
  await p.locator('[data-gl-cat="Extended"]').click();
  assert.equal(await visibleRows(p).count(), extended.length);
  // Kerberos is Extended; a link to DNS (Simple) must still open DNS and clear the filter.
  await p.evaluate(() => { location.hash = "#dns"; });
  await p.waitForFunction(() => document.getElementById("dns")?.open === true);
  assert(await p.locator("#dns").isVisible());
  assert.equal(await p.locator('[data-gl-cat="all"]').getAttribute("aria-pressed"), "true");
  // Smooth scrolling: wait for it to settle near the top.
  await p.waitForFunction(() => { const t = document.getElementById("dns").getBoundingClientRect().top; return t >= -2 && t < 300; }, null, { timeout: 4000 });
  // A–Z: K jumps to Kerberos; letters without terms are not links.
  await p.locator('[data-gl-letter="K"]').click();
  await p.waitForFunction(() => location.hash === "#kerberos");
  assert(await p.locator("#kerberos").evaluate((e) => e.open));
  assert.equal(await p.locator(".gl-letters span").filter({ hasText: /^Q$/ }).count(), 1, "Q has no term and is not a link");
  await p.close();
});

await step("Direct deep links load opened and in view; keyboard and no-JS", async () => {
  const p = await page();
  await p.goto(host + "/glossary/#fsmo", { waitUntil: "networkidle" });
  assert(await p.locator("#fsmo").evaluate((e) => e.open));
  assert.match(await p.locator("#fsmo").innerText(), /NOVA-DC02/);
  assert(await p.locator("#fsmo").evaluate((e) => { const r = e.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }));
  // Keyboard: Tab reaches the search, the filters toggle with Space, a row opens with Enter.
  await p.locator("[data-gl-search]").focus();
  await p.keyboard.type("sysvol");
  await p.keyboard.press("Tab"); await p.keyboard.press("Tab"); await p.keyboard.press("Space");
  assert.equal(await p.locator('[data-gl-cat="Simple"]').getAttribute("aria-pressed"), "true", "Space toggles the focused filter");
  await p.locator("#sysvol > summary").focus(); await p.keyboard.press("Enter");
  assert(await p.locator("#sysvol").evaluate((e) => e.open));
  await p.close();
  const n = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 1440, height: 900 } });
  await n.goto(host + "/glossary/#dns");
  assert.equal(await n.locator("[data-gl-row]:visible").count(), glossary.length, "without JavaScript every term is listed");
  assert(await n.locator("[data-gl-tools]").isHidden(), "controls that need JavaScript stay hidden");
  await n.close();
});

await step("Phone: 390 light and 360 dark, readable rows, no sideways scroll", async () => {
  for (const [w, s] of [[390, "light"], [360, "dark"]]) {
    const p = await page(w, s);
    await p.goto(host + "/glossary/#kerberos-tickets", { waitUntil: "networkidle" });
    await noOverflow(p, "glossary " + w);
    const box = await p.locator("#kerberos-tickets .mx-body").boundingBox();
    assert(box && box.width > 250 && box.x >= 0 && box.x + box.width <= w + 1, "definition readable at " + w);
    await p.close();
  }
});

await step("Every old term URL lands on its exact canonical target", async () => {
  const p = await page();
  const live = glossaryLegacy.filter(({ from }) => { try { return statSync(join(dist, from, "index.html")).isFile(); } catch { return false; } });
  const redirected = live.filter(({ from }) => /http-equiv="refresh"/.test(readFileSync(join(dist, from, "index.html"), "utf8")));
  assert(redirected.length >= 14, "simple-term and merged pages redirect (" + redirected.length + ")");
  for (const { from, id } of redirected) {
    // The registry records each redirect's exact destination (simple terms → glossary entry; hosts → machine page).
    const to = classifyRoute(from).target;
    await p.goto(host + "/" + from, { waitUntil: "networkidle" });
    await p.waitForURL((u) => u.pathname + u.hash === "/" + to, { timeout: 5000 });
    if (to.startsWith("glossary/#")) assert(await p.locator("#" + id).evaluate((e) => e.open), from + " opens " + id);
  }
  await p.goto(host + "/learn/proxmox/", { waitUntil: "networkidle" });
  await p.waitForURL(/\/systems\/nova-prox01\/$/);
  await p.close();
});

await step("Actual configuration stays on the machine pages (DNS, SYSVOL/NETLOGON, FSMO, LDAP, bridges)", async () => {
  const p = await page();
  await p.goto(host + "/systems/nova-dc01/", { waitUntil: "networkidle" });
  assert.match(await p.locator("#dns").textContent(), /nova\.corp/);
  const checks = await p.locator("section[aria-labelledby=checks]").textContent();
  for (const c of ["Get-DnsServerZone", "Get-ADDomainController -Filter *", "Map-DepartmentDrive.ps1", "-Port 389", "ObjectGUID,SID", "SysVolCheck"]) assert(checks.includes(c), "DC01 check " + c);
  for (const s of await p.locator(".mx-checks .mx-state").allInnerTexts()) assert(states.includes(s));
  await p.goto(host + "/systems/nova-dc02/#fsmo-roles", { waitUntil: "networkidle" });
  assert.match(await p.locator("#fsmo-roles").textContent(), /five FSMO roles/i);
  await p.goto(host + "/systems/nova-client/#dns-client", { waitUntil: "networkidle" });
  assert.match(await p.locator("#dns-client").textContent(), /10\.10\.20\.10/);
  await p.goto(host + "/systems/nova-prox01/", { waitUntil: "networkidle" });
  assert.match(await p.locator("section[aria-labelledby=checks]").textContent(), /ip -br link/);
  await p.close();
});

await step("Canonical links: AD, Group Policy, Proxmox and pfSense resolve directly", async () => {
  const p = await page();
  await p.goto(host + "/glossary/", { waitUntil: "networkidle" });
  const expect = { "active-directory": "/directory/", "group-policy": "/policies/", kerberos: "/learn/kerberos/", powershell: "/learn/powershell/" };
  for (const [id, href] of Object.entries(expect)) assert.equal(await p.locator("#" + id + " .gl-explore a").getAttribute("href"), href);
  assert(await p.locator('#proxmox a[href="/systems/nova-prox01/"]').count() >= 1);
  assert(await p.locator('#firewall a[href="/systems/nova-fw01/"]').count() >= 1);
  for (const href of ["/directory/", "/policies/", "/systems/nova-prox01/", "/systems/nova-fw01/"]) {
    const r = await p.request.get(host + href); assert.equal(r.status(), 200);
    assert(!/http-equiv="refresh"/.test(await r.text()), href + " is a real page, not a redirect");
  }
  await p.close();
});

await step("No page sends visitors through a redirected term page", async () => {
  const gone = /href="\/(learn\/(dns|sysvol|netlogon|ldap|replication|domain-controller|system-state|tcp|acl|firewall|proxmox|active-directory|group-policy)|services\/(dns|kerberos|replication|active-directory|group-policy))\/"/;
  const bad = [];
  const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const f = join(d, e.name);
    if (e.isDirectory()) { if (!/^(reference|journals|pdf-journals|journal-archive)$/.test(e.name) || d !== dist) walk(f); }
    else if (e.name === "index.html") { const h = readFileSync(f, "utf8"); if (/http-equiv="refresh"/.test(h)) continue; const m = h.replace(/<script[\s\S]*?<\/script>/g, "").match(gone); if (m) bad.push(f.replace(dist, "/") + " → " + m[0]); } } };
  walk(dist);
  assert.deepEqual(bad, []);
});

await step("Search index and glossary.json use the one term list", async () => {
  const p = await page();
  const json = await (await p.request.get(host + "/glossary.json")).json();
  assert.deepEqual(Object.keys(json).sort(), glossary.map((g) => g.id).sort());
  for (const g of glossary) { assert.equal(json[g.id].short, g.meaning); assert.equal(json[g.id].href, "/" + termHref(g)); }
  await p.close();
});

for (const slug of ["kerberos", "powershell", "wireguard"]) {
  await step(`/learn/${slug}/: extended template, map, stories, checks, writing rules (1440 light, 390 dark)`, async () => {
    for (const [w, s] of [[1440, "light"], [390, "dark"]]) {
      const p = await page(w, s); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
      await p.goto(host + "/learn/" + slug + "/", { waitUntil: "networkidle" });
      assert.equal(await p.locator("h1").count(), 1);
      assert(await p.locator(".dc-title .dc-logo svg").count(), "icon beside the H1");
      const ids = await p.locator(".dc-main h2[id]").evaluateAll((h) => h.map((x) => x.id));
      assert.deepEqual(ids, ["what", "where-it-fits", "how-it-works", "in-nova-corp", "inside", "checks", "related", "journals"]);
      assert(await p.locator("#where-it-fits ~ .machine-map .node[data-node]").count() >= 3, "focused map");
      assert.equal(await p.locator("#how-it-works ~ .mx-scenario .cap-example").count(), 3);
      for (const st of await p.locator(".mx-checks .mx-state").allInnerTexts()) assert(states.includes(st), st);
      const facts = await p.locator(".dc-sidebar > .dc-facts > div").count(); assert(facts >= 5 && facts <= 7, "facts " + facts);
      const prose = (await p.locator(".dc-main").evaluateAll((els) => els.map((el) => { const c = el.cloneNode(true); c.querySelectorAll("script, style, .dc-records, figure, pre, code, .mx-links, .mx-method, .mx-body").forEach((x) => x.remove()); return c.textContent; }))).join(" ");
      assert(!CR.test(prose), "CR ID in prose: " + (prose.match(/.{40}\bCR-(\d{3}|A)\b.{20}/) || [""])[0]);
      assert(!DATE.test(prose), "date in prose");
      await noOverflow(p, slug + " " + w);
      assert.deepEqual(errs, []);
      await p.close();
    }
  });
}

await step("Kerberos: authentication is not authorization; evidence opens; time anchor", async () => {
  const p = await page();
  await p.goto(host + "/learn/kerberos/#time", { waitUntil: "networkidle" });
  const main = (await p.locator(".dc-main").allTextContents()).join(" ");
  assert(/not permission/i.test(main), "a ticket is not permission");
  for (const fact of ["10 hours", "5 minutes", "600 minutes", "AES-256", "stratum"]) assert(main.includes(fact), fact);
  await p.locator("#sign-in-and-open .mx-proof > summary").click();
  const img = p.locator('#sign-in-and-open img[src*="laptop-kerberos-tickets"]');
  await img.scrollIntoViewIfNeeded(); assert(await img.evaluate((i) => i.complete && i.naturalWidth > 0));
  await p.close();
});

await step("Final correction GLOSS-01: extended entries, old DNS/SYSVOL addresses and every in-text glossary link", async () => {
  const p = await page();
  await p.goto(host + "/glossary/", { waitUntil: "networkidle" });
  const expect = { wireguard: "/learn/wireguard/", smb: "/learn/smb/", dfs: "/files/dfs/", "windows-server-backup": "/files/backup/", kerberos: "/learn/kerberos/" };
  for (const [id, href] of Object.entries(expect)) {
    assert.equal(await p.locator("#" + id).getAttribute("data-cat"), "Extended", id + " is Extended");
    assert.equal(await p.locator("#" + id + " .gl-explore a").getAttribute("href"), href, id + " links to its canonical page");
  }
  // Settings stay on the machine and network pages: the DNS entry points there and is not an article.
  assert.equal(await p.locator("#dns").getAttribute("data-cat"), "Simple");
  assert(await p.locator('#dns a[href="/systems/nova-dc01/#dns"]').count() === 1);
  // The JSON export is a secondary utility link, not a dashboard.
  assert.equal(await p.locator('a[href="/glossary.json"]').count(), 1);
  for (const [from, id] of [["services/dns/", "dns"], ["learn/dns/", "dns"], ["learn/sysvol/", "sysvol"]]) {
    await p.goto(host + "/" + from, { waitUntil: "networkidle" });
    await p.waitForURL((u) => u.pathname + u.hash === "/glossary/#" + id, { timeout: 5000 });
    assert(await p.locator("#" + id).evaluate((e) => e.open), from + " opens " + id);
  }
  // Every glossary/#term link on any built page names an existing entry (DNS, SYSVOL, FSMO, TGT, DDNS mentions…).
  const ids = new Set(glossary.map((g) => g.id));
  const missing = new Set();
  const walk = (d) => { for (const f of readdirSync(d, { withFileTypes: true })) { const x = join(d, f.name); if (f.isDirectory()) walk(x); else if (f.name.endsWith(".html")) for (const m of readFileSync(x, "utf8").matchAll(/glossary\/#([a-z0-9-]+)/g)) if (!ids.has(m[1])) missing.add(m[1] + " in " + x.slice(dist.length)); } };
  walk(dist);
  assert.equal(missing.size, 0, "unknown glossary anchors: " + [...missing].slice(0, 5).join(", "));
  await p.close();
});

await browser.close();
if (errors.length) { console.error("GLOSSARY QA FAILED: " + errors.join(", ")); process.exit(1); }
console.log(`All glossary and technology checks PASS (${passed} steps; ${glossary.length} terms: ${simple.length} simple, ${extended.length} extended). Automated; a person still needs to read each entry.`);
