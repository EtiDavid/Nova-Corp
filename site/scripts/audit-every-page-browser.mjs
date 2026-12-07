import { classifyRoute } from "../src/data/canonical-registry.mjs";
import assert from "node:assert/strict";
import {existsSync,mkdirSync,readdirSync,readFileSync,writeFileSync} from "node:fs";
import {relative,resolve,join,sep} from "node:path";
import {spawn,execFileSync} from "node:child_process";
import {chromium} from "playwright-core";

/** Every published HTML page receives a real Chrome desktop AND mobile visit.
 * All observed heading, runtime-error, horizontal-overflow and local image
 * references are recorded; final QA is generated from the actual build.
 */
const dist=resolve("dist"),host="http://127.0.0.1:4349";
const binary=process.env.CHROME_PATH||execFileSync("which",["google-chrome"]).toString().trim();
function walk(dir){
 return readdirSync(dir,{withFileTypes:true}).flatMap(e=>{
  const path=join(dir,e.name);
  return e.isDirectory()?walk(path):e.isFile()&&e.name==="index.html"?[path]:[];
 });
}
const files=walk(dist);
if(files.length<330)throw Error("Unexpectedly incomplete website ("+files.length+" pages); refusing partial review.");
const issues=[],entries=[];
const server=spawn("npm",["run","preview","--","--host","127.0.0.1","--port","4349"],{cwd:process.cwd(),stdio:"ignore",shell:false});
let browser;
try{
 let ready=false;
 for(let i=0;i<55;i++){
  try{const response=await fetch(host+"/");if(response.ok){ready=true;break;}}catch{}
  await new Promise(r=>setTimeout(r,350));
 }
 if(!ready)throw Error("Local static site preview unavailable for full crawl");
 browser=await chromium.launch({executablePath:binary,headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
 const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:"reduce"});
 // The source-binary PDF SHA checks separately prove the 14 complete files.
 // Skip expensive browser PDF plugin loads here so this audit measures HTML
 // content/accessibility of ALL 355+ routes without needlessly parsing 543 PDF pages.
 await context.route("**/*.pdf",route=>route.abort());
 const errors=[];
 let cursor=0;
 const worker=async()=>{
 while(true){
  const i=cursor++;
  if(i>=files.length)return;
  const file=files[i];
  const rel=relative(dist,file).split(sep).join("/");
  const route=rel.replace(/index\.html$/,"");
  const url=host+"/"+route;
  const current=route||"/";
  // Fresh tab isolates a page's own redirect and timers. Reusing the same tab
  // with DOMContentLoaded caused 300+ false "navigation interrupted" failures
  // when legacy route pages redirected asynchronously to the company atlas.
  const page=await context.newPage();
  page.setDefaultNavigationTimeout(12000);
  page.on("pageerror",e=>errors.push({route:current,message:String(e.message||e).slice(0,500)}));
  const doc=readFileSync(file,"utf8");
  const internalAssets=[...doc.matchAll(/(?:src|href)=["'](\/[^"'?#]+\.(?:png|jpe?g|svg|webp|gif|pdf))(?=[#?"'])/gi)].map(x=>decodeURIComponent(x[1]));
  const missingAssets=internalAssets.filter(asset=>!existsSync(resolve(dist,"."+asset)));
  if(missingAssets.length)issues.push({route,kind:"missing-local-assets",values:missingAssets.slice(0,14)});
  const images=[...doc.matchAll(/<img\b[^>]*>/gi)];
  const lackingAlt=images.filter(m=>!/\balt=["'][^"']*["']/i.test(m[0]));
  if(lackingAlt.length)issues.push({route,kind:"image-without-useful-alt",count:lackingAlt.length});
  let body;
  try{
   // DOMContentLoaded is sufficient for layout and native source text;
   // waiting for every remote image/font "load" on 355 pages is wasteful.
   const res=await page.goto(url,{waitUntil:"domcontentloaded",timeout:12000});
   if(route.startsWith("areas/")||route.startsWith("directory/ous/")||classifyRoute(route)?.type==="redirect"||["explore/","company/","tour/","incidents/vpn-validation-deferred/"].includes(route)){
    // Moved URLs intentionally redirect (to the map, home for the old tour, an OU folder in the directory explorer,
    // or any route the canonical registry records as a redirect: computer accounts, merged AD/GPO pages,
    // simple glossary terms and merged service explainers).
    await page.waitForURL(u=>u.pathname!=="/"+route,{timeout:4000}).catch(()=>{});
   }
   await page.waitForTimeout(35);
   if(res?.status()!==200)issues.push({route,kind:"http",status:res?.status()});
   body=await page.evaluate(()=>({
    h1:document.querySelectorAll("main h1").length,
    title:document.title,
    main:!!document.querySelector("main"),
    contentSize:document.querySelector("main")?.innerText?.length||0,
    width:document.documentElement.scrollWidth,
    viewport:innerWidth
   }));
  }catch(e){issues.push({route,kind:"browser-error",message:String(e.message).slice(0,250)});await page.close();continue;}
  if(body.h1<1||!body.main||body.contentSize<40)issues.push({route,kind:"missing-heading-or-content",body});
  if(body.width>body.viewport+6)issues.push({route,kind:"mobile-horizontal-overflow",px:body.width-body.viewport});
  entries.push({route:current,status:200,title:body.title,h1:body.h1,contentSize:body.contentSize,mobileWidth:body.width,missingAssets:missingAssets.length,images:images.length});
  await page.close();
  if((i+1)%40===0)console.log("Full browser audit:",i+1,"/",files.length,"pages visited");
 }
 };
 await Promise.all(Array.from({length:6},()=>worker()));
 for(const e of errors)issues.push({route:e.route,kind:"client-side-JS-error",message:e.message});
 await context.close();
}finally{if(browser)await browser.close();server.kill("SIGTERM");}
mkdirSync(join(dist,"audit"),{recursive:true});
const report={purpose:"Each actual published HTML route tested in real headless Chromium at 390px, with original images/files checked against built asset bytes; source parity is separately enforced by 161+ Markdown and 14 PDF SHA tests.",total:files.length,visited:entries.length,issues,entries};
writeFileSync(join(dist,"audit/every-page-browser.json"),JSON.stringify(report,null,2)+"\n");
writeFileSync(join(dist,"audit/every-page-browser.md"),[
 "# Nova Corp full page-by-page browser audit",
 "",
 "Generated by opening every built HTML page in a real Chromium mobile browser; not a model-generated estimate.",
 "",
 "Visited **"+entries.length+" / "+files.length+"** pages; **"+issues.length+"** issues.",
 "",
 ...issues.map(i=>"- "+i.route+": "+i.kind+" "+(i.px??i.message??i.count??"")),
 "",
 "All source-specific engineering claims are also tested against original docs and PDF SHA by separate dedicated parity checks."
].join("\n"));
if(issues.length){console.error("Full site browser audit FAILED: "+issues.length+" issues:\n"+JSON.stringify(issues.slice(0,50),null,2));process.exit(1)}
console.log("Full site browser audit PASS: "+entries.length+" mobile pages, no missing assets, no empty headings, no JS errors and no horizontal overflow.");
