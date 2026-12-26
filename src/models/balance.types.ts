import { StatAffix } from "./affix.types";
import { Faction } from "./character.types";
import { EntityReference, IntRange, Metadata } from "./common.types";
import { DamageKind } from "./effect.types";
import { EquipmentCategory, Purpose } from "./equipment.types";
import { XpChart } from "./progression.types";
import { QualityType } from "./quality.types";
import { StatType } from "./stat.types";
import { StatusDuration } from "./status.types";
import { Trigger, TriggerOn } from "./trigger.types";
import type { LightLook } from "./quest.types";
import type { Gloom } from "./stage.types";
import type { VfxElement } from "./vfx.types";

export type FactionRelationKind = "Hostile" | "Friendly";
export interface FactionRelation {
  a: Faction;
  b: Faction;
  relation: FactionRelationKind;
}

/**
 * The global balance knobs: one entity, key Global. Every multiplier scales a whole quantity of one
 * side at once (1.0 = no change). The party side is every adventurer; the monster side is every
 * hostile, after the level curves. The growths say how much of the curves a monster gets: the
 * factor is 1 + growth x (curve - 1).
 */
export interface Balance {
  metadata: Metadata;
  /** Shown where a bubble absorbs a projectile; absent: nothing. */
  projectile_absorbed_fx?: { effect: string; element: VfxElement };
  /** The light looks a quest can send a stage to, each once. */
  light_looks: LightLookDef[];
  /** The most derived Health of a priority healer add; absent = 100. */
  priority_add_max_health?: number;
  ward_factions?: Faction[];
  player_character: EntityReference;
  starting_stage: EntityReference;
  faction_relations: FactionRelation[];
  party_health: number;
  party_damage: number;
  party_mana: number;
  monster_health: number;
  monster_damage: number;
  monster_mana: number;
  /** Nonnegative increase in breeding speed per director level. */
  nest_speed_per_level: number;
  /** The pace of the wave director (#565). */
  director: BalanceDirector;
  monster_health_growth: number;
  monster_damage_growth: number;
  /** The share of a blocked hit's damage that lands, 0 to 1; the batch's balance check sets it. */
  block_taken: number;
  armour: ArmourRules;
  /** The passives a weapon can carry (fey-rs#901); a weapon names them by key (`Weapon.passives`). */
  passives: WeaponPassive[];
  prefix: PrefixRules;
  /** Kill XP, what a level gives and the default curves (#38). */
  progression: BalanceProgression;
  /** The hidden delirium and the quest it swaps the pick for (#541). */
  delirium: BalanceDelirium;
  /** The threat weights and fight timers (#38). */
  threat: BalanceThreat;
  /** The skill book chance, the cards of a pick and the loot range (#38). */
  loot: BalanceLoot;
  personal: {
    oath_broken: { status: EntityReference; durations: StatusDuration[] };
  };
  /** The leaders of monster groups and what they share (#803). */
  elite: BalanceElite;
  /** The flask, revive and health globe numbers (#38). */
  survival: BalanceSurvival;
  /** The mitigation, level difference, attack speed and crowd-control numbers (#38). */
  combat: BalanceCombat;
  /** The options of a hero's born look (#565). */
  hero_look: BalanceHeroLook;
  /** The lamp post and escort rules every quest shares (H209). */
  quest_rules: BalanceQuestRules;
  /** How close a player uses an anchor of each kind (H209). */
  interact: BalanceInteract;
  /** The authored mean hit the balance model is calibrated to (H211). */
  reference_hit: BalanceReferenceHit;
}

/** What one light look is: intensities as shares of the stage's, colours and sun angles of its own. */
export interface LightLookDef {
  look: LightLook;
  moon: number;
  ambient: number;
  lamps: number;
  moon_colour: [number, number, number];
  ambient_colour: [number, number, number];
  /** Elevation and turn, in degrees. */
  sun: [number, number];
  sky?: [number, number, number];
  /** true: the stage goes dark and the party carries lanterns. Absent = false. */
  dark?: boolean;
  /** The gloom a dark look brings; absent: the stage's own, if any. */
  gloom?: Gloom;
}

/** The mean damage entry of the skills an Adventurer can use, measured in the shipped data (H211). */
export interface BalanceReferenceHit {
  mean_base: number;
  /** The mean midpoint of the scaling. */
  mean_ratio: number;
}

/** How close a player must stand to use an anchor of each kind, in metres from its centre (H209). */
export interface BalanceInteract {
  /** How far outside an interactive anchor's reach the interact key still works. */
  margin: number;
  lamp_reach: number;
  /** A sacrifice shrine's too; a merchant's stall is used from it and the margin. */
  shrine_reach: number;
  lever_reach: number;
  chest_reach: number;
  /** With no margin. */
  portal_range: number;
  /** The quest board's, with no margin. */
  board_range: number;
}

/** The rules of the quest conditions that stay the same on every stage (H209). */
export interface BalanceQuestRules {
  /** How long lighting a lamp post takes, in seconds. */
  light_secs: number;
  /** A living nest this close to a lamp post keeps it from being lit, in metres. */
  smother_radius: number;
  /** How far a lit lamp post lights the ground, in metres. */
  post_range: number;
  /** How far ahead along an escort's route the party leads, beyond the escort's own proximity limit, in metres. */
  lead_clearance: number;
}

/**
 * How fast the run clock adds levels to the monsters, what the wave director earns and spends, and where a wave
 * settles. Distances are in metres.
 */
export interface BalanceDirector {
  /** Minutes of fighting on the base tier that add each of the first `early_levels` levels. */
  minutes_per_level: number;
  early_levels: number;
  /** How much longer each later level takes than the one before (above 1). */
  level_slowdown: number;
  /** How much more credit each later level gives than the one before, a share of `credits_per_level`. */
  credit_step: number;
  /** Credits per second for each level the clock added, for two players. */
  credits_per_level: number;
  /** What a monster costs when its character sets no `director_cost` (min 1). */
  cost_unit: number;
  wave_max: number;
  wave_gap_min_seconds: number;
  wave_gap_max_seconds: number;
  /** Bought monsters alive: at most `cap_base` + `cap_per_member` per party member. */
  cap_base: number;
  cap_per_member: number;
  /** The run clock spent on a stage before its first wave can come. */
  wave_grace_seconds: number;
  wave_area_radius: number;
  pack_spread: number;
}

/**
 * The options a hero or companion is rolled from: the layer keys of the hero pack. A skin names the hair colours
 * allowed on it, a beard the bodies it fits.
 */
export interface BalanceHeroLook {
  hairs: string[];
  beards: { key: string; bodies: ("male" | "female")[] }[];
  skins: { key: string; haircolors: string[] }[];
  /** The look with nothing rolled: one key of each layer, on the male body. */
  bare: { hair: string; beard: string; skin: string; haircolor: string };
}

/**
 * The Elites (#803): one body of a group of `min_group` or more may be its Elite, a Normal monster that carries one of
 * the `buffs` for as long as it lives. A buff is the element: its title is the word before the monster's name, its
 * triggers are what a hit of the Elite does.
 */
export interface BalanceElite {
  /** The chance a group has an Elite, in [0, 1]. */
  chance: number;
  /** The fewest bodies of a group that may have one (whole, min 2). */
  min_group: number;
  /** What an Elite's maximum Health is multiplied by (min 1). */
  health: number;
  /** What every damage an Elite deals is multiplied by (min 1). */
  damage: number;
  /** The Elite buff statuses, at least one, each as likely as the others. */
  buffs: EntityReference[];
}

/**
 * How armour and resistance mitigate a hit, how a level difference changes damage, the attack speed limits and the
 * diminishing returns of crowd control (#38).
 */
export interface BalanceCombat {
  /** The mitigation curve of armour and resistance. */
  mitigation: CombatMitigation;
  /** How a level difference between attacker and target changes damage. */
  level_difference: CombatLevelDifference;
  /** The AttackSpeed limits. */
  attack_speed: CombatAttackSpeed;
  /** The diminishing returns of crowd control. */
  diminishing: CombatDiminishing;
  /** How many traps one character may have out at once, over all kinds (at least 1). */
  traps_out: number;
}

/** The mitigation curve of armour and resistance (#38). */
export interface CombatMitigation {
  /** The largest share of a hit that resistance removes (or adds, for a negative resistance), in (0, 1). */
  cap: number;
  /** How fast the mitigation curve rises towards its cap per point of resistance. */
  decay: number;
}

/** How a level difference changes damage (#38). */
export interface CombatLevelDifference {
  /** The share of damage gained per level the attacker is above the target (lost per level below). */
  damage_step: number;
  /** The level-difference damage factor stays within 1 plus or minus this share, in (0, 1). */
  damage_limit: number;
}

/** The AttackSpeed limits (#38): the auto-attack interval is the cooldown divided by AttackSpeed. */
export interface CombatAttackSpeed {
  /** The lowest AttackSpeed that counts, above 0 and below max. */
  min: number;
  /** The highest AttackSpeed that counts. */
  max: number;
}

/** The diminishing returns of crowd control (#38). */
export interface CombatDiminishing {
  /** How long, in seconds, a character must go without one kind of crowd control to take it at full length again. */
  window_secs: number;
  /**
   * The share of its duration the 1st, 2nd, ... application of one kind of crowd control within the window keeps;
   * an application past the list is resisted. Not empty, each in [0, 1], none larger than the one before it.
   */
  steps: number[];
  /** The share of its duration a Stun, Root or Silence keeps on a boss, after the steps. */
  boss_scale: number;
}

/** The player's rest and regeneration rules: the flask, the revive of a fallen ally and the health globe (#38). */
export interface BalanceSurvival {
  /** The healing flask: charges, heal and cooldown. */
  flask: SurvivalFlask;
  /** Reviving a fallen ally: channel time, mana back, health cost. */
  revive: SurvivalRevive;
  /** The health globe a kill can leave. */
  globe: SurvivalGlobe;
}

/** The healing flask (#38). */
export interface SurvivalFlask {
  /** The charges of a full flask. */
  charges: number;
  /** The share of its maximum health a drink heals. */
  heal_fraction: number;
  /** How long a drink heals over, in seconds. */
  heal_secs: number;
  /** How long the flask cools after a drink, in seconds. */
  cooldown_secs: number;
}

/** Reviving a fallen ally (#38). */
export interface SurvivalRevive {
  /** How long a revive channel takes, in seconds. */
  channel_secs: number;
  /** The share of its maximum mana a player revived by an ally comes back with. */
  mana_fraction: number;
  /** The share of its maximum health a reviver must have to start a revive, and pays when it completes. */
  cost_fraction: number;
  /** How close, in metres on the ground, a reviver must stand to the fallen player to start a revive. */
  range: number;
}

/** The health globe (#38). */
export interface SurvivalGlobe {
  /** How long a health globe lies before it fades, in seconds. */
  lifetime_secs: number;
  /** How close, in metres, a player's centre must come to a globe to pick it up. */
  touch_radius: number;
}

/** What a kill drops, how many cards a pick offers and how close one stands to loot a corpse (#38). */
export interface BalanceLoot {
  /** The chance a kill drops a skill book. */
  skill_book_chance: number;
  /** The cards of every "pick one" offer: the skills a used book offers, the weapons of a cache, the cards of a personal quest's offer. */
  pick_options: number;
  /** How close, on the ground plane, a character must stand to open a corpse. */
  loot_range: number;
  personal_book: EntityReference;
  reward_table: EntityReference;
  reward_book_quality: QualityType;
  /** The best rarity a skill book's raise lifts an offered skill to. */
  raise_cap: QualityType;
  gear_table: EntityReference;
}

/** How a skill's level scales it when its own experience table does not say (#38). */
export interface SkillDefaults {
  /** The power a skill gains per level above 1 (damage, heals, status magnitudes) when its table names none. */
  power_per_level: number;
  /** The cut of a skill's cooldown per level above 1 when its table names none. */
  cooldown_per_level: number;
  /** The largest cut per level a skill's table may set for its cooldown (a share, at most 1). */
  cooldown_per_level_max: number;
  /** How many levels past level 1 still scale a skill; a higher level scales it no further. */
  scaling_levels: number;
}

/** Kill XP, what a level gives and the default curves (#38). */
export interface BalanceProgression {
  /** The character XP a kill pays per level of the victim. */
  kill_xp: number;
  /** The share of kill XP lost per level the killer is above the victim. */
  kill_xp_level_step: number;
  /** The least share of kill XP a kill pays, however high the killer's level. */
  kill_xp_floor: number;
  /** The stat points every level a player character gains gives (#186). */
  points_per_level: number;
  /** The Health a player character gains with each level by itself, points apart (#518). */
  health_per_level: number;
  /** The XP chart of every character and skill that names none of its own. */
  default_xp_chart: XpChart;
  /** How a skill's level scales it when its table does not say. */
  skill_defaults: SkillDefaults;
}

/**
 * The team's hidden delirium (#541): each point is a chance that the quest the party picks on the board is swapped for
 * `quest` at the pick. The chance is points x chance_per_point, at most max_chance.
 */
export interface BalanceDelirium {
  /** The quest a swap sends the party to; a stage must bind it. */
  quest: EntityReference;
  /** The swap chance each point adds, in [0, 1]. */
  chance_per_point: number;
  /** The highest swap chance, however many points, in [0, 1]. */
  max_chance: number;
  /** The points from which the party's unease is strong: the quest card flickers as it is picked (whole, min 1). */
  strong_points: number;
  /** The Whispering Shrine (#541). */
  shrine: BalanceSacrificeShrine;
}

/**
 * The Whispering Shrine (#541): a player gives a price (a toll on its Health, gold or an item), once per shrine and
 * visit, and one draw answers: a reward, the party's delirium, or nothing. The toll and boon statuses set their own
 * magnitudes. The toll's stack size is the most a hero may carry.
 */
export interface BalanceSacrificeShrine {
  /** The gold price before any quest is won (min 0). */
  gold_base: number;
  /** The gold the price grows by per quest won this run (min 0). */
  gold_per_quest: number;
  /** The chance of a reward, in [0, 1]. */
  reward_chance: number;
  /** The chance of the party's delirium, in [0, 1]; with reward_chance at most 1. */
  delirium_chance: number;
  /** The delirium points that answer gives (min 1). */
  delirium_points: number;
  /** The chance a reward is the boon rather than a book, in [0, 1]. */
  boon_chance: number;
  /** The chance a generated combat stage carries one, in [0, 1]. */
  place_chance: number;
  toll: EntityReference;
  boon: EntityReference;
}

/** How much threat each kind of hit draws, and how long a fight lasts without activity (#38). */
export interface BalanceThreat {
  /** The threat per point of damage dealt. */
  damage: number;
  /** The threat per point healed. */
  heal: number;
  /** The multiplier of a Threat-type hit (a taunt). */
  threat: number;
  /** The threat per point of mana restored. */
  mana: number;
  /** The seconds without activity after which a threat table is dropped (the fight ends). */
  timeout_secs: number;
  /** The seconds a hit to or from a boss keeps it in that fight (the leash rule). */
  boss_fight_secs: number;
  /** How far above the table's highest threat a Taunt puts its taunter, as a multiplier (1.1: 10% above). */
  taunt_lead: number;
  /** The seconds a monster whose last attacker vanished searches for it before its fight ends. */
  search_secs: number;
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

export interface PrefixFamily {
  kind: DamageKind;
  name: string;
  weapon_triggers: Trigger[];
  step_triggers: Trigger[];
  armour_lines: StatAffix[];
  /** What the prefix does on a weapon, one player sentence (the card shows it). */
  weapon_text: string;
  /** What the prefix does on an armour piece, one player sentence. */
  armour_text: string;
}

/** A passive a weapon can carry: its triggers follow the weapon as its own do. */
export interface WeaponPassive {
  key: string;
  title: string;
  /** The card's sentence, with the numbers. */
  text: string;
  triggers: Trigger[];
}

export interface SynergyStep {
  pieces: number;
  bonus: number;
}

export interface PrefixSynergy {
  per_piece: number;
  steps: SynergyStep[];
}

export interface PrefixRules {
  synergy: PrefixSynergy;
  families: PrefixFamily[];
  chance: RaritySizes;
  epic_lines: StatAffix[];
}
