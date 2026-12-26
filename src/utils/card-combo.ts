import { EntityReference, EntityType, validReference } from "@models/common.types";
import { SINGLE_CHILD_NODE_TYPES, SkillActionNodeType, type SkillEntityDefinition } from "@models/skill.types";
import { Trigger, TriggerOn } from "@models/trigger.types";
import { fileUtils } from "./file-utils";

type Action = {
  type: string;
  child?: Action;
  children?: Action[];
  combo_summary?: boolean;
  hit_effect?: object;
  status_effect?: { status?: EntityReference };
};

const actionTypes = new Set<string>(Object.values(SkillActionNodeType));

function summaryProblem(root?: Action): string | undefined {
  let hits = 0;
  let summaries = 0;
  function visit(node?: Action): boolean {
    if (!node || !actionTypes.has(node.type)) return false;
    if (node.type === "Hit") {
      if (!node.hit_effect || typeof node.hit_effect !== "object" || Array.isArray(node.hit_effect) ||
          (node.combo_summary !== undefined && typeof node.combo_summary !== "boolean")) return false;
      hits++;
      if (node.combo_summary) summaries++;
      return true;
    }
    if (node.combo_summary !== undefined) return false;
    if (node.type === "Status") return validReference(node.status_effect?.status, EntityType.Status);
    if (SINGLE_CHILD_NODE_TYPES.includes(node.type)) return visit(node.child);
    if (node.type === "Sequence" || node.type === "Parallel")
      return Array.isArray(node.children) && node.children.every(visit);
    return true;
  }
  if (root?.type !== "Requirement" || !visit(root)) return "requires a valid execution tree";
  if (hits && summaries !== 1) return "requires exactly one combo_summary Hit";
}

export async function cardComboProblem(
  directory: FileSystemDirectoryHandle,
  destination: string,
  definition: SkillEntityDefinition,
  files: { id: string; path: string }[],
): Promise<string | undefined> {
  async function resolve(ref: EntityReference) {
    const matches = files.filter((file) => file.id === ref.id);
    if (matches.length !== 1) return;
    const path = matches[0].path;
    try {
      const current: EntityReference & { entity?: { execution_root?: Action } } =
        path === destination ? { ...definition, type: EntityType.Skill }
          : JSON.parse(await fileUtils.readFile(directory, path));
      if (validReference(current, ref.type) && current.id === ref.id &&
          current.entity && typeof current.entity === "object" && !Array.isArray(current.entity))
        return current.entity;
    } catch {
      return;
    }
  }

  const { triggers } = definition.entity;
  if (triggers == null) return;
  if (!Array.isArray(triggers)) return "Cannot check card_combo without a trigger list.";
  async function checkTrigger(trigger: Trigger) {
    if (!Array.isArray(trigger?.effects)) return "Cannot check card_combo without an effect list.";
    const prefix = `Trigger ${trigger.key}: card_combo`;
    for (const effect of trigger.effects) {
      if (!effect || typeof effect !== "object" || Array.isArray(effect)) return "Invalid card_combo effect.";
      if (effect.card_combo !== undefined && typeof effect.card_combo !== "boolean")
        return `${prefix} must be a boolean.`;
    }
    const marked = trigger.effects.filter((effect) => effect.card_combo);
    if (!marked.length) return;
    const marker = trigger.status;
    if (trigger.on !== TriggerOn.StatusApplied || !validReference(marker, EntityType.Status) ||
        !Number.isSafeInteger(trigger.min_stacks) || (trigger.min_stacks ?? 0) < 1)
      return `${prefix} requires StatusApplied, a status marker and a positive stack threshold.`;
    if (!await resolve(marker)) return `${prefix} cannot resolve marker ${marker.id}.`;
    const errors = await Promise.all(marked.map(async (effect) => {
      if (!validReference(effect.skill, EntityType.Skill) || effect.hit != null || effect.status != null ||
          effect.summon != null || effect.echo != null || effect.spread != null || effect.imbue != null || effect.collapse != null)
        return `${prefix} requires a skill-only effect.`;
      const target = await resolve(effect.skill);
      if (!target) return `${prefix} cannot resolve ${effect.skill.id}.`;
      const problem = summaryProblem(target.execution_root);
      if (problem) return `${prefix} ${problem} in ${effect.skill.id}.`;
    }));
    return errors.find(Boolean);
  }

  const problems = await Promise.all(triggers.map(checkTrigger));
  return problems.find(Boolean);
}
