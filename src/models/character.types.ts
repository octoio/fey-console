import { EntityReference, Metadata, Vector3 } from "./common.types";
import { StatusEffect } from "./effect.types";
import { LevelGrowth, XpChart } from "./progression.types";
import { StatSheet } from "./stat.types";
import { VisualLayer } from "./visual.types";
import type { AudioChoice } from "./audio.types";
import type { TriggerEffect } from "./trigger.types";

/** One disc of a carried prop's body (character.atd `carried_body`): its centre (`x`, `z`) in the walker's own frame,
 * like the prop's own place, and its `radius`. */
export interface CarriedBody {
  x: number;
  z: number;
  radius: number;
}

/** The most discs a carried prop's body may have (fey-data `Validation.max_carried_bodies`): each is a collider the
 * stage moves every tick. */
export const MAX_CARRIED_BODIES = 4;

/** A prop a character carries or pulls (character.atd `carried_prop`): `prop`, `yaw` and `scale` read like a stage
 * prop's; `x` and `z` are in the character's own frame (`z` forward, `x` to its side), `yaw` turns the prop against the
 * character. `bodies`: the prop's solid body, as at most four discs in that same frame (a long cart is two, front and
 * tail), which walls and bodies block like a structure's (fey-rs #589); no disc may overlap its walker's body
 * (fey-data refuses `hypot(x, z) < walker radius + radius`). Absent or empty = no body, nothing collides with it. */
export interface CarriedProp {
  prop: string;
  x: number;
  z: number;
  yaw?: number;
  scale?: number;
  bodies?: CarriedBody[];
}

export enum CharacterType {
  Adventurer = "Adventurer",
  Slime = "Slime",
  Boar = "Boar",
  Beast = "Beast",
}

export const ALL_CHARACTER_TYPES: CharacterType[] =
  Object.values(CharacterType).sort();

/**
 * Whom a character sides with. Separate from the controller: who steers a body (an AI
 * brain or any client) changes at runtime, its faction does not. Whether two factions
 * fight is decided by the game rules (hostile, neutral or friendly), not per character.
 * Players are Adventurers. Folk are the party's wards (the barn doors): friendly to the
 * party but never one of its members.
 */
export enum Faction {
  Adventurers = "Adventurers",
  Wilds = "Wilds",
  Slimes = "Slimes",
  Crypt = "Crypt",
  Neutral = "Neutral",
  Bandits = "Bandits",
  Folk = "Folk",
}

export const ALL_FACTIONS: Faction[] = Object.values(Faction);

/** How dangerous a monster is: drop tables gate and tilt their rewards by it. */
export enum MonsterRank {
  Normal = "Normal",
  Strong = "Strong",
  Boss = "Boss",
}

export const ALL_MONSTER_RANKS: MonsterRank[] = Object.values(MonsterRank);

export type CharacterVariant = {
  scale: Vector3;
};

/** After `after` seconds in combat the effects are applied to the monster itself. */
export type Enrage = {
  after: number;
  effects: StatusEffect[];
  /** The room closes in from then on; absent: it does not. */
  closing_in?: ClosingIn;
};

/** What is farther from the monster than a line drawing in from `from` to `until` metres in `over` seconds takes
 * `effects` (on the Selected Enemy) every `every` seconds. */
export type ClosingIn = {
  from: number;
  until: number;
  over: number;
  every: number;
  effects: TriggerEffect[];
  /** The area effect shown on the ground. */
  vfx: string;
};

/** A step of a rota: the skill, then `pause` seconds before the next. */
export type RotaStep = {
  skill: EntityReference; // Skill
  pause: number;
};

/** What a monster casts, in order: `opening` once, then `cycle` round and round. The first phase has no `below`; a later
 * one starts when the Health falls below that share. */
export type RotaPhase = {
  below?: number;
  opening: RotaStep[];
  cycle: RotaStep[]; // min 1
};

/**
 * A breeding nest: placed on its anchor, no brain, never moves. When its health falls to `burst_at`
 * (a fraction of the maximum, 0.05..0.95) it bursts once: `burst_count` monsters of `burst` come out.
 */
export type Nest = {
  /** Positive radius around the nest where its offspring appear. */
  spawn_radius: number;
  burst_at: number;
  burst: EntityReference; // Character
  burst_count: number; // min 1
};

export type Skittish = {
  alarm_radius: number; // >= 1
  stroll_pace: number; // 0.1..1
  /** Also flees party members (a deer, a rabbit); absent = false. */
  wild?: boolean;
};

// Mirrors validate_model_family in fey-data.
export function modelKeyProblem(key: unknown) {
  if (key != null && (typeof key !== "string" || !/^[a-z][a-z0-9_.-]{0,63}$/.test(key) || /[.-]$/.test(key)))
    return "model_key must start with a lowercase letter, use up to 64 lowercase letters, digits, _, . or - and never end in . or -.";
}

export const BODY_RIGS = ["Fixed", "Hero"] as const;
export const PLAYER_FLAGS = ["include_player_kit", "always_show_mana"] as const;

export function characterPresentationProblem(entity: Character) {
  const { body_rig, model_family } = entity;
  if (body_rig != null && !BODY_RIGS.includes(body_rig))
    return "body_rig must be Fixed, Hero or null.";
  if (body_rig === "Hero" && model_family != null)
    return "Hero cannot have a fixed model_family.";
  for (const field of PLAYER_FLAGS)
    if (entity[field] != null && typeof entity[field] !== "boolean")
      return `${field} must be a boolean or null.`;
}

export type Character = {
  body_rig?: (typeof BODY_RIGS)[number] | null;
  include_player_kit?: boolean | null;
  always_show_mana?: boolean | null;
  step_body?: AudioChoice<"step_body"> | null;
  metadata: Metadata;
  type: CharacterType;
  variant?: CharacterVariant;
  /** Collision radius in units when the body is not the type's base radius times `variant.scale.x` (at least 0.1). */
  body_radius?: number;
  model_family?: string;
  /** Full pack model key. Defaults to the resolved family. */
  model_key?: string | null;
  /** Look layers the monster owns. */
  visual_layers?: VisualLayer[];
  /** A prop the character carries or pulls (the merchant's hand cart), drawn under its body so it moves and turns
   * with it. */
  carried_prop?: CarriedProp;
  /** The side the character fights for (default Neutral: attacked by nobody, attacks nobody). */
  faction?: Faction;
  vision_range: number;
  /** The skill it attacks with unarmed. Absent only for what never attacks: a structure or a skittish animal (fey-data refuses any other character without one, and those two with one). */
  auto_attack?: EntityReference;
  /** true: its summons take its own faction. */
  summon_uses_own_faction?: boolean;
  skills: EntityReference[];
  /** One of its `skills` that a rooted, called character keeps for the nearest enemy that is casting (absent: nothing). */
  at_casters?: EntityReference;
  stat_sheet: StatSheet;
  drop_table: EntityReference;
  /** Played where the character is hurt (absent: the generic hurt sound). */
  hurt_sound?: EntityReference;
  /** Played where the character dies (absent: the generic death sound). */
  death_sound?: EntityReference;
  /** The female body's own, absent: the ones above. */
  female_hurt_sound?: EntityReference;
  female_death_sound?: EntityReference;
  /** The grunt as it starts the swing of a skill marked `effort` (absent: none). */
  effort_sound?: EntityReference;
  /** The female body's grunt; absent: `effort_sound` for both bodies. */
  female_effort_sound?: EntityReference;
  /** The cry the monster lets out the first time it turns on the party, once per monster and stage (absent: silent). */
  aggro_sound?: EntityReference;
  /** The creature's attack voice, heard where a skill it casts says AttackVoice (absent: silent). */
  attack_sound?: EntityReference;
  /** Heard where a called character stood when it goes without dying: its time is over, or its summoner called another
   * (absent: silent). */
  leave_sound?: EntityReference;
  /** The call an ambient animal lets out now and then where it can be heard (absent: silent). */
  call_sound?: EntityReference;
  enrage?: Enrage;
  /** Character level curve (default: the game's). */
  xp_chart?: XpChart;
  /** Starting level (default 1). Stats change only through level_growth; scales the XP a kill pays and the damage rule against the opponent's level. */
  level?: number;
  /** How fast this monster's damage grows with its level, a factor on the global growth (`monster_damage_growth` of the balance); absent = 1, 0 to 3. */
  damage_growth?: number;
  /** How fast this monster's Health grows with its level, a factor on the global growth (`monster_health_growth` of the balance); absent = 1, 0 to 3. */
  health_growth?: number;
  /** Per-level stat growth and level cap. */
  level_growth?: LevelGrowth;
  /** Normal (default), Strong or Boss. */
  rank?: MonsterRank;
  /** true: goes for hostile healers instead of the threat holder. */
  hunts_healers?: boolean;
  /** true: a melee monster fights hit and run (strikes, backs off out of melee reach until its attack is ready). */
  hit_and_run?: boolean;
  /** true: not slowed by water ground. */
  swims?: boolean;
  /** true: cannot be targeted or seen until it acts (starts a cast, or an area effect hits it). */
  lurks?: boolean;
  /** true: a structure (the barn doors): it stands, has no brain, level or status and is never pushed. */
  structure?: boolean;
  /** true: nothing touches it, harm or help, but what it does itself, unless it bears a status that opens it. */
  closed?: boolean;
  /** true: fights but never leaves its place: never walks and is not pushed, pulled or carried. */
  rooted?: boolean;
  /** true, of a rooted character only: nothing from outside its room reaches it. */
  own_room_only?: boolean;
  /** The share of a kill's XP it pays, below 1; 0: a part of another's fight, no XP and no loot. Absent: all of it. */
  kill_xp_share?: number;
  /** What it casts in a fight, phase by phase; absent: its `skills` as its brain picks them. */
  rota?: RotaPhase[];
  /** true: background life (a sheep): others walk through it, no name, a health bar only once hurt, no minimap mark. Only Folk or Neutral, never a structure or a nest. */
  ambient?: boolean;
  /** Present: an animal. It wanders in its home area, runs from hostiles within alarm_radius and strolls at stroll_pace of its speed. Folk only. */
  skittish?: Skittish;
  /** Present: the character is a breeding nest. */
  nest?: Nest;
  /** Splash below this health share (strictly between 0 and 1) and burst on death, independently of nest.burst_at. */
  goo_splash_at?: number | null;
  /** What the director pays in credits to spawn this monster in a wave (>= 1; absent = the default cost). Bosses are never bought. */
  director_cost?: number;
  /** Equipment (entity references) a new player character wears. */
  starting_equipment?: EntityReference[];
  /** Weapons (entity references) a new player character wields. */
  starting_weapons?: EntityReference[];
  /** PersonalQuest a new player character opens with (the first of its personal line). */
  first_personal_quest?: EntityReference;
  /** PersonalQuest pool the offer of three draws from after the first one; absent or empty = no offer. */
  personal_quests?: EntityReference[];
};

export type CharacterEntityDefinition = {
  id: string;
  owner: string;
  type: string;
  key: string;
  version: number;
  entity: Character;
};
