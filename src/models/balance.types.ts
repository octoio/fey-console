import { Faction } from "./character.types";
import { Metadata } from "./common.types";

export type FactionRelationKind = "Hostile" | "Friendly";
export interface FactionRelation { a: Faction; b: Faction; relation: FactionRelationKind }

/**
 * The global balance knobs: one entity, key Global. Every multiplier scales a whole quantity of one
 * side at once (1.0 = no change). The party side is every adventurer; the monster side is every
 * hostile, after the level curves. The growths say how much of the curves a monster gets: the
 * factor is 1 + growth x (curve - 1).
 */
export interface Balance {
  metadata: Metadata;
  faction_relations: FactionRelation[];
  party_health: number;
  party_damage: number;
  party_mana: number;
  monster_health: number;
  monster_damage: number;
  monster_mana: number;
  monster_health_growth: number;
  monster_damage_growth: number;
}
