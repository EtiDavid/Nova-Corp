// Remark plugin: turns [[DNS]] into <span class="term" data-term="dns">DNS</span>.
// The page script (NovaLayout) decorates only the first mention per page and never in headings, links or buttons.
// An unknown term fails the build, like any other broken reference.
import { visit } from "unist-util-visit";
import { glossary } from "../data/glossary.mjs";

// Names, full names and aliases all resolve to the one authoritative glossary entry.
export default function remarkNovaTerms() {
  const lookup = new Map();
  for (const g of glossary) [g.term, g.full, ...g.aliases].filter(Boolean).forEach(t => lookup.set(t.toLowerCase(), g.id));
  return (tree, file) => {
    visit(tree, "text", (node, index, parent) => {
      if (!parent || !/\[\[[^\]]+\]\]/.test(node.value)) return;
      const parts = []; let last = 0;
      for (const m of node.value.matchAll(/\[\[([^\]]+)\]\]/g)) {
        const id = lookup.get(m[1].toLowerCase());
        if (!id) throw new Error(`${file.path}: unknown glossary term [[${m[1]}]]`);
        if (m.index > last) parts.push({ type: "text", value: node.value.slice(last, m.index) });
        parts.push({ type: "html", value: `<span class="term" data-term="${id}" tabindex="0" role="button">${m[1]}</span>` });
        last = m.index + m[0].length;
      }
      if (last < node.value.length) parts.push({ type: "text", value: node.value.slice(last) });
      parent.children.splice(index, 1, ...parts);
      return index + parts.length;
    });
  };
}
