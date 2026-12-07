/**
 * Step 9 (v2 §9.2): every incident page is built from the same eight parts.
 * Problem · Investigation (numbered steps) · Root cause / finding · Solution · Validation · Summary / lessons ·
 * Engineering journal · Related.
 *
 * The text is not rewritten here. For the 15 incidents with a public source analysis (docs/explore/incidents/*.md) the
 * sections are cut from that source; for the others they come from the incident's own Markdown and front matter.
 * Each investigation step keeps its recorded commands, expected and actual results word for word; this module only
 * splits them into steps and marks the labels so every page reads the same way.
 */
import { createMarkdownProcessor } from "@astrojs/markdown-remark";
import remarkNovaTerms from "./remarkNovaTerms.mjs";
import remarkNovaEvidence from "./remarkNovaEvidence.mjs";

export type IncidentStep = { n: number; title: string; html: string };
export type IncidentParts = {
  problem: string; why: string; steps: IncidentStep[]; investigationNote: string;
  cause: string; solution: string; validation: string; lessons: string; tabletop?: { response: string; discovery: string };
};

const LESSONS = /^(Lessons?|What this demonstrates|What this doesn.t prove)$/;
let proc: Awaited<ReturnType<typeof createMarkdownProcessor>> | null = null;
export async function md(text: string): Promise<string> {
  if (!text || !text.trim()) return "";
  proc ??= await createMarkdownProcessor({ remarkPlugins: [remarkNovaTerms, remarkNovaEvidence] });
  const { code } = await proc.render(text.replace(/\n{3,}/g, "\n\n").trim());
  // A [[term]] mark becomes a plain link to its glossary entry, like the other pages in the shared layout.
  const base = import.meta.env.BASE_URL;
  return code.replace(/<span class="term" data-term="([a-z0-9-]+)"[^>]*>([\s\S]*?)<\/span>/g, (_m, id, label) => `<a class="term-link" data-term="${id}" href="${base}glossary/#${id}">${label}</a>`);
}

/** "## Title" sections, in order. Text before the first heading has the title "". */
export function sections(body: string): { title: string; body: string }[] {
  const parts = body.split(/^## /m);
  const out = [{ title: "", body: parts[0] }];
  for (const p of parts.slice(1)) { const nl = p.indexOf("\n"); out.push({ title: p.slice(0, nl < 0 ? undefined : nl).trim(), body: nl < 0 ? "" : p.slice(nl + 1) }); }
  return out;
}
const pick = (secs: { title: string; body: string }[], re: RegExp) => secs.filter((s) => re.test(s.title)).map((s) => s.body.trim()).join("\n\n");

/** Split an investigation into numbered "### N. title" steps, with screenshots placed after the step they prove. */
function splitSteps(text: string, placement: Record<string, string[]>) {
  // Old pages hid later steps in a <details>; the chronology is now shown in full.
  const clean = text.replace(/^<\/?details>\s*$/gm, "").replace(/^<summary>.*<\/summary>\s*$/gm, "");
  const parts = clean.split(/^### /m);
  const steps = parts.slice(1).map((p, i) => {
    const nl = p.indexOf("\n");
    const raw = p.slice(0, nl).trim();
    const num = (raw.match(/^(?:Step\s+)?(\d+)[.:]/) || [])[1];
    const title = raw.replace(/^(?:Step\s+)?\d+[.:]\s*/, "");
    const ids = (num && placement[num]) || [];
    return { n: i + 1, title, body: p.slice(nl + 1).trim() + ids.map((id) => `\n\n{{evidence:${id}}}`).join("") };
  });
  return { intro: parts[0].trim(), steps };
}

/** Mark the recorded labels and commands so every step reads the same way. Wording is unchanged. */
function shapeStep(html: string): string {
  return html
    // "**Expected:** … **Actual:** …" written in one paragraph: give the actual result its own line, same words.
    .replace(/(<p>(?:(?!<\/p>)[\s\S])*?)\s*<strong>(Actual[^<]*?)<\/strong>/g, (m, before, label) => before.trim() === "<p>" ? m : `${before}</p><p><strong>${label}</strong>`)
    .replace(/<p><strong>(Expected[^<]*?):?<\/strong>:?/g, '<p class="inc-field inc-expected"><strong>$1:</strong>')
    .replace(/<p><strong>(Actual[^<]*?|Observed[^<]*?|Result[^<]*?):?<\/strong>:?/g, '<p class="inc-field inc-actual"><strong>$1:</strong>')
    .replace(/<p><strong>(Interpretation[^<]*?|What it means[^<]*?|Why[^<]*?|Question[^<]*?|Method[^<]*?):?<\/strong>:?/g, '<p class="inc-field"><strong>$1:</strong>')
    .replace(/:\s*:<\/strong>/g, ":</strong>")
    .replace(/<pre\b[^>]*>[\s\S]*?<\/pre>/g, (block) => {
      const lines = (block.match(/\n/g) || []).length + 1;
      const inner = `<div class="inc-command"><p class="inc-label">Command or method, as recorded</p>${block}</div>`;
      return lines > 8 ? `<details class="inc-command-more"><summary>Show the recorded command (${lines} lines)</summary>${inner}</details>` : inner;
    });
}

export async function buildIncident(opts: {
  sourceBody?: string; ownBody: string; data: any; placement: Record<string, string[]>;
}): Promise<IncidentParts> {
  const { sourceBody, ownBody, data, placement } = opts;
  if (data.type === "tabletop") {
    const s = sections(ownBody);
    return {
      problem: await md(pick(s, /^Scenario/)), why: "", steps: [], investigationNote: "",
      cause: await md(data.cause ?? ""), solution: await md(data.fix ?? ""), validation: await md(data.proof ?? ""),
      lessons: await md([data.limits ?? "", pick(s, /^Not executed/)].join("\n\n")),
      tabletop: { response: await md(pick(s, /^Proposed response/)), discovery: "" },
    };
  }
  if (sourceBody) {
    const body = sourceBody.replace(/^# .*\n/, "").replace(/^\*\*(Closed|Open)[^\n]*\n/m, "");
    const s = sections(body);
    const own = sections(ownBody);
    const inv = splitSteps(pick(s, /Investigation|Step-by-step/), placement);
    const steps = await Promise.all(inv.steps.map(async (st) => ({ n: st.n, title: st.title, html: shapeStep(await md(st.body)) })));
    const problemEvidence = (placement["0"] ?? []).map((id) => `{{evidence:${id}}}`).join("\n\n");
    return {
      problem: await md(pick(s, /^What happened/) + "\n\n" + problemEvidence),
      why: await md(pick(s, /^Why (this test mattered|we investigated)/)),
      steps, investigationNote: await md(inv.intro),
      cause: await md(pick(s, /^(What caused|Root cause)/)),
      // The plain-language repair written for this site when there is one; otherwise the source's repair section.
      solution: await md(data.fix ?? pick(s, /^Repair/)),
      validation: await md(data.proof ?? pick(own, /^Repair and actual result/)),
      lessons: await md([pick(s, /lesson|Engineering note/i), pick(own, LESSONS), data.limits ?? ""].filter(Boolean).join("\n\n")),
    };
  }
  // Incidents written for this site: the investigation is the body; the four short fields carry the rest.
  const s = sections(ownBody);
  const invSec = s.find((x) => /How I worked it out|What I tested|How it was isolated|Separate the possible/i.test(x.title)) ?? s[0];
  const inv = splitSteps(invSec.body, placement);
  const steps = await Promise.all(inv.steps.map(async (st) => ({ n: st.n, title: st.title, html: shapeStep(await md(st.body)) })));
  return {
    problem: await md(data.saw ?? data.summary ?? ""), why: "",
    steps, investigationNote: steps.length ? await md(inv.intro) : shapeStep(await md(inv.intro)),
    cause: await md([data.cause ?? "", ...s.filter((x) => /^Finding:/.test(x.title)).map((x) => "### " + x.title.replace(/^Finding:\s*/, "").replace(/^./, (c) => c.toUpperCase()) + "\n\n" + x.body.trim())].join("\n\n")),
    solution: await md(pick(s, /^Solution$/) || data.fix || ""),
    validation: await md([data.proof ?? "", pick(s, /^Validation/)].join("\n\n")),
    lessons: await md([pick(s, LESSONS), data.limits ?? ""].filter(Boolean).join("\n\n")),
  };
}
