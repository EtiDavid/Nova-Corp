/** Unique, deterministic ids for focused-map viewers, so several maps on one page keep independent controls. */
let seq = 0;
export function nextMapId(title: string): string {
  const slug = title.toLowerCase().replace(/<[^>]+>/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "map";
  return `mm-${slug}-${++seq}`;
}
