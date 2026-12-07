import type { Check, Fact, Link, MachineMap } from "../machine/types";
export type AdType = "ou" | "container" | "user" | "group" | "computer" | "domain-controller" | "gpo";

/** One card in a relationship chain: an AD object (drawn with its ADUC icon) or a homepage map node. */
export type ChainStep = { ad?: AdType; node?: string; label?: string; sub?: string; href?: string; current?: boolean; link?: string };
export type ChainOutcome = { tone: "allow" | "deny" | "info"; label: string; text: string; href?: string };
export type Chain = { id?: string; title: string; steps: ChainStep[]; outcomes?: ChainOutcome[]; caption: string };

/** Expandable "Inside" row. `items` and kv values may contain trusted HTML from our own data. */
export type ObjRow = {
  id: string; name: string; icon?: AdType; purpose: string;
  items?: string[]; kv?: [string, string][];
  table?: { caption?: string; head: string[]; rows: string[][] };
  evidence?: string[]; links?: Link[];
};
export type Story = { id: string; title: string; /** Optional one-line example shown above the steps (capability processes). */ example?: string; steps: [string, string][]; takeaway: string; proof?: string; evidence?: string[]; evidenceLabel?: string; links?: Link[];
  /** Optional focused map for this story (Step 6 network and WireGuard paths). */ map?: MachineMap;
  /** Optional evidence label shown above the proof: Recorded test, Recorded configuration, Not tested. */ status?: string };
export type RelatedItem = { title: string; href: string; kind: string; outcome: string };

export type SettingRow = { id: string; name: string; value: string; purpose: string; scope: string; effect: string };
export type SettingGroup = { side: string; note?: string; rows: SettingRow[] };

export type ObjectProfileData = {
  slug: string;
  name: string;
  role: string;
  icon: AdType;
  lead: string;
  intro?: string;
  essentials: Fact[];
  full: Fact[];
  fullNote?: string;
  chains: Chain[];
  chainsTitle?: string;
  stories: Story[];
  insideTitle: string;
  insideIntro: string;
  inside: ObjRow[];
  settings?: SettingGroup[];
  checksIntro: string;
  checks: Check[];
  related: RelatedItem[];
  journals: Link[];
  sources: Link[];
};
