import { SoundEntityDefinition } from "@models/audio.types";
import { CharacterEntityDefinition } from "@models/character.types";
import { EntityType } from "@models/common.types";
import { Curse, CurseEntityDefinition, curseRankError, shellStatus } from "@models/curse.types";
import type { Equipment, EquipmentEntityDefinition } from "@models/equipment.types";
import { iconProblem, statusIconFields } from "@models/icon.types";
import { QuestDifficultyEntityDefinition, QuestEntityDefinition } from "@models/quest.types";
import { StatEntityDefinition } from "@models/stat.types";
import { StatusEntityDefinition, invalidEnrageBadge, statusPatchProblem, statusVfxProblem } from "@models/status.types";
import type { Weapon, WeaponEntityDefinition } from "@models/weapon.types";
import { FileInfo } from "@utils/entity-scanner";
import { fileUtils } from "@utils/file-utils";
import { dominateStatus, releaseError, releaseTarget } from "@utils/release-status";
import { criticalProblem, ownerProblem, purseProblem, statusSaveProblem } from "@utils/stack-check";

export type PropertiesDefinition =
  | EquipmentEntityDefinition
  | WeaponEntityDefinition
  | SoundEntityDefinition
  | QuestDifficultyEntityDefinition
  | QuestEntityDefinition
  | CharacterEntityDefinition
  | StatEntityDefinition
  | StatusEntityDefinition
  | CurseEntityDefinition;

/** The entity types the Properties editor opens: their fields are plain values. */
export const PROPERTIES_TYPES: string[] = [
  EntityType.Equipment,
  EntityType.Weapon,
  EntityType.Sound,
  EntityType.QuestDifficulty,
  EntityType.Quest,
  EntityType.Character,
  EntityType.Stat,
  EntityType.Status,
  EntityType.Curse,
];

/** Parses a file of one of the Properties types; fields the forms do not show stay as read. */
export const parsePropertiesFile = (text: string): PropertiesDefinition => {
  const definition = JSON.parse(text);
  if (!PROPERTIES_TYPES.includes(definition.type))
    throw new Error(`Not a Properties entity: ${definition.type}`);
  return definition;
};

// Read current references because skill shortcuts and curse ranks may have changed since the scan.
export async function checkStatusSave(
  directory: FileSystemDirectoryHandle,
  files: FileInfo[],
  path: string,
  definition: StatusEntityDefinition,
) {
  const { id, owner, key, version, entity } = definition;
  const iconError = iconProblem(entity, statusIconFields);
  if (iconError) throw new Error(iconError);
  if (invalidEnrageBadge(entity)) throw new Error("enrage_badge must be a boolean or null.");
  const vfxError = statusVfxProblem(entity);
  if (vfxError) throw new Error(vfxError);
  const patchError = statusPatchProblem(entity);
  if (patchError) throw new Error(patchError);
  const passiveError = statusSaveProblem(entity);
  if (passiveError) throw new Error(passiveError);
  const target = dominateStatus({ ...definition, type: EntityType.Status }, path);
  const shield = shellStatus({ id, owner, key, version, type: EntityType.Status }, entity);
  const sources = files.filter((file) => file.entityType === EntityType.Curse || file.entityType === EntityType.Skill);
  const texts = await Promise.all(sources.map((file) => fileUtils.readFile(directory, file.path)));
  for (const [i, text] of texts.entries()) {
    const source = JSON.parse(text);
    if (source.type === EntityType.Skill) {
      const ref = source.entity?.releases_status;
      if (ref?.id === id && (!target || !releaseTarget(ref, [target])))
        throw new Error(`${sources[i].path}: ${releaseError}`);
      continue;
    }
    const curse = source as CurseEntityDefinition;
    if (curse.type !== EntityType.Curse) continue;
    for (const [index, rank] of (curse.entity as Curse).ranks.entries()) {
      if (rank.shell_status?.id !== id || !rank.shells) continue;
      const error = curseRankError(rank, shield ? [shield] : []);
      if (error) throw new Error(`${sources[i].path}, rank ${index + 1} uses ${key}. ${error}`);
    }
  }
  return shield;
}

export function checkItem(definition: PropertiesDefinition) {
  if (![EntityType.Weapon, EntityType.Equipment].includes(definition.type as EntityType)) return;
  const item = definition.entity as Weapon | Equipment;
  const problem = ("hand" in item && (criticalProblem(item.critical_against) ?? purseProblem(item.purse)))
    || ownerProblem(definition.type, item.triggers);
  if (problem) throw new Error(problem);
}
