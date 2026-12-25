import { EntityReference, HitType } from "./common.types";
import { ALL_DAMAGE_KINDS, type DamageKind } from "./effect.types";
import { StatType } from "./stat.types";
import { Trigger } from "./trigger.types";
import { StatusVfx, validVfxKey } from "./vfx.types";
import type { StatusIcon } from "./icon.types";

export enum StatusDurationType {
  Chrono = "Chrono",
  Room = "Room",
  Dungeon = "Dungeon",
}

export const ALL_STATUS_DURATION_TYPES: StatusDurationType[] =
  Object.values(StatusDurationType).sort();

export type StatusDuration = {
  type: StatusDurationType;
  value: number;
};

export enum StatusEffectMechanicType {
  StatChange = "StatChange",
  HitOverTime = "HitOverTime",
  Control = "Control",
  CrowdControl = "CrowdControl",
  Shield = "Shield",
  Submerge = "Submerge",
  HitShield = "HitShield",
}

export const ALL_STATUS_EFFECT_MECHANIC_TYPES: StatusEffectMechanicType[] =
  Object.values(StatusEffectMechanicType).sort();

export type StatusEffectMechanicStatChange = {
  type: "StatChange";
  stat: StatType;
};

export type StatusEffectMechanicHitOverTime = {
  type: "HitOverTime";
  hit: HitType;
  tick_rate: number;
};

/** How a Control status moves controllers while it lasts. */
export enum StatusControlMode {
  /** Controllers of the afflicted characters rotate among them. */
  Shuffle = "Shuffle",
  /** The caster and the first afflicted character exchange controllers. */
  SwapWithSource = "SwapWithSource",
  /** The caster takes control of the afflicted character. */
  Dominate = "Dominate",
}

export const ALL_STATUS_CONTROL_MODES: StatusControlMode[] =
  Object.values(StatusControlMode).sort();

export type StatusEffectMechanicControl = {
  type: "Control";
  mode: StatusControlMode;
  /** Seconds a takeover of a player's body winds up before it lands; Dominate and SwapWithSource name one. */
  windup_secs?: number;
};

export type StatusEffectMechanicInternal =
  | StatusEffectMechanicStatChange
  | StatusEffectMechanicHitOverTime
  | StatusEffectMechanicControl
  | StatusEffectMechanicCrowdControl
  | StatusEffectMechanicShield
  | StatusEffectMechanicSubmerge
  | StatusEffectMechanicHitShield;

/** What a CrowdControl status takes away from the afflicted. A slow is a StatChange on MovementSpeedModifier. */
export enum CrowdControlEffect {
  /** Cannot move or cast; a running cast is interrupted. */
  Stun = "Stun",
  /** Cannot move; casting is unaffected. */
  Root = "Root",
  /** Cannot cast, a running cast is interrupted; movement is unaffected. */
  Silence = "Silence",
  /** The target attacks the status source (monsters only; blocks nothing). */
  Taunt = "Taunt",
}

export const ALL_CROWD_CONTROL_EFFECTS: CrowdControlEffect[] =
  Object.values(CrowdControlEffect).sort();

export type StatusEffectMechanicCrowdControl = {
  type: "CrowdControl";
  effect: CrowdControlEffect;
};

/** A damage-absorbing pool sized by the status effect's scaler; soaked before health. */
export type StatusEffectMechanicShield = {
  type: "Shield";
};

/** Nothing can target or hit the afflicted while it lasts, and it is unseen. */
export type StatusEffectMechanicSubmerge = {
  type: "Submerge";
};

/** Each application takes one whole direct hit from a hostile body, then ends (Hard Shell, octoio/fey-rs#664). */
export type StatusEffectMechanicHitShield = {
  type: "HitShield";
};

export enum StatusStackScalingStrategy {
  Additive = "Additive",
}

export const ALL_STATUS_STACK_SCALING_STRATEGIES: StatusStackScalingStrategy[] =
  Object.values(StatusStackScalingStrategy).sort();

/** What happens when a status already at its maximum stack size is applied again. */
export enum StatusFullStackRule {
  /** No stack is replaced; the duration of the whole stack is reset (the default when unset). */
  RefreshAll = "RefreshAll",
  /** The oldest application drops and the new one is added. */
  ReplaceOldest = "ReplaceOldest",
  /** The weakest stack is swapped for the new one, only if the new one is stronger. */
  ReplaceWeakest = "ReplaceWeakest",
}

export const ALL_STATUS_FULL_STACK_RULES: StatusFullStackRule[] =
  Object.values(StatusFullStackRule).sort();

export type StatusStack = {
  size: number;
  scaling_strategy: StatusStackScalingStrategy;
  /** Absent means RefreshAll. */
  full_stack?: StatusFullStackRule;
  /** true: every application adds a stack with no cap (give size 1) and resets the duration of the whole stack. */
  accumulate?: boolean;
  /** Magnitude of each stack by position (the last entry for any further one) instead of the one it was applied with. */
  magnitudes?: number[];
  /** true: the stack fades by itself, one stack per duration of the latest application. */
  decay?: boolean;
};

export type Status = StatusIcon & {
  enrage_badge?: boolean | null;
  metadata: {
    title: string;
    description: string;
  };
  mechanic: StatusEffectMechanicInternal;
  stack: StatusStack;
  /** The family of the status's ticks and hits (#549); required on a HitOverTime status and on one with a vfx. */
  kind?: DamageKind;
  /** Every application ends early once its source has taken this fraction of its maximum health in damage since. */
  break_burst?: number;
  /** Fire while the character has the status. */
  triggers?: Trigger[];
  /** The effect on the afflicted character while the status lasts; presentation only. */
  vfx?: StatusVfx | null;
  /** Played at the character when the status takes hold (its first application, not a stack, refresh or tick); absent: silent. */
  apply_sound?: EntityReference;
  /** true: the status stays on a character that dies and is revived. Only a StatChange status. */
  keeps_through_death?: boolean;
  cannot_be_cleansed?: boolean;
  /** true: the status's strength and duration are its own; the applying skill's power and level do not scale them. Absent = false. */
  fixed_strength?: boolean;
  /** Seconds every application lasts, whatever applies it (fey-rs #559); an application of it then carries no Chrono duration. */
  duration?: number;
};

export type StatusEntityDefinition = {
  id: string;
  owner: string;
  type: string;
  key: string;
  version: number;
  entity: Status;
};

export function invalidVfxRecord(vfx: Status["vfx"]) {
  return vfx != null && (typeof vfx !== "object" || Array.isArray(vfx));
}

export function invalidRingFlag(vfx: Status["vfx"]) {
  return vfx?.replaces_borrowed_ring != null && typeof vfx.replaces_borrowed_ring !== "boolean";
}

export function statusVfxProblem({ vfx, kind }: Status) {
  if (vfx == null) return;
  if (invalidVfxRecord(vfx)) return "vfx must be an object or null.";
  if (invalidRingFlag(vfx)) return "vfx.replaces_borrowed_ring must be a boolean or null.";
  if (!validVfxKey(vfx.effect))
    return "vfx.effect must be a lowercase effect key.";
  if (!kind || !ALL_DAMAGE_KINDS.includes(kind)) return "A status with VFX requires a valid kind.";
}

export const invalidEnrageBadge = (status: Status) =>
  status.enrage_badge != null && typeof status.enrage_badge !== "boolean";
