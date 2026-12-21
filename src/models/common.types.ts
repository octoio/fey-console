export type Vector3 = {
  x: number;
  y: number;
  z: number;
};

export type FloatRange = {
  min: number;
  max: number;
};

export type IntRange = {
  min: number;
  max: number;
};

export type Metadata = {
  title: string;
  description: string;
};

export type Size = {
  width: number;
  height: number;
};

export type Color = {
  r: number;
  g: number;
  b: number;
  a: number;
};

export type Transform = {
  position: Vector3;
  rotation: Vector3;
  scale: Vector3;
};

// Convert EntityType from a type to an enum for runtime availability
export enum EntityType {
  Model = "Model",
  Skill = "Skill",
  Weapon = "Weapon",
  Equipment = "Equipment",
  Image = "Image",
  Status = "Status",
  Stat = "Stat",
  Quality = "Quality",
  AudioClip = "AudioClip",
  Sound = "Sound",
  DropTable = "DropTable",
  Character = "Character",
  Projectile = "Projectile",
  Quest = "Quest",
  QuestDifficulty = "QuestDifficulty",
  Anchor = "Anchor",
  Stage = "Stage",
  SkillBook = "SkillBook",
  WeaponClass = "WeaponClass",
  RoomPrefab = "RoomPrefab",
  Achievement = "Achievement",
  Balance = "Balance",
  PersonalQuest = "PersonalQuest",
  PackTrait = "PackTrait",
  Curse = "Curse",
}

// Update EntityReference to use the enum
export type EntityReference = {
  owner: string;
  type: EntityType;
  key: string;
  version: number;
  id: string;
};

export enum HitType {
  Damage = "Damage",
  Heal = "Heal",
  Threat = "Threat",
  Mana = "Mana",
  Revive = "Revive",
}

// Constants for all enum values
export const ALL_ENTITY_TYPES: EntityType[] = Object.values(EntityType);
export const ALL_HIT_TYPES: HitType[] = Object.values(HitType);

export type EntityReferences = Record<EntityType, EntityReference[]>;

export const getDefaultEntityReferences = (): EntityReferences =>
  Object.fromEntries(
    Object.values(EntityType).map((type) => [type, []]),
  ) as unknown as EntityReferences;

const namePattern = /^[a-zA-Z0-9_]{3,64}$/;
export function validReference(ref: EntityReference | null | undefined, type: EntityType): ref is EntityReference {
  return (
    ref?.type === type &&
    typeof ref.owner === "string" &&
    namePattern.test(ref.owner) &&
    typeof ref.key === "string" &&
    namePattern.test(ref.key) &&
    Number.isInteger(ref.version) &&
    ref.version >= 1 &&
    ref.id === `${ref.owner}:${type}:${ref.key}:${ref.version}`
  );
}
