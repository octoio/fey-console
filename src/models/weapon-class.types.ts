import { AnimationCue } from "./animation.types";
import { Metadata } from "./common.types";
import { ModelAnchorPosition } from "./model.types";
import { WeaponCategory } from "./weapon.types";

// Weapon class entity (weapon_class.atd): maps a family of weapon categories to the animation
// cue played in each animation slot. Each weapon category belongs to exactly one class.
export type AnimationSlot =
  | "Idle"
  | "Walk"
  | "Run"
  | "BasicAttack"
  | "Hit"
  | "Death";

export interface AnimationSetEntry {
  slot: AnimationSlot;
  cue: AnimationCue;
  variant: number; // min 0
}

// How one model of a weapon of the class is worn: the socket it is held in and the one it is
// sheathed on (Main/Off/TwoHandAnchor; HipLeft/HipRight/BackAnchor).
export interface WeaponClassModel {
  held: ModelAnchorPosition;
  sheathed: ModelAnchorPosition;
}

export interface WeaponClass {
  metadata: Metadata;
  categories: WeaponCategory[];
  animation_set: AnimationSetEntry[];
  // How a weapon of the class is worn, one entry per model (daggers: a pair, one in each hand and
  // one on each hip). Absent: one model in the socket of the weapon's hand. A class with a model in
  // each hand takes both hands (its weapons are TwoHand).
  models?: WeaponClassModel[];
}
