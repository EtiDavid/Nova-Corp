import type { Check, Fact, Link, MachineMap } from "../machine/types";
import type { ObjRow, RelatedItem, Story } from "../directory/types";

/** One extended technology page (v2 §5.4). Every value comes from the published Nova Corp records. */
export type TechnologyProfileData = {
  slug: string;
  title: string;
  /** Short name used in "Inside …". */
  short: string;
  role: string;
  logo?: string;
  lead: string;
  facts: Fact[];
  fullFacts?: Fact[];
  whatTitle: string;
  what: string[];
  map: MachineMap;
  howIntro?: string;
  stories: Story[];
  inNova: string[];
  inNovaFacts: [string, string][];
  insideIntro: string;
  inside: ObjRow[];
  checksIntro: string;
  checks: Check[];
  related: RelatedItem[];
  journals: Link[];
  /** Simple sub-terms explained in the glossary. */
  terms: Link[];
  sources: Link[];
};
