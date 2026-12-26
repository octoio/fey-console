import { timingProblem } from "./attack-timing";
import { EntityReference, Metadata, Vector3 } from "./common.types";
import {
  DamageKind,
  EffectTarget,
  EffectTargetMechanicInternal,
  HitEffect,
  StatusEffect,
} from "./effect.types";
import { SkillExperience } from "./progression.types";
import { QualityType } from "./quality.types";
import { RequirementEvaluation } from "./requirement.types";
import { Trigger } from "./trigger.types";
import { SkillVfx, validVfxKey } from "./vfx.types";
import { ALL_WEAPON_CATEGORIES, WeaponCategory } from "./weapon.types";
import type { SkillIcon } from "./icon.types";

export enum SkillCategory {
  Offense = "Offense",
  Defense = "Defense",
  Utility = "Utility",
  Healing = "Healing",
  Control = "Control",
  Mobility = "Mobility",
}

/** How far the target may be from the caster; no rule reads a shortest reach. */
export type CastDistance = {
  max: number;
};

export type SkillCost = {
  mana: number;
};

export enum SkillTargetType {
  Self = "Self",
  Ally = "Ally",
  Enemy = "Enemy",
  Any = "Any",
  Position = "Position",
  None = "None",
  DeadAlly = "DeadAlly",
}

export enum SkillActionNodeType {
  Sequence = "Sequence",
  Parallel = "Parallel",
  Delay = "Delay",
  Animation = "Animation",
  Sound = "Sound",
  Hit = "Hit",
  Status = "Status",
  Summon = "Summon",
  Projectile = "Projectile",
  Move = "Move",
  Requirement = "Requirement",
  Interrupt = "Interrupt",
  Cleanse = "Cleanse",
  Bubble = "Bubble",
  CallDrain = "CallDrain",
  AttackVoice = "AttackVoice",
  Trap = "Trap",
}

/** The node types that hold one `child` instead of a list of `children`. */
export const SINGLE_CHILD_NODE_TYPES: string[] = [
  SkillActionNodeType.Requirement,
  SkillActionNodeType.Trap,
];

export const presentationRoles = {
  Hit: ["Preview", "ReleaseReach", "FlightLine"],
  Status: ["Preview", "ReleaseReach"],
  Interrupt: ["Preview"],
  Projectile: ["Preview"],
  Bubble: ["Preview"],
} as const;
export const strikeCues = ["Each", "RepeatsOnly"] as const;

export type ActionPresentation = {
  presentation_roles?: (typeof presentationRoles.Hit)[number][];
  strike_cue?: (typeof strikeCues)[number];
  combo_summary?: boolean;
};

export type SkillActionBubbleNode = SkillActionNode & {
  type: SkillActionNodeType.Bubble;
  radius: number;
  duration: number;
  presentation_roles?: "Preview"[];
};

export type SkillActionNode = {
  type: SkillActionNodeType;
  name: string;
};

export type SkillActionSequenceNode = SkillActionNode & {
  type: SkillActionNodeType.Sequence;
  children: SkillActionNode[];
  loop: number;
};

export type SkillActionParallelNode = SkillActionNode & {
  type: SkillActionNodeType.Parallel;
  children: SkillActionNode[];
  loop: number;
  /** One child instead of all: drawn at the cast, or the next one with every cast. */
  pick?: "Random" | "InTurn";
};

export type SkillActionDelayNode = SkillActionNode & {
  type: SkillActionNodeType.Delay;
  delay: number;
};

export type SkillActionAnimationNode = SkillActionNode & {
  type: SkillActionNodeType.Animation;
  show_progress: boolean;
  duration: number;
  animations: string[];
};

export type SkillActionSoundNode = SkillActionNode & {
  type: SkillActionNodeType.Sound;
  sound: EntityReference;
};

export type SkillActionHitEffectNode = SkillActionNode & ActionPresentation & {
  type: SkillActionNodeType.Hit;
  hit_effect: HitEffect;
  /** true: a body that such a node of this cast already hit is left out. */
  once?: boolean;
  /** Pulses in the same zone share one visual for the life of the cast. */
  zone?: string;
  /** true: show the small impact even on a local or critical hit. */
  subdued_impact?: boolean;
  /** Acts this many units from the caster's place, the way the cast was aimed. */
  along?: number;
};

export type SkillActionStatusEffectNode = SkillActionNode & {
  type: SkillActionNodeType.Status;
  presentation_roles?: (typeof presentationRoles.Status)[number][];
  status_effect: StatusEffect;
  /** Pulses in the same zone share one visual for the life of the cast. */
  zone?: string;
  /** As a Hit node's. */
  along?: number;
};

export type SkillActionSummonNode = SkillActionNode & {
  type: SkillActionNodeType.Summon;
  summon_entity: EntityReference;
  position_offset: Vector3;
  /** Seconds the summon lives; absent = until it dies or its summoner does. */
  lifetime?: number;
  /** How many summons of this entity, or of its `group`, one summoner may have alive. */
  max_alive?: number;
  /** `max_alive` (then required) counts every summon of this group, not this entity alone. */
  group?: string;
  /** At `max_alive` the oldest one goes and the new one stands; absent = no new one. */
  renews?: boolean;
  /** Its maximum Health, as a share of the summoner's. Both shares or neither; absent = its own. */
  health_share?: number;
  /** Its Attack Power, as a share of the damage one blow of the summoner's weapon deals. */
  damage_share?: number;
  /** true: one stands in each doorway of the caster's room, for its lifetime (then required). */
  doorways?: boolean;
  /** The status effects it arrives under, each on itself. */
  under?: StatusEffect[];
  /** The summoner steers the summon for its lifetime while its body idles. */
  controlled?: boolean;
  /** As a Hit node's: it is placed there, `position_offset` counted in the frame of the aim. */
  along?: number;
};

export const TRAP_SETTERS = ["Enemy", "HurtAlly"] as const;

/**
 * A trap thrown at the aimed ground point: it flies `flight` s, arms `arm` s after landing, waits `lifetime` s, and the
 * first of `set_off_by` to touch its `radius` runs `child` there.
 */
export type SkillActionTrapNode = SkillActionNode & {
  type: SkillActionNodeType.Trap;
  /** The look on the ground: a key of the client's trap models. */
  model: string;
  flight: number;
  arm: number;
  lifetime: number;
  radius: number;
  set_off_by: typeof TRAP_SETTERS[number];
  child: SkillActionNode;
};

export enum SkillMoveMode {
  Dash = "Dash",
  Blink = "Blink",
  ShadowStep = "ShadowStep",
  Swap = "Swap",
  Retreat = "Retreat",
}

/**
 * Moves the caster. Dash: `distance` units over `duration` s, through bodies (needs both > 0).
 * Blink and ShadowStep: instant, `distance` is the range (duration 0). Swap: trades places with
 * the target (both 0). Retreat: like a Dash, straight away from the selected target, facing it.
 */
export type SkillActionMoveNode = SkillActionNode & {
  type: SkillActionNodeType.Move;
  mode: SkillMoveMode;
  distance: number;
  duration: number;
};

export enum ProjectileSpawnPositionType {
  Character = "Character",
}

export type ProjectileSpawnPosition = {
  type: ProjectileSpawnPositionType;
  position: Vector3;
  offset: Vector3;
};

/** The fewest and most shots of a ring (fey-data `validate_ring`). */
export const RING_MIN = 2;
export const RING_MAX = 16;

export type SkillActionProjectileNode = SkillActionNode & {
  type: SkillActionNodeType.Projectile;
  presentation_roles?: (typeof presentationRoles.Projectile)[number][];
  projectile: EntityReference;
  spawn_position: ProjectileSpawnPosition;
  direction: Vector3;
  /**
   * That many shots at once ({@link RING_MIN} to {@link RING_MAX}), evenly around the caster, the
   * first along the aim; the projectile must be Straight without a pair shock. Absent: one shot.
   */
  ring?: number;
  /** `count` shots, `interval` s apart, at random places within `spread` of the caster (an Arc; never with a ring). */
  scatter?: { count: number; interval: number; spread: number };
};

export type SkillActionRequirementNode = SkillActionNode & {
  type: SkillActionNodeType.Requirement;
  requirements: RequirementEvaluation;
  child: SkillActionNode;
};

/**
 * Cancels the running cast of each character the mechanic and team pick (the mechanic must be
 * Selected, which stands for the interrupted character). `on_interrupt` is a status applied to
 * each character whose cast was really cancelled.
 */
export type SkillActionInterruptNode = SkillActionNode & {
  type: SkillActionNodeType.Interrupt;
  presentation_roles?: (typeof presentationRoles.Interrupt)[number][];
  target_mechanic: EffectTargetMechanicInternal;
  target: EffectTarget;
  on_interrupt?: StatusEffect;
};

/**
 * Removes every harmful status from each character the mechanic and team pick: a status the world
 * put on, or a character hostile to the bearer, control and damage over time alike. What the bearer
 * or its allies put on stays. Aimed at allies or the caster only (fey-data refuses an enemy target).
 */
export type SkillActionCleanseNode = SkillActionNode & {
  type: SkillActionNodeType.Cleanse;
  target_mechanic: EffectTargetMechanicInternal;
  target: EffectTarget;
};

/**
 * The nearest drain within 24 units of the caster that is not spent pours one batch at once (a
 * quest's StartDrains made them); the drains the quest keeps for a call (its call_anchor) come
 * first and are never spent. Nothing when none is in reach or the swarm is at its cap.
 */
export type SkillActionCallDrainNode = SkillActionNode & {
  type: SkillActionNodeType.CallDrain;
};

/**
 * The caster's own attack voice (its character's `attack_sound`), or nothing for a caster without
 * one. A skill says a creature's voice only this way: fey-data refuses a Sound node naming it.
 */
export type SkillActionAttackVoiceNode = SkillActionNode & {
  type: SkillActionNodeType.AttackVoice;
};

/**
 * A channelled skill: the caster stands still (or walks, `walk_speed`) and the skill works until the mana cannot pay the next
 * pulse, the caster moves, casts, is stunned or cancels. `cost.mana` is the start cost. Its tree is the
 * opening (one Beam projectile node); the target type is None.
 */
export type SkillChannel = {
  /** A bot keeps its aim on the selected target during the channel. */
  track_target?: boolean;
  /** Seconds between pulses (at least 0.1). */
  pulse_interval: number;
  /** Mana paid at each pulse (at least 1): the channel ends when it cannot. */
  pulse_cost: number;
  /** Degrees per second the beam follows the aim; 0 keeps the starting direction. */
  turn_rate: number;
  /** Loops at the caster for as long as the channel is held. */
  hold_sound?: EntityReference;
  /** The longest it lasts, in seconds; absent: as long as the mana pays. */
  duration?: number;
  /** The share of its speed the caster walks at while it channels, in (0, 1]; absent: a step ends the channel. */
  walk_speed?: number;
  /** true: it lasts as long as the player holds the key; absent: pressed once, it runs on. */
  held?: boolean;
  /** true: the beam follows no aim, it turns to the right by itself at `turn_rate`. */
  turns?: boolean;
  /** What a model that stages the skill plays while it is held, and once when it ends. */
  hold_animation?: string;
  end_animation?: string;
};

export function fallbackClipProblem(clip: unknown) {
  if (clip != null && (typeof clip !== "string" || !clip.length))
    return "fallback_clip must be a nonempty string.";
}

export type AttackTiming = { type: "Strike" } | { type: "FirstEffectFor"; weapon: WeaponCategory };

export function validTiming(timing: AttackTiming) {
  return timing.type === "Strike" ||
    (timing.type === "FirstEffectFor" && ALL_WEAPON_CATEGORIES.includes(timing.weapon));
}

export function isVfxRecord(value: unknown) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function validReleaseScale(scale: unknown): boolean {
  if (typeof scale !== "number") return false;
  const duration = Math.fround(scale);
  return duration > 0 && Number.isFinite(duration) && Number.isFinite(Math.fround(1 / duration));
}

export function skillPresentationProblem(skill: Skill) {
  const { attack_timing, clamp_cursor, vfx, target_type, channel } = skill;
  if (attack_timing != null && !validTiming(attack_timing))
    return "Use Strike or FirstEffectFor with a weapon category, or omit attack_timing for Cast.";
  const timingError = timingProblem(skill);
  if (timingError) return timingError;
  if (clamp_cursor != null && typeof clamp_cursor !== "boolean") return "clamp_cursor must be a boolean.";
  if (clamp_cursor && (target_type !== SkillTargetType.Position || channel != null))
    return "clamp_cursor requires an unchannelled Position target.";
  if (vfx == null) return;
  if (!isVfxRecord(vfx)) return "vfx must be an object.";
  if (vfx.show_all_links != null && typeof vfx.show_all_links !== "boolean")
    return "vfx.show_all_links must be a boolean.";
  if (vfx.release != null && !validVfxKey(vfx.release))
    return "vfx.release must use lowercase letters, digits or hyphens in nonempty groups separated by /.";
  const release = vfx.triggered_release;
  if (release == null) return;
  if (!isVfxRecord(release)) return "vfx.triggered_release must be an object.";
  if (release.mirror != null && typeof release.mirror !== "boolean")
    return "vfx.triggered_release.mirror must be a boolean.";
  const scale = release.duration_scale;
  if (scale != null && !validReleaseScale(scale))
    return "vfx.triggered_release.duration_scale and its reciprocal must be positive finite f32 values.";
  if (vfx.release == null) return "vfx.release is required for triggered_release.";
}

export const HEAL_ROLES = ["RestOnly", "Party"] as const;

/** A held cast: full at `strike`, stronger at each stage, costing Health when held past the last. */
export type SkillCharge = {
  strike: number;
  stages: { after: number; power: number }[];
  overhold: { every: number; health: number };
  /** Seconds a full charge may be held before it releases by itself. */
  auto_release_secs: number;
};

// As fey-data's charge_stages_ordered
export function chargeProblem({ charge }: Pick<Skill, "charge">) {
  if (charge == null) return;
  if (!(charge.strike > 0 && charge.auto_release_secs > 0)) return "charge: strike and auto release must be above 0.";
  let after = 0;
  let power = 1;
  for (const stage of charge.stages ?? []) {
    if (!(stage.after > after && stage.power > power))
      return "charge: every stage comes later and is stronger than the one before, the first above power 1.";
    ({ after, power } = stage);
  }
  if (!charge.stages?.length) return "charge needs a stage.";
}

export type Skill = SkillIcon & {
  /** Party also counts for resting; RestOnly does not qualify for rescue or healer focus. */
  heal_role?: typeof HEAL_ROLES[number];
  revive_as_heal?: boolean;
  fizzle_on_move_failure?: boolean;
  charge?: SkillCharge;
  /** The caster may cast it only below this share of its maximum Health, in (0, 1]. */
  needs_health_below?: number;
  /** true: the caster grunts as the swing starts (its character's `effort_sound`). */
  effort?: boolean;
  attack_timing?: AttackTiming | null;
  clamp_cursor?: boolean | null;
  fallback_clip?: string | null;
  metadata: Metadata;
  quality: QualityType;
  icon_reference: EntityReference;
  categories: SkillCategory[];
  cost: SkillCost;
  cooldown: number;
  target_type: SkillTargetType;
  /** The family of the skill's hits (#549); the resistance comes from the school, not from the kind. */
  kind: DamageKind;
  execution_root: SkillActionNode;
  cast_distance: CastDistance;
  /** Skill XP earned on use and how the level scales the skill; absent = no XP. */
  experience?: SkillExperience;
  /** true: the caster may walk while casting and the cast runs on (movement skills); absent = a move input before the cast window ends cancels the cast. */
  walk_while_casting?: boolean;
  /** true: casting this skill cancels the cast in progress (a dash). */
  cancels_cast?: boolean;
  /** A channelled skill (see SkillChannel). */
  channel?: SkillChannel;
  /** false: no interrupt cancels a cast of this skill and the HUD offers no "interrupt!" (a boss that is immune). Absent = true. */
  interruptible?: boolean;
  /** true: a hit that costs the caster Health during the cast cancels it. Absent = false. */
  breaks_on_hit?: boolean;
  /** Enables the idle shortcut to release all control groups on the driven body. */
  releases_status?: EntityReference | null;
  /** The caster must carry this status to cast the skill. */
  needs_status?: EntityReference;
  /** How many casts can be stocked; one charge comes back every cooldown. Absent = 1. */
  charges?: number;
  /** Seconds from the start of the cast to the hit moment (clip rate = impact time / hit_delay). */
  hit_delay?: number;
  /** Fire while the character knows the skill. */
  triggers?: Trigger[];
  /** Visual effects by phase; presentation only. */
  vfx?: SkillVfx;
};

export type SkillEntityDefinition = {
  id: string;
  owner: string;
  type: string;
  key: string;
  version: number;
  entity: Skill;
};
export const ALL_SKILL_CATEGORIES: SkillCategory[] =
  Object.values(SkillCategory).sort();

export const ALL_SKILL_TARGET_TYPES: SkillTargetType[] =
  Object.values(SkillTargetType).sort();

export const ALL_SKILL_ACTION_NODE_TYPES: SkillActionNodeType[] =
  // Bubble can be edited when loaded, but has no creation defaults.
  Object.values(SkillActionNodeType).filter((type) => type !== SkillActionNodeType.Bubble).sort();

export const ALL_SKILL_MOVE_MODES: SkillMoveMode[] =
  Object.values(SkillMoveMode).sort();

export const ALL_PROJECTILE_SPAWN_POSITION_TYPES: ProjectileSpawnPositionType[] =
  Object.values(ProjectileSpawnPositionType).sort();
