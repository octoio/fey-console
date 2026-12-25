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
  /** The owner healed past max health; the amount is the overheal. */
  Overheal = "Overheal",
  /** The owner blocked a hit; other = the attacker; the amount is the damage the block took off. */
  Block = "Block",
  /** The owner's skill or status ended a cast or channel of another; other = the one interrupted. */
  Interrupt = "Interrupt",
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
}

export const ALL_TRIGGER_CENTRES: TriggerCentre[] =
  Object.values(TriggerCentre).sort();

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
  /** What each tick of the new stack deals, from the owner's stats. */
  scalers: EffectScaling[];
  /** Heard at the owner once for each blow that carries something; absent: silent. */
  sound?: EntityReference;
};

/** The finished cast leaves its element on the owner: the mark whose kind it is goes on, any other of the list goes off. */
export type TriggerImbue = {
  /** Statuses with an element as their kind, no two the same, that do not end by themselves. */
  marks: EntityReference[];
};

/** Exactly one of hit, status, skill, summon, echo, spread, imbue. Targets: the caster is the owner, the selected target is "other". */
export type TriggerEffect = {
  hit?: HitEffect;
  status?: StatusEffect;
  /** The instant Hit and Status nodes of this skill run as if cast for free by the owner. */
  skill?: EntityReference;
  /** Only with `skill`; true: the skill goes off whole (its delays, loops, zones and projectiles too), aimed at the
   * spot where the trigger's centre stands now. It raises no further triggers and ends with its owner's life.
   *  The owner has one of it at a time: the next takes the place of the last and keeps its rhythm. */
  whole?: boolean;
  summon?: TriggerSummon;
  /** Only on a terminal CastFinish or SummonerCastFinish trigger. */
  echo?: TriggerEcho;
  /** Only on a Hit trigger. */
  spread?: TriggerSpread;
  /** Only on a CastFinish trigger. */
  imbue?: TriggerImbue;
  /** true, only with a hit that has no kind: it takes the kind of the mark an imbue of the same owner left. */
  imbued?: boolean;
  /** Show this cast as a combo on the owning skill card. */
  card_combo?: boolean;
  /** Leave "other" out of the targets (a chain jump). */
  exclude_other?: boolean;
};

export type Trigger = {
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
  /** For StatusApplied: the status that was applied. For Hit: a status "other" already carried when the hit landed. */
  status?: EntityReference;
  min_stacks?: number;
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
  /** true: not raised by a tick of a status (damage or healing over time). Only on Hit, DamageTaken, Heal and Overheal. */
  skip_ticks?: boolean;
  /** How many more times this trigger may fire inside a chain it already fired in (absent or 0: never again). */
  repeats?: number;
  /** true: the effects raise no further triggers. */
  terminal?: boolean;
  effects: TriggerEffect[];
};
