import { EntityReference, Metadata } from "./common.types";
import { QualityType } from "./quality.types";
import { Trigger } from "./trigger.types";
import { VisualLayer } from "./visual.types";

export enum EquipmentCategory {
  Head = "Head",
  Eyes = "Eyes",
  Earings = "Earings",
  FaceAccessory = "FaceAccessory",
  Back = "Back",
  Neck = "Neck",
  Shoulders = "Shoulders",
  Bracers = "Bracers",
  Hands = "Hands",
  Ring = "Ring",
  Chest = "Chest",
  Waist = "Waist",
  Legs = "Legs",
  Feet = "Feet",
}

export const ALL_EQUIPMENT_CATEGORIES: EquipmentCategory[] =
  Object.values(EquipmentCategory);

/** What an armour piece is for (#484): the purpose it drops as decides its primary stat and its extra lines. */
export enum Purpose {
  /** Holding the monsters. */
  Guardian = "Guardian",
  /** Healing. */
  Mender = "Mender",
  /** Weapon damage. */
  Striker = "Striker",
  /** Spell damage. */
  Arcanist = "Arcanist",
}

export const ALL_PURPOSES: Purpose[] = Object.values(Purpose);

export type Equipment = {
  metadata: Metadata;
  /** Former entity id in saved equipment. */
  replaces?: string;
  category: EquipmentCategory;
  quality: QualityType;
  icon_reference: EntityReference; // Image
  /** The purposes a piece can drop as; one is drawn when it is rolled; a named piece lists one. */
  purposes: Purpose[];
  /** Fire on something happening to the wearer while the item is worn. */
  triggers?: Trigger[];
  /** Character level needed to equip it (absent: any; min 2). */
  min_level?: number;
  /** The look layer shown for it; it replaces the base layer of the category's slot. */
  visual?: VisualLayer;
};

export type EquipmentEntityDefinition = {
  id: string;
  owner: string;
  type: string;
  key: string;
  version: number;
  entity: Equipment;
};
