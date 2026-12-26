import { EntityReference } from "./common.types";
import { DamageKind, EffectScaling, HitEffect, StatusEffect } from "./effect.types";

/** What raises a trigger. The owner is the subject of the event; "other" is its counterpart. */
export enum TriggerOn {
  /** The owner dealt damage that was not dodged. */
  Hit = "Hit",
  /** The owner dealt a critical hit or heal. */
  Crit = "Crit",
  /** The owner dealt the last damage to a character that died. */
  Kill = "Kill",
  /** The owner healed (also at full health, with amount 0). */
  Heal = "Heal",
  /** The owner dodged a hit. */
  Dodge = "Dodge",
  /** The owner applied a status. */
  StatusApplied = "StatusApplied",
  /** The owner took damage that was not dodged. */
  DamageTaken = "DamageTaken",
  /** The owner died (equipment and skill triggers only). */
  Death = "Death",
  /** A living teammate of the owner died. */
  AllyDeath = "AllyDeath",
  /** An enemy of the living owner died, whoever killed it (a creature: no nest, no structure). */
  EnemyDeath = "EnemyDeath",
  /** The owner started a cast. */
  CastStart = "CastStart",
  /** The owner finished a cast. */
  CastFinish = "CastFinish",
  /** Whoever called the owner finished a cast that was no basic attack; other = that one. Only on a skill of a
   * character something calls. */
  SummonerCastFinish = "SummonerCastFinish",
  /** The owner blocked a hit; other = the attacker; the amount is the damage the block took off. */
  Block = "Block",
  /** The owner's trap went off; other = whoever set it off. */
  TrapSprung = "TrapSprung",
}

export const ALL_TRIGGER_ONS: TriggerOn[] = Object.values(TriggerOn).sort();

/** How "other" must relate to the owner. */
export enum TriggerRelation {
  Any = "Any",
  Enemy = "Enemy",
  /** Same team, the owner included. */
  Ally = "Ally",
  /** Same team, the owner excluded: another character. */
  Teammate = "Teammate",
  /** The owner itself. */
  Owner = "Owner",
}

export const ALL_TRIGGER_RELATIONS: TriggerRelation[] =
  Object.values(TriggerRelation).sort();

/** Whom a firing trigger's effects select, so where an area is centred or which way it starts; Death keeps the corpse. */
export enum TriggerCentre {
  /** The other party of the event: the default when the field is absent. */
  Other = "Other",
  /** The one who holds the trigger: an area "around you". */
  Owner = "Owner",
  Caught = "Caught",
}

export const ALL_TRIGGER_CENTRES: TriggerCentre[] =
  Object.values(TriggerCentre).sort();

/** What a status that was applied does to its bearer, read from its mechanic and never from its name. */
export enum Affliction {
  Stun = "Stun",
  Root = "Root",
  /** A lower movement speed. */
  Slow = "Slow",
}

/** A character called to the owner's side: its summon, with no loot and no experience. */
export type TriggerSummon = {
  character: EntityReference;
  /** Seconds it lives. */
  lifetime: number;
  /** Its maximum Health, as a share of the owner's. */
  health_share: number;
  /** Its Attack Power, as a share of the damage one blow of the owner's weapon deals. */
  damage_share: number;
  /** How many called by this trigger may stand per owner; at the limit the trigger does not fire. */
  max_alive: number;
  /** It hunts the enemy nearest to itself within this many metres; absent: it fights beside its owner. */
  seek?: number;
};

/** The finished cast goes off once more, from the place and in the direction it was finished. */
export type TriggerEcho = {
  /** Seconds after the cast. */
  delay: number;
  /** The share of its damage, healing, wards and effects over time. */
  share: number;
  /** true: only what `share` weakens is repeated: damage, healing, wards and effects over time. Absent = false. */
  amounts_only?: boolean;
};

/** The blow carries wounds: "other" gets one stack of each status that ticks damage which another enemy struck by the
 * same blow has more stacks of. */
export type TriggerSpread = {
  /** Fallback for damage over time without passive_strength. */
  scalers: EffectScaling[];
  /** Heard at the owner once for each blow that carries something; absent: silent. */
  sound?: EntityReference;
};

/** The finished cast leaves its element on the owner: the mark whose kind it is goes on, any other of the list goes off. */
export type TriggerImbue = {
  /** Statuses with an element as their kind, no two the same, that do not end by themselves. */
  marks: EntityReference[];
};

/** Every stack of the status on "other", whoever put it there, ends at once; what their ticks had left is one hit. */
export type TriggerCollapse = {
  /** Ticks damage, owns its duration and does not fade. */
  status: EntityReference;
};

/** Exactly one of hit, status, skill, summon, echo, repeat_trap, spread, imbue, collapse, gold. Targets: the caster is the owner, the selected target is "other". */
export type TriggerEffect = {
  hit?: HitEffect;
  status?: StatusEffect;
  /** Number of stacks to apply, one by default. */
  stacks?: number;
  /** The instant Hit and Status nodes of this skill run as if cast for free by the owner. */
  skill?: EntityReference;
  /** Only with `skill`; true: the skill goes off whole (its delays, loops, zones and projectiles too), aimed at the
   * spot where the trigger's centre stands now. It raises no further triggers and ends with its owner's life.
   *  The owner has one of it at a time: the next takes the place of the last and keeps its rhythm. */
  whole?: boolean;
  summon?: TriggerSummon;
  /** Only on a terminal CastFinish or SummonerCastFinish trigger. */
  echo?: TriggerEcho;
  /** Repeat this trap at its original position after this many seconds. */
  repeat_trap?: number;
  /** Only on a Hit trigger. */
  spread?: TriggerSpread;
  /** Only on a CastFinish trigger. */
  imbue?: TriggerImbue;
  /** Only on a Hit, Crit or StatusApplied trigger. */
  collapse?: TriggerCollapse;
  /** Gold for the owner's hero, at least 1, by the rules of a corpse's gold. */
  gold?: number;
  /** true, only with a hit: of those it reaches, only the one with the smallest share of its Health left; nobody when
   * all are whole. */
  most_hurt?: boolean;
  /** Only with a hit: as many times as strong as "other" has stacks of this status; with none it does not fire. */
  per_stack?: EntityReference;
  /** true, only with a hit that has no kind: it takes the kind of the mark an imbue of the same owner left. */
  imbued?: boolean;
  /** Show this cast as a combo on the owning skill card. */
  card_combo?: boolean;
  /** Leave "other" out of the targets (a chain jump). */
  exclude_other?: boolean;
};

export type Trigger = {
  /** Display this skill's title in the combat log; absent: the owner is named. */
  label_skill?: EntityReference; // Skill
  /** Unique among the triggers of one owner; shows up in the balance metrics. */
  key: string;
  /** The player sentence an item card prints for this trigger: what happens, in one line, no numbers.
   * Required on a weapon's or an equipment piece's triggers, refused on a status's, a skill's or a prefix's (fey-data). */
  text?: string;
  on: TriggerOn;
  kind?: DamageKind;
  relation?: TriggerRelation;
  /** Whom the effects select; absent = Other. */
  centre?: TriggerCentre;
  /** Probability in [0, 1], drawn from the Trigger stream. */
  chance: number;
  /** Internal cooldown in seconds, per owner and trigger. */
  cooldown: number;
  /** The event amount (effective damage or healing) must be at least this. */
  min_amount?: number;
  /** The event amount must be at least this share of the owner's maximum Health, in (0, 1]. */
  min_amount_share?: number;
  /** StatusApplied: the status that was applied. Hit and Crit: a status "other" already carried when the blow landed. */
  status?: EntityReference;
  /** Only with status: "other" has at least this many stacks (at least 1). Absent, a Hit and a Crit ask for one. */
  min_stacks?: number;
  /** Only on StatusApplied: the status does one of these to "other". */
  inflicts?: Affliction[];
  /** true: only the first hit of the owner's basic attack on "other" in the life of that one. Only on Hit. */
  first_attack?: boolean;
  /** On Hit, Crit or Kill, only a direct hit of the main hand's own basic attack. */
  own_basic_attack?: boolean;
  /** One roll per hit, crit or status blow. A spring and its statuses share a blow. */
  once_per_blow?: boolean;
  /** Only when "other" stands within this many metres of the owner, edge to edge (as a cast distance is measured). */
  max_range?: number;
  /** Only events raised by effects of chain depth up to this one. */
  max_chain?: number;
  /** Fire only on every n-th event that passed the filters above (at least 2). */
  every?: number;
  /** true: not for a boss as "other". Only on Hit, Kill and EnemyDeath. */
  skip_bosses?: boolean;
  /** true: not for a summon as "other". Only on Kill and EnemyDeath. */
  skip_summons?: boolean;
  /** true: only when the owner hurt "other" before it died, by a hit or a tick. Only on EnemyDeath. */
  hurt_by_owner?: boolean;
  /** true: the one who put the status on does the effects, not the one who carries it. Only on a status' trigger. */
  by_applier?: boolean;
  /** true: not raised by a tick of a status (damage or healing over time). Only on Hit, DamageTaken and Heal. */
  skip_ticks?: boolean;
  /** How many more times this trigger may fire inside a chain it already fired in (absent or 0: never again). */
  repeats?: number;
  /** true: only reactions to a death, including Kill, can follow. */
  terminal?: boolean;
  effects: TriggerEffect[];
};
