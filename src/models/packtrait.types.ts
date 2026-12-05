import { Metadata } from "./common.types";
import { StatusEffect } from "./effect.types";
import { StatType } from "./stat.types";

// Pack trait entity (pack_trait.atd): what a monster pack carries on a run tier (fey-rs #53). Every
// member of the pack gets it; its plate shows the glyph and the title. A trait does at least one thing,
// and every effect targets Self.
export type TraitGlyph = "Shield" | "Boot" | "Flame" | "Eye";

/** A factor on one derived stat, applied like a tier affix (> 0). */
export interface TraitMultiplier {
  stat: StatType;
  multiplier: number;
}

/** Applied at spawn, then every `every` seconds (>= 1) while the body lives. */
export interface RenewedEffects {
  every: number;
  effects: StatusEffect[];
}

/** Applied once, the first time the body's health falls under `below` (0 < below < 1) of its maximum. */
export interface LowHealthEffects {
  below: number;
  effects: StatusEffect[];
}

export interface PackTrait {
  metadata: Metadata;
  glyph: TraitGlyph;
  multipliers?: TraitMultiplier[];
  renew?: RenewedEffects;
  below_health?: LowHealthEffects;
  hunts_healers?: boolean;
}
