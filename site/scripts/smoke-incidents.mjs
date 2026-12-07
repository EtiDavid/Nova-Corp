// Step 9 (v2 §9): every Home Lab Incident page, against the local production preview.
// Checks the common structure (Problem, Investigation, Root cause, Solution, Validation, Lessons, Engineering journal,
// Related) in order, one H1, an evidence-backed type badge, numbered steps with recorded commands and results, no maps,
// simulators or new illustrations, one complete-journal link, screenshots that open full size, CR IDs only in the
// journal links and evidence source lines, the library filters, and phone light/dark use.
import assert from "node:assert/strict";
import { readdirSync, existsSync, readFileSync } from "node:fs";
import { chromium } from "playwright-core";
const host = process.env.HOST || "http://127.0.0.1:4321";
const dist = new URL("../dist/", import.meta.url).pathname;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ["--no-sandbox"] });
const errors = []; let passed = 0;
async function step(name, fn) { try { await fn(); passed++; console.log("PASS " + name); } catch (e) { console.error("FAIL " + name + "\n" + e.stack); errors.push(name); } }
const page = (w = 1440, scheme = "light") => browser.newPage({ viewport: { width: w, height: w < 700 ? 844 : 900 }, colorScheme: scheme, isMobile: w < 700, hasTouch: w < 700 });
const routes = readdirSync(dist + "incidents").filter((d) => existsSync(`${dist}incidents/${d}/index.html`) && !/http-equiv="refresh"/.test(readFileSync(`${dist}incidents/${d}/index.html`, "utf8"))).map((d) => `/incidents/${d}/`).concat(["/case-studies/acl/", "/case-studies/console/"]);
const TYPES = ["Unplanned", "Planned test", "Blind fault injection", "Tabletop (not performed)"];
const ORDER = ["problem", "investigation", "cause", "solution", "validation", "lessons", "journal", "related"];

await step(`All ${routes.length} incident pages share one structure`, async () => {
  assert(routes.length >= 27, "expected every incident and both case studies, got " + routes.length);
  const p = await page(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  for (const r of routes) {
    await p.goto(host + r, { waitUntil: "networkidle" });
    assert.equal(await p.locator("h1").count(), 1, r);
    assert(TYPES.includes(await p.locator("[data-incident-type-label]").innerText()), r + " type");
    assert((await p.locator("[data-incident-status]").innerText()).trim().length > 5, r + " status");
    const ids = await p.locator("article.inc-page h2").evaluateAll((h) => h.map((x) => x.id));
    assert.deepEqual(ids, ORDER, r + " sections " + ids.join(","));
    for (const id of ["problem", "cause", "solution", "validation", "lessons"]) {
      const text = await p.locator(`#${id}`).evaluate((h) => { let t = "", n = h.nextElementSibling; while (n && n.tagName !== "H2") { t += n.textContent; n = n.nextElementSibling; } return t.trim(); });
      assert(text.length > 20, `${r} #${id} is empty`);
    }
    const tabletop = (await p.locator("article").getAttribute("data-incident-type")) === "tabletop";
    const steps = p.locator("[data-step]");
    if (tabletop) { assert.equal(await steps.count(), 0); assert.match(await p.locator("#investigation").innerText(), /Proposed response/); assert.match(await p.locator("article").innerText(), /Not performed/); }
    else {
      assert(await steps.count() >= 1, r + " has no steps");
      for (let i = 0; i < await steps.count(); i++) assert.match(await steps.nth(i).locator("h3").innerText(), new RegExp("^Step " + (i + 1) + " — \\S"), r);
      assert(await p.locator("[data-step] .inc-actual").count() >= 1, r + " no recorded actual result");
    }
    assert.equal(await p.locator(".incident-master-journal").count(), 1, r + " complete journal link");
    for (const gone of [".machine-map", "#nl-inc", "[data-access-simulator]", "[data-service-flow]", ".xf", ".v20", ".map-card", "svg.lines"]) assert.equal(await p.locator("article " + gone).count(), 0, r + " has " + gone);
    assert(await p.locator("[data-related-group]").count() >= 1, r + " related");
  }
  assert.deepEqual(errs, []);
  await p.close();
});

await step("Recorded commands, expected and actual results stay verbatim on the key investigations", async () => {
  const p = await page();
  const want = {
    "/incidents/wireguard-handshake/": ["Capture WAN UDP 51820", "pfctl -vvsr", "sockstat -4 -l", "wg show"],
    "/incidents/backup-target-unavailable/": ["Get-Disk -Number 2", "Get-FileHash", "79FCAD43C927A5B19FB820E3E0BD9EE829083769AD2BE5E487C425B7820332E5"],
    "/incidents/fileserver-subnet/": ["Get-NetIPAddress", "Get-NetRoute", "tcpdump", "/32", "/24"],
    "/incidents/dns-client-outage/": ["Get-DnsClientServerAddress", "192.0.2.53", "Test-NetConnection"],
    "/incidents/file-permission-denial/": ["icacls", "DENY"],
    "/case-studies/console/": ["qm status 100", "400 not enough arguments", "were not captured"],
    "/case-studies/acl/": ["icacls 'C:\\NovaAdmin'", "No evidence of actual exploitation", "remain a separate open issue"],
  };
  for (const [r, phrases] of Object.entries(want)) {
    await p.goto(host + r, { waitUntil: "networkidle" });
    await p.evaluate(() => document.querySelectorAll("article details").forEach((d) => (d.open = true)));
    const t = await p.locator("article").innerText();
    for (const ph of phrases) assert(t.includes(ph), `${r} missing "${ph}"`);
  }
  await p.close();
});

await step("Earlier controller issue and later subnet issue stay separate and cross-linked", async () => {
  const p = await page();
  await p.goto(host + "/incidents/dc02-cannot-reach-dc01/", { waitUntil: "networkidle" });
  assert.match(await p.locator("[data-incident-status]").innerText(), /cause not proven/i);
  assert.match(await p.locator("#cause").evaluate((h) => h.parentElement.innerText), /unproven|cannot prove/i);
  assert.equal(await p.locator('#cause ~ * a[href="/incidents/fileserver-subnet/"]').count() >= 1, true);
  await p.goto(host + "/incidents/fileserver-subnet/", { waitUntil: "networkidle" });
  assert.match(await p.locator("#cause").evaluate((h) => h.parentElement.innerText), /\/32/);
  assert(await p.locator('#cause ~ * a[href="/incidents/dc02-cannot-reach-dc01/"]').count() >= 1);
  await p.close();
});

await step("Classifications follow the source records", async () => {
  const p = await page();
  const expect = { "dns-client-outage": "Planned test", "file-permission-denial": "Blind fault injection", "gpo-link-disabled": "Blind fault injection", "two-faults-one-symptom": "Blind fault injection", "dc01-outage": "Planned test", "backup-target-unavailable": "Planned test", "gpo-parent-lockdown": "Tabletop (not performed)", "fileserver-subnet": "Unplanned" };
  for (const [s, t] of Object.entries(expect)) { await p.goto(`${host}/incidents/${s}/`, { waitUntil: "networkidle" }); assert.equal(await p.locator("[data-incident-type-label]").innerText(), t, s); }
  await p.goto(host + "/case-studies/console/", { waitUntil: "networkidle" });
  assert.equal(await p.locator("[data-incident-type-label]").innerText(), "Planned test");
  assert.match(await p.locator("#lessons").evaluate((h) => h.parentElement.innerText), /not a physical-host recovery|single point of failure/);
  await p.close();
});

await step("Screenshots are original evidence: captioned, sourced and open full size", async () => {
  const p = await page();
  await p.goto(host + "/incidents/backup-target-unavailable/", { waitUntil: "networkidle" });
  const img = p.locator('[data-step] img[src*="/pdf-evidence/backup-sha256-match.jpg"]');
  assert.equal(await img.count(), 1);
  await img.scrollIntoViewIfNeeded(); await img.evaluate(async (el) => { if (!el.complete || !el.naturalWidth) await el.decode(); });
  assert(await img.evaluate((el) => el.naturalWidth > 0));
  const fig = img.locator("xpath=ancestor::figure[1]");
  assert.match(await fig.innerText(), /Source: .*page \d+/);
  const full = await fig.locator("a", { hasText: "Open full size" }).getAttribute("href");
  assert.equal((await p.request.get(host + full)).status(), 200);
  await p.goto(host + "/case-studies/console/", { waitUntil: "networkidle" });
  const proof = p.locator("[data-step] .journal-proof img").first(); await proof.scrollIntoViewIfNeeded();
  assert.equal((await p.request.get(host + await proof.getAttribute("src"))).status(), 200);
  await p.goto(host + "/incidents/wireguard-handshake/", { waitUntil: "networkidle" });
  const figs = p.locator(".incident-journal-figures");
  assert.equal(await figs.evaluate((d) => d.open), false, "journal drawings stay closed and labelled");
  assert.match(await figs.textContent(), /not.*screenshot/i);
  await p.close();
});

await step("CR IDs appear only in journal links and evidence source lines", async () => {
  const p = await page(); const bad = [];
  for (const r of routes) {
    await p.goto(host + r, { waitUntil: "networkidle" });
    const t = await p.evaluate(() => { const a = document.querySelector("article").cloneNode(true); a.querySelectorAll("code,pre,figcaption,.evsrc,#journal ~ *, details.inc-figures").forEach((e) => e.remove()); const j = a.querySelector("#journal"); if (j) { let n = j.parentElement; n.remove(); } return a.textContent; });
    const m = t.match(/\b(CR-\d{3}|CR-A|INC-CR\d+-\d+)\b/g);
    if (m) bad.push(r + ": " + [...new Set(m)].join(","));
  }
  // Exceptions: text copied verbatim from the public source analyses, and recorded object names.
  const allowed = [/proxmox-storage-pressure\/: CR-016$/, /missing-departmental-drive\/: CR-A$/, /firewall-management-exposure\/: CR-015,CR-016$/];
  assert.deepEqual(bad.filter((b) => !allowed.some((a) => a.test(b))), []);
  await p.close();
});

await step("Library: Home Lab Incidents, every record, type filter and search", async () => {
  const p = await page();
  await p.goto(host + "/incidents/", { waitUntil: "networkidle" });
  assert.equal(await p.locator("h1").innerText(), "Home Lab Incidents");
  const n = await p.locator("[data-case]").count();
  assert(n >= 27, "library lists " + n);
  const hrefs = await p.locator("[data-case] a").evaluateAll((a) => a.map((x) => x.getAttribute("href")));
  for (const r of routes) assert(hrefs.includes(r), "library missing " + r);
  await p.selectOption("#incident-kind", "Blind fault injection");
  assert.equal(await p.locator("[data-case]:visible").count(), 3);
  await p.selectOption("#incident-kind", "");
  await p.fill("#incident-search", "subnet");
  assert(await p.locator("[data-case]:visible").count() >= 1);
  assert(!/\bCR-\d{3}\b/.test(await p.locator(".cards").innerText()), "CR IDs in library cards");
  await p.close();
});

await step("Phone light and dark: no overflow, commands scroll inside their block", async () => {
  for (const [w, s] of [[390, "light"], [360, "dark"]]) {
    const p = await page(w, s);
    for (const r of routes) {
      await p.goto(host + r, { waitUntil: "networkidle" });
      await p.evaluate(() => document.querySelectorAll("article details").forEach((d) => (d.open = true)));
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), r + " overflows at " + w);
    }
    await p.close();
  }
});

await step("Final correction INC-01: every step has expected, actual and a recorded command or method; unproven causes are not headed as root cause", async () => {
  const bad = [];
  for (const slug of readdirSync(dist + "incidents", { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)) {
    const html = readFileSync(dist + "incidents/" + slug + "/index.html", "utf8");
    if (/http-equiv="refresh"/.test(html)) continue;
    const steps = html.split('<li class="inc-step"').slice(1).map((x) => x.split("</ol>")[0]);
    steps.forEach((x, i) => {
      const t = x.replace(/<[^>]+>/g, " ");
      if (!/Expected/.test(t)) bad.push(slug + " step " + (i + 1) + " expected");
      if (!/Actual|Observed/.test(t)) bad.push(slug + " step " + (i + 1) + " actual");
      if (!/<pre|Method|not recorded/.test(x)) bad.push(slug + " step " + (i + 1) + " command or method");
    });
    const status = (html.match(/data-incident-status>([\s\S]*?)<\/span>/) || [])[1] || "";
    const head = (html.match(/<h2 id="cause">([^<]*)/) || [])[1] || "";
    if (/cause not proven|unproven|no (policy )?root cause/i.test(status) && head !== "Finding (cause not proven)") bad.push(slug + " heading " + head);
    if (/data-mm-viewer/.test(html)) bad.push(slug + " has a map");
  }
  assert.deepEqual(bad, []);
});

await browser.close();
if (errors.length) { console.error("INCIDENT QA FAILED: " + errors.join(", ")); process.exit(1); }
console.log(`All Home Lab Incident checks PASS (${passed} steps; ${routes.length} pages). Automated; a person still needs to read each investigation against its journal.`);
