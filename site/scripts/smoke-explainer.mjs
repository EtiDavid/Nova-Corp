// Browser tests for the animated explainers: controls advance steps, reduced motion shows the final step, no overflow on phones.
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { chromium } from "playwright-core";
const host = "http://127.0.0.1:4347";
const bin = process.env.CHROME_PATH || execFileSync("which", ["google-chrome"]).toString().trim();
const server = spawn("npm", ["run", "preview", "--", "--host", "127.0.0.1", "--port", "4347"], { cwd: process.cwd(), stdio: "ignore" });
// Step 4: the animated Group Policy explainers (services/learn group-policy, workstation baseline) were removed with those pages;
// their facts are now the "How it works" steps on /policies/ and the GPO profiles (same decision as the Step 3 firewall explainer).
// Step 5: /services/dns/, /services/kerberos/, /services/replication/ and /learn/dns/ now redirect to the glossary or
// the Kerberos page (their animated walkthroughs retired, as in Step 4), so they are no longer explainer pages.
// Step 9: incident pages carry no walkthroughs (v2 §9.2: original evidence only); Step 10: the nested-virtualization
// explainer merged into NOVA-PROX01. The remaining explainers are on file, change and SMB pages.
const pages = [["/files/shadow-copies/", ["xf-recovery"]], ["/changes/CR-002/", ["xf-vlan"]], ["/changes/CR-015/", ["xf-fw"]], ["/files/dfs/", ["xf-dfs"]], ["/learn/smb/", ["xf-files"]], ["/files/", ["xf-share"]], ["/files/backup/", ["xf-recovery"]], ["/files/permissions/", ["xf-access"]], ["/recovery/", ["xf-recovery"]], ["/changes/CR-007/", ["xf-two-stage"]], ["/changes/CR-013/", ["xf-dc"]]];
let browser;
try {
  for (let n = 0; n < 60; n++) { try { if ((await fetch(host + "/")).ok) break; } catch {} await new Promise(r => setTimeout(r, 300)); }
  browser = await chromium.launch({ executablePath: bin, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  for (const [sys, ids] of pages) for (const id of ids) {
    const errors = [];
    for (const [w, reduce] of [[1280, "no-preference"], [320, "no-preference"], [390, "no-preference"], [1280, "reduce"]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, reducedMotion: reduce }); const p = await ctx.newPage(); p.on("pageerror", e => errors.push(e.message));
      await p.goto(`${host}${sys}`); const fig = p.locator("#" + id);
      const disclosure = p.locator("[data-service-walkthrough] > summary").first();
      if(await disclosure.count()) await disclosure.click();
      await fig.waitFor();
      const total = await fig.locator(".xf-text li").count() ? (await p.evaluate(i => (d => (d.scenarios.find(x => x.id === d.start) || d.scenarios[0]).steps.length)(JSON.parse(document.querySelector("#" + i + " .xf-data").textContent)), id)) : 0;
      assert.ok(total > 1, `${sys} has steps`);
      assert.equal(await fig.locator(".xf-dot").count(), total, `${sys} has one dot per step`);
      if (reduce === "reduce") { assert.match(await fig.locator(".xf-count").textContent(), new RegExp(`Step ${total} of ${total}`), `${sys} reduced motion shows the final step`); }
      else if (w === 1280) {
        assert.equal(await fig.locator('[data-act="play"]').count(), 0, "no play button");
        await fig.scrollIntoViewIfNeeded(); let n = 1;
        for (let t = 0; t < 40 && n < 2; t++) { await p.waitForTimeout(300); n = Number((await fig.locator(".xf-count").textContent()).match(/Step (\d+)/)[1]); }
        assert.ok(n >= 2, `${sys} autoplays on its own (step ${n})`);
        await p.click(`#${id} .xf-dot >> nth=0`); assert.match(await fig.locator(".xf-count").textContent(), /Step 1 of/, `${sys} dot jumps to step 1`);
        assert.equal(await fig.locator(".xf-pause").textContent(), "Pause", "clicking a dot keeps it playing");
        await p.click(`#${id} .xf-pause`); assert.equal(await fig.locator(".xf-pause").textContent(), "Resume", "pause button pauses");
        assert.ok((await fig.locator(".xf-say").textContent()).length > 10, "caption has words");
      }
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${sys} no page overflow at ${w}`);
      await ctx.close();
    }
    assert.deepEqual(errors, [], `${sys} page errors`); console.log("PASS", sys);
  }
} finally { await browser?.close(); server.kill(); }
