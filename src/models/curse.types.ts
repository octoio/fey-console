import { EntityReference, Metadata } from "./common.types";
import { TierAffix } from "./quest.types";

// Curse entity (curse.atd, fey-rs #591): a modifier the party adds to a run in the lobby. Semantics:
// fey-rs docs/systems/curses.md.

/** A monster pack carries one of `traits` (PackTrait references) with the chance `share` (0 < share <= 1). */
export interface PackTraits {
  share: number;
  traits: EntityReference[]; // PackTrait, not empty, none twice
}

/** What one rank adds to a run: the knobs of a tier a curse may turn. Absent = unchanged; a rank changes at least one. */
export interface CurseEffect {
  rate?: number; // >= 0.1
  extra_adds?: number; // >= 0
  affixes?: TierAffix[];
  gold_multiplier?: number; // >= 0.1
  pack_traits?: PackTraits;
  healing_multiplier?: number; // 0.1 to 1: heals landing as hits on the party (Thin Blood)
  price_multiplier?: number; // 1 to 3: what the merchant asks (Dear Goods)
  shells?: number; // integer >= 0: the shells every monster spawns with, each taking a direct hit (Hard Shell, octoio/fey-rs#664)
  volatile?: number; // >= 0: a dying monster leaves a bomb hurting the party for its basic attack times this (Volatile, octoio/fey-rs#664)
}

export interface Curse {
  metadata: Metadata;
  order: number; // its row in the lobby, unique among curses, >= 0
  /** The WHOLE effect of each rank, rank 1 first (rank 2 is not added to rank 1); 1 to 4 ranks. */
  ranks: CurseEffect[];
}

export const MAX_CURSE_RANKS = 4;

export type CurseEntityDefinition = {
  id: string;
  owner: string;
  type: string;
  key: string;
  version: number;
  entity: Curse;
};
