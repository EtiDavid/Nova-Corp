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
    // Four content sections: Introduction (About me, two calls to action), Home Lab Map, Home Lab Incidents, What the Lab Covers.
    assert.deepEqual(await d.locator(".hero-actions a").allInnerTexts(),["Explore Infrastructure","See Home Lab Troubleshooting"]);
    assert.equal(await d.locator("#progress-count, .metric-strip").count(),0);
    assert.match(await d.locator(".about-me").innerText(),/About me[\s\S]*Nova Corp[\s\S]*More about me/i);
    assert.deepEqual(await d.locator(".project-first > section h2").evaluateAll(h=>h.map(x=>x.textContent).filter(t=>t!=="About me")),["Home Lab Map","Home Lab Incidents","What the Lab Covers"]);
    // Rejected standalone clusters are gone from the master map; 23 drawn components remain.
    assert.equal(await d.locator("#diagram [data-node]").count(),23);
    for(const gone of ["Identity & trust","Automation & reliability","Recovery services","Endpoint management","Isolated support practice"])assert(!(await d.locator("#diagram").innerText()).includes(gone),gone+" still on the map");
    assert(!/CR-0\d\d/.test(await d.locator(".hero, #infrastructure, #incidents, #capabilities").allInnerTexts().then(t=>t.join(" "))),"CR IDs in homepage prose");
    // Six compact incident rows, collapsed by default, each with a direct link.
    const rows=d.locator("#case-cards details.case-row");
    assert.equal(await rows.count(),6);
    assert.equal(await d.locator("#case-cards details.case-row[open]").count(),0);
    assert.deepEqual(await rows.evaluateAll(r=>r.map(x=>x.dataset.case)),["dc02-tcp","subnet","two-faults","acl","automation","backup"]);
    await rows.first().locator("summary").click();
    assert(await rows.first().locator(".case-link").isVisible());
    assert.equal(await rows.first().locator(".case-link").getAttribute("href"),"/incidents/dc02-cannot-reach-dc01/");
    assert.equal(await d.locator('#incidents a[href="/incidents/"]').innerText(),"View All Documented Incidents →");
    assert.equal(await d.locator("#cap-cards .cap-card").count(),11);
    await d.locator('[data-mode="network"]').click();
    assert(await d.locator("#map-panel").evaluate(e=>e.classList.contains("network-view")));
    await d.locator('[data-mode="dependencies"]').click();
    await d.locator("#dependency").selectOption("recovery");
    assert(await d.locator("#diagram .emphasized").count()>0);
    // Implemented nodes open their canonical page directly; planned nodes are non-links with a note.
    await d.locator('[data-mode="overview"]').click();
    for(const [id,url] of [["prox","/systems/nova-prox01/"],["fw","/systems/nova-fw01/"],["dc1","/systems/nova-dc01/"],["dc2","/systems/nova-dc02/"],["files","/systems/nova-files01/"],["client","/systems/nova-client/"],["staff","/systems/nova-lap01/"]])
      assert.equal(await d.locator('#diagram a[data-node="'+id+'"]').getAttribute("href"),url);
    await d.locator('#diagram [data-node="dc1"]').click();
    await d.waitForURL(/\/systems\/nova-dc01\/$/);
    await d.goto(host+"/infrastructure/",{waitUntil:"networkidle"});
    const planned=d.locator('#diagram [data-node="ansible"]');
    assert.equal(await planned.evaluate(e=>e.tagName),"BUTTON");
    assert.equal(await planned.getAttribute("href"),null);
    await planned.hover();
    assert(await planned.locator(".planned-note").isVisible());
    assert.equal(await planned.locator(".planned-note").innerText(),"This infrastructure has not yet been built.");
    await planned.click();
    assert.equal(await planned.getAttribute("aria-expanded"),"true");
    assert.match(d.url(),/\/infrastructure\/$/);
  });
  await step("Shared identity and networking simulation, real records and scope limits", async () => {
    // Step 8: the simulator is an optional detail after the five processes, closed by default.
    await d.goto(host+"/capabilities/identity/",{waitUntil:"networkidle"});
    await d.locator(".cap-simulator details > summary").click();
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
    await small.locator(".cap-simulator details > summary").tap();
    assert(await small.locator(".sim-mobile-path").isVisible());
    assert(!(await small.locator(".sim-map-canvas").isVisible()));
    await small.locator("[data-map-employee]").selectOption("moyo");
    assert(await small.locator('.sim-mobile-path [data-folder-card="it"]').isVisible());
    await small.locator('.sim-mobile-path .sim-permission summary').first().tap();
    assert(await small.locator('.sim-mobile-path .sim-permission[open]').isVisible());
    assert(!(await small.locator("[data-map-motion]").isVisible()));
  });
  await step("Review every capability page on desktop and mobile: five sections, five processes", async () => {
    // Step 8: one template for all eleven. Opening and example, focused map, five processes, Inside tree, related incidents.
    const planned=["devops","cloud"];
    const phone = await page({viewport:{width:320,height:780},colorScheme:"dark",reducedMotion:"reduce"});
    for (const id of ["identity","network","virtualization","files","security","automation","monitoring","recovery","operations","devops","cloud"]) {
      for (const view of [d,phone]) {
        await view.goto(host+"/capabilities/"+id+"/");
        const lead=await view.locator("main .lead").first().boundingBox();
        const map=await view.locator("#map .machine-map").boundingBox();
        assert(lead&&map&&lead.y<map.y,id+" introduces the topic before the map");
        assert.match(await view.locator(".cap-intro-example").innerText(),/^Example: /);
        assert.deepEqual(await view.locator("main h2").evaluateAll(h=>h.map(x=>x.id).filter(Boolean)),["how-it-works","inside","related"],id+" section order");
        const processes=view.locator("#how-it-works ~ .mx-scenario");
        assert.equal(await processes.count(),5,id+" has five processes");
        for(let i=0;i<5;i++){
          const p=processes.nth(i);
          assert.match(await p.locator("h3").first().innerText(),new RegExp("^"+(i+1)+"\\. "),id+" numbered process");
          const steps=await p.locator(".cap-example-steps li").count();
          assert(steps>=3&&steps<=5,id+" process "+(i+1)+" has 3 to 5 steps");
          assert(await p.locator(".mx-state").count()===1,id+" process "+(i+1)+" has a status");
          if(planned.includes(id))assert.equal(await p.locator(".mx-state").innerText(),"Planned");
        }
        assert(await view.locator("#inside ~ .cap-inside [data-inside-group]").count()>=2,id+" Inside tree");
        if(planned.includes(id))assert.equal(await view.locator("[data-related]").count(),0,id+" has no invented incident");
        else assert(await view.locator("[data-related]").count()>=3,id+" related incidents");
        for(const gone of ["Systems and services","Technical details and evidence","What is being improved","Engineering journals","Technical checks"])
          assert.equal(await view.getByRole("heading",{name:gone}).count(),0,id+" still has "+gone);
        assert(await view.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),id+" has no horizontal overflow");
      }
    }
    await phone.close();
  });
  await step("Recovery proof links and current management summary", async () => {
    // Step 8: the recovery proof links sit in the physical-host-loss and configuration processes.
    await d.goto(host+"/capabilities/recovery/");
    await d.locator("#host-loss").getByRole("link",{name:"Configuration copy verification"}).click();
    await d.waitForURL(/changes\/CR-016\/#backup-copy$/);
    const proof=d.locator("#backup-copy");
    const fingerprint=proof.locator('img[src$="33-offhost-hash.png"]');
    await fingerprint.scrollIntoViewIfNeeded();
    await fingerprint.evaluate(img=>img.decode());
    assert(await fingerprint.isVisible());
    assert.match(await proof.getByRole("link",{name:/Original journal, page 46/}).getAttribute("href"),/#page=46$/);
    await d.goto(host+"/capabilities/recovery/");
    await d.locator("#recover-config-access").getByRole("link",{name:"Console recovery"}).click();
    // Step 9: the console recovery is an incident page; the journal's recovery drawing is labelled under "Engineering journal".
    await d.waitForURL(/\/case-studies\/console\/$/);
    assert.equal(await d.locator("[data-incident-type-label]").innerText(),"Planned test");
    assert(await d.locator("[data-step]").count()>=5);
    await d.locator(".incident-journal-figures > summary").click();
    const diagram=d.locator('img[src$="diagram-04-recovery.png"]');
    await diagram.scrollIntoViewIfNeeded();
    await diagram.evaluate(img=>img.decode());
    assert(await diagram.isVisible());
    // Step 6: the MGMT zone page is now the #mgmt entry of the network catalogue (no CR IDs or dates in visitor prose).
    await d.goto(host+"/network/zones/mgmt/");
    await d.waitForURL(/\/network\/#mgmt$/);
    assert(await d.locator("#mgmt").evaluate(e=>e.open));
    {const t=await d.locator("#mgmt").innerText();assert.match(t,/Administrator VPN/);assert.match(t,/10\.10\.10\.2/);}
  });
  await step("Firewall catalogue, interface profiles and Moyo’s two folder results", async () => {
    const narrow = await page({viewport:{width:320,height:780},reducedMotion:"reduce"});
    for(const view of [d,narrow]){
      await view.goto(host+"/network/");
      await view.locator("#what").locator("xpath=..").getByRole("link",{name:"firewall rules"}).click();
      await view.waitForURL(/\/network\/rules\/$/);
      const links = view.locator('nav[aria-label="Firewall rule interfaces"] a');
      assert.equal(await links.count(),10);
      const ids = await view.locator("[data-saved-rule]").evaluateAll(items=>items.map(i=>i.dataset.savedRule));
      assert.equal(new Set(ids).size,17);
      assert.equal(await view.locator("#client [data-saved-rule]").count(),3);
      assert.equal(await view.locator("#vpn_remote [data-saved-rule]").count(),6);
      await links.getByText("VPN_ADMIN",{exact:true}).click();
      assert.match(await view.locator("#vpn_admin").innerText(),/8006/);
      for(const path of ["/systems/nova-fw01/","/services/pfsense-firewall/","/people/moyo/"]){
        await view.goto(host+path);
        if(path.includes("pfsense")) await view.waitForURL(/\/systems\/nova-fw01\/$/);
        if(path.includes("fw01")||path.includes("pfsense")){
          // NOVA-FW01 embeds the compact view of the same catalogue inside the "Firewall rules" row.
          const nested=view.locator("details:not([open])").filter({has:view.locator("[data-saved-rule]")});
          while(await nested.count())await nested.first().locator(":scope > summary").click();
          assert.equal(await view.locator("[data-saved-rule]:visible").count(),17);
        }
        if(path.includes("moyo")) assert.equal(await view.locator(".relation-chain").count(),1);
        assert(await view.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path+" overflows");
      }
    }
    await narrow.context().close();
  });
  await step("System and service guides connect identity, file recovery and network evidence", async () => {
    const phone=await page({viewport:{width:390,height:844},colorScheme:"dark",reducedMotion:"reduce"});
    for(const view of [d,phone]){
      // Step 4: the Active Directory page (which replaced the learning page) leads to Moyo, then to her IT folder.
      await view.goto(host+"/directory/");
      const guide=view.locator(".detail-guide");
      await view.locator("#sign-in").getByRole("link",{name:"Moyo’s account"}).click();
      await view.waitForURL(/\/people\/moyo\/$/);
      await view.locator("#allowed-and-denied").getByRole("link",{name:"IT folder",exact:true}).click();
      // Step 7: the IT folder is an open row of the share catalogue, linking each exact permission entry.
      await view.waitForURL(/\/files\/#share-it$/);
      assert(await view.locator("#share-it").evaluate(e=>e.open));
      await view.locator("#share-it").getByRole("link",{name:"All IT entries"}).click();
      await view.waitForURL(/\/files\/permissions\/technical\/\?q=IT$/);
      assert.match(await view.locator("[data-acl-count]").innerText(),/of 100 entries/);
      await view.goto(host+"/systems/nova-dc02/");
      await view.getByRole("link",{name:"Recorded DC01 outage test"}).click();
      await view.waitForURL(/\/incidents\/dc01-outage\/$/);
      // Step 10: the nested-virtualization explainer merged into NOVA-PROX01's physical-host section.
      await view.goto(host+"/services/nested-virtualization/");
      await view.waitForURL(/\/systems\/nova-prox01\/#physical-host$/);
      assert(await view.locator("#physical-host").isVisible());
      // Step 6: an old rule page lands on its open catalogue entry, which links the access test record.
      await view.goto(host+"/network/rules/1795199640/");
      await view.waitForURL(/\/network\/rules\/#rule-1795199640$/);
      assert(await view.locator("#rule-1795199640").evaluate(e=>e.open));
      assert.match(await view.locator("#rule-1795199640").innerText(),/10\.40\.1 -Port 443/);
      // Step 7: the recovery guide links moved into the central recovery page's mechanism rows.
      await view.goto(host+"/recovery/#independent-media");
      assert(await view.locator("#independent-media").evaluate(e=>e.open));
      await view.locator("#independent-media").getByRole("link",{name:"Configuration copy verification"}).click();
      await view.waitForURL(/\/changes\/CR-016\/#backup-copy$/);
      assert(await view.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    await phone.close();
  });
  await step("Flagship network and interactive service flow", async () => {
    // Step 8: the network page explains five processes; the explorer is an optional detail. Service flows stay on the case study.
    await d.goto(host+"/capabilities/network/",{waitUntil:"networkidle"});
    assert(await d.locator("[data-capability-example]").first().isVisible());
    assert.equal(await d.locator("#remote-vpn .cap-example-steps li").count(),4);
    assert(await d.locator("#map .machine-map [data-node=\"fw\"]").isVisible());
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
            const sec=document.querySelector(".cases-sec"), row=sec.querySelector(".case-row");
            const surface=dark?"rgb(38, 38, 38)":"rgb(255, 255, 255)", paper=dark?"rgb(22, 22, 22)":"rgb(244, 244, 244)";
            if(!row||bg(sec)!==surface||bg(row)!==paper)bad.push("incident surface mismatch: "+bg(sec)+", "+(row&&bg(row)));
          }
          const selector=".project-first :is(h1,h2,h3,p,.category,.eyebrow,.case-type,.case p b,.result,.tag,.badge,.case-foot a,.cap-foot,.more-link,.factrow span,.summary .now,.metric-strip b,.btn,.road-item a,.case-title,.case-body p,.case-link,.about-me p,.about-me .kicker),.gloss dt,.gloss dd";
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
    // MAP-02: the old /map/ address forwards to the one standalone map and keeps its selection.
    await d.goto(host+"/map/?line=recovery&focus=nova-files01");
    await d.waitForURL(host+"/infrastructure/?line=recovery&focus=nova-files01"); await d.waitForLoadState("networkidle");
    assert.equal(await d.locator("#diagram [data-node]").count(),23);
    assert.equal(await d.locator("#dependency").inputValue(),"recovery");
    assert(await d.locator('#diagram [data-node="files"]').evaluate(e=>e.classList.contains("emphasized")));
    await d.locator("#expand-map").click();
    assert(await d.locator("#map-panel").evaluate(e=>e.classList.contains("is-fullscreen")));
    assert.equal(await d.evaluate(()=>document.activeElement.id),"expand-map");
    await d.keyboard.press("Escape");
    assert(!(await d.locator("#map-panel").evaluate(e=>e.classList.contains("is-fullscreen"))));
    assert.match(await d.locator("#expand-map").innerText(),/Fullscreen/);
    await d.locator("#zoom-in").click();
    assert.equal(await d.locator("#zoom-level").innerText(),"125%");
    await d.locator("#reset-map").click();
    assert.equal(await d.locator("#zoom-level").innerText(),"100%");
    await d.goto(host+"/map/?line=network"); await d.waitForURL(host+"/infrastructure/?line=network"); await d.waitForLoadState("networkidle");
    assert.equal(await d.locator('[data-mode="network"]').getAttribute("aria-pressed"),"true");

  });
  await step("Incident: evidence-led template (no map), glossary mark rules", async () => {
    await d.goto(host + "/incidents/dns-client-outage/", { waitUntil: "networkidle" });
    // Step 9: the planned DNS exercise is labelled as a planned test, and incident pages carry no maps or replays.
    assert.equal(await d.locator("[data-incident-type-label]").innerText(), "Planned test");
    assert.equal(await d.locator("#nl-inc, .machine-map, .map-card").count(), 0);
    assert.deepEqual(await d.locator("article.inc-page h2").evaluateAll((h) => h.map((x) => x.id)), ["problem", "investigation", "cause", "solution", "validation", "lessons", "journal", "related"]);
    assert(await d.locator("[data-step]").count() >= 4);
    // Glossary marks come from the site-written incident text ([[DNS]] in Markdown); the DC02 investigation uses them.
    await d.goto(host + "/incidents/dc02-cannot-reach-dc01/", { waitUntil: "networkidle" });
    // Step 9: on the shared layout a marked term is a plain link to its glossary entry, once per term, never in headings.
    const ids = await d.locator("[data-term]").evaluateAll(els => els.map(e => e.dataset.term));
    assert(ids.length >= 1);
    assert.equal(new Set(ids).size, ids.length, "glossary term marked twice on one page");
    assert.equal(await d.locator("h1 [data-term], h2 [data-term], h3 [data-term]").count(), 0);
    const first = d.locator("a.term-link[data-term]").first();
    const id = await first.getAttribute("data-term");
    await first.click(); await d.waitForURL(new RegExp("/glossary/#" + id + "$"));
  });
  await step("Changes, change page, service page, full roadmap, glossary", async () => {
    await d.goto(host + "/changes/", { waitUntil: "networkidle" });
    assert.equal(await d.locator(".timeline li").count(), 17);
    await d.goto(host + "/changes/CR-004/", { waitUntil: "networkidle" });
    assert((await d.locator("#change-details").innerText()).includes("DC02"));
    assert.equal(await d.getByRole("link", { name: /Full journal/ }).count(), 1);
    assert.equal((await fetch(host + "/changes/CR-016/")).status, 200);
    assert.equal((await fetch(host + "/changes/CR-017/")).status, 404, "preflight is not implementation");
    // Step 5: the DNS service explainer merged into the glossary entry; the old URL lands on it, opened.
    await d.goto(host + "/services/dns/", { waitUntil: "networkidle" });
    await d.waitForURL(/\/glossary\/#dns$/, { timeout: 5000 });
    assert(await d.locator("#dns").evaluate(e => e.open)); assert((await d.locator("#dns").innerText()).includes("In Nova Corp"));
    await d.goto(host + "/roadmap/", { waitUntil: "networkidle" });
    assert.equal(await d.locator(".road-item").count(), 37);
    const rt = await d.locator("main").innerText(); assert(rt.includes("CR-016")); assert(rt.includes("CR-019"));
    await d.goto(host + "/glossary/", { waitUntil: "networkidle" });
    const { glossary } = await import("../src/data/glossary.mjs");
    assert.equal(await d.locator("[data-gl-row]").count(), glossary.length, "one row per term in the one glossary");
    await d.locator("#gl-search").fill("Authenticode");
    assert(await d.locator("#authenticode").isVisible());
    assert(await d.locator("[data-gl-row][hidden]").count()>0);
  });
  await step("Old URLs redirect to the new pages", async () => {
    await d.goto(host + "/company/", { waitUntil: "domcontentloaded" }); await d.waitForURL(/\/infrastructure\/$/);
    await d.goto(host + "/tour/", { waitUntil: "domcontentloaded" }); await d.waitForURL(url => url.pathname === "/");
    await d.goto(host + "/areas/control-room/", { waitUntil: "domcontentloaded" }); await d.waitForURL(/\/infrastructure\//);
  });
  await step("Domain controller profiles explain replication and outage with original evidence", async () => {
    const phone = await page({ viewport: { width: 320, height: 800 }, colorScheme: "dark", reducedMotion: "reduce" });
    for (const [view, name] of [[d, "NOVA-DC01"], [phone, "NOVA-DC02"]]) {
      await view.goto(host + "/systems/" + name.toLowerCase() + "/", { waitUntil: "networkidle" });
      assert.deepEqual(await view.locator("main h1").allTextContents(), [name]);
      assert.equal(await view.locator(".architecture-context, .detail-guide, #xf-dc").count(), 0);
      // One machine template: How it works (three stories), Inside, Security, Technical checks, Related, Journals.
      assert.deepEqual(await view.locator(".machine-profile .dc-main h2[id]").evaluateAll(h=>h.map(x=>x.id)), ["how-it-works","inside","security","checks","related","journals"]);
      assert.equal(await view.locator(".mx-scenario .cap-example").count(), 3);
      assert.equal(await view.locator("#computer-account").count(), 1);
      for (const [summary, image, source] of (name === "NOVA-DC02"
        ? [["See replication stop and resume", "replication-restored.png", /#page=60$/], ["See what Moyo could still open", "dc02-sysvol-available.jpg", /#page=28$/]]
        : [["Directory replication", "replication-restored.png", /#page=60$/]])) {
        const control = view.locator("summary").filter({ hasText: summary }).first();
        await control.focus();
        await view.keyboard.press("Enter");
        const panel = control.locator("..");
        const proof = panel.locator('img[src$="' + image + '"]');
        await proof.scrollIntoViewIfNeeded();
        await proof.evaluate(img => img.decode());
        assert(await proof.isVisible());
        assert.match(await proof.locator("xpath=ancestor::figure[1]").getByRole("link", { name: /Original journal/ }).getAttribute("href"), source);
      }
      assert(await view.getByRole("heading", { name: "Technical Profile" }).isVisible());
      assert(await view.getByRole("heading", { name: "Where " + name + " sits in the lab" }).isVisible());
      assert.deepEqual(await view.locator(".machine-map").first().locator(".node[data-node]").evaluateAll(nodes=>nodes.map(node=>node.dataset.node)), ["client", "fw", "dc1", "dc2"]);
      assert.equal(await view.locator('.machine-map .node[aria-current="page"]').first().getAttribute("href"), "/systems/" + name.toLowerCase() + "/");
      const content = await view.locator(".dc-main").first().boundingBox();
      const sidebar = await view.locator(".dc-sidebar").boundingBox();
      assert(view === phone ? sidebar.y >= content.y + content.height : sidebar.x >= content.x + content.width);

      assert(await view.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    // Legacy and deep links open the collapsed row they point at.
    for (const anchor of ["fsmo-roles", "computer-account"]) {
      await phone.goto(host + "/systems/nova-dc02/#" + anchor, { waitUntil: "networkidle" });
      assert(await phone.locator("#" + anchor + " summary").isVisible());
      assert.equal(await phone.locator("#" + anchor).getAttribute("open"), "");
    }
    await phone.close();
  });
  await step("Reduced motion retains readable architecture", async () => {
    const r = await page({ reducedMotion: "reduce" });
    await r.goto(host + "/", { waitUntil: "networkidle" });
    assert(await r.locator("#diagram").isVisible());
  });
  for (const width of [320, 375, 390]) {
    await step(`${width}px: menu hit target, no overflow on five pages, same map with zoom and list as an extra`, async () => {
      const m = await page({ viewport: { width, height: 844 }, isMobile: true, hasTouch: true });
      for (const path of ["/", "/infrastructure/", "/incidents/dns-client-outage/", "/changes/", "/roadmap/"]) {
        await m.goto(host + path, { waitUntil: "networkidle" });
        const o = await m.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert(o <= 1, `${path} overflows by ${o}px at ${width}`);
      }
      await m.goto(host + "/infrastructure/", { waitUntil: "networkidle" });
      // The phone shows the same map (fit to width) with zoom controls; the text list is an optional extra.
      assert(await m.locator("#map-scroll").isVisible()); assert(!(await m.locator("#mobile-list").isVisible()));
      assert.equal(await m.locator("#diagram [data-node]").count(),23);
      const fitZoom=parseInt(await m.locator("#zoom-level").innerText()); assert(fitZoom<100,"phone opens fitted, got "+fitZoom);
      assert(await m.locator("#zoom-in").isVisible()); await m.locator("#zoom-in").tap(); assert(parseInt(await m.locator("#zoom-level").innerText())>fitZoom);
      await m.locator("#list-toggle").tap(); assert(await m.locator("#mobile-list").isVisible()); await m.locator("#list-toggle").tap();
      await m.locator("#expand-map").tap(); assert(await m.locator("#map-panel").evaluate(e=>e.classList.contains("is-fullscreen"))); await m.locator("#expand-map").tap();
      const tapNote=m.locator('#diagram [data-node="ansible"]'); await tapNote.scrollIntoViewIfNeeded(); await tapNote.tap(); assert.equal(await tapNote.getAttribute("aria-expanded"),"true"); assert.match(m.url(),/\/infrastructure\/$/);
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
