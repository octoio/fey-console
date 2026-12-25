import type { Balance } from "@models/balance.types";
import { EntityReference, EntityReferences, EntityType, validReference } from "@models/common.types";
import { QualityType } from "@models/quality.types";
import { ALL_STAT_TYPES } from "@models/stat.types";
import { ALL_STATUS_DURATION_TYPES, Status } from "@models/status.types";

type Role = "delirium.shrine.toll" | "delirium.shrine.boon" | "personal.oath_broken.status";

// An Elite buff lasts as long as the body and is what a hit of the Elite does (#803), like fey-data's elite_buff_problem.
function eliteBuffProblem(s: Status): string | undefined {
  if (s.cannot_be_cleansed !== true) return "requires cannot_be_cleansed";
  if (s.keeps_through_death === true) return "cannot have keeps_through_death: it ends with the body";
  if (s.duration != null || s.break_burst != null)
    return "lasts as long as the body: no duration and no break_burst";
  if (s.mechanic?.type !== "StatChange") return "requires a StatChange status";
  if (!s.triggers?.length) return "requires triggers: what a hit of the Elite does";
}

// First violation per role, like fey-data's rule_status_problem.
function statusProblem(role: Role, s: Status): string | undefined {
  if (s.keeps_through_death !== true) return "requires keeps_through_death";
  if (s.cannot_be_cleansed !== true) return "requires cannot_be_cleansed";
  if (s.mechanic?.type !== "StatChange") return "requires a StatChange status";
  if (s.break_burst != null) return "cannot have break_burst";
  if (role !== "personal.oath_broken.status" && s.duration != null)
    return "must last the run without a duration of its own";
  if (s.duration != null && (!Number.isFinite(s.duration) || s.duration < 0.1))
    return "duration must be at least 0.1 seconds";
  const stack = s.stack;
  if (!Number.isInteger(stack?.size) || stack.size < 1) return "requires a positive whole stack.size";
  if (stack.accumulate != null && typeof stack.accumulate !== "boolean")
    return "stack.accumulate must be a boolean";
  if (role === "delirium.shrine.boon")
    return ALL_STAT_TYPES.includes(s.mechanic.stat) ? undefined : "requires a valid StatChange stat";
  if (stack.accumulate) return "cannot accumulate uncapped stacks";
  if (s.mechanic.stat !== "HealthModifier") return "requires HealthModifier";
  const values = stack.magnitudes;
  if (!Array.isArray(values) || !values.length) return "requires stack.magnitudes";
  const first = values[0];
  if (values.some((v) => v !== first)) return "stack.magnitudes must all be equal";
  if (!Number.isFinite(first) || first <= -1 || first >= 0)
    return "each magnitude must be strictly between -1 and 0";
  if (first * stack.size <= -1) return "the full stack would take all maximum Health";
}

function resolves(
  ref: EntityReference | undefined,
  type: EntityType,
  entities: EntityReferences,
): boolean {
  return (
    validReference(ref, type) &&
    entities[type].some(
      (r) => r.id === ref.id && r.owner === ref.owner && r.key === ref.key && r.version === ref.version,
    )
  );
}

/** Hold only the payloads needed until all reference targets have been scanned. */
export class BalanceRules {
  private balances: [string, Partial<Balance>][] = [];
  private statuses = new Map<string, Status>();
  private questStages = new Map<string, EntityReference>();
  private stageQuests = new Map<string, EntityReference>();

  collect({
    type,
    id,
    key,
    entity,
  }: EntityReference &
    (
      | { type: EntityType.Balance; entity?: Balance }
      | { type: EntityType.Status; entity?: Status }
      | { type: EntityType.Quest; entity?: { stage?: EntityReference } }
      | { type: EntityType.Stage; entity?: { quest?: EntityReference } }
    )) {
    if (type === EntityType.Balance) this.balances.push([key, entity ?? {}]);
    if (type === EntityType.Status && entity) this.statuses.set(id, entity);
    if (type === EntityType.Quest && entity?.stage) this.questStages.set(id, entity.stage);
    if (type === EntityType.Stage && entity?.quest) this.stageQuests.set(id, entity.quest);
  }

  problems(entities: EntityReferences): string[] {
    const problems: string[] = [];
    for (const [key, balance] of this.balances) {
      const warn = (message: string) => problems.push(`Balance ${key} ${message}`);
      const check = (field: string, ref: EntityReference | undefined, type: EntityType) => {
        if (resolves(ref, type, entities)) return true;
        warn(
          `${field}: expected a reference to an existing ${type} (got ${typeof ref?.id === "string" ? ref.id : "no id"})`,
        );
        return false;
      };
      const { loot, delirium, personal, elite } = balance;
      check("player_character", balance.player_character, EntityType.Character);
      check("starting_stage", balance.starting_stage, EntityType.Stage);
      check("loot.personal_book", loot?.personal_book, EntityType.SkillBook);
      check("loot.reward_table", loot?.reward_table, EntityType.DropTable);
      check("loot.gear_table", loot?.gear_table, EntityType.DropTable);
      if (!loot || !Object.values(QualityType).includes(loot?.reward_book_quality))
        warn("loot.reward_book_quality: expected a quality");
      if (!loot || !Object.values(QualityType).includes(loot?.raise_cap))
        warn("loot.raise_cap: expected a quality");

      const quest = delirium?.quest;
      if (check("delirium.quest", quest, EntityType.Quest) && quest) {
        const stage = this.questStages.get(quest.id);
        if (check(`delirium.quest ${quest.key} stage`, stage, EntityType.Stage) && stage) {
          const binding = this.stageQuests.get(stage.id);
          if (!resolves(binding, EntityType.Quest, entities) || binding?.id !== quest.id)
            warn(`delirium.quest ${quest.key} is not bound by its own stage ${stage.key}`);
        }
      }

      const status = (role: Role | "elite.buffs", ref: EntityReference | undefined) => {
        if (!check(role, ref, EntityType.Status) || !ref) return;
        const target = this.statuses.get(ref.id);
        const reason = !target ? "missing status data"
          : role === "elite.buffs" ? eliteBuffProblem(target) : statusProblem(role, target);
        if (reason) warn(`${role} ${ref.key}: ${reason}`);
      };
      // A Balance without the block is reported by balanceTuningProblems
      if (elite) {
        if (Array.isArray(elite.buffs) && elite.buffs.length)
          elite.buffs.forEach((ref) => status("elite.buffs", ref));
        else warn("elite.buffs: expected at least one Status");
      }
      const grant = personal?.oath_broken;
      status("delirium.shrine.toll", delirium?.shrine?.toll);
      status("delirium.shrine.boon", delirium?.shrine?.boon);
      status("personal.oath_broken.status", grant?.status);
      if (!Array.isArray(grant?.durations)) warn("personal.oath_broken.durations: expected a list");
      else {
        grant.durations.forEach((d, i) => {
          if (!ALL_STATUS_DURATION_TYPES.includes(d?.type) || !Number.isFinite(d.value) || d.value < 0) {
            warn(
              `personal.oath_broken.durations[${i}]: expected a duration type with a nonnegative value`,
            );
          }
        });
      }
    }
    return problems;
  }
}
