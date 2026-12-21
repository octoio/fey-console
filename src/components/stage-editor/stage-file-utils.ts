import {
  ALL_ANCHOR_TYPES,
  AnchorEntityDefinition,
  createDefaultAnchor,
} from "@models/anchor.types";
import { EntityReference, EntityType } from "@models/common.types";
import { StageEntityDefinition } from "@models/stage.types";
import { FileInfo } from "@utils/entity-scanner";

export const DEFAULT_OWNER = "Octoio";

export const entityId = (
  owner: string,
  type: EntityType,
  key: string,
  version: number,
): string => `${owner}:${type}:${key}:${version}`;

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
