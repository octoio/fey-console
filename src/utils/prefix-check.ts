import { ALL_DAMAGE_KINDS } from "@models/effect.types";
import { TriggerOn } from "@models/trigger.types";
import type { ArmourFacts } from "@utils/armour-check";

export function prefixProblems({ balance, prefix }: ArmourFacts): string[] {
  if (balance === undefined) return [];
  const where = `Balance ${balance}`;
  if (!prefix) return [`${where}: it has no prefix rules`];
  const problems: string[] = [];
  const families = prefix.families ?? [];
  for (const kind of ALL_DAMAGE_KINDS) {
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
    if (!ALL_DAMAGE_KINDS.includes(family.kind))
      problems.push(`${where}: unknown prefix family ${family.kind}`);
    for (const text of ["weapon_text", "armour_text"] as const) {
      if (typeof family[text] !== "string" || family[text].trim() === "")
        problems.push(`${where}: ${family.kind} needs a ${text}`);
    }
    for (const trigger of family.weapon_triggers ?? []) {
      const key = `${family.kind} ${trigger.key}`;
      checkChance(key, trigger.chance);
      if (trigger.on !== TriggerOn.Hit && trigger.on !== TriggerOn.Crit)
        problems.push(`${where}: ${key} must trigger on Hit or Crit`);
    }
  }
  return problems;
}
