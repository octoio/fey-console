import { expect, it } from "vitest";
import { ALL_DAMAGE_KINDS, PREFIX_DAMAGE_KINDS } from "@models/effect.types";
import { collectArmourFacts, emptyArmourFacts } from "@utils/armour-check";
import { prefixProblems } from "@utils/prefix-check";

const families = PREFIX_DAMAGE_KINDS.map((kind) => ({
  kind,
  step_triggers: [{ on: "Hit", kind, chance: 0.25 }],
  weapon_text: "Basic attacks add a hit.",
  armour_text: "More Armor.",
  weapon_triggers: [
    { on: "Hit", chance: 1 },
    { on: "Crit", chance: 0 },
  ],
}));
const chance = { common: 0, uncommon: 0.25, rare: 1, epic: 1, legendary: 0 };
const synergy = {
  per_piece: 0.03,
  steps: [
    { pieces: 3, bonus: 0.05 },
    { pieces: 5, bonus: 0.15 },
  ],
};
function scan(prefix: unknown) {
  const facts = emptyArmourFacts();
  collectArmourFacts(facts, {
    type: "Balance",
    key: "Global",
    entity: { prefix: prefix && { synergy, ...prefix } },
  });
  return prefixProblems(facts);
}
it("checks a scanned Balance only and requires one family per kind", () => {
  expect(prefixProblems(emptyArmourFacts())).toEqual([]);
  expect(scan({ families, chance })).toEqual([]);
  expect(scan(undefined)).toHaveLength(1);
  expect(scan({ families: families.slice(1), chance })).not.toEqual([]);
  expect(
    scan({ families: [families[1], ...families.slice(1)], chance }),
  ).not.toEqual([]);
});
it("checks each rarity and trigger probability and the basic attack events", () => {
  for (const key of Object.keys(chance)) {
    for (const value of [-0.1, 1.1]) {
      expect(
        scan({ families, chance: { ...chance, [key]: value } }),
      ).toHaveLength(1);
    }
  }
  for (const trigger of [
    { on: "Kill", chance: 1 },
    { on: "Hit", chance: 2 },
  ]) {
    expect(
      scan({
        families: [
          { ...families[0], weapon_triggers: [trigger] },
          ...families.slice(1),
        ],
        chance,
      }),
    ).toHaveLength(1);
  }
});

it("checks synergy fractions and strictly rising integer thresholds from two", () => {
  for (const invalid of [
    undefined,
    { ...synergy, per_piece: -1 },
    ...[1, 2.5, 5, 6].map((pieces) => ({
      ...synergy,
      steps: [{ pieces, bonus: 0 }, synergy.steps[1]],
    })),
    { ...synergy, steps: [{ pieces: 3, bonus: -1 }] },
  ])
    expect(scan({ families, chance, synergy: invalid })).not.toEqual([]);
});
it("validates step trigger events, kinds and chances", () => {
  for (const trigger of [
    { on: "Kill", chance: 1 },
    { on: "Hit", kind: "Fake", chance: 1 },
    { on: "Crit", chance: -1 },
  ]) {
    expect(
      scan({
        families: [
          { ...families[0], step_triggers: [trigger] },
          ...families.slice(1),
        ],
        chance,
      }),
    ).not.toEqual([]);
  }
});

it("restricts kind filters on scanned item, status and skill triggers", () => {
  for (const type of ["Equipment", "Weapon", "Status", "Skill"]) {
    const facts = emptyArmourFacts();
    collectArmourFacts(facts, {
      type,
      key: "Example",
      entity: {
        triggers: ["Hit", "Crit", "Kill", "DamageTaken", "Heal", "Death"].map(
          (on) => ({ key: on, on, kind: "Fire" }),
        ),
      },
    });
    expect(prefixProblems(facts)).toHaveLength(2);
  }
});

it("requires both texts of each family, not blank", () => {
  for (const missing of [
    { weapon_text: "" },
    { armour_text: "  " },
    { weapon_text: undefined },
  ]) {
    expect(
      scan({
        families: [{ ...families[0], ...missing }, ...families.slice(1)],
        chance,
      }),
    ).toHaveLength(1);
  }
});

// Lightning (fey-rs#776) is a damage kind but rolls on no equipment: it has no prefix family
it("demands a family for each of the eight prefix kinds and none for Lightning", () => {
  expect(ALL_DAMAGE_KINDS).toContain("Lightning");
  expect(PREFIX_DAMAGE_KINDS).toHaveLength(8);
  expect(PREFIX_DAMAGE_KINDS).not.toContain("Lightning");
  expect(scan({ families, chance })).toEqual([]);
  for (const kind of PREFIX_DAMAGE_KINDS) {
    expect(
      scan({ families: families.filter((f) => f.kind !== kind), chance }),
    ).toEqual([`Balance Global: expected one prefix family for ${kind}`]);
  }
  expect(
    scan({ families: [...families, { ...families[0], kind: "Lightning" }], chance }),
  ).toEqual(["Balance Global: unknown prefix family Lightning"]);
});

it("accepts a Lightning kind filter on a trigger", () => {
  const facts = emptyArmourFacts();
  collectArmourFacts(facts, {
    type: "Skill",
    key: "Example",
    entity: { triggers: [{ key: "Hit", on: "Hit", kind: "Lightning" }] },
  });
  expect(prefixProblems(facts)).toEqual([]);
});
