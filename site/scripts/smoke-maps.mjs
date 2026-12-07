// Final correction MAP-01 / MAP-02: focused maps keep the desktop arrangement on every screen and use the same
// viewer behaviour as the homepage map; there is one standalone master map, and old /map/ links keep their selection.
// Runs against the local production preview. Interactions are exercised, not inferred from screenshots.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const host = process.env.HOST || "http://127.0.0.1:4321";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ["--no-sandbox"] });
const errors = []; let passed = 0;
async function step(name, fn) { try { await fn(); passed++; console.log("PASS " + name); } catch (e) { console.error("FAIL " + name + "\n" + e.stack); errors.push(name); } }
const phone = (w = 390, h = 844) => browser.newPage({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
const desk = () => browser.newPage({ viewport: { width: 1440, height: 900 } });
const ROUTES = ["/systems/nova-dc02/", "/systems/nova-prox01/", "/systems/nova-fw01/", "/capabilities/identity/", "/learn/kerberos/", "/directory/", "/recovery/"];
const level = (fig) => fig.locator("[data-mm-level]").innerText().then((t) => parseInt(t, 10));
/** The two DC cards in the INFRA zone sit next to each other (same row), as on the desktop. */
async function dcPair(p, fig) {
  const a = await fig.locator('[data-mm-canvas] [data-node="dc1"]').first().boundingBox();
  const b = await fig.locator('[data-mm-canvas] [data-node="dc2"]').first().boundingBox();
  assert(a && b, "DC cards missing");
  assert(Math.abs(a.y - b.y) < 2 && b.x > a.x + a.width - 1, `DC cards are not side by side: ${JSON.stringify([a, b])}`);
}

await step("Every focused map: visible, controls, same arrangement, no page overflow at 1440 / 390 / 320 / landscape", async () => {
  for (const [w, h, mobile] of [[1440, 900, false], [390, 844, true], [320, 640, true], [844, 390, true]]) {
    const p = mobile ? await phone(w, h) : await desk(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    for (const r of ROUTES) {
      await p.goto(host + r, { waitUntil: "networkidle" });
      const figs = p.locator("figure.machine-map");
      const n = await figs.count();
      assert(n >= 1, `${r}: no focused map`);
      for (let i = 0; i < n; i++) {
        const fig = figs.nth(i);
        assert(await fig.evaluate((f) => f.classList.contains("mm-enhanced")), `${r} map ${i} not enhanced`);
        await fig.scrollIntoViewIfNeeded();
        assert(await fig.locator("[data-mm-canvas]").isVisible(), `${r} map ${i} hidden at ${w}`);
        assert(await fig.locator("[data-mm-in]").isVisible(), `${r} map ${i} has no zoom at ${w}`);
        // The whole width of the diagram is in view at the fitted size; nothing is clipped off the side.
        const sw = await fig.locator(".mm-scroll").evaluate((s) => s.scrollWidth - s.clientWidth);
        assert(sw <= 1, `${r} map ${i} fitted view overflows its viewer by ${sw}px at ${w}`);
      }
      // Zone composition: wherever both DCs are drawn together, they stay side by side.
      for (let i = 0; i < n; i++) { const fig = figs.nth(i); if (await fig.locator('[data-mm-canvas] [data-node="dc1"]').count() && await fig.locator('[data-mm-canvas] [data-node="dc2"]').count()) await dcPair(p, fig); }
      const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert(o <= 1, `${r} page overflows by ${o}px at ${w}`);
    }
    assert.deepEqual(errs, []);
    await p.close();
  }
});

await step("Desktop keeps the diagram at its natural size; the phone fits the same diagram and can zoom to readable", async () => {
  const d = await desk();
  await d.goto(host + "/systems/nova-dc02/", { waitUntil: "networkidle" });
  assert.equal(await level(d.locator("figure.machine-map").first()), 100);
  await d.close();
  const p = await phone();
  await p.goto(host + "/systems/nova-dc02/", { waitUntil: "networkidle" });
  const fig = p.locator("figure.machine-map").first();
  const fit = await level(fig);
  assert(fit < 100 && fit >= 60, "phone opens fitted at a legible scale, got " + fit);
  await fig.locator("[data-mm-in]").click(); await fig.locator("[data-mm-in]").click();
  assert(await level(fig) > fit);
  assert(await fig.locator(".mm-scroll").evaluate((s) => s.scrollWidth > s.clientWidth + 20), "zoomed map can be panned");
  await fig.locator("[data-mm-fit]").click();
  assert.equal(await level(fig), fit);
  assert(await fig.locator("[data-mm-out]").isDisabled(), "cannot zoom out past the whole map");
  await p.close();
});

await step("Drag pans without navigating; a click or tap opens the canonical machine page", async () => {
  const d = await desk();
  await d.goto(host + "/systems/nova-dc02/", { waitUntil: "networkidle" });
  const fig = d.locator("figure.machine-map").first();
  for (let i = 0; i < 3; i++) await fig.locator("[data-mm-in]").click();
  const scroll = fig.locator(".mm-scroll"); await scroll.scrollIntoViewIfNeeded();
  const card = fig.locator('[data-mm-canvas] a[data-node="dc1"]');
  const box = await card.boundingBox();
  const before = await scroll.evaluate((s) => s.scrollLeft);
  await d.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await d.mouse.down();
  await d.mouse.move(box.x + box.width / 2 - 120, box.y + box.height / 2, { steps: 6 }); await d.mouse.up();
  await d.waitForTimeout(150);
  assert.equal(new URL(d.url()).pathname, "/systems/nova-dc02/", "a drag must not navigate");
  assert.notEqual(await scroll.evaluate((s) => s.scrollLeft), before, "drag pans the zoomed map");
  await card.click();
  await d.waitForURL(host + "/systems/nova-dc01/");
  await d.close();
  const p = await phone();
  await p.goto(host + "/systems/nova-dc02/", { waitUntil: "networkidle" });
  const t = p.locator('figure.machine-map [data-mm-canvas] a[data-node="dc1"]');
  await t.scrollIntoViewIfNeeded(); await t.tap();
  await p.waitForURL(host + "/systems/nova-dc01/");
  await p.close();
});

await step("Two-finger pinch and the keyboard zoom the map", async () => {
  const p = await phone();
  await p.goto(host + "/systems/nova-prox01/", { waitUntil: "networkidle" });
  const fig = p.locator("figure.machine-map").first();
  const scroll = fig.locator(".mm-scroll"); await scroll.scrollIntoViewIfNeeded();
  const fit = await level(fig);
  await scroll.evaluate((s) => {
    const r = s.getBoundingClientRect(), cy = r.top + 80, cx = r.left + r.width / 2;
    const ev = (type, id, x) => s.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: "touch", clientX: x, clientY: cy, bubbles: true }));
    ev("pointerdown", 11, cx - 30); ev("pointerdown", 12, cx + 30);
    for (let k = 1; k <= 6; k++) { ev("pointermove", 11, cx - 30 - k * 10); ev("pointermove", 12, cx + 30 + k * 10); }
    ev("pointerup", 11, cx - 90); ev("pointerup", 12, cx + 90);
  });
  assert(await level(fig) > fit + 20, "pinch zooms in");
  await fig.locator("[data-mm-fit]").click();
  await scroll.focus();
  await p.keyboard.press("+");
  assert(await level(fig) > fit, "+ key zooms in");
  await p.keyboard.press("0");
  assert.equal(await level(fig), fit, "0 key fits");
  await p.close();
});

await step("Fullscreen fills the viewport, keeps focus, Escape exits and returns focus", async () => {
  for (const make of [desk, phone]) {
    const p = await make();
    await p.goto(host + "/systems/nova-dc02/", { waitUntil: "networkidle" });
    const fig = p.locator("figure.machine-map").first();
    const btn = fig.locator("[data-mm-expand]");
    await btn.click();
    const v = fig.locator(".mm-viewer");
    assert(await v.evaluate((x) => x.classList.contains("is-fullscreen")));
    const box = await v.boundingBox(); const vp = p.viewportSize();
    assert(box.width >= vp.width - 1 && box.height >= vp.height - 1, "fullscreen covers the viewport");
    assert.match(await btn.innerText(), /Exit fullscreen/);
    assert(await btn.evaluate((b) => b === document.activeElement));
    assert.equal(await v.getAttribute("role"), "dialog");
    await dcPair(p, fig);
    await p.keyboard.press("Escape");
    assert(!(await v.evaluate((x) => x.classList.contains("is-fullscreen"))));
    assert(await btn.evaluate((b) => b === document.activeElement), "focus returns to the control");
    assert.equal(await p.evaluate(() => getComputedStyle(document.documentElement).overflow), "visible", "page scroll restored");
    await p.close();
  }
});

await step("Several maps on one page: unique ids and independent controls", async () => {
  for (const r of ["/recovery/", "/systems/nova-fw01/"]) {
    const p = await desk();
    await p.goto(host + r, { waitUntil: "networkidle" });
    const ids = await p.locator("figure.machine-map").evaluateAll((f) => f.map((x) => x.id));
    assert(ids.length >= 2, r + " has one map");
    assert.equal(new Set(ids).size, ids.length, r + " duplicate map ids");
    // Every id a map viewer creates is unique on the page (other pre-existing page ids are checked elsewhere).
    const all = await p.locator("[id]").evaluateAll((e) => e.map((x) => x.id));
    const mapIds = await p.locator("figure.machine-map [id], figure.machine-map").evaluateAll((e) => e.map((x) => x.id).filter(Boolean));
    for (const id of mapIds) assert.equal(all.filter((x) => x === id).length, 1, r + " duplicate map id " + id);
    const [a, b] = [p.locator("figure.machine-map").nth(0), p.locator("figure.machine-map").nth(1)];
    const lb = await level(b);
    await a.locator("[data-mm-in]").click(); await a.locator("[data-mm-in]").click();
    assert(await level(a) > 100);
    assert.equal(await level(b), lb, "changing one map moved another");
    await a.locator("[data-mm-expand]").click();
    assert(!(await b.locator(".mm-viewer").evaluate((x) => x.classList.contains("is-fullscreen"))));
    await p.keyboard.press("Escape");
    await p.close();
  }
});

await step("Planned components in a focused map show their note and never navigate", async () => {
  const p = await phone();
  await p.goto(host + "/capabilities/devops/", { waitUntil: "networkidle" });
  const node = p.locator("figure.machine-map button.node.unbuilt").first();
  assert.equal(await p.locator("figure.machine-map a.node.planned, figure.machine-map a.node.unbuilt").count(), 0, "a planned node is a link");
  await node.scrollIntoViewIfNeeded(); await node.tap();
  assert.equal(await node.getAttribute("aria-expanded"), "true");
  assert(await node.locator(".planned-note").isVisible(), "planned note shown");
  assert.match(await node.locator(".planned-note").innerText(), /not yet (been )?built/);
  assert.equal(new URL(p.url()).pathname, "/capabilities/devops/");
  await p.close();
});

await step("MAP-02: one standalone map; /map/ forwards with its selection and hash", async () => {
  const p = await desk();
  await p.goto(host + "/map/?focus=nova-files01");
  await p.waitForURL(host + "/infrastructure/?focus=nova-files01"); await p.waitForLoadState("networkidle");
  assert(await p.locator('#diagram [data-node="files"]').evaluate((e) => e.classList.contains("emphasized")), "focus kept");
  await p.goto(host + "/map/?view=dependencies&scenario=identity#map-panel");
  await p.waitForURL(host + "/infrastructure/?view=dependencies&scenario=identity#map-panel"); await p.waitForLoadState("networkidle");
  assert.equal(await p.locator("#dependency").inputValue(), "identity");
  assert.equal(await p.locator("h1").count(), 1);
  // Without JavaScript the old page still offers a working link and refreshes to the map.
  const raw = await (await fetch(host + "/map/")).text();
  assert(/http-equiv="refresh" content="0; url=\/infrastructure\/"/.test(raw) && /<link rel="canonical" href="\/infrastructure\/"/.test(raw) && /noindex/.test(raw));
  for (const r of ["/explore/", "/company/", "/areas/control-room/"]) assert(/url=\/infrastructure\//.test(await (await fetch(host + r)).text()), r + " should point straight at /infrastructure/");
  // Navigation, search and sitemap only offer the survivor.
  await p.goto(host + "/", { waitUntil: "networkidle" });
  assert.equal(await p.locator('header a[href="/map/"]').count(), 0);
  assert(await p.locator('header a[href="/infrastructure/"]').count() >= 1);
  const sm = await (await fetch(host + "/sitemap.xml")).text();
  assert(!/\/map\/<\/loc>/.test(sm) && /\/infrastructure\/<\/loc>/.test(sm));
  await p.goto(host + "/search/", { waitUntil: "networkidle" });
  const s = p.locator("input[type=search]").first(); await s.fill("infrastructure map"); await p.waitForTimeout(300);
  const hrefs = await p.locator("main a:visible").evaluateAll((a) => a.map((x) => x.getAttribute("href")));
  assert(!hrefs.some((h) => h && /^\/map\//.test(h)), "search offers /map/");
  await p.close();
});

await browser.close();
if (errors.length) { console.error("FOCUSED MAP QA FAILED: " + errors.join(", ")); process.exit(1); }
console.log(`All focused-map and map-URL checks PASS (${passed} steps).`);
