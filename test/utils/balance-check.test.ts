import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { BalanceProgression, BalanceThreat } from "@models/balance.types";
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

const threat = (over: Partial<BalanceThreat> = {}): BalanceThreat => ({
  damage: 1,
  heal: 1.15,
  threat: 5,
  mana: 0.1,
  timeout_secs: 10,
  boss_fight_secs: 30,
  ...over,
});

describe("balance tuning check (#38), as fey-data's", () => {
  it("accepts the shipped numbers", () => {
    expect(
      balanceTuningProblems("Global", {
        progression: progression(),
        threat: threat(),
      }),
    ).toEqual([]);
  });

  it("refuses a number not above 0", () => {
    expect(
      balanceTuningProblems("Global", {
        progression: progression({ kill_xp: 0 }),
        threat: threat({ heal: -1 }),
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
        threat: threat(),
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
        threat: threat(),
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
      balanceTuningProblems("Global", { progression: p, threat: threat() }),
    ).toEqual([
      "Balance Global progression: skill_defaults.cooldown_per_level_max is 1.2, it must be above 0 and at most 1",
    ]);
  });

  it("refuses a Balance entity without the blocks, which fey-data cannot parse", () => {
    expect(balanceTuningProblems("Global", {})).toEqual([
      "Balance Global: it has no progression",
      "Balance Global: it has no threat",
    ]);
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
