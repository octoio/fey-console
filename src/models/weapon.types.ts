import { StatAffix } from "./affix.types";
import { EntityReference, IntRange, Metadata } from "./common.types";
import { ModelAnchorSet } from "./model.types";
import { QualityType } from "./quality.types";
import { Affliction, Trigger } from "./trigger.types";
import { VisualLayer } from "./visual.types";

export enum WeaponCategory {
  None = "None",
  OneHandMace = "OneHandMace",
  TwoHandMace = "TwoHandMace",
  OneHandAxe = "OneHandAxe",
  TwoHandAxe = "TwoHandAxe",
  OneHandSword = "OneHandSword",
  TwoHandSword = "TwoHandSword",
  Dagger = "Dagger",
  TwinAxes = "TwinAxes",
  Bow = "Bow",
  Staff = "Staff",
  Wand = "Wand",
  Shield = "Shield",
  Spear = "Spear",
  Focus = "Focus",
}

export const ALL_WEAPON_CATEGORIES: WeaponCategory[] =
  Object.values(WeaponCategory).sort();

export enum WeaponEquipIndex {
  MainHand = "MainHand",
  OffHand = "OffHand",
  TwoHand = "TwoHand",
}

export const ALL_WEAPON_EQUIP_INDICES: WeaponEquipIndex[] =
  Object.values(WeaponEquipIndex).sort();

export enum WeaponSheatheLocation {
  Hips = "Hips",
  Back = "Back",
}

export const ALL_WEAPON_SHEATHE_LOCATIONS: WeaponSheatheLocation[] =
  Object.values(WeaponSheatheLocation).sort();

export type PurseBonus = { gold: number; damage: number; steps: number; text: string };

export type CriticalAgainst = {
  text: string;
  chance: number;
  status?: EntityReference;
  affliction?: Affliction;
};

export type Weapon = {
  critical_against?: CriticalAgainst;
  purse?: PurseBonus;
  metadata: Metadata;
  /** Look layer shown for the weapon (a model hung on the weapon class's hand socket). */
  visual?: VisualLayer;
  category: WeaponCategory;
  /** Equip slot the weapon occupies; explicit data, not derived from the category. */
  hand: WeaponEquipIndex;
  /** Off-hand categories this weapon allows next to it (empty: none); only a main-hand weapon lists any, and only off-hand categories. */
  off_hands: WeaponCategory[];
  quality: QualityType;
  sheathe_location: WeaponSheatheLocation;
  icon_reference: EntityReference;
  base_stat_affixes: StatAffix[];
  random_stat_affix_count: IntRange;
  random_stat_affixes: StatAffix[];
  basic_attack?: EntityReference;
  model_anchor_set: ModelAnchorSet;
  /** Character level needed to equip it (absent: any; min 2). */
  min_level?: number;
  /** Effects that fire while it is held, one fixed set for every item made of it. */
  triggers?: Trigger[];
  /** Keys of the balance's `passives`: every item made of this weapon carries one of them, drawn evenly when it is
   * made (one key: always that one). Not beside `triggers`. */
  passives?: string[];
};

export type WeaponEntityDefinition = {
  id: string;
  owner: string;
  type: string;
  key: string;
  version: number;
  entity: Weapon;
};
