import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { Character } from "@models/character.types";
import { EntityReference, EntityType } from "@models/common.types";
import { QualityType } from "@models/quality.types";
import { SkillEntityDefinition } from "@models/skill.types";
import { Trigger, TriggerOn } from "@models/trigger.types";
import { useSkillStore } from "@store/skill.store";
import { SHIPPED_JSON_DIR, hasShippedData } from "@test-utils/shipped-data";
import {
  ManaFacts,
  characterFreeSkillProblems,
  collectManaFacts,
  emptyManaFacts,
  learnableFreeSkillProblem,
  triggerFreeSkillProblems,
} from "@utils/free-skill-check";

// #478: the console holds the rule fey-data holds (free_skill_error_messages in validate.ml).

const ref = (key: string): EntityReference => ({
  owner: "Octoio",
  type: EntityType.Skill,
  key,
  version: 1,
  id: `Octoio:Skill:${key}:1`,
});

const id = (key: string) => `Octoio:Skill:${key}:1`;

/** Costs and basic attacks by key, stored by id as the scanner stores them. */
const facts = (
  costs: Record<string, number>,
  weaponAttacks: string[] = [],
  autoAttacks: string[] = [],
): ManaFacts => ({
  ...emptyManaFacts(),
  skillCosts: Object.fromEntries(Object.entries(costs).map(([k, v]) => [id(k), v])),
  weaponAttacks: weaponAttacks.map(id),
  autoAttacks: autoAttacks.map(id),
});

const castsOnHit = (key: string): { triggers: Trigger[] } => ({
  triggers: [{ key: "Cut", on: TriggerOn.Hit, chance: 1, cooldown: 0, effects: [{ skill: ref(key) }] }],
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
    expect(learnableFreeSkillProblem(id("DoubleSlash"), "DoubleSlash", skill(QualityType.Common, 0), emptyManaFacts())).toBe(
      "Skill DoubleSlash: a skill book can teach it and it costs no mana; only a weapon's basic attack is free",
    );
    expect(
      learnableFreeSkillProblem(id("DoubleSlash"), "DoubleSlash", skill(QualityType.Common, 3), emptyManaFacts()),
    ).toBeUndefined();
    expect(
      learnableFreeSkillProblem(id("Slash"), "Slash", skill(QualityType.Common, 0), facts({}, ["Slash"])),
    ).toBeUndefined();
    // a skill no book teaches (a trigger's follow-up) is not reached
    expect(
      learnableFreeSkillProblem(id("FollowUpCut"), "FollowUpCut", skill(QualityType.None, 0), emptyManaFacts()),
    ).toBeUndefined();
  });

  it("refuses a free skill behind a paid skill's trigger, not behind a basic attack's", () => {
    expect(triggerFreeSkillProblems(id("Sweep"), "Sweep", castsOnHit("FollowUp"), facts({ Sweep: 3, FollowUp: 0 }))).toEqual([
      "Skill Sweep: its trigger Cut casts FollowUp, which costs no mana; only a basic attack's trigger may cast a free skill",
    ]);
    const free = { Slash: 0, FollowUp: 0 };
    expect(triggerFreeSkillProblems(id("Slash"), "Slash", castsOnHit("FollowUp"), facts(free, ["Slash"]))).toEqual([]);
    expect(triggerFreeSkillProblems(id("Slash"), "Slash", castsOnHit("FollowUp"), facts(free, [], ["Slash"]))).toEqual(
      [],
    );
    expect(triggerFreeSkillProblems(id("Sweep"), "Sweep", castsOnHit("FollowUp"), facts({ FollowUp: 2 }))).toEqual([]);
  });

  it("reads a skill's cost from the editor once it is edited, not only from the scan", () => {
    const store = useSkillStore.getState();
    store.setManaFacts(facts({ Lunge: 0 }));
    store.setSkillData({
      id: id("Lunge"),
      owner: "Octoio",
      type: EntityType.Skill,
      key: "Lunge",
      version: 1,
      entity: { ...store.skillData!.entity, cost: { mana: 0 } },
    } as SkillEntityDefinition);
    expect(characterFreeSkillProblems(monster(["Lunge"]), useSkillStore.getState().manaFacts)).toHaveLength(1);
    useSkillStore.getState().updateCost(6);
    expect(useSkillStore.getState().manaFacts.skillCosts[id("Lunge")]).toBe(6);
    expect(characterFreeSkillProblems(monster(["Lunge"]), useSkillStore.getState().manaFacts)).toEqual([]);
  });

  it("gathers the costs of skills and the basic attacks of weapons", () => {
    const f = emptyManaFacts();
    collectManaFacts(f, { type: "Skill", id: id("Slash"), entity: { cost: { mana: 0 } } });
    collectManaFacts(f, { type: "Weapon", id: "Octoio:Weapon:Blade:1", entity: { basic_attack: ref("Slash") } });
    collectManaFacts(f, { type: "Character", id: "Octoio:Character:C:1", entity: { auto_attack: ref("Bite") } });
    collectManaFacts(f, { type: "Character", id: "Octoio:Character:D:1", entity: {} });
    expect(f).toEqual(facts({ Slash: 0 }, ["Slash"], ["Bite"]));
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
      if (json.type === "Skill")
        {return [
          learnableFreeSkillProblem(json.id, json.key, json.entity, f),
          ...triggerFreeSkillProblems(json.id, json.key, json.entity, f),
        ].filter(Boolean);}
      return [];
    });
    expect(problems).toEqual([]);
  });
});
