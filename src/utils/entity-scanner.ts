import {
  EntityType,
  EntityReference,
  EntityReferences,
  getDefaultEntityReferences,
  validReference,
} from "@models/common.types";
import { ShellStatus, shellStatus } from "@models/curse.types";
import { ArmourFacts, collectArmourFacts, emptyArmourFacts } from "@utils/armour-check";
import { BalanceRules } from "@utils/balance-rules";
import { blockShareProblems } from "@utils/block-check";
import { DrainRules } from "@utils/drain-check";
import { ManaFacts, collectManaFacts, emptyManaFacts } from "@utils/free-skill-check";
import { ImbueRules } from "@utils/imbue-check";
import { NestRules } from "@utils/nest-check";
import { DominateStatus, dominateStatus, releaseError, releaseTarget } from "@utils/release-status";
import { StackRules } from "@utils/stack-check";
import { DamageTicks, StatusDrainRules } from "@utils/status-drain-check";
import { StatusDurations, collectStatusDurations } from "@utils/status-duration";
import { authoredStrike, type PreviewProjectile } from "./action-presentation";

// Add a new interface for file info
export interface FileInfo {
  name: string;
  path: string;
  isEntity: boolean;
  entityType?: string;
}

// Interface that extends the common EntityReference with path
interface FileEntityReference extends EntityReference {
  path: string;
  name: string; // Alias for key for backward compatibility
}

type FileEntityReferences = Record<EntityType, FileEntityReference[]>;

const mapEntityReferenceFromFileEntityReference = (
  entityRef: FileEntityReference,
): EntityReference => {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { path, name, ...entityReference } = entityRef;
  return entityReference;
};

const mapEntityReferencesFromFileEntityReferences = (
  entityRefs: FileEntityReferences,
): EntityReferences =>
  Object.fromEntries(
    Object.entries(entityRefs).map(([type, refs]) => [
      type,
      refs.map(mapEntityReferenceFromFileEntityReference),
    ]),
  ) as EntityReferences;

export async function scanFolderForEntities(
  folderPath: string,
  dirHandle: FileSystemDirectoryHandle | null,
): Promise<Omit<ScanFacts, "rules" | "nests" | "drains" | "statusDrains" | "imbues" | "stacks" | "releases"> & { damageTicks: DamageTicks; comboFiles: FileEntityReference[]; releaseProblems: string[]; balanceProblems: string[]; entities: EntityReferences; files: FileInfo[] }> {
  // Group entities by type
  const entityReferences: FileEntityReferences =
    getDefaultEntityReferences() as FileEntityReferences;
  const allFiles: FileInfo[] = [];
  const facts: ScanFacts = {
    rules: new BalanceRules(),
    manaFacts: { ...emptyManaFacts(), weaponScanComplete: true },
    shellStatuses: [],
    dominateStatuses: [],
    releases: [],
    projectiles: [],
    statusDurations: {},
    armourFacts: emptyArmourFacts(),
    drains: new DrainRules(),
    nests: new NestRules(),
    statusDrains: new StatusDrainRules(),
    imbues: new ImbueRules(),
    stacks: new StackRules(),
    blockProblems: [],
  };

  try {
    if (dirHandle) {
      console.log(`Scanning directory: ${folderPath}`);
      // Use the File System Access API to scan the directory
      await scanDirectory(dirHandle, "", entityReferences, allFiles, facts);
      console.log("Finished scanning directory");
      console.log(`Found ${allFiles.length} files`);
    } else throw new Error("Directory handle is required for scanning");

    if (!entityReferences.Weapon.length) facts.manaFacts.weaponScanComplete = false;
    const { rules, nests, drains, statusDrains, imbues, stacks, releases, ...result } = facts;
    return {
      comboFiles: [...entityReferences.Skill, ...entityReferences.Status],
      releaseProblems: releases.flatMap(({ key, ref }) =>
        releaseTarget(ref, result.dominateStatuses) ? [] : [`Skill ${key}: ${releaseError}`],
      ),
      balanceProblems: [...rules.problems(entityReferences), ...nests.problems(), ...drains.problems(), ...statusDrains.problems(), ...imbues.problems(), ...stacks.problems()],
      damageTicks: statusDrains.damageTicks,
      entities: mapEntityReferencesFromFileEntityReferences(entityReferences),
      files: allFiles,
      ...result,
    };
  } catch (error) {
    console.error("Error scanning folder for entities:", error);
    throw new Error(
      `Failed to scan folder: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

/** What the scan gathers from the files besides the references. */
interface ScanFacts {
  rules: BalanceRules;
  manaFacts: ManaFacts;
  projectiles: PreviewProjectile[];
  statusDurations: StatusDurations;
  shellStatuses: ShellStatus[];
  dominateStatuses: DominateStatus[];
  releases: { key: string; ref: EntityReference }[];
  armourFacts: ArmourFacts;
  nests: NestRules;
  drains: DrainRules;
  statusDrains: StatusDrainRules;
  imbues: ImbueRules;
  stacks: StackRules;
  blockProblems: string[];
}

async function scanDirectory(
  dirHandle: FileSystemDirectoryHandle,
  path: string,
  entityReferences: FileEntityReferences,
  fileList: FileInfo[],
  facts: ScanFacts,
): Promise<void> {
  try {
    for await (const entry of dirHandle.values()) {
      const entryPath = path ? `${path}/${entry.name}` : entry.name;

      if (entry.kind === "directory") {
        try {
          // Recursively scan subdirectories
          await scanDirectory(
            await dirHandle.getDirectoryHandle(entry.name),
            entryPath,
            entityReferences,
            fileList,
            facts,
          );
        } catch (error) {
          facts.manaFacts.weaponScanComplete = false;
          console.warn(`Could not access subdirectory: ${entry.name}`, error);
        }
      } else if (entry.kind === "file") {
        // Add file to the list
        fileList.push({
          name: entry.name,
          path: entryPath,
          isEntity: entry.name.endsWith(".json"),
          entityType: entry.name.endsWith(".json") ? undefined : undefined,
        });

        if (entry.name.endsWith(".json")) {
          try {
            // Process JSON files
            await processJsonFile(
              dirHandle,
              entry.name,
              entryPath,
              entityReferences,
              fileList,
              facts,
            );
          } catch (error) {
            facts.manaFacts.weaponScanComplete = false;
            console.warn(`Could not process file: ${entry.name}`, error);
          }
        }
      }
    }
  } catch (error) {
    facts.manaFacts.weaponScanComplete = false;
    console.error(`Error scanning directory ${path}:`, error);
  }
}

async function processJsonFile(
  dirHandle: FileSystemDirectoryHandle,
  fileName: string,
  filePath: string,
  entityReferences: FileEntityReferences,
  fileList: FileInfo[],
  { rules, manaFacts, projectiles, statusDurations, shellStatuses, dominateStatuses, releases, armourFacts, nests, drains, statusDrains, imbues, stacks, blockProblems }: ScanFacts,
): Promise<void> {
  try {
    // Get file handle
    const fileHandle = await dirHandle.getFileHandle(fileName);

    // Get file contents
    const file = await fileHandle.getFile();
    const content = await file.text();
    let json;

    try {
      json = JSON.parse(content);
    } catch (parseError) {
      manaFacts.weaponScanComplete = false;
      console.warn(`Error parsing JSON in ${filePath}: ${parseError}`);
      return;
    }

    if (json.type === EntityType.Weapon || fileName.endsWith(".weapon.json")) {
      const attack = json.entity?.basic_attack;
      if (!json.entity || typeof json.entity !== "object" || Array.isArray(json.entity) ||
          !validReference(json, EntityType.Weapon) ||
          (attack != null && !validReference(attack, EntityType.Skill)))
        manaFacts.weaponScanComplete = false;
    }

    // Check if this is an entity definition
    if (json.type && json.owner && json.key && json.id !== undefined) {
      const entityType = json.type as EntityType;

      // Create entity reference
      const entityRef: FileEntityReference = {
        id: json.id,
        name: json.key, // Alias key as name for backward compatibility
        key: json.key,
        type: entityType,
        owner: json.owner,
        version: json.version,
        path: filePath,
      };

      console.log(`Found entity: ${entityRef.name} (${entityRef.type})`);

      // Update the file entry with entity type information
      const fileIndex = fileList.findIndex((f) => f.path === filePath);
      if (fileIndex >= 0) {
        fileList[fileIndex].isEntity = true;
        fileList[fileIndex].entityType = entityType;
      }

      // Add to appropriate category
      entityReferences[entityType].push(entityRef);
      rules.collect(json);
      if (entityType === EntityType.Projectile)
        projectiles.push({ id: json.id, path: filePath, entity: json.entity });
      if (entityType === EntityType.Status) {
        const target = dominateStatus(json, filePath);
        if (target) dominateStatuses.push(target);
        const shield = shellStatus(mapEntityReferenceFromFileEntityReference(entityRef), json.entity);
        if (shield) shellStatuses.push(shield);
      }
      if (entityType === EntityType.Skill && json.entity?.releases_status != null)
        releases.push({ key: json.key, ref: json.entity.releases_status });
      if (entityType === EntityType.Skill && authoredStrike(json.entity))
        manaFacts.strikeSkills.push(json.id);
      collectManaFacts(manaFacts, json);
      collectStatusDurations(statusDurations, json);
      collectArmourFacts(armourFacts, json);
      blockProblems.push(...blockShareProblems(json));
      nests.collect(json);
      drains.collect(json);
      statusDrains.collect(json);
      imbues.collect(json);
      stacks.collect(json);
    }
  } catch (error) {
    manaFacts.weaponScanComplete = false;
    console.warn(`Error processing file ${filePath}:`, error);
  }
}
