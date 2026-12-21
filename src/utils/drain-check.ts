import { EntityType } from "@models/common.types";
import { drainTuningFields, questNodesDepthFirst, type Quest, type QuestActionStartDrains } from "@models/quest.types";
import type { DrainWarning, Stage } from "@models/stage.types";

export class DrainRules {
  private starts = new Map<string, QuestActionStartDrains[]>();
  private warnings = new Map<string, DrainWarning>();

  collect(definition:
    | { type: EntityType.Quest; entity?: Partial<Quest> }
    | { type: EntityType.Stage; id: string; entity?: Partial<Stage> }
  ) {
    if (definition.type === EntityType.Stage) {
      const warning = definition.entity?.look?.drain_warning;
      if (warning) this.warnings.set(definition.id, warning);
    }
    if (definition.type === EntityType.Quest) {
      const id = definition.entity?.stage?.id;
      const root = definition.entity?.root;
      if (!id || !root) return;
      const starts = this.starts.get(id) ?? [];
      for (const node of questNodesDepthFirst(root))
        if (node.type === "Action" && node.action?.type === "StartDrains") starts.push(node.action);
      if (starts.length) this.starts.set(id, starts);
    }
  }

  problems(): string[] {
    const problems: string[] = [];
    for (const [id, starts] of this.starts) {
      if (starts.some((start) => drainTuningFields.some((key) => start[key] !== starts[0][key])))
        problems.push(`${id}: conflicting StartDrains tuning`);
    }
    for (const [id, warning] of this.warnings) {
      const starts = this.starts.get(id);
      if (!starts) {
        problems.push(`${id}: drain warning without StartDrains`);
        continue;
      }
      // Check every start even if quests disagree about when the pour begins.
      const pour = Math.min(...starts.map((start) => start.warning_ticks));
      if (Array.isArray(warning.sounds) && warning.sounds.some((sound) =>
        Array.isArray(sound?.offset_ticks) && sound.offset_ticks.some((tick) => tick >= pour)))
        problems.push(`${id}: drain sound must precede the pour`);
    }
    return problems.sort();
  }
}
