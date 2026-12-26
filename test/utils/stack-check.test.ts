import { describe, expect, it } from "vitest";
import { purseProblem, StackRules } from "@utils/stack-check";

const BLEED = { owner: "ownr", type: "Status", key: "Bleed", version: 1, id: "ownr:Status:Bleed:1" };
const wound = { mechanic: { type: "HitOverTime", hit: "Damage", tick_rate: 1 }, duration: 7.5, stack: { size: 255 } };

const problems = (trigger: object, status: object = wound) => {
  const rules = new StackRules();
  // The owner is read before its status: the order of the files does not matter
  const scope = "on" in trigger && ["Hit", "Crit", "Kill"].includes(String(trigger.on)) ? { own_basic_attack: false } : {};
  const entity = { triggers: [{ key: "it", ...scope, ...trigger }] };
  rules.collect({ type: "Weapon", id: "ownr:Weapon:Claw:1", key: "Claw", entity });
  rules.collect({ type: "Status", id: BLEED.id, key: "Bleed", entity: status as Record<string, unknown> });
  return rules.problems();
};
const collapse = { collapse: { status: BLEED } };

describe("triggers that read or end stacks (fey-rs#948)", () => {
  it.each([
    { on: "Crit", own_basic_attack: true, effects: [{ hit: {} }] },
    { on: "Kill", own_basic_attack: true, effects: [{ hit: {} }] },
    { on: "Hit", own_basic_attack: true, effects: [{ hit: {} }] },
    { on: "Hit", once_per_blow: true, effects: [{ hit: {} }] },
    { on: "Crit", once_per_blow: true, effects: [{ hit: {} }] },
    { on: "StatusApplied", once_per_blow: true, effects: [{ hit: {} }] },
    { on: "TrapSprung", effects: [{ repeat_trap: 1 }] },
    { on: "TrapSprung", centre: "Caught", effects: [{ hit: { hit_type: "Damage", target: "Enemy", target_mechanic: { type: "Selected" } } }] },
    { on: "Hit", min_enemies: 3, effects: [{ hit: {} }] },
    { on: "Crit", centre: "Caught", once_per_blow: true, effects: [{ status: { target: "Enemy", target_mechanic: { type: "Selected" }, status: BLEED } }] },
    { on: "Hit", own_basic_attack: true, once_per_blow: true, per_charge: true, effects: [{ exclude_other: true,
      hit: { hit_type: "Damage", target: "Enemy", target_mechanic: { type: "Circle" } } }] },
    { on: "Hit", first_attack: true, effects: [{ hit: {} }] },
    { on: "Hit", effects: [{ hit: {}, per_stack: BLEED }] },
    { on: "Hit", status: BLEED, min_stacks: 6, effects: [collapse] },
    { on: "Crit", status: BLEED, min_stacks: 1, effects: [{ hit: {} }] },
    { on: "Hit", status: BLEED, effects: [{ hit: {} }] },
    { on: "Crit", status: BLEED, effects: [{ hit: {} }] },
    { on: "StatusApplied", status: BLEED, effects: [collapse] },
    {
      on: "StatusApplied",
      inflicts: ["Stun", "Slow"],
      effects: [{ hit: {}, most_hurt: true }],
    },
    { on: "Hit", effects: [{ gold: 1 }] },
  ])("accepts %j", (trigger) => {
    expect(problems(trigger)).toEqual([]);
  });

  it.each(["Hit", "Crit", "Kill"])("requires an explicit weapon scope for %s", (on) => {
    expect(problems({ on, own_basic_attack: undefined })).toEqual(["Weapon Claw: it: set own_basic_attack to true or false"]);
    expect(problems({ on, own_basic_attack: false })).toEqual([]);
  });

  it("takes a wound's strength from the status for items only", () => {
    const standard = { ...wound, passive_strength: { base: 1, power: 0.2 } };
    const status = { status: BLEED, scalers: [] };
    const effect = { status: { ...status, scalers: [{}] } };
    expect(problems({ on: "Hit", effects: [{ status, stacks: 2 }] }, standard)).toEqual([]);
    expect(problems({ on: "Hit", effects: [effect] }, standard)).toEqual(["Weapon Claw: remove the item's scalers for Bleed"]);
    expect(problems({ on: "Hit", effects: [{ status, stacks: 256 }] }, standard)).toEqual(["Weapon Claw: too many stacks of Bleed"]);
    expect(problems({}, { ...standard, duration: undefined })).toHaveLength(1);
    const rules = new StackRules();
    const triggers = [{ on: "Hit", effects: [effect] }];
    const families = [{ weapon_triggers: triggers }];
    rules.collect({ type: "Balance", entity: { prefix: { families } } });
    rules.collect({ type: "Status", id: BLEED.id, entity: standard });
    expect(rules.problems()).toEqual([]);
    rules.collect({ type: "Equipment", key: "Claw", entity: { triggers } });
    rules.collect({ type: "Balance", key: "Global", entity: { passives: [{ key: "wax", triggers }] } });
    expect(rules.problems()).toEqual([
      "Equipment Claw: remove the item's scalers for Bleed",
      "Balance Global: wax: remove the item's scalers for Bleed",
    ]);
  });

  it.each([{ hit: {}, stacks: 2 }, { status: {}, stacks: 0 }, { status: { dispel: true }, stacks: 1 }])(
    "rejects invalid stack counts %j",
    (effect) => expect(problems({ on: "Hit", effects: [effect] })).toHaveLength(1),
  );

  it("reads the passives of the balance too", () => {
    const rules = new StackRules();
    const passives = [{ key: "wax", triggers: [{ key: "it", on: "Hit", min_stacks: 2 }] }];
    rules.collect({ type: "Balance", id: "ownr:Balance:Global:1", key: "Global", entity: { passives } });
    expect(rules.problems()).toEqual(["Balance Global: wax: it: min_stacks needs a status"]);
  });

  it.each([
    [{ on: "Heal", own_basic_attack: true, effects: [] }, "own_basic_attack needs a Hit, Crit or Kill trigger"],
    [{ on: "Kill", min_enemies: 3 }, "min_enemies needs Hit or Crit and a positive whole number"],
    [{ on: "Crit", min_enemies: 0 }, "min_enemies needs Hit or Crit and a positive whole number"],
    [{ on: "Hit", per_charge: true }, "per_charge needs a basic Hit once per blow with circle damage to other enemies"],
    [{ on: "Kill", once_per_blow: true }, "once_per_blow needs a Hit, Crit or StatusApplied trigger and a boolean"],
    [{ on: "TrapSprung", effects: [{ repeat_trap: 0 }] }, "repeat_trap needs TrapSprung and a positive delay"],
    [{ on: "Hit", effects: [{ repeat_trap: 1 }] }, "repeat_trap needs TrapSprung and a positive delay"],
    [{ on: "TrapSprung", centre: "Caught", effects: [{ hit: {} }] }, "Caught needs selected enemy damage on a trap or a selected enemy status once per blow"],
    [{ on: "Crit", first_attack: true, effects: [] }, "first_attack needs a Hit trigger"],
    [{ on: "Heal", status: BLEED, effects: [] }, "a status needs a StatusApplied, Hit or Crit trigger"],
    [{ on: "Kill", status: BLEED, min_stacks: 2, effects: [] }, "a status needs a StatusApplied, Hit or Crit trigger"],
    [{ on: "Hit", min_stacks: 2, effects: [] }, "min_stacks needs a status"],
    [{ on: "Hit", status: BLEED, min_stacks: 0, effects: [] }, "min_stacks is at least 1"],
    [{ on: "Hit", effects: [{ status: {}, per_stack: BLEED }] }, "per_stack needs a hit"],
    [{ on: "Kill", effects: [{ hit: {}, per_stack: BLEED }] }, "per_stack counts nothing on the dead"],
    [{ on: "AllyDeath", effects: [{ hit: {}, per_stack: BLEED }] }, "per_stack counts nothing on the dead"],
    [{ on: "EnemyDeath", effects: [{ hit: {}, per_stack: BLEED }] }, "per_stack counts nothing on the dead"],
    [{ on: "EnemyDeath", effects: [collapse] }, "a collapse needs a Hit, Crit or StatusApplied trigger"],
    [{ on: "Kill", effects: [collapse] }, "a collapse needs a Hit, Crit or StatusApplied trigger"],
    [{ on: "Hit", effects: [{ hit: {}, ...collapse }] }, "an effect does exactly one thing"],
    [{ on: "Hit", inflicts: ["Root"], effects: [] }, "inflicts needs a StatusApplied trigger"],
    [{ on: "StatusApplied", inflicts: [], effects: [] }, "inflicts names Stun, Root or Slow, at least one and each once"],
    [{ on: "StatusApplied", inflicts: ["Root", "Root"], effects: [] }, "inflicts names Stun, Root or Slow, at least one and each once"],
    [{ on: "StatusApplied", inflicts: ["Sleep"], effects: [] }, "inflicts names Stun, Root or Slow, at least one and each once"],
    [{ on: "Hit", effects: [{ gold: 0 }] }, "gold is at least 1"],
    [{ on: "Hit", effects: [{ gold: 1, hit: {} }] }, "an effect does exactly one thing"],
    [{ on: "Hit", effects: [{ status: {}, most_hurt: true }] }, "most_hurt needs a hit"],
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

  it.each([
    [{ size: 5, renews: true }, undefined],
    [{ size: 5, renews: true, full_stack: "RefreshAll" }, undefined],
    [{ size: 5, renews: true, full_stack: "ReplaceOldest" }, "a stack that renews renews a full one too"],
    [{ size: 1, renews: true, accumulate: true }, "a stack that renews has a cap"],
    [{ size: 5, renews: true, decay: true }, "a stack that renews does not fade"],
  ])("checks the stack %j", (stack, problem) => {
    expect(problems({ on: "Hit", effects: [{ hit: {} }] }, { ...wound, stack })).toEqual(problem ? [`Status Bleed: ${problem}`] : []);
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

describe("reusable gifts", () => {
  it("requires a health threshold only for AllyBelow", () => {
    expect(problems({ on: "AllyBelow", below_share: 0.2 })).toEqual([]);
    for (const below_share of [undefined, 0, -1, 1.2, "0.2"])
      expect(problems({ on: "AllyBelow", below_share })).toHaveLength(1);
    expect(problems({ on: "Heal", below_share: 0.2 })).toHaveLength(1);
  });

  it("cycles two or more effects on any event", () => {
    const effect = { hit: {} };
    expect(problems({ on: "Block", in_turn: true, effects: [effect, effect] })).toEqual([]);
    expect(problems({ on: "Block", in_turn: true, effects: [effect] })).toHaveLength(1);
  });

  it("sizes shields and healing ticks from the recipient", () => {
    const status = { target_health_share: 0.08, mechanic: { type: "Shield" } };
    expect(problems({}, status)).toEqual([]);
    expect(problems({}, { ...status, mechanic: { type: "HitOverTime", hit: "Heal" } })).toEqual([]);
    expect(problems({}, { ...status, target_health_share: 2 })).toHaveLength(1);
    expect(problems({}, { ...wound, target_health_share: 0.1 })).toHaveLength(1);
  });
});

describe("target critical chance", () => {
  function check(rule: object) {
    const scanner = new StackRules();
    scanner.collect({ type: "Weapon", entity: { critical_against: { chance: 0.3, text: "Crit", ...rule } } });
    return scanner.problems();
  }
  it("asks for just one status or affliction", () => {
    expect(check({ status: BLEED })).toEqual([]);
    expect(check({ affliction: "Slow" })).toEqual([]);
    for (const rule of [{}, { status: BLEED, affliction: "Slow" }, { affliction: "Ice" }, { status: BLEED, chance: 2 }])
      expect(check(rule)).toHaveLength(1);
  });
  it("accepts positive collapse factors only", () => {
    const scaled = (factor: number) => problems({ on: "Hit", effects: [{ collapse: { status: BLEED, factor } }] });
    expect(scaled(1.5)).toEqual([]);
    expect(scaled(0)).toHaveLength(1);
  });
});

describe("copying healing and shortening cooldowns", () => {
  const hit = { hit_type: "Heal", can_crit: false, scalers: [] };
  const share = { on: "Crit", terminal: true, effects: [{ hit, heal_share: 1 }] };
  it("only copies heals once", () => {
    expect(problems(share)).toEqual([]);
    expect(problems({ ...share, terminal: false })).toHaveLength(1);
    expect(problems({ ...share, on: "Hit" })).toHaveLength(1);
    expect(problems({ ...share, effects: [{ hit: { ...hit, can_crit: true }, heal_share: 1 }] })).toHaveLength(1);
    const ticks = { ...share, effects: [{ status: { status: BLEED }, heal_share: 0.3 }] };
    expect(problems(ticks)).toHaveLength(1);
    expect(problems(ticks, {
      mechanic: { type: "HitOverTime", hit: "Heal", tick_rate: 1 }, duration: 3, stack: { scaling_strategy: "Additive" },
    })).toEqual([]);
  });

  it("shortens cooldowns by positive seconds as its own effect", () => {
    const check = (effect: object) => problems({ on: "EnemyDeath", effects: [effect] });
    expect(check({ shorten_cooldowns: 4 })).toEqual([]);
    expect(check({ shorten_cooldowns: 0 })).toHaveLength(1);
    expect(check({ shorten_cooldowns: 4, hit })).toHaveLength(1);
  });
});

it("requires positive whole gold steps, a damage share and card text", () => {
  const rule = { gold: 10, damage: 0.04, steps: 5, text: "Per ten gold" };
  expect(purseProblem(rule)).toBeUndefined();
  for (const bad of [{ gold: 0 }, { gold: 2.2 }, { damage: 0 }, { steps: 0 }, { text: " " }])
    expect(purseProblem({ ...rule, ...bad })).toBeDefined();
});

it("random summons share a single living limit and cannot also cycle", () => {
  const option = { summon: { max_alive: 1 } };
  const rule = { on: "Crit", random_summon: true, effects: [option, option] };
  expect(problems(rule)).toEqual([]);
  expect(problems({ ...rule, in_turn: true })).not.toEqual([]);
  expect(problems({ ...rule, effects: [option] })).not.toEqual([]);
  expect(problems({ ...rule, effects: [option, { summon: { max_alive: 2 } }] })).not.toEqual([]);
});

it("times each element independently at a fixed cap", () => {
  const mechanic = { type: "ElementPower" };
  const stack = { size: 5, full_stack: "ReplaceOldest" };
  expect(problems({}, { mechanic, stack })).toEqual([]);
  for (const bad of [{ full_stack: "RefreshAll" }, { accumulate: true }, { renews: true }])
    expect(problems({}, { mechanic, stack: { ...stack, ...bad } })).toHaveLength(1);
});
