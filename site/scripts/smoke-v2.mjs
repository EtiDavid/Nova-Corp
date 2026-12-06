// Browser tests for the v2 pages. Tests real clicks and hit targets, not just screenshots.
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { chromium } from "playwright-core";

const host = "http://127.0.0.1:4344";
const bin = process.env.CHROME_PATH || execFileSync("which", ["google-chrome"]).toString().trim();
const server = spawn("npm", ["run", "preview", "--", "--host", "127.0.0.1", "--port", "4344"], { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"], shell: false });
let out = ""; server.stdout.on("data", b => out += b); server.stderr.on("data", b => out += b);
let browser; const errors = [];
const step = async (name, fn) => { await fn(); console.log("PASS", name); };
const page = async (opts = {}) => { const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...opts }); const p = await ctx.newPage(); p.on("pageerror", e => errors.push(e.message)); p.on("response", r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); }); p.on("console", m => { if (m.type() === "error" && !/status of 404|status of 4/.test(m.text())) errors.push("console: " + m.text()); }); return p; };
try {
  let ready = false;
  for (let n = 0; n < 60; n++) { try { if ((await fetch(host + "/")).ok) { ready = true; break; } } catch {} await new Promise(r => setTimeout(r, 300)); }
  if (!ready) throw Error("Preview server unavailable:\n" + out);
  browser = await chromium.launch({ executablePath: bin, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const d = await page({ colorScheme: "light" });

  await step("Project-first home, shared architecture and capability navigation", async () => {
    await d.goto(host + "/", {waitUntil:"networkidle"});
    assert.match(await d.locator("h1").innerText(), /An enterprise IT lab,\s*built from scratch/);
    assert.deepEqual(await d.locator(".nv-nav a:not(.nv-btn)").allInnerTexts(), ["Home","Infrastructure","Capabilities","Incidents","Roadmap","About me","Glossary","Search"]);
    assert.equal(await d.locator(".project-first > section").count(),4);
    assert.equal(await d.locator("#diagram [data-node]").count(),32);
    assert.equal(await d.locator("#case-cards .case").count(),6);
    assert.deepEqual(await d.locator("#case-cards .case-foot .mono").allTextContents(),["CR-004","CR-008","CR-014","CR-016","CR-011","CR-014"]);
    assert.equal(await d.locator("#cap-cards .cap-card").count(),11);
    assert.equal(await d.locator("#progress-count").innerText(),"16 / 37");
    await d.locator('[data-mode="network"]').click();
    assert(await d.locator("#map-panel").evaluate(e=>e.classList.contains("network-view")));
    await d.locator('[data-mode="dependencies"]').click();
    await d.locator("#dependency").selectOption("recovery");
    assert(await d.locator("#diagram .emphasized").count()>0);
    await d.locator('#diagram [data-node="dc1"]').click();
    await d.waitForURL(/\/capabilities\/identity\/#dc1$/);
    assert(await d.locator("#dc1").count());
    await d.goto(host+"/infrastructure/",{waitUntil:"networkidle"});
    await d.locator('#diagram [data-node="ansible"]').click();
    await d.waitForURL(/\/capabilities\/automation\/#ansible$/);
    assert.match(await d.locator("#ansible").innerText(),/Planned/i);
  });
  await step("Shared identity and networking simulation, real records and scope limits", async () => {
    await d.goto(host+"/capabilities/identity/",{waitUntil:"networkidle"});
    const sim=d.locator("[data-access-simulator]");
    assert.equal(await sim.locator("[data-map-device]:checked").inputValue(),"staff");
    assert.equal(await sim.locator(".sim-controls").count(),0);
    const employee=sim.locator("[data-map-employee]");
    await employee.selectOption("moyo");
    assert.match(await sim.locator('.sim-endpoint[data-selected="true"]').innerText(),/Moyo \/ IT/);
    const desktop=sim.locator("[data-sim-canvas]");
    assert.equal(await desktop.locator('[data-folder-card="it"]').getAttribute("data-folder-state"),"allowed");
    assert.equal(await desktop.locator('[data-folder-card="finance"]').getAttribute("data-folder-state"),"nogrant");
    const controller=desktop.locator('[data-sim-node^="dc"][data-sim-state="active"]');
    assert.equal(await controller.count(),1);
    const selectedDC=await controller.getAttribute("data-sim-node");
    await desktop.locator('[data-map-folder="finance"]').click();
    assert.equal(await controller.getAttribute("data-sim-node"),selectedDC);
    assert.match(await sim.locator("[data-map-outcome]").innerText(),/has no recorded access/);
    await desktop.locator('[data-map-folder="it"]').click();
    await sim.locator("[data-map-steps] summary").click();
    assert.equal(await sim.locator("[data-map-motion]").count(),0);
    assert.match(await sim.locator("[data-map-steps]").innerText(),/Ask the file server for the folder/);
    assert.equal(await sim.locator("[data-map-steps] li").count(),3);
    await employee.selectOption("maria-manager");
    assert.match(await desktop.locator('[data-folder-card="finance"]').innerText(),/Full Control/);
    await employee.selectOption("john-shaw");
    assert.equal(await desktop.locator('[data-folder-state="allowed"]').count(),0);
    await employee.selectOption("moyo");
    await sim.locator('.sim-endpoint > label:has([data-map-device][value="office"])').click();
    assert.equal(await desktop.locator('[data-sim-node="vpnStaff"]').getAttribute("data-sim-state"),"idle");
    await sim.locator('.sim-endpoint > label:has([data-map-device][value="admin"])').click();
    assert.equal(await desktop.locator('[data-sim-node="prox"]').getAttribute("data-sim-state"),"allowed");
    assert.equal(await desktop.locator('[data-sim-node="files"]').getAttribute("data-sim-state"),"idle");
    await sim.locator('.sim-endpoint > label:has([data-map-device][value="staff"])').click();
    assert.equal(await employee.inputValue(),"moyo");
    await d.goto(host+"/capabilities/network/",{waitUntil:"networkidle"});
    await d.locator("[data-network-explorer] > summary").click();
    const net=d.locator("[data-access-simulator]");
    await net.locator('[data-sim-control="target"]').selectOption("prox");
    assert.equal(await net.locator(".sim-summary").getAttribute("data-outcome"),"blocked");
    await net.locator('[data-sim-control="source"]').selectOption("admin");
    assert.equal(await net.locator(".sim-summary").getAttribute("data-outcome"),"allowed");
    await net.locator('[data-sim-action="next"]').click();
    assert.match(await net.locator("[data-sim-step-count]").textContent(),/Step 2 of/);
    await net.locator('[data-sim-action="play"]').click();
    assert.equal(await net.locator('[data-sim-action="play"]').innerText(),"Pause");
    await net.locator('[data-sim-action="play"]').click();
    await net.locator('[data-sim-control="target"]').selectOption("files");
    await net.locator('[data-sim-control="service"]').selectOption("smb");
    assert.equal(await net.locator(".sim-summary").getAttribute("data-outcome"),"unknown");
    const small=await page({viewport:{width:390,height:844},colorScheme:"dark",reducedMotion:"reduce",hasTouch:true});
    await small.goto(host+"/capabilities/identity/",{waitUntil:"networkidle"});
    assert(await small.locator(".sim-mobile-path").isVisible());
    assert(!(await small.locator(".sim-map-canvas").isVisible()));
    await small.locator("[data-map-employee]").selectOption("moyo");
    assert(await small.locator('.sim-mobile-path [data-folder-card="it"]').isVisible());
    await small.locator('.sim-mobile-path .sim-permission summary').first().tap();
    assert(await small.locator('.sim-mobile-path .sim-permission[open]').isVisible());
    assert(!(await small.locator("[data-map-motion]").isVisible()));
  });
  await step("Review every capability example on desktop and mobile", async () => {
    const examples = {
      network: "Opening a shared folder from home",
      virtualization: "From one physical computer to a company lab",
      files: "Moyo opens the IT folder",
      security: "An administrator opens the Proxmox sign-in page",
      automation: "Creating an employee account safely",
      monitoring: "Spotting a backup that has stopped running",
      recovery: "Recovering a file after something goes wrong",
      operations: "Making a change without losing track of it",
      devops: "A planned Finance report request",
      cloud: "How a planned cloud sign-in would work",
    };
    const phone = await page({viewport:{width:320,height:780},colorScheme:"dark",reducedMotion:"reduce"});
    for (const [id,title] of Object.entries(examples)) {
      for (const view of [d,phone]) {
        await view.goto(host+"/capabilities/"+id+"/");
        const example=view.locator("[data-capability-example]");
        const lead=await view.locator("main .lead").first().boundingBox();
        const figure=await example.boundingBox();
        assert(lead&&figure&&lead.y<figure.y,id+" introduces the topic before the example");
        assert.equal(await example.getByRole("heading",{level:2}).textContent(),title);
        assert(await example.locator("li").count()>=3,id+" has a readable sequence");
        assert.equal(await example.getByText("Planned example",{exact:true}).count(),["devops","cloud"].includes(id)?1:0);
        const steps=await example.locator("li").evaluateAll(items=>items.map(item=>item.getBoundingClientRect().toJSON()));
        assert(view===phone?steps[1].top>steps[0].bottom:steps[1].left>steps[0].right,id+" illustration fits the viewport");
        assert(await view.locator("#how .cap-topic").count()>=3,id+" explains its main functions");
        assert(await view.locator("#technical .cap-evidence-links a").count()>=3,id+" links to supporting records");
        assert(await view.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),id+" has no horizontal overflow");
      }
    }
    await phone.close();
  });
  await step("Recovery proof links and current management summary", async () => {
    await d.goto(host+"/capabilities/recovery/");
    await d.getByText("See how it works: Check the copy stored on a separate drive",{exact:true}).click();
    await d.getByRole("link",{name:"See the copy verification"}).click();
    await d.waitForURL(/changes\/CR-016\/#backup-copy$/);
    const proof=d.locator("#backup-copy");
    const fingerprint=proof.locator('img[src$="33-offhost-hash.png"]');
    await fingerprint.scrollIntoViewIfNeeded();
    await fingerprint.evaluate(img=>img.decode());
    assert(await fingerprint.isVisible());
    assert.match(await proof.getByRole("link",{name:/Original journal, page 46/}).getAttribute("href"),/#page=46$/);
    await d.getByRole("link",{name:"See how the firewall recovered"}).click();
    assert(await d.getByRole("heading",{name:"Two ways to reach Proxmox"}).isVisible());
    const diagram=d.locator('img[src$="diagram-04-recovery.png"]');
    await diagram.scrollIntoViewIfNeeded();
    await diagram.evaluate(img=>img.decode());
    assert(await diagram.isVisible());
    await d.goto(host+"/network/zones/mgmt/");
    assert.match(await d.locator("main").innerText(),/CR-016 tested this route for Proxmox/);
    assert.match(await d.locator("main").innerText(),/22 November 2026 Phase 2 snapshot/);
  });
  await step("Firewall catalogue, interface profiles and Moyo’s two folder results", async () => {
    const narrow = await page({viewport:{width:320,height:780},reducedMotion:"reduce"});
    for(const view of [d,narrow]){
      await view.goto(host+"/network/");
      await view.getByRole("link",{name:"Read firewall rules by interface"}).click();
      const links = view.locator('nav[aria-label="Firewall rule interfaces"] a');
      assert.equal(await links.count(),9);
      const ids = await view.locator("[data-saved-rule]").evaluateAll(items=>items.map(i=>i.dataset.savedRule));
      assert.equal(new Set(ids).size,17);
      assert.equal(await view.locator("#client [data-saved-rule]").count(),3);
      assert.equal(await view.locator("#vpn_remote [data-saved-rule]").count(),6);
      await links.getByText("VPN_ADMIN",{exact:true}).click();
      assert.match(await view.locator("#vpn_admin").innerText(),/8006/);
      for(const path of ["/network/rules/","/systems/nova-fw01/","/services/pfsense-firewall/","/people/moyo/"]){
        await view.goto(host+path);
        if(path.includes("fw01")||path.includes("pfsense")){
          await view.locator("details").filter({has:view.locator("[data-saved-rule]")}).first().locator("summary").first().click();
          assert.equal(await view.locator("[data-saved-rule]:visible").count(),17);
        }
        if(path.includes("moyo")) assert.equal(await view.locator(".system-path").count(),1);
        assert(await view.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path+" overflows");
      }
    }
    await narrow.context().close();
  });
  await step("System and service guides connect identity, file recovery and network evidence", async () => {
    const phone=await page({viewport:{width:390,height:844},colorScheme:"dark",reducedMotion:"reduce"});
    for(const view of [d,phone]){
      await view.goto(host+"/learn/active-directory/");
      const guide=view.locator(".detail-guide");
      await guide.getByRole("link",{name:"Moyo’s lab account"}).click();
      await view.waitForURL(/\/people\/moyo\/$/);
      await guide.getByRole("link",{name:"IT folder and permissions"}).click();
      await view.waitForURL(/\/files\/shares\/it\/$/);
      await guide.getByRole("link",{name:"Recorded SMB and NTFS access entries"}).click();
      await view.waitForURL(/\/files\/permissions\/technical\/$/);
      assert(await guide.isVisible());
      await view.goto(host+"/systems/nova-dc02/");
      await view.getByRole("link",{name:"Recorded DC01 outage test"}).click();
      await view.waitForURL(/\/incidents\/dc01-outage\/$/);
      await view.goto(host+"/services/nested-virtualization/");
      assert.equal(await guide.locator("li").count(),4);
      await view.goto(host+"/network/rules/1795199640/");
      await guide.getByRole("link",{name:"CR-016 tested management access"}).click();
      await view.waitForURL(/\/changes\/CR-016\/#access$/);
      await view.goto(host+"/recovery/");
      await guide.getByRole("link",{name:"Separate configuration copy verification"}).click();
      await view.waitForURL(/\/changes\/CR-016\/#backup-copy$/);
      assert(await view.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    await phone.close();
  });
  await step("Flagship network and interactive service flow", async () => {
    await d.goto(host+"/capabilities/network/",{waitUntil:"networkidle"});
    assert(await d.locator("[data-capability-example]").isVisible());
    await d.locator(".cap-topic .flow-detail summary").first().click();
    const flow=d.locator("[data-service-flow]").first();
    assert.equal(await flow.locator("[data-flow-action]").count(),0);
    assert(await flow.locator(".flow-step").last().isVisible());
    await d.goto(host+"/case-studies/secure-remote-access/",{waitUntil:"networkidle"});
    assert(await d.locator('a[href*="/journals/Journal-CR-016/"]').count()>0);
    assert(await d.locator("[data-service-flow]").count()>1);
  });
  await step("Project-first incident contrast in explicit and system light/dark themes", async () => {
    for (const [scheme, explicit] of [["light","light"],["dark","dark"],["dark",null],["dark","light"],["light","dark"]]) {
      const ctx = await browser.newContext({viewport:{width:1440,height:900},colorScheme:scheme});
      const p=await ctx.newPage();
      if(explicit) await p.addInitScript(theme=>localStorage.setItem("nova-theme",theme),explicit);
      const dark=(explicit??scheme)==="dark";
      for(const path of ["/","/incidents/","/capabilities/identity/","/capabilities/network/","/case-studies/acl/","/roadmap/","/glossary/"]){
        await p.goto(host+path,{waitUntil:"networkidle"});
        const issues=await p.evaluate(({path,dark})=>{
          const rgb=c=>c.match(/[\d.]+/g).map(Number);
          const lum=c=>rgb(c).slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
          const bg=e=>{for(let n=e;n;n=n.parentElement){const c=getComputedStyle(n).backgroundColor,m=rgb(c);if(m.length===3||m[3]>=.99)return c;}return "rgb(255,255,255)";};
          const root=document.querySelector(".project-first")||document.body, bad=[];
          const expected=dark?"rgb(22, 22, 22)":"rgb(244, 244, 244)";
          if(bg(root)!==expected)bad.push("page surface "+bg(root)+" expected "+expected);
          if(path==="/"){
            const sec=document.querySelector(".cases-sec"), card=sec.querySelector(".case");
            const surface=dark?"rgb(38, 38, 38)":"rgb(255, 255, 255)";
            if(bg(sec)!==surface||bg(card)!==surface)bad.push("incident surface mismatch: "+bg(sec)+", "+bg(card));
          }
          const selector=".project-first :is(h1,h2,h3,p,.category,.eyebrow,.case-type,.case p b,.result,.tag,.badge,.case-foot a,.cap-foot,.more-link,.factrow span,.summary .now,.metric-strip b,.btn,.road-item a),.gloss dt,.gloss dd";
          for(const el of document.querySelectorAll(selector)){
            if(el.closest(".map-panel,.focus-map,.node,[hidden]")||!el.innerText?.trim()||!el.getBoundingClientRect().width||!el.getBoundingClientRect().height)continue;
            const fg=getComputedStyle(el).color,b=bg(el),l1=lum(fg),l2=lum(b),ratio=(Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05);
            if(ratio<4.5)bad.push(el.tagName+" "+el.innerText.trim().slice(0,65)+" contrast "+ratio.toFixed(2)+" ("+fg+" on "+b+")");
          }
          return bad;
        },{path,dark});
        assert.deepEqual(issues,[],path+" theme "+(explicit??"system "+scheme));
      }
      await ctx.close();
    }
  });
  await step("Dark theme works on new and archive pages (text stays visible)", async () => {
    for (const path of ["/incidents/dns-client-outage/", "/systems/nova-fw01/", "/people/moyo/", "/files/"]) {
      await d.goto(host + path, { waitUntil: "networkidle" });
      await d.evaluate(() => { document.documentElement.dataset.theme = "dark"; });
      const bad = await d.evaluate(() => {
        const lum = c => { const m = c.match(/[\d.]+/g).map(Number); const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(m[0]) + .7152 * f(m[1]) + .0722 * f(m[2]); };
        const bgOf = el => { for (let e = el; e; e = e.parentElement) { const b = getComputedStyle(e).backgroundColor; const m = b.match(/[\d.]+/g); if (m && (m.length < 4 || +m[3] > .6)) return b; } return "rgb(18,22,27)"; };
        let n = 0; for (const el of document.querySelectorAll("main p, main li, main h1, main h2, main h3, main dd, main dt")) { if (!el.innerText || !el.innerText.trim() || el.closest("pre,svg,[hidden]")) continue; const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue; const a = lum(getComputedStyle(el).color), b = lum(bgOf(el)); const cr = (Math.max(a, b) + .05) / (Math.min(a, b) + .05); if (cr < 2.5) n++; }
        return n;
      });
      assert.equal(bad, 0, path + " has text nearly invisible in dark mode");
    }
    await d.evaluate(() => { document.documentElement.dataset.theme = "light"; });
  });
  await step("Theme toggle switches and remembers", async () => {
    const before = await d.evaluate(() => getComputedStyle(document.body).backgroundColor);
    await d.locator("#theme-toggle").click();
    assert.equal(await d.evaluate(() => document.documentElement.dataset.theme), "dark");
    assert.notEqual(await d.evaluate(() => getComputedStyle(document.body).backgroundColor), before);
    await d.reload({ waitUntil: "networkidle" });
    assert.equal(await d.evaluate(() => document.documentElement.dataset.theme), "dark");
    await d.locator("#theme-toggle").click();
  });
  await step("Legacy map uses the shared architecture and accepts scenario links", async () => {
    await d.goto(host+"/map/?line=recovery&focus=nova-files01",{waitUntil:"networkidle"});
    assert.equal(await d.locator("#diagram [data-node]").count(),32);
    assert.equal(await d.locator("#dependency").inputValue(),"recovery");
    assert(await d.locator('#diagram [data-node="files"]').evaluate(e=>e.classList.contains("emphasized")));
    await d.locator("#expand-map").click();await d.keyboard.press("Escape");
    assert.match(await d.locator("#expand-map").innerText(),/Expand/);
    await d.goto(host+"/map/?line=network",{waitUntil:"networkidle"});
    assert.equal(await d.locator('[data-mode="network"]').getAttribute("aria-pressed"),"true");

  });
  await step("Incident: new template, repair on scroll, glossary mark rules", async () => {
    await d.goto(host + "/incidents/dns-client-outage/", { waitUntil: "networkidle" });
    assert((await d.locator(".type").first().innerText()).includes("Blind test"));
    assert(await d.locator('#nl-inc .seg.broken').count() === 1);
    await d.locator("#fix").scrollIntoViewIfNeeded();
    await d.waitForFunction(() => document.querySelectorAll("#nl-inc .seg.broken").length === 0, null, { timeout: 3000 });
    assert((await d.locator("#map-caption").innerText()).includes("Repaired"));
    const ids = await d.locator(".term[data-term]").evaluateAll(els => els.map(e => e.dataset.term));
    assert.equal(new Set(ids).size, ids.length, "glossary term marked twice on one page");
    assert.equal(await d.locator("h1 .term, h2 .term, h3 .term, a .term").count(), 0);
    const first = d.locator(".term[data-term]").first(); await first.click();
    await d.locator("#term-pop").waitFor({ state: "visible", timeout: 3000 }); assert((await d.locator("#term-pop").innerText()).includes("In Nova Corp"));
    await d.keyboard.press("Escape"); assert(!(await d.locator("#term-pop").isVisible()));
  });
  await step("Changes, change page, service page, full roadmap, glossary", async () => {
    await d.goto(host + "/changes/", { waitUntil: "networkidle" });
    assert.equal(await d.locator(".timeline li").count(), 17);
    await d.goto(host + "/changes/CR-004/", { waitUntil: "networkidle" });
    assert((await d.locator("#change-details").innerText()).includes("DC02"));
    assert.equal(await d.getByRole("link", { name: /Full journal/ }).count(), 1);
    assert.equal((await fetch(host + "/changes/CR-016/")).status, 200);
    assert.equal((await fetch(host + "/changes/CR-017/")).status, 404, "preflight is not implementation");
    await d.goto(host + "/services/dns/", { waitUntil: "networkidle" });
    assert((await d.locator("body").innerText()).includes("In Nova Corp"));
    await d.goto(host + "/roadmap/", { waitUntil: "networkidle" });
    assert.equal(await d.locator(".road-item").count(), 37);
    const rt = await d.locator("main").innerText(); assert(rt.includes("CR-016")); assert(rt.includes("CR-019"));
    await d.goto(host + "/glossary/", { waitUntil: "networkidle" });
    assert.equal(await d.locator(".gloss > div").count(), 25);
    await d.locator("#term-search").fill("Authenticode");
    assert(await d.locator("#authenticode").isVisible());
    assert(await d.locator(".gloss > div[hidden]").count()>0);
  });
  await step("Old URLs redirect to the new pages", async () => {
    await d.goto(host + "/company/", { waitUntil: "domcontentloaded" }); await d.waitForURL(/\/map\/$/);
    await d.goto(host + "/tour/", { waitUntil: "domcontentloaded" }); await d.waitForURL(url => url.pathname === "/");
    await d.goto(host + "/areas/control-room/", { waitUntil: "domcontentloaded" }); await d.waitForURL(/\/map\//);
  });
  await step("Domain controller profiles explain replication and outage with original evidence", async () => {
    const phone = await page({ viewport: { width: 320, height: 800 }, colorScheme: "dark", reducedMotion: "reduce" });
    for (const [view, name] of [[d, "NOVA-DC01"], [phone, "NOVA-DC02"]]) {
      await view.goto(host + "/systems/" + name.toLowerCase() + "/", { waitUntil: "networkidle" });
      assert.deepEqual(await view.locator("main h1").allTextContents(), [name]);
      assert.equal(await view.locator(".architecture-context, .detail-guide, #xf-dc").count(), 0);
      assert.deepEqual(await view.locator(".cap-example h2").allTextContents(), [
        "How both servers stay up to date", "What happened when DC01 went offline"
      ]);
      for (const [summary, image, source] of [
        ["See the recorded replication recovery", "replication-restored.png", /#page=60$/],
        ["See what Moyo could still open", "dc02-sysvol-available.jpg", /#page=28$/]
      ]) {
        const control = view.getByText(summary, { exact: true });
        await control.focus();
        await view.keyboard.press("Enter");
        const panel = control.locator("..");
        const proof = panel.locator('img[src$="' + image + '"]');
        await proof.scrollIntoViewIfNeeded();
        await proof.evaluate(img => img.decode());
        assert(await proof.isVisible());
        assert.match(await panel.getByRole("link", { name: /Original journal/ }).getAttribute("href"), source);
      }
      assert(await view.getByRole("heading", { name: "Technical Profile" }).isVisible());
      assert(await view.getByRole("heading", { name: "What Active Directory does", exact: true }).isVisible());
      assert(await view.getByRole("heading", { name: "Where DC01 and DC02 fit in the home lab" }).isVisible());
      assert.deepEqual(await view.locator(".dc-map .node[data-node]").evaluateAll(nodes=>nodes.map(node=>node.dataset.node)), ["client", "fw", "dc1", "dc2"]);
      const content = await view.locator(".dc-main").first().boundingBox();
      const sidebar = await view.locator(".dc-sidebar").boundingBox();
      assert(view === phone ? sidebar.y >= content.y + content.height : sidebar.x >= content.x + content.width);

      assert(await view.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await phone.goto(host + "/systems/nova-dc02/#fsmo-roles");
    assert(await phone.locator("#fsmo-roles summary").isVisible());
    await phone.close();
  });
  await step("Reduced motion retains readable architecture", async () => {
    const r = await page({ reducedMotion: "reduce" });
    await r.goto(host + "/", { waitUntil: "networkidle" });
    assert(await r.locator("#diagram").isVisible());
  });
  for (const width of [320, 375, 390]) {
    await step(`${width}px: menu hit target, no overflow on five pages, line list replaces map`, async () => {
      const m = await page({ viewport: { width, height: 844 }, isMobile: true, hasTouch: true });
      for (const path of ["/", "/map/", "/incidents/dns-client-outage/", "/changes/", "/roadmap/"]) {
        await m.goto(host + path, { waitUntil: "networkidle" });
        const o = await m.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert(o <= 1, `${path} overflows by ${o}px at ${width}`);
      }
      await m.goto(host + "/map/", { waitUntil: "networkidle" });
      assert(!(await m.locator("#map-scroll").isVisible())); assert(await m.locator("#mobile-list").isVisible());
      const summary = m.locator(".nv-menu summary"); const box = await summary.boundingBox(); assert(box.height >= 44 && box.width >= 44);
      assert(await m.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest("summary") !== null, { x: box.x + box.width / 2, y: box.y + box.height / 2 }), "menu button is covered");
      await summary.click(); await m.locator('.nv-menu nav a[href="/roadmap/"]').click(); await m.waitForURL(/\/roadmap\/$/);
    });
  }
  await step("Skip link is the first focusable control", async () => {
    await d.goto(host + "/", { waitUntil: "domcontentloaded" }); await d.keyboard.press("Tab");
    assert.equal(await d.evaluate(() => document.activeElement?.textContent?.trim()), "Skip to main content");
  });
  assert.equal(errors.length, 0, "Browser errors: " + errors.join("; "));
  console.log("All v2 browser tests PASS. Automated check only; not a human accessibility, performance or usability review.");
} catch (err) { console.error("BROWSER QA FAILED", err?.stack || err); process.exitCode = 1; }
finally { if (browser) await browser.close(); server.kill("SIGTERM"); server.stdout.destroy(); server.stderr.destroy(); }
process.exit(process.exitCode ?? 0);
