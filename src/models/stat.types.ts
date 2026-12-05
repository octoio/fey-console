import { Color, Metadata } from "./common.types";

/**
 * Enum for different types of stats.
 */
export enum StatType {
  Vit = "Vit",
  Str = "Str",
  Int = "Int",
  Dex = "Dex",
  Armor = "Armor",
  MagicResist = "MagicResist",
  Health = "Health",
  Mana = "Mana",
  DamageTakenModifier = "DamageTakenModifier",
  DamageModifier = "DamageModifier",
  MovementSpeed = "MovementSpeed",
  MovementSpeedModifier = "MovementSpeedModifier",
  AttackSpeed = "AttackSpeed",
  AttackPower = "AttackPower",
  AbilityPower = "AbilityPower",
  CriticalChance = "CriticalChance",
  CriticalDamage = "CriticalDamage",
  CooldownReduction = "CooldownReduction",
  DodgeChance = "DodgeChance",
  ManaRegen = "ManaRegen",
  HealthRegen = "HealthRegen",
  ExperienceModifier = "ExperienceModifier",
  GoldModifier = "GoldModifier",
  LifeSteal = "LifeSteal",
  HealthGlobeChance = "HealthGlobeChance",
  HealthModifier = "HealthModifier",
  BlockChance = "BlockChance",
}

/**
 * Array containing all stat types.
 */
export const ALL_STAT_TYPES: StatType[] = Object.values(StatType).sort();

/**
 * Stat entity.
 */
export interface Stat {
  metadata: Metadata;
  type: StatType;
  color: Color;
  /** Bounds of the final stat, applied after the conversions; an absent bound is open. */
  clamp?: StatClamp;
  /** What the attributes (Vit, Str, Int, Dex) add to this stat. */
  conversions?: StatConversion[];
  /** How the stat's number reads, on every screen that writes it. */
  display: StatDisplay;
}

/** Flat is the number, Percent a share stored as 0.125 and shown 12.5%, Change a factor round 1.0 shown as the change from normal (1.08 is +8%). */
export type StatFormat = "Flat" | "Percent" | "Change";

export const ALL_STAT_FORMATS: StatFormat[] = ["Flat", "Percent", "Change"];

/** The most decimals a stat shows. */
export const MAX_STAT_DECIMALS = 4;

export interface StatDisplay {
  format: StatFormat;
  /** The most decimals shown; trailing zeros are dropped. */
  decimals: number;
  /** Text after the number (" /s"), empty for most. */
  unit: string;
  /** True where less is good (damage taken): comparisons and colours point the other way. */
  lower_is_better: boolean;
  /** A short name for lines where the title is too long; absent = the title. */
  label?: string;
  /** The value is multiplied by this before it is formatted (movement speed counts in 3 metres per second); absent = 1. */
  scale?: number;
}

export type StatEntityDefinition = {
  id: string;
  owner: string;
  type: string;
  key: string;
  version: number;
  entity: Stat;
};

export interface StatClamp {
  min?: number;
  max?: number;
}

/** One term of the stat: `stat += raw attribute * per_point`. */
export interface StatConversion {
  attribute: StatType;
  per_point: number;
}

/**
 * Stat sheet containing all stat values.
 */
export interface StatSheet {
  vit: number;
  str: number;
  int: number; // Named _int in ATD due to reserved keyword
  dex: number;
  armor: number;
  magic_resist: number;
  health: number;
  mana: number;
  damage_taken_modifier: number;
  damage_modifier: number;
  movement_speed: number;
  movement_speed_modifier: number;
  attack_speed: number;
  attack_power: number;
  ability_power: number;
  critical_chance: number;
  critical_damage: number;
  cooldown_reduction: number;
  dodge_chance: number;
  mana_regen: number;
  health_regen: number;
  experience_modifier: number;
  gold_modifier: number;
  life_steal: number;
  /** Scales the final maximum health (1.0 = unchanged); a status lowers it by its share (-0.1 = 10% less). */
  health_modifier: number;
  /** The chance a kill drops a health globe (absent = 0). */
  health_globe_chance?: number;
  /** The chance to block a hit from the front, 0 to 1 (a shield bearer; absent = 0). */
  block_chance?: number;
}
