import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import {
  BalanceCombat,
  BalanceDelirium,
  BalanceDirector,
  BalanceElite,
  BalanceHeroLook,
  BalanceLoot,
  BalanceProgression,
  BalanceSurvival,
  BalanceThreat,
} from "@models/balance.types";
import { EntityType } from "@models/common.types";
import { QualityType } from "@models/quality.types";
import { SHIPPED_JSON_DIR, hasShippedData } from "@test-utils/shipped-data";
import { balanceTuningProblems } from "@utils/balance-check";

const progression = (
  over: Partial<BalanceProgression> = {},
): BalanceProgression => ({
  kill_xp: 25,
  kill_xp_level_step: 0.1,
  kill_xp_floor: 0.1,
  points_per_level: 3,
  health_per_level: 3,
  default_xp_chart: { base: 100, increment: 50, growth: 1.25 },
  skill_defaults: {
    power_per_level: 0.05,
    cooldown_per_level: 0.01,
    cooldown_per_level_max: 0.1,
    scaling_levels: 10,
  },
  ...over,
});

const director = (over: Partial<BalanceDirector> = {}): BalanceDirector => ({
  minutes_per_level: 8,
  early_levels: 2,
  level_slowdown: 1.25,
  credit_step: 0.5,
  credits_per_level: 0.15,
  cost_unit: 10,
  wave_max: 5,
  wave_gap_min_seconds: 20,
  wave_gap_max_seconds: 40,
  cap_base: 6,
  cap_per_member: 2,
  wave_grace_seconds: 120,
  wave_area_radius: 6,
  pack_spread: 2,
  ...over,
});

const heroLook = (over: Partial<BalanceHeroLook> = {}): BalanceHeroLook => ({
  hairs: ["hair.bald"],
  beards: [{ key: "beard.none", bodies: ["male", "female"] }],
  skins: [{ key: "skin.fair", haircolors: ["haircolor.brown"] }],
  bare: {
    hair: "hair.bald",
    beard: "beard.none",
    skin: "skin.fair",
    haircolor: "haircolor.brown",
  },
  ...over,
});

const ref = (type: EntityType, key: string) => ({
  type,
  key,
  owner: "Test",
  version: 1,
  id: `Test:${type}:${key}:1`,
});

const delirium = (over: Partial<BalanceDelirium> = {}): BalanceDelirium => ({
  quest: {
    owner: "Octoio",
    type: EntityType.Quest,
    key: "TheMazeQuest",
    version: 1,
    id: "Octoio:Quest:TheMazeQuest:1",
  },
  chance_per_point: 0.15,
  max_chance: 0.75,
  strong_points: 3,
  shrine: {
    toll: ref(EntityType.Status, "Price"),
    boon: ref(EntityType.Status, "Gift"),
    gold_base: 30,
    gold_per_quest: 20,
    reward_chance: 0.4,
    delirium_chance: 0.3,
    delirium_points: 1,
    boon_chance: 0.5,
    place_chance: 0.5,
  },
  ...over,
});

const threat = (over: Partial<BalanceThreat> = {}): BalanceThreat => ({
  damage: 1,
  heal: 1.15,
  threat: 5,
  mana: 0.1,
  timeout_secs: 10,
  boss_fight_secs: 30,
  taunt_lead: 1.1,
  search_secs: 5,
  ...over,
});

const loot = (over: Partial<BalanceLoot> = {}): BalanceLoot => ({
  skill_book_chance: 0.05,
  pick_options: 3,
  loot_range: 3,
  personal_book: ref(EntityType.SkillBook, "Volume"),
  reward_table: ref(EntityType.DropTable, "Reward"),
  gear_table: ref(EntityType.DropTable, "Gear"),
  reward_book_quality: QualityType.Rare,
  raise_cap: QualityType.Rare,
  ...over,
});

const survival = (
  over: {
    flask?: Partial<BalanceSurvival["flask"]>;
    revive?: Partial<BalanceSurvival["revive"]>;
    globe?: Partial<BalanceSurvival["globe"]>;
  } = {},
): BalanceSurvival => ({
  flask: {
    charges: 3,
    heal_fraction: 0.4,
    heal_secs: 2,
    cooldown_secs: 10,
    ...over.flask,
  },
  revive: {
    channel_secs: 6,
    mana_fraction: 0.4,
    cost_fraction: 0.5,
    range: 3,
    ...over.revive,
  },
  globe: { lifetime_secs: 20, touch_radius: 1.2, ...over.globe },
});

const elite = (over: Partial<BalanceElite> = {}): BalanceElite => ({
  chance: 0.25,
  min_group: 2,
  health: 3.5,
  damage: 1.75,
  buffs: [ref(EntityType.Status, "EliteBurning")],
  ...over,
});

const combat = (
  over: {
    mitigation?: Partial<BalanceCombat["mitigation"]>;
    level_difference?: Partial<BalanceCombat["level_difference"]>;
    attack_speed?: Partial<BalanceCombat["attack_speed"]>;
    diminishing?: Partial<BalanceCombat["diminishing"]>;
  } = {},
): BalanceCombat => ({
  mitigation: { cap: 0.7, decay: 0.01, ...over.mitigation },
  level_difference: {
    damage_step: 0.03,
    damage_limit: 0.3,
    ...over.level_difference,
  },
  attack_speed: { min: 0.25, max: 4, ...over.attack_speed },
  traps_out: 3,
  diminishing: {
    window_secs: 15,
    steps: [1, 0.5, 0.25],
    boss_scale: 0.5,
    ...over.diminishing,
  },
});

const withCombat = (c: BalanceCombat) =>
  balanceTuningProblems("Global", {
    progression: progression(),
    delirium: delirium(),
    threat: threat(),
    loot: loot(),
    survival: survival(),
    director: director(),
    hero_look: heroLook(),
    combat: c,
    elite: elite(),
  });

describe("balance tuning check (#38), as fey-data's", () => {
  it("accepts the shipped numbers", () => {
    expect(
      balanceTuningProblems("Global", {
        progression: progression(),
        delirium: delirium(),
        threat: threat(),
        loot: loot(),
        survival: survival(),
        director: director(),
        hero_look: heroLook(),
        combat: combat(),
        elite: elite(),
      }),
    ).toEqual([]);
  });

  it("refuses a Whispering Shrine whose chances sum above 1 (#541)", () => {
    const shrine = {
      ...delirium().shrine,
      reward_chance: 0.75,
      delirium_points: 0,
    };
    expect(
      balanceTuningProblems("Global", {
        progression: progression(),
        delirium: delirium({ shrine }),
        threat: threat(),
        loot: loot(),
        survival: survival(),
        director: director(),
        hero_look: heroLook(),
        combat: combat(),
        elite: elite(),
      }),
    ).toEqual([
      "Balance Global delirium shrine: delirium_points is 0, it must be a whole number of at least 1",
      "Balance Global delirium shrine: reward_chance and delirium_chance sum to 1.05, at most 1",
    ]);
  });

  it("refuses a strong unease below one whole point (#541)", () => {
    for (const strong_points of [0, 1.5]) {
      expect(
        balanceTuningProblems("Global", {
          progression: progression(),
          delirium: delirium({ strong_points }),
          threat: threat(),
          loot: loot(),
          survival: survival(),
          director: director(),
          hero_look: heroLook(),
          combat: combat(),
          elite: elite(),
        }),
      ).toEqual([
        `Balance Global delirium: strong_points is ${strong_points}, it must be a whole number of at least 1`,
      ]);
    }
  });

  it("refuses a number not above 0", () => {
    expect(
      balanceTuningProblems("Global", {
        progression: progression({ kill_xp: 0 }),
        delirium: delirium(),
        threat: threat({ heal: -1 }),
        loot: loot(),
        survival: survival(),
        director: director(),
        hero_look: heroLook(),
        combat: combat(),
        elite: elite(),
      }),
    ).toEqual([
      "Balance Global progression: kill_xp is 0, it must be above 0",
      "Balance Global threat: heal is -1, it must be above 0",
    ]);
  });

  it("refuses no points per level", () => {
    expect(
      balanceTuningProblems("Global", {
        progression: progression({ points_per_level: 0 }),
        delirium: delirium(),
        threat: threat(),
        loot: loot(),
        survival: survival(),
        director: director(),
        hero_look: heroLook(),
        combat: combat(),
        elite: elite(),
      }),
    ).toEqual([
      "Balance Global progression: points_per_level is 0, it must be above 0",
    ]);
  });

  it("refuses a share above 1", () => {
    expect(
      balanceTuningProblems("Global", {
        progression: progression({
          kill_xp_level_step: 1.5,
          kill_xp_floor: 1.1,
        }),
        delirium: delirium(),
        threat: threat(),
        loot: loot(),
        survival: survival(),
        director: director(),
        hero_look: heroLook(),
        combat: combat(),
        elite: elite(),
      }),
    ).toEqual([
      "Balance Global progression: kill_xp_level_step is 1.5, it must be above 0 and at most 1",
      "Balance Global progression: kill_xp_floor is 1.1, it must be above 0 and at most 1",
    ]);
  });

  it("refuses a cap of the cooldown cut above 1", () => {
    const p = progression();
    p.skill_defaults = { ...p.skill_defaults, cooldown_per_level_max: 1.2 };
    expect(
      balanceTuningProblems("Global", {
        progression: p,
        delirium: delirium(),
        threat: threat(),
        loot: loot(),
        survival: survival(),
        director: director(),
        hero_look: heroLook(),
        combat: combat(),
        elite: elite(),
      }),
    ).toEqual([
      "Balance Global progression: skill_defaults.cooldown_per_level_max is 1.2, it must be above 0 and at most 1",
    ]);
  });

  it("refuses a Balance entity without the blocks, which fey-data cannot parse", () => {
    expect(balanceTuningProblems("Global", {})).toEqual([
      "Balance Global: it has no progression",
      "Balance Global: it has no delirium",
      "Balance Global: it has no threat",
      "Balance Global: it has no loot",
      "Balance Global: it has no elite",
      "Balance Global: it has no survival",
      "Balance Global: it has no combat",
      "Balance Global: it has no director",
      "Balance Global: it has no hero_look",
    ]);
  });

  const withElite = (e: BalanceElite) =>
    balanceTuningProblems("Global", {
      progression: progression(),
      delirium: delirium(),
      threat: threat(),
      loot: loot(),
      survival: survival(),
      director: director(),
      hero_look: heroLook(),
      combat: combat(),
      elite: e,
    });

  it("refuses Elite numbers outside their bounds (#803)", () => {
    expect(
      withElite(elite({ chance: 1.5, min_group: 1, health: 0.5, damage: 0 })),
    ).toEqual([
      "Balance Global elite: chance is 1.5, it must be between 0 and 1",
      "Balance Global elite: min_group is 1, it must be a whole number of at least 2",
      "Balance Global elite: health is 0.5, it must be at least 1",
      "Balance Global elite: damage is 0, it must be at least 1",
    ]);
  });

  it("accepts the lowest Elite numbers (#803)", () => {
    expect(
      withElite(elite({ chance: 0, min_group: 2, health: 1, damage: 1 })),
    ).toEqual([]);
  });

  it("refuses a delirium chance outside [0, 1] (#541)", () => {
    expect(
      balanceTuningProblems("Global", {
        progression: progression(),
        delirium: delirium({ chance_per_point: 1.5, max_chance: -0.1 }),
        threat: threat(),
        loot: loot(),
        survival: survival(),
        director: director(),
        hero_look: heroLook(),
        combat: combat(),
        elite: elite(),
      }),
    ).toEqual([
      "Balance Global delirium: chance_per_point is 1.5, it must be between 0 and 1",
      "Balance Global delirium: max_chance is -0.1, it must be between 0 and 1",
    ]);
  });

  it("refuses a book chance outside [0, 1]", () => {
    expect(
      balanceTuningProblems("Global", {
        progression: progression(),
        delirium: delirium(),
        threat: threat(),
        loot: loot({ skill_book_chance: 1.5 }),
        survival: survival(),
        director: director(),
        hero_look: heroLook(),
        combat: combat(),
        elite: elite(),
      }),
    ).toEqual([
      "Balance Global loot: skill_book_chance is 1.5, it must be between 0 and 1",
    ]);
  });

  it("refuses no pick options", () => {
    expect(
      balanceTuningProblems("Global", {
        progression: progression(),
        delirium: delirium(),
        threat: threat(),
        loot: loot({ pick_options: 0 }),
        survival: survival(),
        director: director(),
        hero_look: heroLook(),
        combat: combat(),
        elite: elite(),
      }),
    ).toEqual([
      "Balance Global loot: pick_options is 0, it must be at least 1",
    ]);
  });

  it("refuses a loot range not above 0", () => {
    expect(
      balanceTuningProblems("Global", {
        progression: progression(),
        delirium: delirium(),
        threat: threat(),
        loot: loot({ loot_range: 0 }),
        survival: survival(),
        director: director(),
        hero_look: heroLook(),
        combat: combat(),
        elite: elite(),
      }),
    ).toEqual(["Balance Global loot: loot_range is 0, it must be above 0"]);
  });

  it("refuses a flask without a charge", () => {
    expect(
      balanceTuningProblems("Global", {
        progression: progression(),
        delirium: delirium(),
        threat: threat(),
        loot: loot(),
        survival: survival({ flask: { charges: 0 } }),
        director: director(),
        hero_look: heroLook(),
        combat: combat(),
        elite: elite(),
      }),
    ).toEqual([
      "Balance Global survival: flask.charges is 0, it must be at least 1",
    ]);
  });

  it("refuses a survival fraction outside (0, 1]", () => {
    expect(
      balanceTuningProblems("Global", {
        progression: progression(),
        delirium: delirium(),
        threat: threat(),
        loot: loot(),
        survival: survival({
          flask: { heal_fraction: 0 },
          revive: { cost_fraction: 1.5, mana_fraction: 1 },
        }),
        director: director(),
        hero_look: heroLook(),
        combat: combat(),
        elite: elite(),
      }),
    ).toEqual([
      "Balance Global survival: flask.heal_fraction is 0, it must be above 0 and at most 1",
      "Balance Global survival: revive.cost_fraction is 1.5, it must be above 0 and at most 1",
    ]);
  });

  it("refuses a survival duration not above 0", () => {
    expect(
      balanceTuningProblems("Global", {
        progression: progression(),
        delirium: delirium(),
        threat: threat(),
        loot: loot(),
        survival: survival({
          flask: { cooldown_secs: -1 },
          revive: { channel_secs: 0 },
          globe: { lifetime_secs: 0 },
        }),
        director: director(),
        hero_look: heroLook(),
        combat: combat(),
        elite: elite(),
      }),
    ).toEqual([
      "Balance Global survival: flask.cooldown_secs is -1, it must be above 0",
      "Balance Global survival: revive.channel_secs is 0, it must be above 0",
      "Balance Global survival: globe.lifetime_secs is 0, it must be above 0",
    ]);
  });

  it("refuses a revive range and a globe reach not above 0", () => {
    expect(
      balanceTuningProblems("Global", {
        progression: progression(),
        delirium: delirium(),
        threat: threat({ taunt_lead: 0, search_secs: -1 }),
        loot: loot(),
        survival: survival({
          revive: { range: 0 },
          globe: { touch_radius: 0 },
        }),
        combat: combat(),
        director: director(),
        hero_look: heroLook(),
        elite: elite(),
      }),
    ).toEqual([
      "Balance Global threat: taunt_lead is 0, it must be above 0",
      "Balance Global threat: search_secs is -1, it must be above 0",
      "Balance Global survival: revive.range is 0, it must be above 0",
      "Balance Global survival: globe.touch_radius is 0, it must be above 0",
    ]);
  });

  it("refuses a lamp post or escort rule not above 0", () => {
    expect(
      balanceTuningProblems("Global", {
        progression: progression(),
        delirium: delirium(),
        threat: threat(),
        loot: loot(),
        survival: survival(),
        combat: combat(),
        director: director(),
        hero_look: heroLook(),
        elite: elite(),
        quest_rules: {
          light_secs: 0,
          smother_radius: 2.5,
          post_range: -1,
          lead_clearance: 3,
        },
      }),
    ).toEqual([
      "Balance Global quest_rules: light_secs is 0, it must be above 0",
      "Balance Global quest_rules: post_range is -1, it must be above 0",
    ]);
  });

  it("refuses an interact reach not above 0", () => {
    expect(
      balanceTuningProblems("Global", {
        progression: progression(),
        delirium: delirium(),
        threat: threat(),
        loot: loot(),
        survival: survival(),
        combat: combat(),
        elite: elite(),
        director: director(),
        hero_look: heroLook(),
        interact: {
          margin: 0,
          lamp_reach: 2,
          shrine_reach: 2,
          lever_reach: 2,
          chest_reach: 2,
          portal_range: 5,
          board_range: -1,
        },
      }),
    ).toEqual([
      "Balance Global interact: margin is 0, it must be above 0",
      "Balance Global interact: board_range is -1, it must be above 0",
    ]);
  });

  it("refuses a reference hit not above 0", () => {
    const hit = (mean_ratio: number) =>
      balanceTuningProblems("Global", {
        progression: progression(),
        delirium: delirium(),
        threat: threat(),
        loot: loot(),
        survival: survival(),
        combat: combat(),
        elite: elite(),
        director: director(),
        hero_look: heroLook(),
        reference_hit: { mean_base: 2.9, mean_ratio },
      });
    expect(hit(0.087)).toEqual([]);
    expect(hit(0)).toEqual([
      "Balance Global reference_hit: mean_ratio is 0, it must be above 0",
    ]);
  });

  it("refuses a boss share of a control outside (0, 1]", () => {
    for (const boss_scale of [0, 1.5]) {
      expect(withCombat(combat({ diminishing: { boss_scale } }))).toEqual([
        `Balance Global combat: diminishing.boss_scale is ${boss_scale}, it must be above 0 and at most 1`,
      ]);
    }
  });

  it("refuses a combat cap outside (0, 1)", () => {
    expect(
      withCombat(
        combat({
          mitigation: { cap: 1 },
          level_difference: { damage_limit: 0 },
        }),
      ),
    ).toEqual([
      "Balance Global combat: mitigation.cap is 1, it must be above 0 and below 1",
      "Balance Global combat: level_difference.damage_limit is 0, it must be above 0 and below 1",
    ]);
  });

  it("refuses a combat rate not above 0", () => {
    expect(
      withCombat(
        combat({
          mitigation: { decay: 0 },
          level_difference: { damage_step: -0.03 },
        }),
      ),
    ).toEqual([
      "Balance Global combat: mitigation.decay is 0, it must be above 0",
      "Balance Global combat: level_difference.damage_step is -0.03, it must be above 0",
    ]);
  });

  it("refuses attack speed limits out of order", () => {
    for (const [min, max] of [
      [0, 4],
      [2, 2],
      [4, 0.25],
    ]) {
      expect(withCombat(combat({ attack_speed: { min, max } }))).toEqual([
        `Balance Global combat: attack_speed.min is ${min} and max ${max}, min must be above 0 and below max`,
      ]);
    }
  });

  it("refuses a diminishing window not above 0", () => {
    expect(withCombat(combat({ diminishing: { window_secs: 0 } }))).toEqual([
      "Balance Global combat: diminishing.window_secs is 0, it must be above 0",
    ]);
  });

  it("refuses bad diminishing steps", () => {
    for (const steps of [[], [1.5, 0.5], [1, -0.5], [1, 0.25, 0.5]]) {
      expect(withCombat(combat({ diminishing: { steps } }))).toEqual([
        `Balance Global combat: diminishing.steps is [${steps.join(", ")}], it must not be empty, each step in [0, 1], none larger than the one before`,
      ]);
    }
    expect(withCombat(combat({ diminishing: { steps: [1] } }))).toEqual([]);
    expect(
      withCombat(combat({ diminishing: { steps: [1, 0.5, 0.25, 0] } })),
    ).toEqual([]);
  });

  it("refuses a pace of the director out of range", () => {
    const say = (d: BalanceDirector) =>
      balanceTuningProblems("Global", { director: d }).filter((m) =>
        m.startsWith("Balance Global director"),
      );
    expect(say(director())).toEqual([]);
    expect(say(director({ wave_gap_min_seconds: 40 }))).toEqual([]);
    for (const bad of [
      { minutes_per_level: 0 },
      { level_slowdown: 1 },
      { cost_unit: 0.5 },
      { credit_step: -1 },
      { cap_base: 1.5 },
      { wave_max: 0 },
      { wave_gap_min_seconds: 41 },
      { wave_area_radius: 0 },
    ])
      expect(say(director(bad))).toHaveLength(1);
  });

  it("refuses look options that do not fit together", () => {
    const say = (look: BalanceHeroLook) =>
      balanceTuningProblems("Global", { hero_look: look }).filter((m) =>
        m.includes("hero_look:"),
      );
    const bare = heroLook().bare;
    expect(say(heroLook())).toEqual([]);
    for (const bad of [
      heroLook({ hairs: ["hair.bald", "hair.bald"] }),
      heroLook({ hairs: ["hair.bald", "beard.full"] }),
      heroLook({
        beards: [...heroLook().beards, { key: "beard.full", bodies: [] }],
      }),
      heroLook({ beards: [{ key: "beard.none", bodies: ["female"] }] }),
      heroLook({ bare: { ...bare, hair: "hair.bob" } }),
      heroLook({ bare: { ...bare, haircolor: "haircolor.grey" } }),
    ])
      expect(say(bad)).toHaveLength(1);
  });

  it.skipIf(!hasShippedData)("the shipped Global passes the rule", () => {
    const json = JSON.parse(
      readFileSync(
        join(SHIPPED_JSON_DIR ?? "", "balance", "global.balance.json"),
        "utf8",
      ),
    );
    expect(balanceTuningProblems(json.key, json.entity)).toEqual([]);
  });
});
