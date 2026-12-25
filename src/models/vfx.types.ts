// Visual effects named by skills, projectiles and statuses (vfx.atd). Presentation only: the
// simulation never reads them. A key is lowercase words joined by "-", groups joined by "/"
// ("fire/gather"); the client owns the recipe behind each key.

export enum VfxElement {
  Physical = "Physical",
  Fire = "Fire",
  Frost = "Frost",
  Arcane = "Arcane",
  Poison = "Poison",
  Holy = "Holy",
  Heal = "Heal",
  Nature = "Nature",
  Void = "Void",
}

export const ALL_VFX_ELEMENTS: VfxElement[] = Object.values(VfxElement);

/**
 * Effects of a skill by phase; `element` is the colour family of all of them, a look of its own.
 * Absent: the colour of the skill's kind; it never repeats the kind.
 */
export type SkillVfx = {
  triggered_release?: { mirror?: boolean | null; duration_scale?: number | null } | null;
  show_all_links?: boolean | null;
  element?: VfxElement;
  /** On the caster from the start of the cast until it lands. */
  cast?: string;
  /** On the caster at the landing tick. */
  release?: string;
  /** On every character the skill hits. */
  impact?: string;
  /** On the ground over the telegraphed area when it lands. */
  area?: string;
  /** On a body for as long as a status of the skill is on it: the crowd control of its trap, or for a skill that throws
   * none the status it puts on someone. */
  held?: string;
  /** On the body the skill calls into the world. Only for a skill that calls one. */
  called?: CalledVfx;
};

/** What shows where a called body stands. */
export type CalledVfx = {
  /** As it is called. */
  arrives?: string;
  /** As it goes by itself: its time is over, or its hero called another. */
  leaves?: string;
  /** As it is killed, in place of the smoke every body dies in. */
  breaks?: string;
};

/** Effects of a projectile, coloured by the element of the skill that fired it. */
export type ProjectileVfx = {
  body?: string;
  trail?: string;
  impact?: string;
};

/** The effect on a character while it has the status, in the colour of the status's kind. */
export type StatusVfx = {
  replaces_borrowed_ring?: boolean | null;
  effect: string;
  /** How the status changes the look of the body itself. */
  body?: { tint: number; element?: VfxElement; pattern?: "Rim" | "Ember" | "Stone" | "Spikes"; light?: number };
  /** Plays on the character at each blow the status answers. */
  struck?: string;
  /** Plays once on the character when the status ends. */
  ended?: string;
};

export function validVfxKey(key: unknown): key is string {
  return typeof key === "string" && /^[a-z0-9-]+(\/[a-z0-9-]+)*$/.test(key);
}
