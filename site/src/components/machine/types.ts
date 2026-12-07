/**
 * Shared machine-profile model (v2 standard, Step 3). One template renders all seven machines;
 * each machine supplies its own facts, story, components, checks and records in src/data/machines.ts.
 *
 * Evidence states follow §6.2: "Recorded test" = an exact recorded method and outcome in a stated scope;
 * "Recorded configuration" = a saved/exported configuration, not a runtime observation;
 * "Suggested check" = a read-only diagnostic with its expected result only (no output is claimed).
 */
export type Link = [label: string, href: string];
export type Fact = { label: string; value: string; href?: string };

/** Focused map, drawn with the homepage node cards and zone colours. Rows render top to bottom. */
export type ZoneTone = "client" | "infra" | "mgmt" | "app" | "outside" | "guests";
export type MapRow =
  | { zone: ZoneTone; kicker: [string, string]; nodes: string[]; note?: string; wide?: boolean }
  | { node: string }
  | { link: string; kind?: "network" | "hosting" | "backup" }
  | { layers: string[] }
  | { text: string };
export type MachineMap = {
  title: string;
  outside?: MapRow[];
  host?: { label: string; rows: MapRow[] };
  after?: MapRow[];
  caption: string;
};

export type Scenario = {
  id: string;
  title: string;
  steps: [string, string][];
  takeaway: string;
  /** Short paragraph after the steps: the real proof and its limits. */
  proof?: string;
  /** Evidence screenshots: approved PDF figure ids, or "cra:<id>" for the sanitized onboarding figures. */
  evidence?: string[];
  evidenceLabel?: string;
  links?: Link[];
  /** Optional extra focused flow (used by the firewall). */
  map?: MachineMap;
};

export type InsideRow = {
  id: string;
  name: string;
  icon?: string;
  purpose: string;
  /** Verified local configuration or scope, one short line each. */
  config: string[];
  links?: Link[];
  evidence?: string[];
  /** Shared data component embedded in the row (same source as the canonical catalogue). */
  embed?: "firewall-policy";
};

export type CheckState = "Recorded test" | "Recorded configuration" | "Suggested check";
export type Check = {
  id?: string;
  name: string;
  why: string;
  where: string;
  method: string;
  expected: string;
  observed: string;
  interpretation: string;
  state: CheckState;
  evidence?: Link[];
};

export type ComputerAccount = {
  object: string;
  ou: Link;
  facts: [string, string][];
  policies: Link[];
  note: string;
  checks?: string;
};

export type RelatedItem = { title: string; kind: string; outcome: string; href: string };

export type Machine = {
  id: string;
  name: string;
  node: string;
  role: string;
  lead: string;
  intro: string;
  essentials: Fact[];
  full: Fact[];
  fullNote?: string;
  map: MachineMap;
  /** Optional side-by-side comparison shown after the map (e.g. office client vs remote laptop). */
  compare?: { caption: string; headers: [string, string]; rows: [string, string][] };
  scenarios: Scenario[];
  insideTitle: string;
  inside: InsideRow[];
  account?: ComputerAccount;
  /** Shown instead of a computer account for machines that are not domain members. */
  accountNote?: string;
  security: { paragraphs: string[]; links: Link[] };
  checksIntro: string;
  checks: Check[];
  related: RelatedItem[];
  journals: Link[];
  /** Direct original PDF downloads for the journals above. */
  pdfs?: Link[];
  sources: Link[];
};
