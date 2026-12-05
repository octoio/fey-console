import { Faction } from "./character.types";
import { IntRange, Metadata } from "./common.types";
import { EquipmentCategory, Purpose } from "./equipment.types";
import { StatType } from "./stat.types";
import { TriggerOn } from "./trigger.types";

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
  /** The share of a blocked hit's damage that lands, 0 to 1; the batch's balance check sets it. */
  block_taken: number;
  armour: ArmourRules;
}

/** A value for each rarity an armour piece can have. */
export interface RaritySizes {
  common: number;
  uncommon: number;
  rare: number;
  epic: number;
  legendary: number;
}

/** A count for each rarity an armour piece can have. */
export interface RarityCounts {
  common: IntRange;
  uncommon: IntRange;
  rare: IntRange;
  epic: IntRange;
  legendary: IntRange;
}

/** The stat every piece of a slot gives, by rarity. */
export interface SlotJob {
  slot: EquipmentCategory;
  stat: StatType;
  size: RaritySizes;
}

/** The size of an extra line, by rarity. */
export interface LineSize {
  stat: StatType;
  size: RaritySizes;
}

/** What a purpose gives: one primary stat drawn from `primary`, extra lines drawn from `lines`, and the events its
 * pieces' triggers may fire on. */
export interface PurposeRule {
  purpose: Purpose;
  primary: StatType[];
  lines: StatType[];
  trigger_events: TriggerOn[];
}

/**
 * What an armour piece gives, by its slot, its purpose and its rarity (#484). The slot's job, the little Armor every
 * piece keeps and the purpose's primary are the piece's fixed lines; its extra lines are drawn from its purpose's lines,
 * at the sizes of `line_sizes`. Every value is fixed for a rarity (no range).
 */
export interface ArmourRules {
  jobs: SlotJob[];
  armor: RaritySizes;
  primary: RaritySizes;
  extra_lines: RarityCounts;
  line_sizes: LineSize[];
  purposes: PurposeRule[];
}
