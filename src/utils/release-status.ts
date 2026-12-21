import { EntityReference, EntityType, validReference } from "@models/common.types";
import { iconProblem, skillIconFields } from "@models/icon.types";
import { fallbackClipProblem, type SkillEntityDefinition } from "@models/skill.types";
import { Status, StatusControlMode } from "@models/status.types";
import { actionProblem, authoredStrike, hasDirectHit, preserveStrike, strikeRequirement, projectileProblem, type PreviewProjectile } from "./action-presentation";
import { cardComboProblem } from "./card-combo";
import { fileUtils } from "./file-utils";
import { emptyManaFacts, type ManaFacts } from "./free-skill-check";

export interface DominateStatus {
  reference: EntityReference;
  path: string;
}

export function dominateStatus(
  definition: EntityReference & { entity?: Status },
  path: string,
): DominateStatus | undefined {
  const mechanic = definition?.entity?.mechanic;
  if (mechanic?.type !== "Control" || mechanic.mode !== StatusControlMode.Dominate ||
      !validReference(definition, EntityType.Status)) return;
  const { id, owner, type, key, version } = definition;
  return { reference: { id, owner, type, key, version }, path };
}

// Both sides have canonical ids encoding the owner, type, key and version.
export function releaseTarget(ref: EntityReference, statuses: DominateStatus[]) {
  return validReference(ref, EntityType.Status)
    ? statuses.find(({ reference }) => reference.id === ref.id)
    : undefined;
}

export const releaseError = "releases_status must reference an existing Control status in Dominate mode.";

function isSkill(value: Partial<SkillEntityDefinition> | null): value is SkillEntityDefinition {
  return value?.type === EntityType.Skill && value.entity != null &&
    typeof value.entity === "object" && !Array.isArray(value.entity);
}

// A new Save As file is allowed. An unreadable file is not evidence that the path is free.
async function destinationProblem(
  directory: FileSystemDirectoryHandle,
  path: string,
  { id, entity }: SkillEntityDefinition,
  facts: ManaFacts,
) {
  try {
    const existing = JSON.parse(await fileUtils.readFile(directory, path));
    if (!isSkill(existing)) return "Only an existing Skill may be overwritten.";
    if (existing.id !== id && facts.weaponAttacks.includes(existing.id))
      return "Cannot replace a weapon basic attack with a different skill id.";
    if (!facts.weaponScanComplete && authoredStrike(existing.entity) &&
        entity.attack_timing?.type !== "Strike" && hasDirectHit(entity))
      return preserveStrike;
  } catch (error) {
    if (!(error instanceof DOMException && error.name === "NotFoundError"))
      return `Cannot verify the destination ${path}.`;
  }
}

// The JSON pane can be edited independently, and files may have changed since the scan.
export async function skillSaveProblem(
  directory: FileSystemDirectoryHandle,
  path: string,
  text: string,
  statuses: DominateStatus[],
  comboFiles: { id: string; path: string }[] = [],
  projectiles: PreviewProjectile[] = [],
  facts: ManaFacts = emptyManaFacts(),
  loadedStrikeId?: string,
): Promise<string | undefined> {
  let definition;
  try {
    definition = JSON.parse(text);
  } catch {
    return "Invalid JSON";
  }
  if (!isSkill(definition)) return "Only a Skill definition can be saved here.";
  const skill = definition.entity;
  const actionError = await actionProblem(skill, async (id) => {
    const file = projectiles.find((p) => p.id === id);
    if (!file) return "Preview projectile is missing from the scanned folder.";
    try {
      const current = JSON.parse(await fileUtils.readFile(directory, file.path));
      if (current.id === id && current.type === EntityType.Projectile)
        return projectileProblem(skill, current.entity);
    } catch {
      return `Cannot read Preview projectile at ${file.path}.`;
    }
    return "Preview projectile reference has changed.";
  }, strikeRequirement(definition.id, facts, loadedStrikeId));
  if (actionError) return actionError;
  const clipError = fallbackClipProblem(definition.entity.fallback_clip);
  if (clipError) return clipError;
  const iconError = iconProblem(definition.entity, skillIconFields);
  if (iconError) return iconError;
  const segments = path.split("/");
  if (!/^.+\.skill\.json$/i.test(segments.at(-1)!) ||
      segments.some((part) => !part || part === "." || part === ".." || part.includes("\\")))
    return "Choose a relative path ending in .skill.json.";
  if (statuses.some((s) => s.path.toLowerCase() === path.toLowerCase()))
    return "Cannot overwrite a Dominate status with a skill.";

  const ref = definition.entity.releases_status;
  if (ref != null) {
    const target = releaseTarget(ref, statuses);
    if (!target) return releaseError;
    try {
      const current = JSON.parse(await fileUtils.readFile(directory, target.path));
      if (dominateStatus(current, target.path)?.reference.id !== ref.id) return releaseError;
    } catch {
      return `${releaseError} Cannot read ${target.path}`;
    }
  }
  const comboError = await cardComboProblem(directory, path, definition, comboFiles);
  return comboError ?? destinationProblem(directory, path, definition, facts);
}
