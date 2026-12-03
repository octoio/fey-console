import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { Character } from "@models/character.types";
import { EntityReference, EntityType } from "@models/common.types";
import { QualityType } from "@models/quality.types";
import { SHIPPED_JSON_DIR, hasShippedData } from "@test-utils/shipped-data";
import {
  ManaFacts,
  characterFreeSkillProblems,
  collectManaFacts,
  emptyManaFacts,
  learnableFreeSkillProblem,
} from "@utils/free-skill-check";

// #478: the console holds the rule fey-data holds (free_skill_error_messages in validate.ml).

const ref = (key: string): EntityReference => ({
  owner: "Octoio",
  type: EntityType.Skill,
  key,
  version: 1,
  id: `Octoio:Skill:${key}:1`,
});

const facts = (skillCosts: Record<string, number>, weaponAttacks: string[] = []): ManaFacts => ({
  skillCosts,
  weaponAttacks,
});

const monster = (skills: string[], auto?: string) =>
  ({ skills: skills.map(ref), auto_attack: auto ? ref(auto) : undefined }) as unknown as Character;

const skill = (quality: QualityType, mana: number) => ({ quality, cost: { mana } });

describe("free skills (#478)", () => {
  it("refuses a free skill on a character's list unless it is its auto attack, and names it", () => {
    expect(characterFreeSkillProblems(monster(["Lunge"]), facts({ Lunge: 0 }))).toEqual([
      "Its skill Lunge costs no mana; only its basic attack (auto_attack) is free",
    ]);
    expect(characterFreeSkillProblems(monster(["Lunge"]), facts({ Lunge: 9 }))).toEqual([]);
    expect(characterFreeSkillProblems(monster(["Bite"], "Bite"), facts({ Bite: 0 }))).toEqual([]);
  });

  it("refuses a free skill a book teaches unless it is a weapon's basic attack", () => {
    expect(learnableFreeSkillProblem("DoubleSlash", skill(QualityType.Common, 0), emptyManaFacts())).toBe(
      "Skill DoubleSlash: a skill book can teach it and it costs no mana; only a weapon's basic attack is free",
    );
    expect(learnableFreeSkillProblem("DoubleSlash", skill(QualityType.Common, 3), emptyManaFacts())).toBeUndefined();
    expect(
      learnableFreeSkillProblem("Slash", skill(QualityType.Common, 0), facts({}, ["Slash"])),
    ).toBeUndefined();
    // a skill no book teaches (a trigger's follow-up) is not reached
    expect(learnableFreeSkillProblem("FollowUpCut", skill(QualityType.None, 0), emptyManaFacts())).toBeUndefined();
  });

  it("gathers the costs of skills and the basic attacks of weapons", () => {
    const f = emptyManaFacts();
    collectManaFacts(f, { type: "Skill", key: "Slash", entity: { cost: { mana: 0 } } });
    collectManaFacts(f, { type: "Weapon", key: "Blade", entity: { basic_attack: ref("Slash") } });
    collectManaFacts(f, { type: "Character", key: "C", entity: {} });
    expect(f).toEqual({ skillCosts: { Slash: 0 }, weaponAttacks: ["Slash"] });
  });

  it.skipIf(!hasShippedData)("the shipped data passes the rule", () => {
    const dir = SHIPPED_JSON_DIR ?? "";
    const files = readdirSync(dir, { recursive: true, encoding: "utf8" })
      .filter((p) => p.endsWith(".json"))
      .map((p) => JSON.parse(readFileSync(join(dir, p), "utf8")));
    const f = emptyManaFacts();
    files.forEach((json) => collectManaFacts(f, json));
    const problems = files.flatMap((json) => {
      if (json.type === "Character") return characterFreeSkillProblems(json.entity, f);
      if (json.type === "Skill") return [learnableFreeSkillProblem(json.key, json.entity, f)].filter(Boolean);
      return [];
    });
    expect(problems).toEqual([]);
  });
});
