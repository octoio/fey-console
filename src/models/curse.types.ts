import { EntityReference, EntityType, Metadata } from "./common.types";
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
  shell_status?: EntityReference; // Status, present exactly when shells is positive
  volatile?: number; // >= 0: a dying monster leaves a bomb hurting the party for its basic attack times this (Volatile, octoio/fey-rs#664)
}

// The tier counts shells in a u32 (rule_status::rank_shells).
export const MAX_SHELLS = 0xffffffff;

// Clearing shells can remove the rank's only effect (validation.ml: curse_effect_changes).
export const curseRankError = (
  rank: CurseEffect,
  statuses: EntityReference[],
) => {
  const { shells = 0, shell_status: ref } = rank;
  if (!Number.isInteger(shells) || shells < 0 || shells > MAX_SHELLS)
    return `Enter a whole shell count from 0 to ${MAX_SHELLS}.`;
  if (shells > 0) {
    const known =
      ref?.type === EntityType.Status &&
      statuses.some(
        (s) =>
          s.id === ref.id &&
          s.type === ref.type &&
          s.owner === ref.owner &&
          s.key === ref.key &&
          s.version === ref.version,
      );
    return known ? undefined : "Select a shell status from the loaded folder.";
  }
  if (ref !== undefined) return "Clear the shell status or add shells.";
  if (
    (rank.rate ?? 1) === 1 &&
    !rank.extra_adds &&
    !rank.affixes?.some((a) => a.multiplier !== 1) &&
    (rank.gold_multiplier ?? 1) === 1 &&
    !rank.pack_traits &&
    (rank.healing_multiplier ?? 1) === 1 &&
    (rank.price_multiplier ?? 1) === 1 &&
    !rank.volatile
  )
    return "A rank must change at least one effect.";
};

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
