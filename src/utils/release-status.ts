import { EntityReference, EntityType, validReference } from "@models/common.types";
import { Status, StatusControlMode } from "@models/status.types";
import { fileUtils } from "./file-utils";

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

// The JSON pane can be edited independently, and the target may have changed since the scan.
export async function releaseSaveProblem(
  directory: FileSystemDirectoryHandle,
  text: string,
  statuses: DominateStatus[],
): Promise<string | undefined> {
  let definition;
  try {
    definition = JSON.parse(text);
  } catch {
    return "Invalid JSON";
  }
  const ref = definition?.entity?.releases_status;
  if (definition?.type !== EntityType.Skill || ref == null) return;
  const target = releaseTarget(ref, statuses);
  if (!target) return releaseError;
  try {
    const current = JSON.parse(await fileUtils.readFile(directory, target.path));
    if (dominateStatus(current, target.path)?.reference.id === ref.id) return;
  } catch {
    return `${releaseError} Cannot read ${target.path}`;
  }
  return releaseError;
}
