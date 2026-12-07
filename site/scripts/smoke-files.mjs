// Step 7 (v2 §7): the departmental share catalogue, the full permission catalogue, the five extended file
// technology pages (SMB, NTFS permissions, DFS, Shadow Copies, Windows Server Backup), FILES01 storage and the
// central recovery architecture. Runs against the local production preview. Checks every share row and its
// Moyo access chain, all 100 permission entries with search/filters/deep links, every recovery mechanism with
// its eight fields, the five stories and their honest status, that the planned backup server is never shown as
// built, every old file/learning/service URL landing on its exact page or anchor, phone use in light and dark,
// prose without CR IDs or dates, and that no built page still links through a redirected file page.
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
const shot = async (p, name, loc) => { if (!shots) return; await (loc ?? p).screenshot({ path: join(shots, name + ".png") }); };
const noOverflow = async (p, label) => assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), label + " overflows");
const isOpen = (p, sel) => p.locator(sel).evaluate((e) => e.open === true);
// Visible text without code, journal/source links and literal recorded names: no CR IDs or calendar dates.
const prose = (p) => p.evaluate(() => { const m = document.querySelector("main").cloneNode(true); m.querySelectorAll("code,pre,script,style,.dc-records,.mx-links a,.xf-evidence a,.files01-document-images,figure figcaption,.ev-source").forEach((e) => e.remove()); return m.textContent; });
const CR = /\bCR-(\d{3}|A)\b/;
const DATE = /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}\b|\b\d{1,2}\s+(January|February|March|April|May|June|July|August|September|October|November|December)\b/;
const shares = ["it", "finance", "hr", "management", "sales"];
const mechanisms = ["shadow-copies", "wsb-files", "wsb-system-state", "proxmox-snapshots", "proxmox-archives", "pfsense-config", "gpo-toolkit", "independent-media", "ad-replication", "ad-recycle-bin", "console"];
const stories = { "recover-document": "Recorded test", "recover-from-backup": "Recorded test", "recover-vm": "Not tested", "recover-config-access": "Recorded test", "host-loss": "Not tested" };
const techPages = ["/learn/smb/", "/files/permissions/", "/files/dfs/", "/files/shadow-copies/", "/files/backup/"];

await step("Share catalogue: five department rows and the namespace and built-in shares, every field", async () => {
  const p = await page(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(host + "/files/", { waitUntil: "networkidle" });
  assert.equal(await p.locator("h1").count(), 1);
  assert.deepEqual(await p.locator("[data-share-row]").evaluateAll((r) => r.map((x) => x.id)), [...shares.map((s) => "share-" + s), "share-namespace", "share-admin"]);
  for (const s of shares) {
    const row = p.locator("#share-" + s); const text = await row.textContent();
    for (const label of ["Purpose", "Paths", "Mapped drive", "Group chain", "Share permissions", "Folder permissions", "Inheritance", "Protection", "Recorded results", "Source"]) assert(text.includes(label), s + " lacks " + label);
    assert(text.includes("\\\\nova.corp\\shares\\"), s + " company path");
    assert(text.includes("D:\\NovaData\\"), s + " folder path");
    assert(await row.locator('a[href*="/files/permissions/technical/#ace-"]').count() >= 4, s + " links its exact entries");
    assert(/Recorded test|Not recorded/.test(text), s + " results carry a status");
  }
  assert.match(await p.locator("#share-finance").textContent(), /DL_FS_Finance_FullControl/);
  assert.match(await p.locator("#share-admin").textContent(), /ADMIN\$, B\$, C\$, D\$, IPC\$/);
  // Member tests for Finance, HR, Management and Sales are not recorded and must not be shown as tests.
  for (const s of ["finance", "hr", "management", "sales"]) assert.match(await p.locator("#share-" + s).textContent(), /Not recorded.*not a test/s, s + " has no invented member test");
  for (const id of ["moyo-it", "moyo-other", "no-drive"]) assert(await p.locator("#" + id).count(), id + " story");
  assert(await p.locator("#where-it-fits ~ .machine-map, #where-it-fits + .machine-map").count() >= 1, "focused map");
  assert.deepEqual(errs, []);
  await shot(p, "01-files-overview");
  await p.close();
});

await step("Moyo's access chain: account → IT row → exact entries → group pages", async () => {
  const p = await page();
  await p.goto(host + "/people/moyo/", { waitUntil: "networkidle" });
  await p.locator("#allowed-and-denied").getByRole("link", { name: "IT folder", exact: true }).click();
  await p.waitForURL(/\/files\/#share-it$/); assert(await isOpen(p, "#share-it"));
  const row = p.locator("#share-it");
  const chain = await row.textContent();
  for (const s of ["IT_Users", "DL_FS_IT_Modify", "Z:", "8 of 8 steps passed", "explicit Deny"]) assert(chain.includes(s), "IT row lacks " + s);
  await shot(p, "02-moyo-it-row", row);
  await row.getByRole("link", { name: "IT_Users" }).first().click();
  await p.waitForURL(/\/groups\/it-users\/$/);
  await p.goto(host + "/files/#share-it", { waitUntil: "networkidle" });
  const ace = row.locator('a[href*="/files/permissions/technical/#ace-"]').first();
  const target = (await ace.getAttribute("href")).split("#")[1];
  await ace.click();
  await p.waitForURL(new RegExp("/files/permissions/technical/#" + target + "$"));
  assert(await p.locator("#" + target).isVisible(), "entry visible");
  assert(await p.locator("#" + target).evaluate((e) => e.closest("details").open));
  await p.goto(host + "/files/#share-finance", { waitUntil: "networkidle" });
  assert.match(await p.locator("#share-finance").textContent(), /Moyo \(IT\) was denied Finance/);
  await p.close();
});

await step("Permission catalogue: all 100 entries, search, layer and inheritance filters, ?q=, deep links", async () => {
  const p = await page();
  await p.goto(host + "/files/permissions/technical/", { waitUntil: "networkidle" });
  const rows = p.locator("[data-acl-row]");
  assert.equal(await rows.count(), 100);
  assert.equal(await p.locator('[data-acl-row][data-layer="SMB"]').count(), 27);
  assert.equal(await p.locator('[data-acl-row][data-layer="NTFS"]').count(), 73);
  assert.equal(new Set(await rows.evaluateAll((r) => r.map((x) => x.id))).size, 100, "unique entry anchors");
  assert.equal(await p.locator("#smb [data-acl-group]").count(), 11, "11 shares");
  assert.equal(await p.locator("#ntfs [data-acl-group]").count(), 14, "14 folders");
  assert.match(await p.locator("[data-acl-count]").innerText(), /^100 entries$/);
  await p.click('[data-acl-layer="SMB"]');
  assert.equal(await p.locator("[data-acl-row]:not([hidden])").count(), 27);
  assert.match(await p.locator("[data-acl-count]").innerText(), /27 of 100/);
  await p.click('[data-acl-layer="NTFS"]'); await p.click('[data-acl-inh="inherited"]');
  const inh = await p.locator("[data-acl-row]:not([hidden])").count();
  assert(inh > 0 && inh < 73, "inherited filter narrows");
  assert.equal(await p.locator('[data-acl-row][data-inh="explicit"]:not([hidden])').count(), 0);
  await p.click('[data-acl-layer="all"]'); await p.click('[data-acl-inh="all"]');
  await p.fill("[data-acl-search]", "zzzz-no-match");
  assert(await p.locator("[data-acl-empty]").isVisible()); await p.click("[data-acl-reset]");
  assert.equal(await p.locator("[data-acl-row]:not([hidden])").count(), 100);
  await p.fill("[data-acl-search]", "finance fullcontrol");
  const ff = await p.locator("[data-acl-row]:not([hidden])").count(); assert(ff >= 2 && ff < 10, "search narrows to the Finance FullControl entries (" + ff + ")");
  await shot(p, "03-acl-search");
  await p.goto(host + "/files/permissions/technical/?q=Authenticated", { waitUntil: "networkidle" });
  assert.equal(await p.inputValue("[data-acl-search]"), "Authenticated");
  assert(await p.locator("[data-acl-row]:not([hidden])").count() < 100);
  // A deep link opens its group even when the visitor arrives with a filter.
  await p.goto(host + "/files/permissions/technical/?q=Finance#scope-novadata-it", { waitUntil: "networkidle" });
  assert(await isOpen(p, "#scope-novadata-it")); assert(await p.locator("#scope-novadata-it").isVisible());
  await p.goto(host + "/files/permissions/technical/#smb", { waitUntil: "networkidle" });
  assert(await p.locator("#smb").isVisible());
  await p.close();
});

await step("Extended technology pages: template, map, stories, checks, walkthrough, evidence", async () => {
  const p = await page();
  for (const path of techPages) {
    const errs = []; p.removeAllListeners("pageerror"); p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(host + path, { waitUntil: "networkidle" });
    assert.equal(await p.locator("h1").count(), 1, path);
    for (const id of ["what", "where-it-fits", "how-it-works", "in-nova-corp", "inside", "checks", "related", "journals"]) assert(await p.locator("#" + id).count(), path + " #" + id);
    assert(await p.locator(".machine-map").count() >= 1, path + " map");
    assert(await p.locator("[data-service-walkthrough]").count() === 1, path + " walkthrough");
    assert(await p.locator('img[src*="/pdf-evidence/"]').count() >= 1, path + " recorded screenshots");
    assert(await p.locator(".mx-checks .mx-row").count() >= 3, path + " checks");
    assert.deepEqual(errs, [], path);
  }
  await p.goto(host + "/files/dfs/", { waitUntil: "networkidle" });
  assert.match(await p.locator("main").textContent(), /Set-DfsnFolderTarget/);
  await p.goto(host + "/files/backup/", { waitUntil: "networkidle" });
  const b = await p.locator("main").textContent();
  for (const s of ["22:00", "23:00", "NovaBackup", "NovaDCBackup", "System State"]) assert(b.includes(s), "backup page " + s);
  await p.close();
});

await step("FILES01 storage row has the volume table and the backup-disk relationship", async () => {
  const p = await page();
  await p.goto(host + "/systems/nova-files01/#storage", { waitUntil: "networkidle" });
  assert(await isOpen(p, "#storage"));
  const t = await p.locator("#storage").textContent();
  for (const s of ["63.15 GiB", "34.39 GiB", "59.98 GiB", "59.49 GiB", "99.98 GiB", "97.98 GiB", "same physical host"]) assert(t.includes(s), "storage " + s);
  await shot(p, "04-files01-storage", p.locator("#storage"));
  await p.close();
});

await step("Recovery architecture: host boundary, every mechanism with its eight fields, no invented backup host", async () => {
  const p = await page(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(host + "/recovery/", { waitUntil: "networkidle" });
  assert.equal(await p.locator("h1").count(), 1);
  const map = p.locator("#architecture ~ .machine-map").first();
  assert(await map.count(), "architecture map");
  for (const n of ["external", "prox", "dc1", "dc2", "files", "localbackup", "fw"]) assert(await map.locator('[data-node="' + n + '"]').count(), "map node " + n);
  assert.equal(await map.locator('[data-node="bkp"]').count(), 0, "planned backup server not drawn");
  assert.match(await map.textContent(), /Outside the physical host/);
  assert.match(await map.textContent(), /no separate backup server, NAS, offsite replica or second site/);
  assert.deepEqual(await p.locator("[data-mechanism]").evaluateAll((r) => r.map((x) => x.id)), mechanisms);
  for (const id of mechanisms) {
    const t = await p.locator("#" + id).textContent();
    for (const f of ["Source", "Protects", "Target", "Frequency", "Retention", "Recovery method", "Observed result", "Limitation"]) assert(t.includes(f), id + " lacks " + f);
  }
  const all = await p.locator("main").textContent();
  assert(!/NOVA-BKP01/.test(all), "planned backup server named on the recovery page");
  assert(!/\bRTO\b[^.]*\d+\s*(min|hour)|\bRPO\s*(of|is|=)\s*\d/i.test(all), "no RTO/RPO claimed");
  assert.match(await p.locator("#proxmox-archives").textContent(), /Seven archive entries.*five of VM 100, two of VM 101/);
  assert.match(await p.locator("#independent-media").textContent(), /XTS-AES 128/);
  assert.match(await p.locator("#independent-media").textContent(), /not that the archive restores/);
  for (const [id, status] of Object.entries(stories)) { assert(await p.locator("#" + id).count(), id); assert.match(await p.locator("#" + id).textContent(), new RegExp(status), id + " status"); }
  assert.equal(await p.locator("#gaps ~ ul li, #gaps + ul li").count(), 10, "ten gaps");
  for (const k of ["Snapshot", "Backup", "Archive", "Independent copy", "Replication", "Restore"]) assert(await p.locator("#kinds ~ dl dt", { hasText: new RegExp("^" + k + "$") }).count(), "kind " + k);
  assert.equal(await p.locator("#checks ~ .mx-checks .mx-row").count(), 10);
  assert.deepEqual(errs, []);
  await shot(p, "05-recovery-architecture", map);
  await p.goto(host + "/recovery/#independent-media", { waitUntil: "networkidle" });
  assert(await isOpen(p, "#independent-media"));
  await shot(p, "06-recovery-independent-media", p.locator("#independent-media"));
  await p.close();
});

await step("Every Step 7 legacy URL lands on its exact page or open anchor", async () => {
  const p = await page();
  const cases = [
    ...shares.map((s) => ["files/shares/" + s + "/", "/files/#share-" + s, "#share-" + s]),
    ["files/volumes/", "/systems/nova-files01/#storage", "#storage"],
    ["learn/ntfs/", "/files/permissions/"], ["learn/dfs/", "/files/dfs/"], ["learn/shadow-copy/", "/files/shadow-copies/"],
    ["services/dfs/", "/files/dfs/"], ["services/shadow-copies/", "/files/shadow-copies/"], ["services/smb-ntfs/", "/learn/smb/"],
    ["services/windows-server-backup/", "/files/backup/"], ["services/proxmox-backups/", "/systems/nova-prox01/#vm-backups", "#vm-backups"],
  ];
  for (const [from, to, open] of cases) {
    const c = classifyRoute(from); assert.equal(c.type, "redirect", from); assert.equal("/" + c.target, to, from + " registry target");
    await p.goto(host + "/" + from, { waitUntil: "networkidle" });
    await p.waitForURL(host + to);
    if (open) assert(await isOpen(p, open), from + " opens " + open);
  }
  for (const r of ["files/", "files/permissions/", "files/permissions/technical/", "files/dfs/", "files/shadow-copies/", "files/backup/", "learn/smb/", "recovery/"]) assert.equal(classifyRoute(r).type, "canonical", r);
  await p.close();
});

await step("Phone light and dark: no overflow, rows open, filters work", async () => {
  for (const [w, s] of [[390, "light"], [360, "dark"]]) {
    const p = await page(w, s);
    for (const path of ["/files/", "/files/permissions/technical/", ...techPages, "/recovery/", "/systems/nova-files01/"]) { await p.goto(host + path, { waitUntil: "networkidle" }); await noOverflow(p, path + " " + w); }
    await p.goto(host + "/files/", { waitUntil: "networkidle" });
    await p.locator("#share-hr > summary").tap(); assert(await isOpen(p, "#share-hr")); await noOverflow(p, "share-hr open " + w);
    await p.goto(host + "/files/permissions/technical/", { waitUntil: "networkidle" });
    await p.click('[data-acl-layer="SMB"]'); assert.equal(await p.locator("[data-acl-row]:not([hidden])").count(), 27);
    await noOverflow(p, "acl filtered " + w);
    await p.goto(host + "/recovery/#console", { waitUntil: "networkidle" });
    assert(await isOpen(p, "#console")); await noOverflow(p, "console open " + w);
    await shot(p, (s === "dark" ? "07-phone-dark" : "08-phone-light") + "-recovery-console");
    await p.close();
  }
});

await step("Visitor prose has no CR IDs or calendar dates", async () => {
  const p = await page();
  for (const path of ["/files/", "/files/permissions/technical/", ...techPages, "/recovery/"]) {
    await p.goto(host + path, { waitUntil: "networkidle" });
    const t = await prose(p);
    assert(!CR.test(t), path + " CR ID in prose: " + (t.match(CR) || [])[0]);
    assert(!DATE.test(t), path + " date in prose: " + (t.match(DATE) || [])[0]);
  }
  await p.close();
});

await step("No built page links through a redirected file page", async () => {
  const gone = /href="\/(files\/shares\/[a-z]+\/|files\/volumes\/|learn\/(ntfs|dfs|shadow-copy)\/|services\/(dfs|shadow-copies|smb-ntfs|windows-server-backup|proxmox-backups)\/)"/;
  const bad = [];
  const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const f = join(d, e.name);
    if (e.isDirectory()) { if (!/^(reference|journals|pdf-journals|journal-archive)$/.test(e.name) || d !== dist) walk(f); }
    else if (e.name === "index.html") { const h = readFileSync(f, "utf8"); if (/http-equiv="refresh"/.test(h)) continue; const m = h.replace(/<script[\s\S]*?<\/script>/g, "").match(gone); if (m) bad.push(f.replace(dist, "/") + " → " + m[0]); } } };
  walk(dist);
  assert.deepEqual(bad, []);
});

await step("Final correction FILE-01 and REC-01/02: scoped group wording, two separate stale-backup events, unique evidence ids", async () => {
  const raw = (r) => readFileSync(join(dist, r, "index.html"), "utf8");
  const text = (r) => raw(r).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/&#39;|&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
  for (const r of ["files", "files/permissions"]) { const t = text(r); assert(t.includes("rather than to each person"), r); assert(!/never to (individual people|one person)/.test(t), r + " absolute wording"); }
  // The earlier 48.82-hour alert and the later 56.94-hour gap are told as two events, earlier first.
  for (const r of ["systems/nova-dc01", "files/backup", "capabilities/monitoring", "recovery"]) {
    const t = text(r), a = t.indexOf("48.82"), b = t.indexOf("56.94");
    assert(a >= 0 && b > a, r + ": both events, earlier first");
    assert(/three (recovery |catalogue )?versions/.test(t) && /seven|7/.test(t), r + ": three versions against seven");
    assert(!/(most recent|latest|last recorded) check[^.:]{0,40}48\.82/.test(t), r + ": 48.82 not called the latest check");
  }
  assert(text("files/backup").includes("does not attribute it to the same cause"), "second cause not asserted");
  // The original incident keeps its 48.82-hour title and source.
  assert(text("incidents/dc-backup-stale").includes("48.82 hours old"));
  // Both original records are linked from DC01.
  const dc = raw("systems/nova-dc01");
  assert(dc.includes("journals/CR-012_Windows_Server_Backup_and_Recovery_Journal/#page-31") && dc.includes("journals/Journal-CR-016/#page-42"));
  // Every id on the recovery and file pages is unique; the first copy keeps the plain evidence anchor.
  for (const r of ["recovery", "systems/nova-dc01", "files/backup", "files/permissions", "capabilities/recovery", "capabilities/monitoring"]) {
    const ids = [...raw(r).matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(ids.filter((x, i) => ids.indexOf(x) !== i), [], r + " duplicate ids");
  }
  assert(raw("recovery").includes('id="ev-backup-sha256-match"') && raw("recovery").includes('id="ev-backup-sha256-match-2"'));
  // Recovery limits are kept.
  const rec = text("recovery");
  for (const s of ["No RTO or RPO has been measured", "No System State or domain controller restore has been tested", "verified by hash only, not restored", "continuity, not a backup", "A dedicated backup server is only on the roadmap"]) assert(rec.includes(s), "recovery: " + s);
  const p = await page();
  await p.goto(host + "/systems/nova-dc01/#protect-directory", { waitUntil: "networkidle" });
  for (const f of ["31-dc-backup-alert", "35-dc-backup-recovered"]) {
    const img = p.locator(`#protect-directory img[src*="${f}"]`);
    assert.equal(await img.count(), 1, f);
    await p.locator("#protect-directory .mx-proof > summary").first().click().catch(() => {});
    await img.scrollIntoViewIfNeeded(); assert(await img.evaluate((i) => i.complete && i.naturalWidth > 0), f + " loads");
  }
  await p.close();
});

await browser.close();
if (errors.length) { console.error("FILES QA FAILED: " + errors.join(", ")); process.exit(1); }
console.log(`All file service and recovery checks PASS (${passed} steps; 7 share rows, 100 permission entries, 5 technology pages, 11 recovery mechanisms, 5 stories). Automated; a person still needs to read each entry.`);
