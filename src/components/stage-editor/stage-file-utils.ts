import {
  ALL_ANCHOR_TYPES,
  AnchorType,
  completionCues,
  AnchorEntityDefinition,
  createDefaultAnchor,
} from "@models/anchor.types";
import { EntityReference, EntityType } from "@models/common.types";
import { StageEntityDefinition, StageLook } from "@models/stage.types";
import { FileInfo } from "@utils/entity-scanner";
import { fileUtils } from "@utils/file-utils";
import { stageLookProblems } from "./stage-look";

export const readIfPresent = async (
  directory: FileSystemDirectoryHandle,
  path: string,
): Promise<string | null> => {
  try {
    return await fileUtils.readFile(directory, path);
  } catch (error) {
    if (error instanceof DOMException && error.name === "NotFoundError")
      return null;
    throw error;
  }
};

export const DEFAULT_OWNER = "Octoio";

export const entityId = (
  owner: string,
  type: EntityType,
  key: string,
  version: number,
): string => `${owner}:${type}:${key}:${version}`;

// A scanned path can now contain a different entity, even when its filename is unchanged.
export const checkEntityDestination = async (
  directory: FileSystemDirectoryHandle,
  path: string,
  type: EntityType,
  definition: Omit<EntityReference, "type"> & { type: string },
  allowNew = false,
) => {
  const { owner, key, version, id } = definition;
  if (definition.type !== type || id !== entityId(owner, type, key, version))
    throw new Error(`Invalid ${type} identity for ${path}.`);
  const text = await readIfPresent(directory, path);
  if (text === null && allowNew) return;
  const current = text === null ? null : JSON.parse(text);
  if (current?.type !== type || current.id !== id || current.key !== key ||
      current.owner !== owner || current.version !== version)
    throw new Error(`${path} changed. Reopen the file before saving.`);
};

export const entityFileName = (type: EntityType, key: string): string =>
  `${key.toLowerCase()}.${type.toLowerCase()}.json`;

// Prefer the entity's existing file; otherwise place it next to its siblings,
// falling back to a directory named after the type (mirrors data/json of fey-rs)
export const entityFilePath = (
  files: FileInfo[],
  type: EntityType,
  key: string,
): string => {
  const fileName = entityFileName(type, key);
  // The scanner leaves malformed JSON untyped. Its filename still matters.
  const matches = files.filter((file) => file.name.toLowerCase() === fileName);
  if (matches.length > 1) {
    throw new Error(
      `Ambiguous file ${fileName}: ${matches.map((file) => file.path).join(", ")}`,
    );
  }
  if (matches.length) return matches[0].path;

  const sibling = files.find((file) => file.entityType === type);
  const directory = sibling
    ? sibling.path.split("/").slice(0, -1).join("/")
    : type.toLowerCase();
  return directory ? `${directory}/${fileName}` : fileName;
};

const isStageName = (name: string) => name.toLowerCase().endsWith(".stage.json");

// Even untyped files may have been repaired since the folder was opened.
const knownStagePaths = (files: FileInfo[]) =>
  new Set(
    files
      .filter((file) => file.entityType === EntityType.Stage || isStageName(file.name))
      .map((file) => file.path),
  );

// Check new destinations and collect newly authored stages in one traversal.
const inspectDirectory = async (
  directory: FileSystemDirectoryHandle,
  stagePaths: Set<string>,
  newFiles?: ReadonlyMap<string, string>,
  prefix = "",
): Promise<void> => {
  for await (const entry of directory.values()) {
    const path = prefix + entry.name;
    if (entry.kind === "directory") {
      try {
        const child = await directory.getDirectoryHandle(entry.name);
        await inspectDirectory(child, stagePaths, newFiles, path + "/");
      } catch (error) {
        throw new Error(`Cannot verify ${path}: ${String(error)}`);
      }
    } else {
      if (newFiles?.has(entry.name.toLowerCase())) throw new Error(`File already exists: ${path}`);
      if (isStageName(entry.name)) stagePaths.add(path);
    }
  }
};

// Read fresh snapshots only when the author starts creating a look. Parsing
// each file gives the draft its own light, including nested and unknown fields.
export const lightingSources = async (
  directory: FileSystemDirectoryHandle | null,
  files: FileInfo[],
) => {
  const sources = new Map<string, StageLook["light"]>();
  if (!directory) return sources;
  const stagePaths = knownStagePaths(files);
  try {
    await inspectDirectory(directory, stagePaths);
  } catch {
    // Choices are best effort. Only a save requires a complete inventory.
  }
  await Promise.all(Array.from(stagePaths, async (path) => {
    try {
      const stage: StageEntityDefinition = JSON.parse(await fileUtils.readFile(directory, path));
      const look = stage.entity.look;
      if (stage.type !== EntityType.Stage || !look || stageLookProblems(look).length) return;
      const light = look.light;
      delete light.tone_reference;
      sources.set(path, light);
    } catch {
      // Unreadable files cannot supply lighting. Manual entry remains available.
    }
  }));
  return sources;
};

const checkDaylightReference = async (
  directory: FileSystemDirectoryHandle,
  stagePaths: ReadonlySet<string>,
  currentPath: string,
) => {
  for (const path of stagePaths) {
    if (path === currentPath) continue;
    let isReference: boolean;
    try {
      const other: StageEntityDefinition = JSON.parse(
        await fileUtils.readFile(directory, path),
      );
      isReference = other.entity.look?.light?.tone_reference === true;
    } catch (error) {
      throw new Error(`Cannot check daylight reference in ${path}: ${String(error)}`);
    }
    if (isReference)
      throw new Error(
        `Only one stage can be the daylight reference. Clear look.light.tone_reference in ${path} or ${currentPath}.`,
      );
  }
};

// Resolve the whole batch before writing the stage. The scan may predate a
// newly created file, so only reuse paths this selection loaded or saved.
export const prepareStageWrites = async (
  directory: FileSystemDirectoryHandle,
  files: FileInfo[],
  savedPaths: ReadonlyMap<string, string>,
  stage: StageEntityDefinition,
  anchors: AnchorEntityDefinition[],
) => {
  const paths = new Map<string, string>();
  const target = (
    type: EntityType,
    definition: StageEntityDefinition | AnchorEntityDefinition,
  ) => {
    const name = entityFileName(type, definition.key);
    const path = entityFilePath(files, type, definition.key);
    if (paths.has(name)) throw new Error(`Duplicate destination: ${path}`);
    if (savedPaths.has(name) && savedPaths.get(name) !== path)
      throw new Error(`File path changed for ${name}. Reopen the stage.`);
    paths.set(name, path);
    return { path, definition, type };
  };
  const writes = [
    target(EntityType.Stage, stage),
    ...anchors.map((anchor) => target(EntityType.Anchor, anchor)),
  ];
  const newFiles = new Map([...paths].filter(([name]) => !savedPaths.has(name)));
  const daylight = stage.entity.look?.light?.tone_reference === true;
  const stagePaths = knownStagePaths(files);
  if (newFiles.size || daylight) await inspectDirectory(directory, stagePaths, newFiles);
  await Promise.all(
    Array.from(newFiles.values(), async (path) => {
      const content = await readIfPresent(directory, path).catch((error) => {
        throw new Error(`${path}: ${String(error)}`);
      });
      if (content !== null) throw new Error(`File already exists: ${path}`);
    }),
  );
  if (daylight) await checkDaylightReference(directory, stagePaths, writes[0].path);
  await Promise.all(writes.map(({ type, path, definition }) => {
    if (savedPaths.has(entityFileName(type, definition.key)))
      return checkEntityDestination(directory, path, type, definition);
  }));
  return { paths, writes };
};

// Each variant's defaults contain its required fields. Allow extra fields and
// retain the original object so a round trip preserves them.
const hasRequiredFields = (value: unknown, defaults: unknown): boolean => {
  if (typeof defaults !== "object" || defaults === null)
    return typeof value === typeof defaults;
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return Object.entries(defaults).every(([key, field]) =>
    hasRequiredFields((value as Record<string, unknown>)[key], field),
  );
};

export const validateAnchor = (
  anchor: AnchorEntityDefinition,
  reference: EntityReference,
): AnchorEntityDefinition => {
  const { owner, type, key, version, id } = reference;
  if (
    type !== EntityType.Anchor ||
    typeof owner !== "string" ||
    !owner ||
    typeof key !== "string" ||
    !key ||
    !Number.isInteger(version) ||
    id !== entityId(owner, type, key, version) ||
    anchor?.key !== key ||
    anchor.type !== type ||
    anchor.owner !== owner ||
    anchor.version !== version ||
    anchor.id !== id
  )
    throw new Error(`Anchor does not match reference ${key}`);

  if (
    !ALL_ANCHOR_TYPES.includes(anchor.entity?.type) ||
    !hasRequiredFields(anchor.entity, createDefaultAnchor(anchor.entity.type))
  )
    throw new Error(`Invalid anchor structure for ${key}`);

  const zone = anchor.entity;
  if (zone.type === AnchorType.Zone && zone.completion_cue != null && !completionCues.includes(zone.completion_cue))
    throw new Error(`Invalid completion_cue for ${key}`);

  return anchor;
};

export const referenceOf = (definition: {
  owner: string;
  key: string;
  version: number;
}, type: EntityType): EntityReference => ({
  owner: definition.owner,
  type,
  key: definition.key,
  version: definition.version,
  id: entityId(definition.owner, type, definition.key, definition.version),
});

export const createStageDefinition = (
  key: string,
  entity: StageEntityDefinition["entity"],
): StageEntityDefinition => ({
  owner: DEFAULT_OWNER,
  type: EntityType.Stage,
  key,
  version: 1,
  id: entityId(DEFAULT_OWNER, EntityType.Stage, key, 1),
  entity,
});

export const createAnchorDefinition = (
  key: string,
  entity: AnchorEntityDefinition["entity"],
): AnchorEntityDefinition => ({
  owner: DEFAULT_OWNER,
  type: EntityType.Anchor,
  key,
  version: 1,
  id: entityId(DEFAULT_OWNER, EntityType.Anchor, key, 1),
  entity,
});

export const serializeDefinition = (definition: unknown): string =>
  JSON.stringify(definition, null, 2);
