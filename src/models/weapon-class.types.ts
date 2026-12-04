import { Metadata } from "./common.types";
import { ModelAnchorPosition } from "./model.types";
import { WeaponCategory } from "./weapon.types";

// How one model of a weapon of the class is worn: the socket it is held in and the one it is
// sheathed on (Main/Off/TwoHandAnchor; HipLeft/HipRight/BackAnchor).
export interface WeaponClassModel {
  held: ModelAnchorPosition;
  sheathed: ModelAnchorPosition;
}

export interface WeaponClass {
  metadata: Metadata;
  categories: WeaponCategory[];
  // How a weapon of the class is worn, one entry per model (daggers: a pair, one in each hand and
  // one on each hip). Absent: one model in the socket of the weapon's hand. A class with a model in
  // each hand takes both hands (its weapons are TwoHand).
  models?: WeaponClassModel[];
}
