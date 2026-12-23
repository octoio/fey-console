import type { PrefixSynergy } from "@models/balance.types";
import { ALL_DAMAGE_KINDS, PREFIX_DAMAGE_KINDS } from "@models/effect.types";
import { Trigger, TriggerOn } from "@models/trigger.types";
import type { ArmourFacts } from "@utils/armour-check";

function synergyProblems(where: string, synergy: PrefixSynergy): string[] {
  const problems: string[] = [];
  if (!Number.isFinite(synergy?.per_piece) || synergy.per_piece < 0)
    problems.push(`${where}: per_piece must be non-negative`);
  if (!Array.isArray(synergy?.steps))
    problems.push(`${where}: missing synergy steps`);
  else {
    let previous = 1;
    for (const { pieces, bonus } of synergy.steps) {
      if (!Number.isInteger(pieces) || pieces <= previous) {
        problems.push(
          `${where}: step counts must strictly increase from at least 2`,
        );
      }
      if (!Number.isFinite(bonus) || bonus < 0)
        problems.push(`${where}: step bonus must be non-negative`);
      previous = pieces;
    }
  }
  return problems;
}

// As fey-data's validate_trigger: only these events are raised by a tick of a status
const TICK_EVENTS = [TriggerOn.Hit, TriggerOn.DamageTaken, TriggerOn.Heal, TriggerOn.Overheal];

const skipTicksProblems = (owner: string, { skip_ticks, on }: Trigger): string[] =>
  skip_ticks == null || TICK_EVENTS.includes(on)
    ? []
    : [`${owner} cannot skip status ticks on ${on}; a tick only raises Hit, DamageTaken, Heal and Overheal`];

export function prefixProblems({
  balance,
  prefix,
  filteredTriggers = [],
}: ArmourFacts): string[] {
  const kinds = filteredTriggers.flatMap(({ owner, trigger }) => {
    if (trigger.kind === undefined) return [];
    if (!ALL_DAMAGE_KINDS.includes(trigger.kind))
      return [`${owner}: unknown damage kind for ${trigger.key}`];
    if (
      ![
        TriggerOn.Hit,
        TriggerOn.Crit,
        TriggerOn.Kill,
        TriggerOn.DamageTaken,
      ].includes(trigger.on)
    )
      return [`${owner}: ${trigger.key} cannot filter ${trigger.on} by kind`];
    return [];
  });
  const problems = [
    ...kinds,
    ...filteredTriggers.flatMap(({ owner, trigger }) => skipTicksProblems(`${owner}: ${trigger.key}`, trigger)),
  ];
  if (balance === undefined) return problems;
  const where = `Balance ${balance}`;
  if (!prefix) return [...problems, `${where}: it has no prefix rules`];
  problems.push(...synergyProblems(where, prefix.synergy));
  const families = prefix.families ?? [];
  for (const kind of PREFIX_DAMAGE_KINDS) {
    if (families.filter((f) => f.kind === kind).length !== 1)
      problems.push(`${where}: expected one prefix family for ${kind}`);
  }
  const checkChance = (key: string, chance: number) => {
    if (!Number.isFinite(chance) || chance < 0 || chance > 1)
      problems.push(`${where}: ${key} prefix chance must be between 0 and 1`);
  };
  for (const rarity of [
    "common",
    "uncommon",
    "rare",
    "epic",
    "legendary",
  ] as const)
    checkChance(rarity, prefix.chance?.[rarity]);
  for (const family of families) {
    if (!PREFIX_DAMAGE_KINDS.includes(family.kind))
      problems.push(`${where}: unknown prefix family ${family.kind}`);
    for (const text of ["weapon_text", "armour_text"] as const) {
      if (typeof family[text] !== "string" || family[text].trim() === "")
        problems.push(`${where}: ${family.kind} needs a ${text}`);
    }
    if (!Array.isArray(family.step_triggers))
      problems.push(`${where}: missing step triggers for ${family.kind}`);
    const keys = new Set<string>();
    for (const trigger of [
      ...(family.weapon_triggers ?? []),
      ...(Array.isArray(family.step_triggers) ? family.step_triggers : []),
    ]) {
      const key = `${family.kind} ${trigger.key}`;
      if (trigger.key && keys.has(trigger.key))
        problems.push(`${where}: duplicate trigger ${key}`);
      keys.add(trigger.key);
      if (
        trigger.kind !== undefined &&
        !ALL_DAMAGE_KINDS.includes(trigger.kind)
      )
        problems.push(`${where}: unknown damage kind for ${key}`);
      checkChance(key, trigger.chance);
      problems.push(...skipTicksProblems(`${where}: ${key}`, trigger));
      if (trigger.on !== TriggerOn.Hit && trigger.on !== TriggerOn.Crit)
        problems.push(`${where}: ${key} must trigger on Hit or Crit`);
    }
  }
  return problems;
}
