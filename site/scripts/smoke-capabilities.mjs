// Step 8 (v2 §8): the eleven "What the Lab Covers" pages. Runs against the local production preview.
// Checks the five-section template on every page, five numbered processes with 3–5 steps and a status, every Inside
// and process link resolving to a built page and anchor, related incidents that really exist (none invented for planned
// areas), planned map nodes that never navigate, no CR IDs or calendar dates in prose, no removed sections, old anchors
// forwarding to their new place, and phone light/dark use. Set SHOTS=<dir> to save screenshots for the owner review.
import assert from "node:assert/strict";
import { existsSync, readFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";
const host = process.env.HOST || "http://127.0.0.1:4321";
const dist = new URL("../dist/", import.meta.url).pathname;
const shots = process.env.SHOTS; if (shots) mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ["--no-sandbox"] });
const errors = []; let passed = 0;
async function step(name, fn) { try { await fn(); passed++; console.log("PASS " + name); } catch (e) { console.error("FAIL " + name + "\n" + e.stack); errors.push(name); } }
const page = (w = 1440, scheme = "light") => browser.newPage({ viewport: { width: w, height: w < 700 ? 844 : 900 }, colorScheme: scheme, isMobile: w < 700, hasTouch: w < 700 });
const noOverflow = async (p, label) => assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), label + " overflows");
const ids = ["identity", "network", "virtualization", "files", "security", "automation", "monitoring", "recovery", "operations", "devops", "cloud"];
const planned = ["devops", "cloud"];
const prose = (p) => p.evaluate(() => { const m = document.querySelector("main").cloneNode(true); m.querySelectorAll("code,pre,script,style,[data-access-simulator],.cap-simulator").forEach((e) => e.remove()); return m.textContent; });
const CR = /\bCR-(\d{3}|A)\b/;
const DATE = /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}\b|\b\d{1,2}\s+(January|February|March|April|May|June|July|August|September|October|November|December)\b/;
const html = (route) => { const f = join(dist, route.replace(/^\//, ""), "index.html"); return existsSync(f) ? readFileSync(f, "utf8") : null; };

await step("Eleven pages, five sections, five processes each", async () => {
  const p = await page(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  for (const id of ids) {
    await p.goto(host + "/capabilities/" + id + "/", { waitUntil: "networkidle" });
    assert.equal(await p.locator("h1").count(), 1, id);
    assert.match(await p.locator(".dc-role").innerText(), /What the Lab Covers/i);
    assert(await p.locator(".cap-intro .lead").isVisible() && await p.locator(".cap-intro-example").isVisible(), id + " opening and example");
    assert.equal(await p.locator("#map .machine-map").count(), 1, id + " one focused map");
    const procs = p.locator("#how-it-works ~ .mx-scenario");
    assert.equal(await procs.count(), 5, id);
    for (let i = 0; i < 5; i++) {
      const pr = procs.nth(i);
      assert.match(await pr.locator("h3").first().innerText(), new RegExp("^" + (i + 1) + "\\. "));
      assert(await pr.locator(".mx-example").count() === 1, id + " process example");
      const n = await pr.locator(".cap-example-steps li").count(); assert(n >= 3 && n <= 5, id + " steps " + n);
      const status = await pr.locator(".mx-state").innerText();
      if (planned.includes(id)) assert.equal(status, "Planned", id);
      else assert.notEqual(status, "Planned", id + " built page shows a planned process");
    }
    assert.match(await p.locator("#inside").innerText(), /^Inside /);
    assert(await p.locator("[data-inside-group]").count() >= 2);
    for (const gone of ["#components", "#technical", ".cap-evidence-links", ".cap-topic", "[data-service-flow]"]) assert.equal(await p.locator(gone).count(), 0, id + " still has " + gone);
    assert.deepEqual(errs, [], id);
  }
  await p.close();
});

await step("Every Inside, process and related link resolves to a built page and anchor", async () => {
  const bad = [];
  for (const id of ids) {
    const h = html("capabilities/" + id);
    const scope = h.slice(h.indexOf('id="map"'), h.indexOf("</article>"));
    for (const [, href] of scope.matchAll(/href="(\/[^"]*)"/g)) {
      const [pathq, hash] = href.split("#"); const path = pathq.split("?")[0];
      if (/\.(pdf|png|jpe?g|svg|webp|html|md|txt)$/.test(path)) { if (!existsSync(join(dist, path))) bad.push(id + " → " + href); continue; }
      const target = html(path);
      if (!target) { bad.push(id + " → " + href + " (no page)"); continue; }
      if (/http-equiv="refresh"/.test(target)) bad.push(id + " → " + href + " (redirect page)");
      if (hash && !new RegExp('id="' + hash.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + '"').test(target)) bad.push(id + " → " + href + " (no anchor)");
    }
  }
  assert.deepEqual(bad, []);
});

await step("Related incidents are real; planned areas invent none", async () => {
  const p = await page();
  for (const id of ids) {
    await p.goto(host + "/capabilities/" + id + "/", { waitUntil: "networkidle" });
    const n = await p.locator("[data-related]").count();
    if (planned.includes(id)) { assert.equal(n, 0, id); assert.match(await p.locator("#related ~ p").innerText(), /No documented incident/); }
    else assert(n >= 3, id + " has " + n);
    for (const href of await p.locator("[data-related] > a").evaluateAll((a) => a.map((x) => x.getAttribute("href")))) assert(/^\/(incidents|case-studies)\//.test(href), href);
    // CAP-01: a compact disclosure, collapsed by default, with the count in its summary; case studies say so.
    const d = p.locator("[data-related-disclosure]");
    if (planned.includes(id)) { assert.equal(await d.count(), 0, id + " has no empty disclosure"); continue; }
    assert.equal(await d.count(), 1, id);
    assert.equal(await d.evaluate((e) => e.open), false, id + " starts collapsed");
    assert.equal(await d.locator("summary").innerText(), `View related investigations (${n})`);
    assert.equal(await p.locator("[data-related-disclosure] .mx-scenario").count(), 0, id + " processes stay outside the disclosure");
    for (const row of await p.locator("[data-related]").evaluateAll((li) => li.map((x) => [x.querySelector("a").getAttribute("href"), x.querySelector(".mx-kind").textContent]))) {
      if (row[0].startsWith("/case-studies/")) assert.match(row[1], /^Case study · /, id + " " + row[0]);
      else assert.doesNotMatch(row[1], /Case study/, id + " " + row[0]);
    }
    await d.locator("summary").click();
    assert(await p.locator("[data-related] > a").first().isVisible(), id + " opens");
  }
  // A targeted link (current or former anchor) opens the disclosure.
  for (const h of ["related"]) {
    await p.goto(host + "/capabilities/identity/#" + h, { waitUntil: "networkidle" });
    assert(await p.locator("[data-related-disclosure]").evaluate((e) => e.open), "#" + h + " opens Related incidents");
  }
  await p.close();
});

await step("Planned map nodes are grey and never navigate; no planned backup server on Recovery", async () => {
  const p = await page();
  for (const id of ids) {
    await p.goto(host + "/capabilities/" + id + "/", { waitUntil: "networkidle" });
    const map = p.locator("#map .machine-map");
    assert.equal(await map.locator("a.node.planned").count(), 0, id + " planned node is a link");
    if (planned.includes(id)) assert(await map.locator(".node.planned").count() >= 4, id + " shows planned nodes");
  }
  await p.goto(host + "/capabilities/recovery/", { waitUntil: "networkidle" });
  assert.equal(await p.locator('#map [data-node="bkp"]').count(), 0);
  assert.match(await p.locator("#map").innerText(), /no separate backup server, NAS, offsite replica or second site/);
  await p.close();
});

await step("Visitor prose has no CR IDs or calendar dates", async () => {
  const p = await page();
  for (const id of ids) {
    await p.goto(host + "/capabilities/" + id + "/", { waitUntil: "networkidle" });
    const t = await prose(p);
    assert(!CR.test(t), id + " CR ID: " + (t.match(CR) || [])[0]);
    assert(!DATE.test(t), id + " date: " + (t.match(DATE) || [])[0]);
  }
  await p.close();
});

await step("Old anchors still land: sections move, component anchors open their canonical page", async () => {
  const p = await page();
  await p.goto(host + "/capabilities/identity/#how", { waitUntil: "networkidle" });
  await p.waitForURL(/#how-it-works$/);
  await p.goto(host + "/capabilities/identity/#components", { waitUntil: "networkidle" });
  await p.waitForURL(/#inside$/);
  await p.goto(host + "/capabilities/identity/#dc1", { waitUntil: "networkidle" });
  await p.waitForURL(host + "/systems/nova-dc01/");
  await p.goto(host + "/capabilities/recovery/#external", { waitUntil: "networkidle" });
  await p.waitForURL(host + "/recovery/#independent-media");
  await p.close();
});

await step("Shared interactions stay optional and work on a phone", async () => {
  const p = await page(390, "dark");
  await p.goto(host + "/capabilities/identity/", { waitUntil: "networkidle" });
  assert.equal(await p.locator(".cap-simulator details").evaluate((d) => d.open), false, "simulator closed by default");
  const how = await p.locator("#how-it-works").boundingBox(), sim = await p.locator(".cap-simulator").boundingBox();
  assert(how.y < sim.y, "explanation before the simulator");
  await p.locator(".cap-simulator summary").tap();
  assert(await p.locator(".sim-mobile-path").isVisible());
  await noOverflow(p, "identity simulator");
  await p.close();
});

await step("Phone light and dark: no overflow, Inside groups open", async () => {
  for (const [w, s] of [[390, "light"], [360, "dark"]]) {
    const p = await page(w, s);
    for (const id of ids) {
      await p.goto(host + "/capabilities/" + id + "/", { waitUntil: "networkidle" });
      await noOverflow(p, id + " " + w);
      await p.locator("[data-inside-group] > summary").first().tap();
      assert(await p.locator("[data-inside-group]").first().evaluate((d) => d.open));
      await noOverflow(p, id + " inside " + w);
      if (shots && ["identity", "recovery", "cloud"].includes(id)) await p.screenshot({ path: join(shots, `${id}-${w}-${s}-inside.png`) });
    }
    await p.close();
  }
});

await browser.close();
if (errors.length) { console.error("CAPABILITY QA FAILED: " + errors.join(", ")); process.exit(1); }
console.log(`All What the Lab Covers checks PASS (${passed} steps; 11 pages × 5 processes, links, anchors, planned nodes, prose, phone). Automated; a person still needs to read each process.`);
