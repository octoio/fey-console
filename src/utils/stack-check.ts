import { CHARGE_USES, StatusFullStackRule, type Status } from "@models/status.types";
import { Affliction, Trigger, TriggerCentre, TriggerOn, type TriggerEffect } from "@models/trigger.types";
import type { CriticalAgainst, PurseBonus } from "@models/weapon.types";
import { effectsOf, ownedTriggers, type EntityJson } from "@utils/owned-triggers";

/**
 * What a trigger asks of the stacks and hits on "other" (fey-rs#948), the same as fey-data's `validate_trigger_effect`,
 * `validate_trigger` and `Status_check.collapse_error_messages`: a status filter needs a StatusApplied, Hit or
 * Crit; first_attack needs a Hit; per_stack needs a hit, on one who lives; a collapse answers a blow and ends a status that ticks
 * damage for a time of its own; inflicts asks a StatusApplied; gold is a whole number of at least 1; most_hurt needs a
 * hit; and a stack that renews neither accumulates nor fades nor drops one for another (`validate_status_stack`).
 */

const BLOWS = [TriggerOn.Hit, TriggerOn.Crit, TriggerOn.StatusApplied];
const DEATHS_OF_OTHER = [TriggerOn.Kill, TriggerOn.AllyDeath, TriggerOn.EnemyDeath];

const isListOfAfflictions = (asked: unknown) =>
  Array.isArray(asked) &&
  asked.length > 0 &&
  new Set(asked).size === asked.length &&
  asked.every((one) => Object.values(Affliction).includes(one));

function effectProblems(on: TriggerOn, effect: TriggerEffect): string[] {
  const { hit, status: applied, skill, summon, echo, spread, imbue, collapse, per_stack, gold, most_hurt } = effect;
  const problems: string[] = [];
  if (effect.repeat_trap != null) {
    if (on !== TriggerOn.TrapSprung || !Number.isFinite(effect.repeat_trap) || effect.repeat_trap <= 0)
      problems.push("repeat_trap needs TrapSprung and a positive delay");
  }
  if (effect.stacks != null && (!applied || applied.dispel || !Number.isSafeInteger(effect.stacks) || effect.stacks < 1))
    problems.push("stacks needs a status application and a positive whole number");
  if (most_hurt != null && !hit) problems.push("most_hurt needs a hit");
  if (gold != null && !(Number.isSafeInteger(gold) && gold >= 1)) problems.push("gold is at least 1");
  if ([hit, applied, skill, summon, echo, spread, imbue, collapse, gold, effect.repeat_trap, effect.shorten_cooldowns].filter((v) => v != null).length > 1)
    problems.push("an effect does exactly one thing");
  if (per_stack && !hit) problems.push("per_stack needs a hit");
  if (per_stack && DEATHS_OF_OTHER.includes(on)) problems.push("per_stack counts nothing on the dead");
  if (!collapse) return problems;
  if (collapse.factor != null && !(Number.isFinite(collapse.factor) && collapse.factor > 0))
    problems.push("collapse factor must be positive");
  if (!BLOWS.includes(on)) problems.push("a collapse needs a Hit, Crit or StatusApplied trigger");
  return problems;
}

function validShare(n: unknown): n is number {
  return typeof n === "number" && n > 0 && n <= 1;
}

export function purseProblem(rule?: PurseBonus): string | undefined {
  if (rule === undefined) return;
  if (!rule || !Number.isSafeInteger(rule.gold) || rule.gold <= 0) return "purse needs a positive gold step";
  if (!Number.isSafeInteger(rule.steps) || rule.steps <= 0) return "purse needs a positive step count";
  if (!Number.isFinite(rule.damage) || rule.damage <= 0) return "purse needs positive damage";
  if (typeof rule.text !== "string" || !rule.text.trim()) return "purse needs card text";
}

export function criticalProblem(rule?: CriticalAgainst): string | undefined {
  if (rule == null) return;
  if (!validShare(rule.chance)) return "critical_against needs a chance in (0, 1]";
  if (typeof rule.text !== "string" || !rule.text.trim()) return "critical_against needs card text";
  if ((rule.status != null) === (rule.affliction != null)) return "choose either a status or an affliction";
  if (rule.status && (rule.status.type !== "Status" || !rule.status.id)) return "choose a status";
  if (rule.affliction != null && !Object.values(Affliction).includes(rule.affliction)) return "unknown affliction";
}

function giftProblems(trigger: Trigger): string[] {
  const { on } = trigger;
  const problems: string[] = [];
  if (on === TriggerOn.AllyBelow ? !validShare(trigger.below_share) : trigger.below_share != null)
    problems.push("below_share is required only on AllyBelow and must be in (0, 1]");
  if (trigger.in_turn != null && (typeof trigger.in_turn !== "boolean" ||
      (trigger.in_turn && effectsOf(trigger).length < 2)))
    problems.push("in_turn must be a boolean and needs at least two effects when enabled");
  const options = effectsOf(trigger);
  if (trigger.random_summon != null && (typeof trigger.random_summon !== "boolean" ||
      (trigger.random_summon && (trigger.in_turn || options.length < 2 ||
        !Number.isSafeInteger(options[0]?.summon?.max_alive) || (options[0]?.summon?.max_alive ?? 0) < 1 ||
        options.some((effect) => !effect.summon || effect.summon.max_alive !== options[0]?.summon?.max_alive)))))
    problems.push("random_summon needs at least two summons with the same limit and cannot cycle");
  return problems;
}

function sharedHealProblem({ hit, status, heal_share, stacks, per_stack }: TriggerEffect, t: Trigger) {
  if (heal_share == null) return;
  if (!validShare(heal_share) || ![TriggerOn.Heal, TriggerOn.Crit].includes(t.on) || t.terminal !== true)
    return "heal_share needs a terminal Heal or Crit trigger and a fraction in (0, 1]";
  const direct = hit?.hit_type === "Heal" && !hit.can_crit && !hit.scalers?.length && hit.trigger_share == null;
  const ticking = status && !status.dispel && !status.pulsed && !status.scalers?.length && !status.durations?.length;
  if ((!direct && !ticking) || stacks != null || per_stack != null)
    return "heal_share needs a single unscaled heal or healing status";
}

function recoveryProblems(trigger: Trigger, effect: TriggerEffect) {
  const problems: string[] = [];
  const shared = sharedHealProblem(effect, trigger);
  if (shared) problems.push(shared);
  const seconds = effect.shorten_cooldowns;
  if (seconds != null && (!Number.isFinite(seconds) || seconds <= 0))
    problems.push("shorten_cooldowns needs a positive number of seconds");
  return problems;
}

function validHealingStatus({ mechanic, duration, target_health_share, stack }: Status) {
  return mechanic?.type === "HitOverTime" && mechanic.hit === "Heal" && mechanic.tick_rate > 0 &&
    duration != null && duration >= mechanic.tick_rate && target_health_share == null &&
    stack?.scaling_strategy === "Additive" && !stack.decay;
}

function caughtTarget(trigger: Trigger, { hit, status, exclude_other }: TriggerEffect) {
  if (exclude_other != null) return false;
  if (trigger.on === TriggerOn.TrapSprung)
    return hit?.target === "Enemy" && hit?.target_mechanic?.type === "Selected" && hit?.hit_type === "Damage";
  return [TriggerOn.Hit, TriggerOn.Crit].includes(trigger.on) && trigger.once_per_blow === true &&
    status?.target === "Enemy" && status?.target_mechanic?.type === "Selected";
}

function blowProblems(trigger: Trigger) {
  const { on, min_enemies, per_charge } = trigger;
  const problems: string[] = [];
  if (min_enemies != null && (!Number.isSafeInteger(min_enemies) || min_enemies < 1 ||
      ![TriggerOn.Hit, TriggerOn.Crit].includes(on)))
    problems.push("min_enemies needs Hit or Crit and a positive whole number");
  if (trigger.centre === TriggerCentre.Caught && !effectsOf(trigger).every((e) => caughtTarget(trigger, e)))
    problems.push("Caught needs selected enemy damage on a trap or a selected enemy status once per blow");
  if (per_charge != null && (typeof per_charge !== "boolean" || (per_charge &&
      (on !== TriggerOn.Hit || !trigger.once_per_blow || !trigger.own_basic_attack ||
       !effectsOf(trigger).every(({ hit, exclude_other }) => exclude_other === true && hit?.target === "Enemy" &&
          hit?.hit_type === "Damage" && hit?.target_mechanic?.type === "Circle")))))
    problems.push("per_charge needs a basic Hit once per blow with circle damage to other enemies");
  return problems;
}

export function triggerProblems(trigger: Trigger): string[] {
  const { on, status, min_stacks, first_attack, inflicts } = trigger;
  const problems = giftProblems(trigger);
  if (min_stacks != null && !status) problems.push("min_stacks needs a status");
  if (min_stacks != null && !(Number.isSafeInteger(min_stacks) && min_stacks >= 1))
    problems.push("min_stacks is at least 1");
  if (status && !BLOWS.includes(on)) problems.push("a status needs a StatusApplied, Hit or Crit trigger");
  if (trigger.every != null && (!Number.isSafeInteger(trigger.every) || trigger.every < 2))
    problems.push("every needs a whole number of at least 2");
  if (trigger.once_per_blow != null && (!BLOWS.includes(on) || typeof trigger.once_per_blow !== "boolean"))
    problems.push("once_per_blow needs a Hit, Crit or StatusApplied trigger and a boolean");
  problems.push(...blowProblems(trigger));
  if (trigger.own_basic_attack != null && ![TriggerOn.Hit, TriggerOn.Crit, TriggerOn.Kill].includes(on))
    problems.push("own_basic_attack needs a Hit, Crit or Kill trigger");
  if (first_attack != null && on !== TriggerOn.Hit) problems.push("first_attack needs a Hit trigger");
  if (inflicts != null && on !== TriggerOn.StatusApplied) problems.push("inflicts needs a StatusApplied trigger");
  if (inflicts != null && !isListOfAfflictions(inflicts))
    problems.push("inflicts names Stun, Root or Slow, at least one and each once");
  return [...problems, ...effectsOf(trigger).flatMap((effect) => [...effectProblems(on, effect), ...recoveryProblems(trigger, effect)])];
}

function collapsedProblem({ mechanic, duration, stack }: Status): string | undefined {
  if (mechanic?.type !== "HitOverTime" || mechanic.hit !== "Damage") return "ticks no damage";
  if (duration == null) return "owns no duration";
  if (stack?.decay === true) return "fades";
}

function renewalProblem({ stack }: Status): string | undefined {
  if (stack?.renews == null) return;
  if (stack.accumulate === true) return "a stack that renews has a cap";
  if (stack.decay === true) return "a stack that renews does not fade";
  if (stack.full_stack != null && stack.full_stack !== StatusFullStackRule.RefreshAll)
    return "a stack that renews renews a full one too";
}

function strengthProblem({ passive_strength, mechanic, duration, target_health_share, stack, triggers }: Status): string | undefined {
  if (mechanic?.type === "ElementPower" && (stack?.full_stack !== StatusFullStackRule.ReplaceOldest || stack?.accumulate))
    return "ElementPower needs a fixed stack cap and replaces the oldest element";
  if (mechanic?.type === "Charge" && mechanic.spend_on === "Full" && (!triggers?.length || stack?.accumulate))
    return "a full charge needs a trigger and a stack limit";
  if (mechanic?.type === "Charge" && mechanic.spend_on !== "Full" && triggers?.length)
    return "only full charges can have their own triggers";
  if (mechanic?.type === "Charge" && !CHARGE_USES.includes(mechanic.spend_on))
    return "a charge needs BasicAttack, Skill, Jumps or Full";
  if (target_health_share != null && (!validShare(target_health_share) ||
      !(mechanic?.type === "Shield" || (mechanic?.type === "HitOverTime" && mechanic.hit === "Heal"))))
    return "target_health_share needs a shield or healing tick and a share in (0, 1]";
  if (passive_strength == null) return;
  const { base, power } = passive_strength;
  if (![base, power].every((n) => Number.isFinite(n) && n > 0)) return "passive_strength needs positive base and power";
  if (mechanic?.type !== "HitOverTime" || mechanic.hit !== "Damage" || mechanic.tick_rate !== 1 || duration == null)
    return "passive_strength needs damage every second for a duration of its own";
}

function statusStackProblem(status: Status) {
  return renewalProblem(status) ?? strengthProblem(status);
}

/** Checks that depend on the whole owner, before the Properties editor writes it. */
export function ownerProblem(owner: string, triggers: Trigger[] = []): string | undefined {
  if (triggers == null) return;
  const keys = new Set<string>();
  const effects = triggers.flatMap(effectsOf);
  if (effects.some((e) => e.imbued) && !effects.some((e) => e.imbue))
    return "an imbued hit needs an imbue on the same owner";
  if (effects.some((e) => e.card_combo)) return "card_combo belongs to a skill";
  for (const t of triggers) {
    if (typeof t.key !== "string" || !/^[a-zA-Z0-9_-]{3,64}$/.test(t.key)) return "invalid trigger key";
    if (keys.has(t.key)) return "duplicate trigger key";
    keys.add(t.key);
    if (owner === "Status") {
      if (t.text != null) return "status triggers have no card text";
    } else {
      if (t.by_applier != null) return "only a status can use by_applier";
      if (typeof t.text !== "string" || !t.text.trim()) return "item triggers need card text";
    }
    if (owner === "Weapon" && [TriggerOn.Hit, TriggerOn.Crit, TriggerOn.Kill].includes(t.on)
        && typeof t.own_basic_attack !== "boolean") return "set own_basic_attack to true or false";
    const [problem] = triggerProblems(t);
    if (problem) return problem;
  }
}

export function statusSaveProblem(status: Status): string | undefined {
  const { mechanic, keeps_through_death, fixed_strength, kind, vfx } = status;
  const type: string = mechanic?.type;
  if (keeps_through_death && type !== "StatChange") return "only a stat change can last through death";
  if (fixed_strength && !["StatChange", "Shield", "HitOverTime"].includes(type))
    return "fixed_strength needs a stat change, shield or tick";
  if (!kind && (type === "HitOverTime" || type === "Swallow" || vfx)) return "choose a damage kind";
  if (mechanic?.type === "Control") {
    if ("swap_guard" in mechanic && mechanic.swap_guard != null && mechanic.mode !== "SwapWithSource")
      return "swap_guard needs SwapWithSource";
    const positiveWindup = Number.isFinite(mechanic.windup_secs) && (mechanic.windup_secs ?? 0) > 0;
    if (mechanic.mode === "Shuffle" ? mechanic.windup_secs != null : !positiveWindup)
      return "Dominate and SwapWithSource need a positive windup, Shuffle has none";
  }
  return statusStackProblem(status) ?? ownerProblem("Status", status.triggers);
}

/** Resolve references after every status has been read. */
export class StackRules {
  private statuses: Record<string, Status> = {};
  private applications: { where: string; applied: NonNullable<TriggerEffect["status"]>; stacks: number }[] = [];
  private healing: { where: string; id: string; key: string }[] = [];
  private collapsed: { where: string; id: string; key: string }[] = [];
  private found: string[] = [];

  collect(json: EntityJson) {
    const { type, id, entity } = json;
    if (type === "Weapon") {
      const problem = criticalProblem(entity?.critical_against as CriticalAgainst | undefined)
        ?? purseProblem(entity?.purse as PurseBonus | undefined);
      if (problem) this.found.push(`Weapon ${json.key}: ${problem}`);
    }
    if (type === "Status" && id && entity) {
      this.statuses[id] = entity as unknown as Status;
      const problem = statusStackProblem(this.statuses[id]);
      if (problem) this.found.push(`Status ${json.key}: ${problem}`);
    }
    for (const { where, triggers, item } of ownedTriggers(json)) {
      for (const trigger of triggers) {
        if (type === "Weapon" && [TriggerOn.Hit, TriggerOn.Crit, TriggerOn.Kill].includes(trigger.on)
            && typeof trigger.own_basic_attack !== "boolean")
          this.found.push(`${where}: ${trigger.key}: set own_basic_attack to true or false`);
        this.found.push(...triggerProblems(trigger).map((problem) => `${where}: ${trigger.key}: ${problem}`));
        for (const effect of effectsOf(trigger)) {
          if (item && effect.status?.status)
            this.applications.push({ where, applied: effect.status, stacks: effect.stacks ?? 1 });
          if (effect.heal_share != null && effect.status?.status) {
            const { id: statusId, key } = effect.status.status;
            this.healing.push({ where, id: statusId, key });
          }
          const { collapse } = effect;
          if (collapse?.status) this.collapsed.push({ where, id: collapse.status.id, key: collapse.status.key });
        }
      }
    }
  }

  problems(): string[] {
    return [
      ...this.found,
      ...this.applications.flatMap(({ where, applied, stacks }) => {
        const { id, key } = applied.status;
        const status = this.statuses[id];
        if (status?.passive_strength && applied.scalers?.length) return [`${where}: remove the item's scalers for ${key}`];
        if (status?.stack && !status.stack.accumulate && stacks > status.stack.size)
          return [`${where}: too many stacks of ${key}`];
        return [];
      }),
      ...this.healing.flatMap(({ where, id, key }) => {
        const status = this.statuses[id];
        return status && !validHealingStatus(status) ? [`${where}: ${key} needs additive healing ticks with a duration`] : [];
      }),
      ...this.collapsed.flatMap(({ where, id, key }) => {
        const status = this.statuses[id];
        const problem = status && collapsedProblem(status);
        return problem ? [`${where}: the collapsed status ${key} ${problem}`] : [];
      }),
    ];
  }
}
