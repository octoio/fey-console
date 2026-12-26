import { EntityReference, HitType } from "./common.types";
import { ALL_DAMAGE_KINDS, type DamageKind } from "./effect.types";
import { StatType } from "./stat.types";
import { Trigger, TriggerEffect } from "./trigger.types";
import { StatusVfx, validVfxKey } from "./vfx.types";
import type { StatusEffect } from "./effect.types";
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
  DamageDealt = "DamageDealt",
  Swallow = "Swallow",
  Open = "Open",
  Dormant = "Dormant",
  ReadyCrit = "ReadyCrit",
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
  possess_hostile?: boolean;
  /** What the two get while a swap lasts, and the Health share that calls it back. */
  swap_guard?: { effects: StatusEffect[]; recall_fraction: number };
};

export type StatusEffectMechanicInternal =
  | StatusEffectMechanicStatChange
  | StatusEffectMechanicHitOverTime
  | StatusEffectMechanicControl
  | StatusEffectMechanicCrowdControl
  | StatusEffectMechanicShield
  | StatusEffectMechanicSubmerge
  | StatusEffectMechanicHitShield
  | { type: "ReadyCrit" }
  | StatusEffectMechanicDamageDealt
  | StatusEffectMechanicSwallow
  | StatusEffectMechanicOpen
  | StatusEffectMechanicDormant;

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
  vanish?: boolean;
};

/** Each application takes one whole direct hit from a hostile body, then ends (Hard Shell, octoio/fey-rs#664). */
export type StatusEffectMechanicHitShield = {
  type: "HitShield";
};

/** A factor on all the damage the afflicted deals: 0.8 is a fifth less, each stack multiplies once more. Above 0, not 1;
 * an application of the status carries no scalers (octoio/fey-rs#902). */
export type StatusEffectMechanicDamageDealt = {
  type: "DamageDealt";
  factor: number;
};

/** Gulped by its source: `gulp` seconds going down, then a bite every `tick_rate` seconds until digested. */
export type StatusEffectMechanicSwallow = {
  type: "Swallow";
  gulp: number; // 0..5
  tick_rate: number; // at least 0.1
  bite: number; // share of maximum Health, in (0, 1]
  digest: number; // share, in (0, 1]
  carrier?: StatusEffect;
};

/** The afflicted can be hurt while it lasts although its character is `closed`. */
export type StatusEffectMechanicOpen = {
  type: "Open";
};

/** The afflicted fights only who hurts it, and is quiet again after `calm` seconds without (at least 0.1). */
export type StatusEffectMechanicDormant = {
  type: "Dormant";
  calm: number;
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
  /** true: a new application resets the duration of the whole stack, below size as well as at it. */
  renews?: boolean;
  /** Magnitude of each stack by position (the last entry for any further one) instead of the one it was applied with. */
  magnitudes?: number[];
  /** true: the stack fades by itself, one stack per duration of the latest application. */
  decay?: boolean;
};

/** When the bearer leaves a patch: each time it has walked that many metres in a fight, or where it dies. */
export type PatchWhen = ["Steps", number] | "Death";

/** An area the bearer of a status leaves on the ground (#803). */
export type Patch = {
  when: PatchWhen;
  radius: number;
  /** Seconds of warning before the first pulse; absent: it comes at once. */
  delay?: number;
  /** Seconds between two pulses; needs `seconds`. Absent: one pulse. */
  every?: number;
  /** Seconds the pulses go on after the first one: a whole multiple of `every`; needs `every`. */
  seconds?: number;
  /** What a pulse does to each enemy of the bearer in the patch: hits and statuses on the Selected Enemy. */
  effects: TriggerEffect[];
  /** true: it pulses nothing and keeps what comes out of the floor from whoever stands on it. */
  shelter?: boolean;
  /** The area effect shown on the ground. */
  vfx: string;
};

export const AI_OWNERS = ["Player", "Unowned"] as const;

/** What a bot takes an application to be worth, and on whom. */
export type AiValue = {
  owner: typeof AI_OWNERS[number];
  damage?: number;
  threat?: number;
  control?: number;
  min_hostiles?: number;
  health_below?: number; // share, in (0, 1]
  require_attacker?: boolean;
};

export type Status = StatusIcon & {
  ai_value?: AiValue;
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
  /** The areas the afflicted character leaves on the ground. */
  patches?: Patch[];
  /** When the bearer dies, its summoner casts this skill at once, whole and for free. */
  death_casts?: EntityReference; // Skill
  /** The effect on the afflicted character while the status lasts; presentation only. */
  vfx?: StatusVfx | null;
  /** Played at the character when the status takes hold (its first application, not a stack, refresh or tick); absent: silent. */
  apply_sound?: EntityReference;
  /** Loops at the character for as long as it has the status. */
  hold_sound?: EntityReference;
  /** Played at the character when the last application lets go, not when the character dies. */
  end_sound?: EntityReference;
  /** true: the status stays on a character that dies and is revived. Only a StatChange status. */
  keeps_through_death?: boolean;
  cannot_be_cleansed?: boolean;
  /** One short line that tells who has the status how to end it, shown at the character while it lasts (fey-rs#859). */
  way_out?: string;
  /** true: the status's strength and duration are its own; the applying skill's power and level do not scale them. Absent = false. */
  fixed_strength?: boolean;
  /** Damage per stack per second from items, scaled by Attack Power plus Ability Power. */
  passive_strength?: { base: number; power: number };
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

// As fey-data validates ai_value and passive_strength
export function statusValueProblem({ ai_value, passive_strength }: Status) {
  if (ai_value?.min_hostiles != null && !(ai_value.min_hostiles >= 0))
    return "ai_value.min_hostiles cannot be below 0.";
  const share = ai_value?.health_below;
  if (share != null && !(share > 0 && share <= 1)) return "ai_value.health_below must be in (0, 1].";
  if (passive_strength && !(passive_strength.base > 0 && passive_strength.power > 0))
    return "passive_strength needs base and power above 0.";
}

export const invalidEnrageBadge = (status: Status) =>
  status.enrage_badge != null && typeof status.enrage_badge !== "boolean";

const TICKS_PER_SECOND = 30;
const positive = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value > 0;
const whole = (value: number) => Math.abs(value - Math.round(value)) < 1e-6;

// No hit fired a patch, so a hit takes no trigger share
function pulses({ repeat_trap, hit, status, skill, summon, echo, spread, imbue, imbued, collapse, per_stack, stacks, gold, most_hurt, card_combo, exclude_other }: TriggerEffect) {
  if (repeat_trap != null || skill || summon || echo || spread || imbue || imbued != null || collapse || per_stack || stacks != null || gold != null || most_hurt != null || card_combo != null || exclude_other != null || (hit && status)) return false;
  if (hit && hit.trigger_share != null) return false;
  const effect = hit ?? status;
  return effect?.target_mechanic?.type === "Selected" && effect.target === "Enemy";
}

// As fey-data's validate_patch
function patchProblem({ when, radius, delay, every, seconds, effects, vfx }: Patch): string | undefined {
  if (when !== "Death" && !(Array.isArray(when) && when[0] === "Steps" && positive(when[1])))
    return "when must be Death, or Steps with a distance above 0.";
  if (!positive(radius)) return "radius must be above 0.";
  if (delay != null && !positive(delay)) return "delay must be above 0.";
  if ((every == null) !== (seconds == null)) return "every and seconds go together.";
  if (every != null && seconds != null) {
    if (!(every >= 0.1 && whole(every * TICKS_PER_SECOND)))
      return `every must be at least 0.1 s and a whole number of ticks (${TICKS_PER_SECOND} a second).`;
    if (!(Number.isFinite(seconds) && seconds >= every && whole(seconds / every)))
      return "seconds must be a whole multiple of every.";
  }
  if (!Array.isArray(effects) || !effects.length || !effects.every(pulses))
    return "effects must be hits or statuses on the Selected Enemy, with no skill, summon, echo, spread, imbue, collapse, gold, count of stacks, most hurt, card combo, excluded target or trigger share.";
  if (!validVfxKey(vfx)) return "vfx must be a lowercase effect key.";
}

export function statusPatchProblem({ patches }: Status) {
  if (patches == null) return;
  if (!Array.isArray(patches)) return "patches must be a list.";
  for (const [index, patch] of patches.entries()) {
    const problem = patchProblem(patch);
    if (problem) return `Patch ${index + 1}: ${problem}`;
  }
}

const pulseSummary = ({ hit, status }: TriggerEffect) => {
  if (hit) return `${hit.hit_type} hit`;
  return status && `${status.dispel ? "removes" : "applies"} ${status.status?.key}`;
};

/** One patch in words; only for a patch `statusPatchProblem` accepts. */
export function patchSummary({ when, radius, delay, every, seconds, effects, vfx }: Patch) {
  const where = when === "Death" ? "where it dies" : `every ${when[1]} m walked in a fight`;
  const first = delay == null ? "at once" : `after ${delay} s`;
  const beat = every == null ? `once ${first}` : `${first}, then every ${every} s for ${seconds} s`;
  return `${where}: radius ${radius} m, pulses ${beat}, ${effects.map(pulseSummary).join(", ")}, shows ${vfx}`;
}
