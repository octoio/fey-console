import type { Status } from "@models/status.types";
import { Trigger, TriggerOn } from "@models/trigger.types";
import { effectsOf, ownedTriggers, type EntityJson } from "@utils/owned-triggers";

/**
 * What a trigger asks of the stacks and hits on "other" (fey-rs#948), the same as fey-data's `validate_trigger_effect`,
 * `validate_trigger` and `Status_check.collapse_error_messages`: a status filter needs StatusApplied, or min_stacks on a
 * Hit or Crit; first_attack needs a Hit; per_stack needs a hit, on one who lives; a collapse answers a blow and ends a status that ticks
 * damage for a time of its own.
 */

const BLOWS = [TriggerOn.Hit, TriggerOn.Crit, TriggerOn.StatusApplied];
const DEATHS_OF_OTHER = [TriggerOn.Kill, TriggerOn.AllyDeath, TriggerOn.EnemyDeath];

function triggerProblems(trigger: Trigger): string[] {
  const { on, status, min_stacks, first_attack } = trigger;
  const problems: string[] = [];
  if (min_stacks != null && !status) problems.push("min_stacks needs a status");
  if (min_stacks != null && !(Number.isSafeInteger(min_stacks) && min_stacks >= 1))
    problems.push("min_stacks is at least 1");
  if (status && on !== TriggerOn.StatusApplied && (min_stacks == null || !BLOWS.includes(on)))
    problems.push("a status needs StatusApplied, or min_stacks on a Hit or Crit");
  if (first_attack != null && on !== TriggerOn.Hit) problems.push("first_attack needs a Hit trigger");
  for (const { hit, status: applied, skill, summon, echo, spread, imbue, collapse, per_stack } of effectsOf(trigger)) {
    if (per_stack && !hit) problems.push("per_stack needs a hit");
    if (per_stack && DEATHS_OF_OTHER.includes(on)) problems.push("per_stack counts nothing on the dead");
    if (!collapse) continue;
    if (!BLOWS.includes(on)) problems.push("a collapse needs a Hit, Crit or StatusApplied trigger");
    if ([hit, applied, skill, summon, echo, spread, imbue].some((other) => other != null))
      problems.push("an effect does exactly one thing");
  }
  return problems;
}

function collapsedProblem({ mechanic, duration, stack }: Status): string | undefined {
  if (mechanic?.type !== "HitOverTime" || mechanic.hit !== "Damage") return "ticks no damage";
  if (duration == null) return "owns no duration";
  if (stack?.decay === true) return "fades";
}

/** Keep the collapsed statuses until every status has been read. */
export class StackRules {
  private statuses: Record<string, Status> = {};
  private collapsed: { where: string; id: string; key: string }[] = [];
  private found: string[] = [];

  collect(json: EntityJson) {
    const { type, id, entity } = json;
    if (type === "Status" && id && entity) this.statuses[id] = entity as unknown as Status;
    for (const { where, triggers } of ownedTriggers(json))
      for (const trigger of triggers) {
        this.found.push(...triggerProblems(trigger).map((problem) => `${where}: ${trigger.key}: ${problem}`));
        for (const { collapse } of effectsOf(trigger))
          if (collapse?.status) this.collapsed.push({ where, id: collapse.status.id, key: collapse.status.key });
      }
  }

  problems(): string[] {
    return [
      ...this.found,
      ...this.collapsed.flatMap(({ where, id, key }) => {
        const status = this.statuses[id];
        const problem = status && collapsedProblem(status);
        return problem ? [`${where}: the collapsed status ${key} ${problem}`] : [];
      }),
    ];
  }
}
