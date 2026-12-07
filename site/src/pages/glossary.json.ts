// Compatible glossary endpoint: the original { id: { term, short, inNova } } shape, plus category and link.
// Drawn from the one authoritative glossary (src/data/glossary.mjs).
import { glossary, termHref } from "../data/glossary.mjs";
export async function GET() {
  const base = import.meta.env.BASE_URL;
  const out = Object.fromEntries(glossary.map((g) => [g.id, { term: g.term, short: g.meaning, inNova: g.example, category: g.category, href: base + termHref(g) }]));
  return new Response(JSON.stringify(out), { headers: { "Content-Type": "application/json" } });
}
