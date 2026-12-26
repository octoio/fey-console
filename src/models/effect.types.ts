import { EntityReference, FloatRange, HitType } from "./common.types";
import { StatType } from "./stat.types";
import { StatusDuration } from "./status.types";

export enum CharacterTeam {
  Ally = "Ally",
  Enemy = "Enemy",
  Neutral = "Neutral",
}

export enum EffectTargetMechanicType {
  Self = "Self",
  Team = "Team",
  Selected = "Selected",
  Circle = "Circle",
  Rectangle = "Rectangle",
  Cone = "Cone",
}

export type EffectTargetMechanicSelf = {
  type: EffectTargetMechanicType.Self;
};

export type EffectTargetMechanicTeam = {
  type: EffectTargetMechanicType.Team;
  team: CharacterTeam;
};

export type EffectTargetMechanicSelected = {
  type: EffectTargetMechanicType.Selected;
};

export type EffectTargetMechanicCircle = {
  type: EffectTargetMechanicType.Circle;
  hit_count: number;
  radius: number;
  /** A ring: only what stands at least this far from the centre (below `radius`). */
  inner?: number;
  /** true: the harm comes out of the floor: it keeps to the caster's room and spares who stands on a shelter. */
  floor?: boolean;
  /** The hurt ones only, the smallest share of Health first, and never the caster. */
  most_hurt?: boolean;
};

export type EffectTargetMechanicRectangle = {
  type: EffectTargetMechanicType.Rectangle;
  hit_count: number;
  width: number;
  height: number;
  /** Start at the selected target and run on away from the caster (what lies beyond the target). */
  from_target?: boolean;
  /** Lies along the stage's z axis, whatever the aim, its middle this many metres to the +x side of the caster. */
  row?: number;
  /** As a Circle's. */
  floor?: boolean;
};

/** A wedge with its tip on the caster: `angle` is the full opening in degrees (1..360). */
export type EffectTargetMechanicCone = {
  type: EffectTargetMechanicType.Cone;
  hit_count: number;
  radius: number;
  angle: number;
  /** Turns the axis this many degrees to the caster's right (180: behind, negative: left); -180..180, never 0. */
  turned?: number;
};

export type EffectTargetMechanicInternal =
  | EffectTargetMechanicSelf
  | EffectTargetMechanicTeam
  | EffectTargetMechanicSelected
  | EffectTargetMechanicCircle
  | EffectTargetMechanicRectangle
  | EffectTargetMechanicCone;

export enum EffectTarget {
  Ally = "Ally",
  Enemy = "Enemy",
  Any = "Any",
}

export type EffectScaling = {
  base: number;
  scaling: FloatRange;
  stat: StatType;
};

// Resistance that mitigates a damage hit: Armor (Physical) or MagicResist (Magical)
/**
 * The family of a hit (#549). It names what the hit is and does not pick the resistance: the
 * school does.
 */
export type DamageKind =
  | "Physical"
  | "Fire"
  | "Frost"
  | "Arcane"
  | "Poison"
  | "Holy"
  | "Nature"
  | "Void"
  | "Lightning";
export const ALL_DAMAGE_KINDS: DamageKind[] = [
  "Physical",
  "Fire",
  "Frost",
  "Arcane",
  "Poison",
  "Holy",
  "Nature",
  "Void",
  "Lightning",
];
/** The kinds that roll as an equipment prefix: the Balance has one prefix family for each (Lightning has none). */
export const PREFIX_DAMAGE_KINDS: DamageKind[] = [
  "Physical",
  "Fire",
  "Frost",
  "Arcane",
  "Poison",
  "Holy",
  "Nature",
  "Void",
];

export type DamageSchool = "Physical" | "Magical";
export const ALL_DAMAGE_SCHOOLS: DamageSchool[] = ["Physical", "Magical"];

/** A damage bonus on a weak target: below `below` of its maximum health (in (0, 1]) the hit deals `factor` times the damage. */
export type ExecuteBonus = {
  below: number;
  factor: number;
};

export type HitEffect = {
  hit_type: HitType;
  scalers: EffectScaling[];
  target_mechanic: EffectTargetMechanicInternal;
  target: EffectTarget;
  hit_sound: EntityReference;
  can_crit: boolean;
  can_miss: boolean;
  // Damage and Heal only; absent: each scaler goes to the school of its stat
  school?: DamageSchool;
  /** The family of this hit when it differs from its owner's; absent: the kind of the skill or status it belongs to, else Physical. */
  kind?: DamageKind;
  /** Damage only: the hit multiplies on a target below a health fraction. */
  execute?: ExecuteBonus;
  /** Damage only, in [1, 5]: the factor of the damage when the dealer stands behind the target. */
  from_behind?: number;
  /** Damage only: units a surviving target is pushed away from the caster (positive). */
  knockback?: number;
  /** Damage with a Circle only: units a surviving target is dragged toward the middle of the circle (positive). */
  gather?: number;
  /** Damage only, not with a knockback: units a surviving target is dragged towards water (positive). */
  pull?: number;
  /** Damage only, not with a knockback or a pull: units a surviving target is dragged to the caster (positive). */
  hook?: number;
  /** Damage only: mana the caster gets for each target the hit lands on (positive). */
  mana_on_hit?: number;
  /** Damage only, in (0, 5]: the share of the Health this hit takes from each target that heals the dealer; 1 = all of it. */
  drain?: number;
  /** Only with `drain`; true: what the hit takes heals the one who called the dealer, not the dealer. Absent = false. */
  drain_to_summoner?: boolean;
  /** Damage or Heal inside a trigger only, in (0, 2]: adds this share of the raw hit that fired the trigger. */
  trigger_share?: number;
};

export type StatusEffect = {
  target_mechanic: EffectTargetMechanicInternal;
  target: EffectTarget;
  durations: StatusDuration[];
  scalers: EffectScaling[];
  status: EntityReference;
  /** true: remove the status from the targets instead of applying it (durations and scalers must be empty). */
  dispel?: boolean;
  /** In (0, 5]: the share of the Health each damage tick of this application takes that heals who applied it (#803).
   * Only on a status that ticks damage, not with a dispel. */
  drain?: number;
  /** true: a zone or a beam holds this application and renews it at every pulse. */
  pulsed?: boolean;
};

export const ALL_CHARACTER_TEAMS: CharacterTeam[] =
  Object.values(CharacterTeam).sort();

export const ALL_EFFECT_TARGET_MECHANIC_TYPES: EffectTargetMechanicType[] =
  Object.values(EffectTargetMechanicType).sort();

export const ALL_EFFECT_TARGETS: EffectTarget[] =
  Object.values(EffectTarget).sort();
