import { CharacterType } from "./character.types";
import { WeaponCategory as WeaponCategoryType } from "./weapon.types";

export enum RequirementType {
  Character = "Character",
  WeaponCategory = "WeaponCategory",
}

export const ALL_REQUIREMENT_TYPES: RequirementType[] =
  Object.values(RequirementType).sort();

export type CharacterRequirement = {
  type: RequirementType.Character;
  character: CharacterType;
};

export type WeaponCategoryRequirement = {
  type: RequirementType.WeaponCategory;
  weapon_category: WeaponCategoryType;
};

export type RequirementInternal = CharacterRequirement | WeaponCategoryRequirement;

export enum RequirementOperator {
  All = "All",
  Any = "Any",
}

export const ALL_REQUIREMENT_OPERATORS: RequirementOperator[] =
  Object.values(RequirementOperator).sort();

export type RequirementEvaluation = {
  operator: RequirementOperator;
  requirements: RequirementInternal[];
};
