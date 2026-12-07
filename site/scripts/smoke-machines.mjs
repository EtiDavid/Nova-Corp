// Step 3 (v2): all seven machine profiles share one template.
// Checks the rendered pages in the local production preview: section order, essential + full profile,
// focused map with the current node, three stories, Inside rows, computer account where domain-joined,
// expandable technical checks with a state, deep links, phone layout, both themes, and the writing rules
// (no CR IDs or calendar dates outside journal/source references).
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const host = process.env.HOST || "http://127.0.0.1:4321";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ["--no-sandbox"] });
const machines = [
  ["nova-dc01", "dc1", true], ["nova-dc02", "dc2", true], ["nova-files01", "files", true], ["nova-fw01", "fw", false],
  ["nova-client", "client", true], ["nova-lap01", "staff", true], ["nova-prox01", "prox", false],
];
const errors = [];
let passed = 0;
async function step(name, fn) { try { await fn(); passed++; console.log("PASS " + name); } catch (e) { console.error("FAIL " + name + "\n" + e.stack); errors.push(name); } }

for (const [slug, node, domainJoined] of machines) {
  await step(slug + ": one template, both widths, both themes", async () => {
    for (const [width, scheme] of [[1440, "light"], [390, "dark"]]) {
      const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme, isMobile: width < 700, hasTouch: width < 700 });
      const p = await ctx.newPage();
      const pageErrors = [];
      p.on("pageerror", (e) => pageErrors.push(e.message));
      await p.goto(host + "/systems/" + slug + "/", { waitUntil: "networkidle" });
      assert.equal(await p.locator("h1").count(), 1);
      assert.equal(await p.locator("h1").innerText(), slug.toUpperCase());
      assert(await p.locator(".dc-title .dc-logo svg").count(), "approved logo beside the H1");
      assert(await p.locator(".dc-role").innerText(), "role label");
      // Section order is the same on every machine.
      const ids = await p.locator(".dc-main h2[id]").evaluateAll((h) => h.map((x) => x.id));
      assert.deepEqual(ids.filter((id) => id !== "related"), ["how-it-works", "inside", "security", "checks", "journals"]);
      // Essential facts visible; full profile collapsed by default; section jumps.
      const essentials = await p.locator(".dc-sidebar > .dc-facts > div").count();
      assert(essentials >= 5 && essentials <= 7, "essential facts " + essentials);
      assert.equal(await p.locator(".dc-full").getAttribute("open"), null);
      assert(await p.locator(".dc-full .dc-facts > div").count() >= 6);
      assert(await p.locator('.dc-toc a[href="#how-it-works"]').count());
      // Focused map from the homepage model, with this machine marked as the current page.
      const map = p.locator(".machine-map").first();
      assert.equal(await map.locator('.node[aria-current="page"]').getAttribute("data-node"), node);
      assert(await map.locator(".mm-host").count(), "host boundary drawn");
      assert.equal(await map.locator("button.node.unbuilt").count(), 0, "no planned nodes on a machine map");
      // How it works: 2-3 stories in the shared example panel.
      const stories = await p.locator(".mx-scenario .cap-example").count();
      assert(stories >= 2 && stories <= 3);
      // Inside rows are expandable and open to reveal configuration.
      const row = p.locator("#inside ~ .mx-table .mx-row").first();
      await row.locator("summary").click();
      assert(await row.locator(".mx-body li").first().isVisible());
      // Computer account where domain-joined.
      assert.equal(await p.locator("#computer-account").count(), domainJoined ? 1 : 0);
      if (!domainJoined) assert.match(await p.locator(".mx-note").innerText(), /not joined to the nova\.corp domain/);
      // Technical checks: every row has a state and expected / observed fields.
      const checks = p.locator(".mx-checks .mx-row");
      assert(await checks.count() >= 5);
      for (const state of await checks.locator(".mx-state").allInnerTexts()) assert(["Recorded test", "Recorded configuration", "Suggested check"].includes(state), state);
      await checks.first().locator("summary").click();
      const labels = await checks.first().locator(".mx-kv dt").allInnerTexts();
      for (const l of ["What / why", "Run where", "Command or method", "Expected", "Observed", "Interpretation"]) assert(labels.map((x) => x.toLowerCase()).includes(l.toLowerCase()), l);
      // Phone: the rail follows the story; no sideways page scroll.
      if (width < 700) {
        const story = await p.locator(".dc-main").first().boundingBox();
        const rail = await p.locator(".dc-sidebar").boundingBox();
        assert(rail.y >= story.y + story.height - 1);
      }
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "page overflow at " + width);
      // Writing rules: no CR IDs or calendar dates in visitor prose. Journal lists, source references,
      // original screenshots' source lines and the embedded rule catalogue are excluded.
      const prose = await p.locator(".dc-main").evaluateAll((els) => els.map((el) => {
        const c = el.cloneNode(true);
        c.querySelectorAll("#journals ~ *, .dc-records, figure, .mx-embed, pre, code").forEach((x) => x.remove());
        const j = c.querySelector("#journals"); if (j) j.parentElement.remove();
        return c.textContent;
      }).join(" "));
      assert(!/\bCR-(\d{3}|A)\b/.test(prose), "CR ID in prose: " + (prose.match(/.{40}\bCR-(\d{3}|A)\b.{20}/) || [""])[0]);
      assert(!/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}\b|\b\d{1,2}\s+(January|February|March|April|May|June|July|August|September|October|November|December)\b|\b20\d\d-\d\d-\d\d\b/.test(prose), "calendar date in prose");
      assert.deepEqual(pageErrors, []);
      await ctx.close();
    }
  });
}

await step("Deep links open collapsed rows (#fsmo-roles, #computer-account, #storage, #ddns)", async () => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  for (const [path, id] of [["nova-dc02", "fsmo-roles"], ["nova-dc01", "computer-account"], ["nova-files01", "storage"], ["nova-fw01", "ddns"], ["nova-lap01", "computer-account"]]) {
    await p.goto(host + "/systems/" + path + "/#" + id, { waitUntil: "networkidle" });
    assert.equal(await p.locator("#" + id).getAttribute("open"), "", path + "#" + id + " not opened");
    assert(await p.locator("#" + id + " .mx-body").isVisible());
  }
  await p.close();
});

await step("Map nodes and machine links point straight to the canonical machine pages", async () => {
  const p = await browser.newPage();
  for (const [slug] of machines) {
    await p.goto(host + "/systems/" + slug + "/", { waitUntil: "domcontentloaded" });
    const hrefs = await p.locator(".dc-main a[href]").evaluateAll((a) => a.map((x) => x.getAttribute("href")));
    assert(!hrefs.some((h) => /^\/computers\//.test(h)), slug + " links a duplicate computer-object route");
    assert(!hrefs.some((h) => /^\/map\/\?focus=/.test(h)), slug + " still links the old map focus route");
  }
  await p.close();
});

await step("Firewall rules row embeds the one shared catalogue (17 saved rules)", async () => {
  const p = await browser.newPage();
  await p.goto(host + "/systems/nova-fw01/#rules", { waitUntil: "networkidle" });
  await p.locator("#rules .mx-embed > summary").click();
  assert.equal(await p.locator("#rules [data-saved-rule]:visible").count(), 17);
  assert(await p.locator('#rules a[href="/network/rules/"]').count());
  await p.close();
});

await browser.close();
if (errors.length) { console.error("MACHINE PROFILE QA FAILED: " + errors.join(", ")); process.exit(1); }
console.log(`All machine profile checks PASS (${passed} steps, 7 machines × 2 widths/themes). Automated; a person still needs to read each page.`);
