import { describe, expect, it } from "vitest";
import { StackRules } from "@utils/stack-check";

const BLEED = { owner: "ownr", type: "Status", key: "Bleed", version: 1, id: "ownr:Status:Bleed:1" };
const wound = { mechanic: { type: "HitOverTime", hit: "Damage", tick_rate: 1 }, duration: 7.5, stack: { size: 255 } };

const problems = (trigger: object, status: object = wound) => {
  const rules = new StackRules();
  // The owner is read before its status: the order of the files does not matter
  const entity = { triggers: [{ key: "it", ...trigger }] };
  rules.collect({ type: "Weapon", id: "ownr:Weapon:Claw:1", key: "Claw", entity });
  rules.collect({ type: "Status", id: BLEED.id, key: "Bleed", entity: status as Record<string, unknown> });
  return rules.problems();
};
const collapse = { collapse: { status: BLEED } };

describe("triggers that read or end stacks (fey-rs#948)", () => {
  it.each([
    { on: "Hit", first_attack: true, effects: [{ hit: {} }] },
    { on: "Hit", effects: [{ hit: {}, per_stack: BLEED }] },
    { on: "Hit", status: BLEED, min_stacks: 6, effects: [collapse] },
    { on: "Crit", status: BLEED, min_stacks: 1, effects: [{ hit: {} }] },
    { on: "StatusApplied", status: BLEED, effects: [collapse] },
  ])("accepts %j", (trigger) => {
    expect(problems(trigger)).toEqual([]);
  });

  it.each([
    [{ on: "Crit", first_attack: true, effects: [] }, "first_attack needs a Hit trigger"],
    [{ on: "Hit", status: BLEED, effects: [] }, "a status needs StatusApplied, or min_stacks on a Hit or Crit"],
    [{ on: "Kill", status: BLEED, min_stacks: 2, effects: [] },
      "a status needs StatusApplied, or min_stacks on a Hit or Crit"],
    [{ on: "Hit", min_stacks: 2, effects: [] }, "min_stacks needs a status"],
    [{ on: "Hit", status: BLEED, min_stacks: 0, effects: [] }, "min_stacks is at least 1"],
    [{ on: "Hit", effects: [{ status: {}, per_stack: BLEED }] }, "per_stack needs a hit"],
    [{ on: "Kill", effects: [{ hit: {}, per_stack: BLEED }] }, "per_stack counts nothing on the dead"],
    [{ on: "AllyDeath", effects: [{ hit: {}, per_stack: BLEED }] }, "per_stack counts nothing on the dead"],
    [{ on: "EnemyDeath", effects: [{ hit: {}, per_stack: BLEED }] }, "per_stack counts nothing on the dead"],
    [{ on: "EnemyDeath", effects: [collapse] }, "a collapse needs a Hit, Crit or StatusApplied trigger"],
    [{ on: "Kill", effects: [collapse] }, "a collapse needs a Hit, Crit or StatusApplied trigger"],
    [{ on: "Hit", effects: [{ hit: {}, ...collapse }] }, "an effect does exactly one thing"],
  ])("refuses %j", (trigger, reason) => {
    expect(problems(trigger)).toEqual([`Weapon Claw: it: ${reason}`]);
  });

  it.each([
    [{ ...wound, mechanic: { type: "HitOverTime", hit: "Heal", tick_rate: 1 } }, "ticks no damage"],
    [{ ...wound, duration: undefined }, "owns no duration"],
    [{ ...wound, stack: { size: 3, decay: true } }, "fades"],
  ])("refuses to collapse the status %j", (status, reason) => {
    expect(problems({ on: "Hit", effects: [collapse] }, status)).toEqual([
      `Weapon Claw: the collapsed status Bleed ${reason}`,
    ]);
  });

  it.each(["weapon_triggers", "step_triggers"])("checks the %s of a prefix family", (list) => {
    const rules = new StackRules();
    const trigger = { key: "it", on: "Crit", first_attack: true, effects: [collapse] };
    const families = [{ kind: "Fire", weapon_triggers: [], step_triggers: [], [list]: [trigger] }];
    rules.collect({ type: "Balance", id: "ownr:Balance:Global:1", key: "Global", entity: { prefix: { families } } });
    rules.collect({ type: "Status", id: BLEED.id, key: "Bleed", entity: { ...wound, duration: undefined } });
    expect(rules.problems()).toEqual([
      "Balance Global: Fire: it: first_attack needs a Hit trigger",
      "Balance Global: Fire: the collapsed status Bleed owns no duration",
    ]);
  });
});
