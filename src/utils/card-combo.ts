import { EntityReference, EntityType, validReference } from "@models/common.types";
import type { SkillEntityDefinition } from "@models/skill.types";
import { Trigger, TriggerOn } from "@models/trigger.types";
import { fileUtils } from "./file-utils";

type Action = {
  type: string;
  child?: Action;
  children?: Action[];
  status_effect?: { status?: EntityReference; dispel?: boolean };
  combo_summary?: boolean;
  hit_effect?: object;
};

// Inspect the saved execution tree, including annotations unknown to the graph editor.
function* actions(node?: Action): Generator<Action> {
  if (!node) return;
  yield node;
  if (node.type === "Requirement") yield* actions(node.child);
  if ((node.type === "Sequence" || node.type === "Parallel") && Array.isArray(node.children))
    for (const child of node.children) yield* actions(child);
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

  const { triggers, execution_root } = definition.entity;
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
    if (marked.length > 1) return `${prefix} must select just one cast per trigger.`;
    const [effect] = marked;
    if (!validReference(effect.skill, EntityType.Skill) || effect.hit != null || effect.status != null)
      return `${prefix} requires a skill-only effect.`;
    const marker = trigger.status;
    if (trigger.on !== TriggerOn.StatusApplied || !validReference(marker, EntityType.Status) ||
        !Number.isSafeInteger(trigger.min_stacks) || (trigger.min_stacks ?? 0) < 1)
      return `${prefix} requires StatusApplied, a status marker and a positive stack threshold.`;
    const applied = [...actions(execution_root)].some(({ type, status_effect: application }) =>
      type === "Status" && !application?.dispel && validReference(application?.status, EntityType.Status) &&
      application.status.id === marker.id);
    if (!applied || !await resolve(marker)) return `${prefix} requires an applied marker ${marker.id}.`;
    const target = await resolve(effect.skill);
    if (!target) return `${prefix} cannot resolve ${effect.skill.id}.`;
    const summaries = [...actions(target.execution_root)].filter((node) => node.combo_summary === true);
    if (summaries.length !== 1 || summaries[0].type !== "Hit" || !summaries[0].hit_effect)
      return `${prefix} requires exactly one combo_summary Hit in ${effect.skill.id}.`;
  }

  const problems = await Promise.all(triggers.map(checkTrigger));
  return problems.find(Boolean);
}
