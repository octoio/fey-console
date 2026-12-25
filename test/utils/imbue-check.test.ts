import { describe, expect, it } from "vitest";
import { ImbueRules } from "@utils/imbue-check";

const reference = (key: string) => ({ owner: "ownr", type: "Status", key, version: 1, id: `ownr:Status:${key}:1` });
const mark = (key: string, entity: object) => ({
  type: "Status", id: reference(key).id, key, entity: { stack: { size: 1 }, ...entity } as Record<string, unknown>,
});
const FIRE = mark("FireMark", { kind: "Fire" });
const FROST = mark("FrostMark", { kind: "Frost" });
const scalers = [{ base: 0.5, scaling: { min: 0, max: 0 }, stat: "AttackPower" }];

const imbue = (...marks: ReturnType<typeof mark>[]) => ({ imbue: { marks: marks.map(({ key }) => reference(key)) } });
const problems = (triggers: object[], ...marks: ReturnType<typeof mark>[]) => {
  const rules = new ImbueRules();
  // The owner is read before its marks: the order of the files does not matter
  rules.collect({ type: "Weapon", id: "ownr:Weapon:Blade:1", key: "Blade", entity: { triggers } });
  marks.forEach((status) => rules.collect(status));
  return rules.problems();
};
const leaves = { key: "leaves", on: "CastFinish", effects: [imbue(FIRE, FROST)] };
const strikes = { key: "strikes", on: "Hit", effects: [{ hit: {}, imbued: true }] };

describe("spread and imbue effects (fey-rs#967)", () => {
  it("accepts a spread, an imbue and the imbued hit beside it", () => {
    expect(problems([{ key: "carry", on: "Hit", effects: [{ spread: { scalers } }] }])).toEqual([]);
    expect(problems([leaves, strikes], FIRE, FROST)).toEqual([]);
  });

  it.each([
    [{ on: "Kill", effects: [{ spread: { scalers } }] }, "a spread needs a Hit trigger"],
    [{ on: "Hit", effects: [{ spread: { scalers: [] } }] }, "a spread needs scalers"],
    [{ on: "Hit", effects: [{ hit: {}, spread: { scalers } }] }, "an effect does exactly one thing"],
    [{ on: "CastStart", effects: [imbue(FIRE)] }, "an imbue needs a CastFinish trigger"],
    [{ on: "CastFinish", effects: [imbue()] }, "an imbue needs marks, none twice"],
    [{ on: "CastFinish", effects: [imbue(FROST, FROST)] }, "an imbue needs marks, none twice"],
  ])("refuses the trigger %j", (trigger, reason) => {
    expect(problems([{ key: "bad", ...trigger }])).toEqual([`Weapon Blade: bad: ${reason}`]);
  });

  it("refuses an imbued hit with a kind of its own, with no hit, or with no imbue beside it", () => {
    const imbued = (effect: object) => ({ ...strikes, effects: [{ ...effect, imbued: true }] });
    const reason = "Weapon Blade: strikes: imbued needs a hit without a kind of its own";
    expect(problems([leaves, imbued({ hit: { kind: "Fire" } })], FIRE, FROST)).toEqual([reason]);
    expect(problems([leaves, imbued({ skill: {} })], FIRE, FROST)).toEqual([reason]);
    expect(problems([strikes])).toEqual(["Weapon Blade: an imbued hit needs an imbue beside it"]);
  });

  it.each([
    [mark("FrostMark", {}), "has no element (its kind)"],
    [mark("FrostMark", { kind: "Physical" }), "has no element (its kind)"],
    [mark("FrostMark", { kind: "Frost", duration: 5 }), "ends by itself"],
    [mark("FrostMark", { kind: "Frost", stack: { size: 1, decay: true } }), "ends by itself"],
  ])("refuses the mark %j", (bad, reason) => {
    expect(problems([leaves], FIRE, bad)).toEqual([`Weapon Blade: the mark FrostMark ${reason}`]);
  });

  it("refuses two marks of one element", () => {
    expect(problems([leaves], FIRE, mark("FrostMark", { kind: "Fire" }))).toEqual([
      "Weapon Blade: the mark FireMark has the element of another mark",
      "Weapon Blade: the mark FrostMark has the element of another mark",
    ]);
  });

  it("checks the weapon and step triggers of a prefix family as one owner's", () => {
    const family = (weapon_triggers: object[], step_triggers: object[]) => {
      const rules = new ImbueRules();
      const families = [{ kind: "Fire", weapon_triggers, step_triggers }];
      rules.collect({ type: "Balance", id: "ownr:Balance:Global:1", key: "Global", entity: { prefix: { families } } });
      [FIRE, FROST].forEach((status) => rules.collect(status));
      return rules.problems();
    };
    expect(family([leaves], [strikes])).toEqual([]);
    expect(family([], [strikes])).toEqual(["Balance Global: Fire: an imbued hit needs an imbue beside it"]);
    expect(family([{ ...leaves, on: "Hit" }], [])).toEqual([
      "Balance Global: Fire: leaves: an imbue needs a CastFinish trigger",
    ]);
  });
});
