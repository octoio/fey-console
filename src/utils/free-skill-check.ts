import { Character } from "@models/character.types";
import { QualityType } from "@models/quality.types";
import { Trigger } from "@models/trigger.types";

/**
 * The rule of free skills (#478), the same as fey-data's `free_skill_error_messages` (validate.ml), keyed like it on
 * entity ids: a skill that is not a basic attack costs mana. A character's skill list holds no free skill but its auto
 * attack, a skill a book can teach (a quality above None) is free only when it is a weapon's basic attack, and the
 * skill a skill's trigger casts is free only when that owner skill is a basic attack (a weapon's or a character's auto
 * attack): a basic attack's follow-up (FollowUpCut, cast by the swords' Slash and Great Sweep) is free, a free skill
 * behind a paid skill's trigger is refused.
 */

/** What the rule reads of the other entities of the folder, gathered by the scanner. */
export interface ManaFacts {
  /** Mana cost of every skill, by id. */
  skillCosts: Record<string, number>;
  /** Ids of the skills some weapon names as its basic attack. */
  weaponAttacks: string[];
  /** A scan with weapon definitions and no skipped reads or parse failures. */
  weaponScanComplete: boolean;
  /** Skills with an authored Strike and a direct Hit, for partial folders. */
  strikeSkills: string[];
  /** Ids of the skills some character names as its auto attack. */
  autoAttacks: string[];
}

export const emptyManaFacts = (): ManaFacts => ({
  skillCosts: {}, weaponAttacks: [], autoAttacks: [], weaponScanComplete: false, strikeSkills: [],
});

/** Adds what `json` (one entity definition file) tells the rule. */
export const collectManaFacts = (
  facts: ManaFacts,
  json: { type?: string; id?: string; entity?: Record<string, unknown> },
): void => {
  const entity = json.entity;
  if (!entity || !json.id) return;
  if (json.type === "Skill") {
    const cost = entity.cost as { mana?: number } | undefined;
    facts.skillCosts[json.id] = cost?.mana ?? 0;
  } else if (json.type === "Weapon") {
    const attack = entity.basic_attack as { id?: string } | undefined;
    if (attack?.id) facts.weaponAttacks.push(attack.id);
  } else if (json.type === "Character") {
    const attack = entity.auto_attack as { id?: string } | undefined;
    if (attack?.id) facts.autoAttacks.push(attack.id);
  }
};

/** `facts` with the cost of skill `id` set to `mana`: an edit in the skill editor reaches the rule at once. */
export const withSkillCost = (facts: ManaFacts, id: string, mana: number): ManaFacts =>
  facts.skillCosts[id] === mana ? facts : { ...facts, skillCosts: { ...facts.skillCosts, [id]: mana } };

/** The free skills on `character`'s list that are not its basic attack, one message each. */
export const characterFreeSkillProblems = (character: Character, facts: ManaFacts): string[] =>
  (character.skills ?? [])
    .filter((s) => facts.skillCosts[s.id] === 0 && s.id !== character.auto_attack?.id)
    .map((s) => `Its skill ${s.key} costs no mana; only its basic attack (auto_attack) is free`);

/** The problem of a skill a book can teach that costs no mana and is no weapon's basic attack. */
export const learnableFreeSkillProblem = (
  id: string,
  key: string,
  skill: { quality: QualityType; cost: { mana: number } },
  facts: ManaFacts,
): string | undefined =>
  skill.quality !== QualityType.None && (skill.cost?.mana ?? 0) === 0 && !facts.weaponAttacks.includes(id)
    ? `Skill ${key}: a skill book can teach it and it costs no mana; only a weapon's basic attack is free`
    : undefined;

/** The free skills the triggers of skill `id` cast when that skill is no basic attack, one message each. */
export const triggerFreeSkillProblems = (
  id: string,
  key: string,
  skill: { triggers?: Trigger[] },
  facts: ManaFacts,
): string[] => {
  if (facts.weaponAttacks.includes(id) || facts.autoAttacks.includes(id)) return [];
  if (!Array.isArray(skill.triggers)) return [];
  return skill.triggers.flatMap((trigger) => {
    if (!Array.isArray(trigger?.effects)) return [];
    return trigger.effects
      .filter((effect) => effect?.skill && facts.skillCosts[effect.skill.id] === 0)
      .map(
        (effect) =>
          `Skill ${key}: its trigger ${trigger.key} casts ${effect.skill?.key}, which costs no mana; only a basic attack's trigger may cast a free skill`,
      );
  });
};
