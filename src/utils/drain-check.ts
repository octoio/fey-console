import { EntityType } from "@models/common.types";
import { drainTuningFields, drainTuningProblem, questNodesDepthFirst, type Quest, type QuestActionStartDrains } from "@models/quest.types";
import type { DrainWarning, Stage } from "@models/stage.types";

function checkOffsets(id: string, warning: DrainWarning, pour: number | undefined, problems: Set<string>) {
  if (!Array.isArray(warning.sounds)) {
    problems.add(`${id}: drain_warning.sounds must be a list`);
    return;
  }
  for (const [index, sound] of warning.sounds.entries()) {
    const ticks = sound?.offset_ticks;
    const invalid = `${id}: drain_warning.sounds[${index}].offset_ticks must be strictly increasing nonnegative integers`;
    if (!Array.isArray(ticks) || !ticks.length) {
      problems.add(invalid);
      continue;
    }
    let previous = -1;
    for (const tick of ticks) {
      if (!Number.isInteger(tick) || tick < 0) {
        problems.add(invalid);
        continue;
      }
      if (tick <= previous) problems.add(invalid);
      previous = tick;
      if (pour !== undefined && tick >= pour) problems.add(`${id}: drain sound must precede the pour`);
    }
  }
}

export class DrainRules {
  private starts = new Map<string, QuestActionStartDrains[]>();
  private warnings = new Map<string, DrainWarning>();

  collect(definition:
    | { type: EntityType.Quest; entity?: Partial<Quest> }
    | { type: EntityType.Stage; id: string; entity?: Partial<Stage> }
  ) {
    if (definition.type === EntityType.Stage) {
      const warning = definition.entity?.look?.drain_warning;
      if (warning != null && typeof definition.id === "string") this.warnings.set(definition.id, warning);
    }
    if (definition.type === EntityType.Quest) {
      const id = definition.entity?.stage?.id;
      const root = definition.entity?.root;
      if (typeof id !== "string" || !id || !root) return;
      const starts = this.starts.get(id) ?? [];
      for (const node of questNodesDepthFirst(root))
        if (node.type === "Action" && node.action?.type === "StartDrains") starts.push(node.action);
      if (starts.length) this.starts.set(id, starts);
    }
  }

  problems(): string[] {
    const problems = new Set<string>();
    const pours = new Map<string, number>();
    for (const [id, starts] of this.starts) {
      for (const key of drainTuningFields) {
        let first: number | undefined;
        for (const start of starts) {
          const value = start[key];
          const problem = drainTuningProblem(key, value);
          if (problem) {
            problems.add(`${id}: ${problem}`);
            continue;
          }
          first ??= value;
          if (value !== first) problems.add(`${id}: conflicting StartDrains tuning`);
          if (key === "warning_ticks") pours.set(id, Math.min(pours.get(id) ?? Infinity, value));
        }
      }
    }
    for (const [id, warning] of this.warnings) {
      if (!this.starts.has(id)) problems.add(`${id}: drain warning without StartDrains`);
      checkOffsets(id, warning, pours.get(id), problems);
    }
    return [...problems].sort();
  }
}
