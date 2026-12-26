import { describe, expect, it } from "vitest";
import { Sound, kindSoundsProblem } from "@models/audio.types";
import { EntityReference, EntityType } from "@models/common.types";
import { QuestAction, QuestNode, questActionProblem } from "@models/quest.types";
import { Skill, SkillCharge, chargeProblem } from "@models/skill.types";
import { Status, statusValueProblem } from "@models/status.types";
import { actionProblem } from "@utils/action-presentation";

const ref = (type: EntityType, key: string): EntityReference => ({
  id: `Octoio:${type}:${key}:1`, type, owner: "Octoio", key, version: 1,
});

// What fey-data refuses at build time, the editor refuses at save
describe("quest actions", () => {
  const of = (action: unknown) =>
    questActionProblem({ id: 0, name: "Act", type: "Action", action: action as QuestAction } as QuestNode);
  const self = { status: ref(EntityType.Status, "Calm"), target: "Ally", target_mechanic: { type: "Self" } };

  it("ApplyEffects needs characters and statuses that fall on the character itself", () => {
    const characters = [ref(EntityType.Character, "Sheep")];
    expect(of({ type: "ApplyEffects", characters, effects: [self] })).toBeUndefined();
    expect(of({ type: "ApplyEffects", characters: [], effects: [self] })).toContain("needs a character");
    expect(of({ type: "ApplyEffects", characters, effects: [] })).toContain("Self");
    expect(of({ type: "ApplyEffects", characters, effects: [{ ...self, dispel: true }] })).toContain("Self");
  });

  it("QuietArea needs an anchor and a radius", () => {
    const anchor = ref(EntityType.Anchor, "Square");
    expect(of({ type: "QuietArea", anchor, radius: 4, fells: false })).toBeUndefined();
    expect(of({ type: "QuietArea", anchor, radius: 0, fells: false })).toContain("Act: QuietArea");
  });

  it("OfferItems takes one to three different items", () => {
    const sword = ref(EntityType.Weapon, "Sword");
    const cap = ref(EntityType.Equipment, "Cap");
    expect(of({ type: "OfferItems", items: [sword, cap] })).toBeUndefined();
    expect(of({ type: "OfferItems", items: [] })).toContain("OfferItems");
    expect(of({ type: "OfferItems", items: [sword, sword] })).toContain("OfferItems");
    expect(of({ type: "OfferItems", items: [ref(EntityType.Character, "Sheep")] })).toContain("OfferItems");
  });
});

describe("a sound's kind layers", () => {
  const layer = (kind: string) => ({ kind, sound: ref(EntityType.Sound, kind) });
  const of = (kind_sounds: unknown) => kindSoundsProblem({ kind_sounds } as Sound);

  it("takes one named sound for a damage kind", () => {
    expect(of(undefined)).toBeUndefined();
    expect(of([layer("Fire"), layer("Frost")])).toBeUndefined();
    expect(of([])).toContain("at least one");
    expect(of([layer("Fire"), layer("Fire")])).toContain("one layer");
    expect(of([{ kind: "Fire" }])).toContain("names a sound");
  });
});

describe("a charged skill", () => {
  const of = (charge: Partial<SkillCharge>) => chargeProblem({ charge: charge as SkillCharge });

  it("has stages that come later and hit harder", () => {
    const base = { strike: 1, auto_release_secs: 4 };
    expect(of({ ...base, stages: [{ after: 1, power: 2 }, { after: 2, power: 3 }] } as SkillCharge)).toBeUndefined();
    expect(of({ ...base, stages: [] })).toContain("needs a stage");
    expect(of({ ...base, stages: [{ after: 1, power: 1 }] } as SkillCharge)).toContain("stronger");
    expect(of({ ...base, strike: 0, stages: [] })).toContain("above 0");
  });
});

describe("a status's AI and passive values", () => {
  it("keeps them in range", () => {
    expect(statusValueProblem({ ai_value: { health_below: 0.5 } } as Status)).toBeUndefined();
    expect(statusValueProblem({ ai_value: { health_below: 2 } } as Status)).toContain("health_below");
    expect(statusValueProblem({ passive_strength: { base: 0, power: 1 } } as Status)).toContain("passive_strength");
  });
});

describe("a trap", () => {
  const skill = (target_type: string, child: unknown) =>
    ({
      target_type,
      execution_root: { type: "Trap", name: "Set", child },
    }) as unknown as Skill;
  const problem = (s: Skill) => actionProblem(s, () => undefined);

  it("is thrown at the ground", () => {
    const child = { type: "Delay", name: "wait", delay: 1 };
    expect(problem(skill("Position", child))).toBeUndefined();
    expect(problem(skill("None", child))).toContain("Position target");
  });
});
