import { Character } from "@models/character.types";
import { QualityType } from "@models/quality.types";

/**
 * The rule of free skills (#478), the same as fey-data's `free_skill_error_messages` (validate.ml): a skill that is
 * not a basic attack costs mana. A character's skill list holds no free skill but its auto attack, and a skill a book
 * can teach (a quality above None) is free only when it is a weapon's basic attack. A skill cast only by a trigger is
 * on no character's list and no book teaches it, so the rule does not reach it.
 */

/** What the rule reads of the other entities of the folder, gathered by the scanner. */
export interface ManaFacts {
  /** Mana cost of every skill, by key. */
  skillCosts: Record<string, number>;
  /** Keys of the skills some weapon names as its basic attack. */
  weaponAttacks: string[];
}

export const emptyManaFacts = (): ManaFacts => ({ skillCosts: {}, weaponAttacks: [] });

/** Adds what `json` (one entity definition file) tells the rule. */
export const collectManaFacts = (
  facts: ManaFacts,
  json: { type?: string; key?: string; entity?: Record<string, unknown> },
): void => {
  const entity = json.entity;
  if (!entity || !json.key) return;
  if (json.type === "Skill") {
    const cost = entity.cost as { mana?: number } | undefined;
    facts.skillCosts[json.key] = cost?.mana ?? 0;
  } else if (json.type === "Weapon") {
    const attack = entity.basic_attack as { key?: string } | undefined;
    if (attack?.key) facts.weaponAttacks.push(attack.key);
  }
};

/** The free skills on `character`'s list that are not its basic attack, one message each. */
export const characterFreeSkillProblems = (character: Character, facts: ManaFacts): string[] =>
  (character.skills ?? [])
    .filter((s) => facts.skillCosts[s.key] === 0 && s.key !== character.auto_attack?.key)
    .map((s) => `Its skill ${s.key} costs no mana; only its basic attack (auto_attack) is free`);

/** The problem of a skill a book can teach that costs no mana and is no weapon's basic attack. */
export const learnableFreeSkillProblem = (
  key: string,
  skill: { quality: QualityType; cost: { mana: number } },
  facts: ManaFacts,
): string | undefined =>
  skill.quality !== QualityType.None && (skill.cost?.mana ?? 0) === 0 && !facts.weaponAttacks.includes(key)
    ? `Skill ${key}: a skill book can teach it and it costs no mana; only a weapon's basic attack is free`
    : undefined;
