import { describe, it, expect } from "vitest";
import { blockShareProblems, isShare } from "@utils/block-check";

// #24: the console refuses what fey-data refuses (stat.atd block_chance, balance.atd block_taken).

describe("block shares", () => {
  it("a share is from 0 to 1", () => {
    expect([0, 0.12, 0.5, 1].every(isShare)).toBe(true);
    expect([-0.1, 1.2, Number.NaN].some(isShare)).toBe(false);
  });

  it("refuses a character's block_chance outside 0 to 1", () => {
    const character = (block_chance?: number) => ({
      type: "Character",
      key: "BanditShieldman",
      entity: { stat_sheet: { block_chance } },
    });
    expect(blockShareProblems(character())).toEqual([]);
    expect(blockShareProblems(character(0.12))).toEqual([]);
    expect(blockShareProblems(character(1.2))).toEqual([
      "Character BanditShieldman: its block_chance 1.2 is outside 0 to 1",
    ]);
    expect(blockShareProblems(character(-0.1))).toHaveLength(1);
  });

  it("refuses the balance's block_taken outside 0 to 1, or missing", () => {
    const balance = (block_taken?: number) => ({
      type: "Balance",
      key: "Global",
      entity: { block_taken },
    });
    expect(blockShareProblems(balance(0.5))).toEqual([]);
    expect(blockShareProblems(balance(1.5))).toEqual([
      "Balance Global: its block_taken 1.5 is outside 0 to 1",
    ]);
    expect(blockShareProblems(balance(-0.5))).toHaveLength(1);
    expect(blockShareProblems(balance())).toHaveLength(1);
  });
});
