import type { Balance } from "@models/balance.types";
import type { Character } from "@models/character.types";
import { type EntityReference, EntityType, validReference } from "@models/common.types";
import { type Quest, questNodesDepthFirst } from "@models/quest.types";

const positive = (value: number) => Number.isFinite(value) && value > 0;

/** Keep only canonical nest ids and escalation references until the whole folder has been read. */
export class NestRules {
  private nests = new Set<string>();
  private escalations: { where: string; ref: EntityReference }[] = [];
  private warnings: string[] = [];

  collect(definition: EntityReference & (
    | { type: EntityType.Balance; entity?: Partial<Balance> }
    | { type: EntityType.Character; entity?: Partial<Character> }
    | { type: EntityType.Quest; entity?: Partial<Quest> }
  )) {
    const { type, key, entity } = definition;
    if (type === EntityType.Balance) {
      const speed = entity?.nest_speed_per_level;
      if (speed === undefined || !Number.isFinite(speed) || speed < 0)
        this.warnings.push(`Balance ${key}: nest_speed_per_level must be finite and nonnegative`);
    }
    if (type === EntityType.Character && entity) {
      const { nest, goo_splash_at: splash } = entity;
      if (nest && typeof nest === "object" && !Array.isArray(nest) && validReference(definition, EntityType.Character))
        this.nests.add(definition.id);
      if (nest && !positive(nest.spawn_radius))
        this.warnings.push(`Character ${key}: nest.spawn_radius must be finite and positive`);
      if (splash !== undefined && !(positive(splash) && splash < 1))
        this.warnings.push(`Character ${key}: goo_splash_at must be strictly between 0 and 1`);
    }
    if (type === EntityType.Quest && entity?.root) {
      for (const node of questNodesDepthFirst(entity.root)) {
        if (node.type !== "Action" || node.action?.type !== "StartEscalation") continue;
        const where = `Quest ${key} node ${node.id}`;
        this.escalations.push({ where, ref: node.action.nest });
        if (!positive(node.action.roam_radius))
          this.warnings.push(`${where}: roam_radius must be finite and positive`);
      }
    }
  }

  problems(): string[] {
    const problems = [...this.warnings];
    for (const { where, ref } of this.escalations) {
      if (!validReference(ref, EntityType.Character) || !this.nests.has(ref.id))
        problems.push(`${where}: StartEscalation requires a Character with a nest block in the scanned folder (${ref?.id ?? "no id"})`);
    }
    return problems;
  }
}
