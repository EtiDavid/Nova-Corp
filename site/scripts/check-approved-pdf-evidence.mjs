import{createHash}from"node:crypto";
import{existsSync,readFileSync,readdirSync}from"node:fs";
import{resolve,join}from"node:path";
const root=resolve(".."),dist=resolve("dist"),records=JSON.parse(readFileSync("src/data/approvedPdfEvidence.json","utf8")).entries;
const path=join(dist,"pdf-evidence/manifest.json");
if(!existsSync(path))throw Error("Missing approved original PDF screenshot provenance manifest");
const m=JSON.parse(readFileSync(path,"utf8"));
const errs=[],known=new Map(records.map(x=>[x.id,x]));
if(records.length<22||m.count!==records.length||m.images.length!==records.length||known.size!==records.length)errs.push("Wrong curated screenshot inventory or duplicate approval ID");
const sha=x=>createHash("sha256").update(x).digest("hex");
for(const img of m.images){
 const approved=known.get(img.id);if(!approved){errs.push("Unreviewed image published "+img.id);continue;}
 const local=join(dist,img.image.replace(/^\//,""));
 if(!existsSync(local)){errs.push("Missing screenshot "+img.id);continue;}
 if(sha(readFileSync(local))!==img.originalImageSha256||img.originalImageSha256!==approved.sourceImageSha256)errs.push("Image not byte-identical to original PDF block: "+img.id);
 if(img.pdfSha256!==approved.pdfSha256||img.pdfPage!==approved.page||img.pdfBlock!==approved.block)errs.push("Image detached from correct original journal/page/block "+img.id);
 const htmlPage=join(dist,approved.subject,"index.html");
 if(!existsSync(htmlPage)){errs.push("No original target page "+approved.subject);continue;}
 const html=readFileSync(htmlPage,"utf8");
 if(!html.includes(img.image)||!html.includes(approved.title)||!html.includes(approved.pdf))errs.push("Original screenshot/caption/source not visible on "+approved.subject);
}
const originalManifest=JSON.parse(readFileSync(join(dist,"docs-images/manifest.json"),"utf8"));
if(originalManifest.imagesCount!==14)errs.push("Canonical public docs images not complete");
const important={
 "incidents/backup-target-unavailable":["backup-disk-offline","backup-file-recovery","backup-sha256-match"],
 "incidents/dc01-outage":["dc02-sysvol-available","dc01-recovery-gpupdate"],
 "incidents/dns-client-outage":["dns-timeout"],
 "incidents/gpo-link-disabled":["gpo-disabled-link"],
 "incidents/replication-divergence":["replication-rejected-8457","replication-restored"],
 "directory":["dc02-sysvol-available","dc01-recovery-gpupdate"],"policies":["gpo-disabled-link"],
 // Step 7: file technologies and recovery have one canonical page each.
 "files/shadow-copies":["vss-previous-versions","shadow-copy-previous-it","shadow-copy-two-triggers","shadow-copy-created"],
 "files/backup":["backup-disk-offline","backup-file-recovery","backup-sha256-match","fileserver-backup-volume","fileserver-scheduled-backup-pass","dc-backup-health-failed"],
 "files":["dfs-client-mapped-drive","fileserver-client-baseline","permission-explicit-deny"],
 "learn/smb":["fileserver-smb-session","fileserver-department-inventory"],
 "recovery":["shadow-copy-previous-it","backup-sha256-match","dc-backup-health-failed","dc01-recovery-gpupdate"],
 "files/dfs":["dfs-namespace-gui","dfs-targets-online-audit","dfs-netlogon-mapping-hash","dfs-client-mapped-drive","dfs-target-offline-probe"],
 "systems/nova-dc01":["dc02-sysvol-available"],
 "systems/nova-files01":["fileserver-novadata-baseline","fileserver-backup-volume","backup-sha256-match","fileserver-installer-missing-virtio","fileserver-virtio-loaded-disks","fileserver-qemu-guest","fileserver-smb-session"]
};
for(const [route,ids]of Object.entries(important)){
 const html=readFileSync(join(dist,route,"index.html"),"utf8");
 for(const id of ids)if(!html.includes("/pdf-evidence/"+id+"."))errs.push("Original journal screenshot missing from "+route+" -> "+id);
}
if(errs.length){console.error(errs.join("\n"));process.exit(1);}
console.log("Original PDF screenshot evidence PASS: "+records.length+" exact byte-verified images, original PDF hashes, pages and source-subject captions, local subject embeddings.");
