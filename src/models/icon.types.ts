import { ALL_VFX_ELEMENTS, VfxElement } from "./vfx.types";
import { ALL_WEAPON_CATEGORIES, WeaponCategory } from "./weapon.types";

// common.atd
export enum IconGlyph {
  Arrow = "Arrow",
  Axe = "Axe",
  Bolt = "Bolt",
  Boot = "Boot",
  Burst = "Burst",
  CrackedShield = "CrackedShield",
  Cross = "Cross",
  Drop = "Drop",
  Eye = "Eye",
  EyeClosing = "EyeClosing",
  Fist = "Fist",
  Flame = "Flame",
  Hammer = "Hammer",
  Heart = "Heart",
  Mute = "Mute",
  Orb = "Orb",
  Ring = "Ring",
  Shield = "Shield",
  Skull = "Skull",
  Spiral = "Spiral",
  Star = "Star",
  Swap = "Swap",
  Sword = "Sword",
}

type Icon = { icon_glyph?: IconGlyph | null };

export type SkillIcon = Icon & {
  icon_element?: VfxElement | null;
  icon_weapon?: WeaponCategory | null;
};

export type StatusIcon = Icon & { icon_harmful?: boolean | null };

const glyph = { key: "icon_glyph", label: "Icon glyph", choices: Object.values(IconGlyph) } as const;
export const skillIconFields = [
  glyph,
  { key: "icon_element", label: "Icon element", choices: ALL_VFX_ELEMENTS },
  { key: "icon_weapon", label: "Icon weapon", choices: ALL_WEAPON_CATEGORIES },
] as const;
export const statusIconFields = [
  glyph,
  { key: "icon_harmful", label: "Icon harmful", choices: [true, false] },
] as const;

type IconField = (typeof skillIconFields | typeof statusIconFields)[number];

export function invalidIconField(entity: SkillIcon & StatusIcon, { key, choices }: IconField) {
  return entity[key] != null && !choices.some((choice) => choice === entity[key]);
}

export function iconProblem(entity: SkillIcon & StatusIcon, fields: readonly IconField[]) {
  const invalid = fields.find((field) => invalidIconField(entity, field));
  if (invalid) return `${invalid.key} must be one of ${invalid.choices.join(", ")} or null.`;
}
