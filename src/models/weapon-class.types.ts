import { Metadata } from "./common.types";
import { WeaponCategory } from "./weapon.types";

export interface WeaponClass {
  metadata: Metadata;
  categories: WeaponCategory[];
}
