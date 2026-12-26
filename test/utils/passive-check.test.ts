import { expect, it } from "vitest";
import { collectArmourFacts, emptyArmourFacts } from "@utils/armour-check";
import { passiveProblems } from "@utils/passive-check";
import { prefixProblems } from "@utils/prefix-check";

const passive = (key: string, more: object = {}) => ({
  key,
  title: "Last Flame",
  text: "It bursts.",
  triggers: [{ key: "burst", on: "EnemyDeath", chance: 1, cooldown: 0, effects: [] }],
  ...more,
});
const three = ["soft-wax", "last-flame", "wax-thorn"].map((key) => passive(key));

function factsOf(passives: unknown[], weapon: object) {
  const facts = emptyArmourFacts();
  collectArmourFacts(facts, { type: "Weapon", key: "WaxSword", entity: { ...weapon } });
  collectArmourFacts(facts, { type: "Balance", key: "Global", entity: { passives } });
  return facts;
}
const problems = (passives: unknown[], weapon: object) => passiveProblems(factsOf(passives, weapon));

it("accepts a weapon without passives, with one and with three", () => {
  for (const weapon of [
    {},
    { triggers: [{ key: "own", on: "Hit" }] },
    { passives: ["last-flame"] },
    { passives: ["soft-wax", "last-flame", "wax-thorn"] },
  ])
    expect(problems(three, weapon)).toEqual([]);
});

it("refuses an empty list, a key twice, an unknown key and a trigger of its own", () => {
  const refused: [object, string][] = [
    [{ passives: [] }, "empty"],
    [{ passives: ["soft-wax", "soft-wax"] }, "twice"],
    [{ passives: ["votive"] }, "none of the balance's"],
    [{ passives: ["soft-wax"], triggers: [{ key: "own", on: "Hit" }] }, "exclude"],
  ];
  for (const [weapon, why] of refused) {
    const found = problems(three, weapon);
    expect(found).toHaveLength(1);
    expect(found[0]).toContain("Weapon WaxSword");
    expect(found[0]).toContain(why);
  }
});

it("refuses a passive twice, without a title, a text or a trigger", () => {
  expect(problems([...three, passive("soft-wax")], {})).toHaveLength(1);
  for (const more of [{ title: " " }, { text: "" }, { triggers: [] }])
    expect(problems([passive("votive", more)], {})).toHaveLength(1);
});

const triggerProblems = (type: string, trigger: object) => {
  const facts = emptyArmourFacts();
  collectArmourFacts(facts, { type, key: "Example", entity: { triggers: [{ key: "t", ...trigger }] } });
  return prefixProblems(facts);
};
const status = { id: "Octoio:Status:SoftWax:1" };

it("knows where the trigger fields of the wax passives belong", () => {
  const skill = { id: "Octoio:Skill:VotiveCandle:1" };
  for (const [type, trigger] of [
    ["Weapon", { on: "Hit", status, min_stacks: 4, skip_bosses: true }],
    ["Weapon", { on: "EnemyDeath", hurt_by_owner: true }],
    ["Weapon", { on: "Heal", effects: [{ skill, whole: true }] }],
    ["Status", { on: "DamageTaken", by_applier: true }],
  ] as const)
    expect(triggerProblems(type, trigger)).toEqual([]);
  for (const [type, trigger] of [
    ["Weapon", { on: "Heal", status }],
    ["Weapon", { on: "Hit", min_stacks: 4 }],
    ["Weapon", { on: "Heal", skip_bosses: true }],
    ["Weapon", { on: "Hit", skip_summons: true }],
    ["Weapon", { on: "Kill", hurt_by_owner: true }],
    ["Weapon", { on: "Heal", effects: [{ status, whole: true }] }],
    ["Weapon", { on: "DamageTaken", by_applier: true }],
    ["Skill", { on: "DamageTaken", by_applier: true }],
  ] as const)
    expect(triggerProblems(type, trigger)).toHaveLength(1);
});

it("reads the triggers of a passive as it reads a weapon's", () => {
  const wrong = passive("votive", { triggers: [{ key: "candle", on: "Heal", skip_bosses: true }] });
  const found = prefixProblems(factsOf([wrong], {})).filter((p) => p.includes("candle"));
  expect(found).toHaveLength(1);
  expect(found[0]).toContain("passive votive");
});
