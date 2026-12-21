import { CharacterEntityDefinition } from "@models/character.types";
import { EntityType } from "@models/common.types";
import { Curse, CurseEntityDefinition, curseRankError, shellStatus } from "@models/curse.types";
import { QuestDifficultyEntityDefinition, QuestEntityDefinition } from "@models/quest.types";
import { StatEntityDefinition } from "@models/stat.types";
import { StatusEntityDefinition } from "@models/status.types";
import { FileInfo } from "@utils/entity-scanner";
import { fileUtils } from "@utils/file-utils";

export type PropertiesDefinition =
  | QuestDifficultyEntityDefinition
  | QuestEntityDefinition
  | CharacterEntityDefinition
  | StatEntityDefinition
  | StatusEntityDefinition
  | CurseEntityDefinition;

/** The entity types the Properties editor opens: their fields are plain values. */
export const PROPERTIES_TYPES: string[] = [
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

// Read the saved ranks, since the author may have changed their references since the scan.
export async function checkStatusSave(
  directory: FileSystemDirectoryHandle,
  files: FileInfo[],
  definition: StatusEntityDefinition,
) {
  const { id, owner, key, version, entity } = definition;
  const shield = shellStatus({ id, owner, key, version, type: EntityType.Status }, entity);
  const curses = files.filter((file) => file.entityType === EntityType.Curse);
  const texts = await Promise.all(curses.map((file) => fileUtils.readFile(directory, file.path)));
  for (const [i, text] of texts.entries()) {
    const curse = parsePropertiesFile(text);
    if (curse.type !== EntityType.Curse) continue;
    for (const [index, rank] of (curse.entity as Curse).ranks.entries()) {
      if (rank.shell_status?.id !== id || !rank.shells) continue;
      const error = curseRankError(rank, shield ? [shield] : []);
      if (error) throw new Error(`${curses[i].path}, rank ${index + 1} uses ${key}. ${error}`);
    }
  }
  return shield;
}
