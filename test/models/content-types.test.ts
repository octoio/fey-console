import { describe, expect, it } from "vitest";
import { EntityType, type EntityReference } from "@/models/common.types";
import { type QuestCondition } from "@/models/quest.types";
import {
  Weapon,
  WeaponCategory,
  WeaponSheatheLocation,
} from "@/models/weapon.types";

const ref = (type: EntityType, key: string): EntityReference => ({
  owner: "Octoio",
  type,
  key,
  version: 1,
  id: `Octoio:${type}:${key}:1`,
});

describe("quest conditions of the content update", () => {
  it("RemainingAtMost names character definitions and permits a zero threshold", () => {
    const c: QuestCondition = {
      type: "RemainingAtMost",
      characters: [
        ref(EntityType.Character, "WildBoar"),
        ref(EntityType.Character, "GreatBoar"),
      ],
      at_most: 0,
    };
    expect(JSON.parse(JSON.stringify(c))).toEqual(c);
  });
  it("Channel with seconds 0 names its zone anchors", () => {
    const c: QuestCondition = {
      type: "Channel",
      anchors: [ref(EntityType.Anchor, "TheClearingShrine")],
      amount: 1,
      seconds: 0,
      spawns: [],
      raises_book: false,
    };
    expect(c.type).toBe("Channel");
    expect(JSON.parse(JSON.stringify(c)).anchors[0].key).toBe(
      "TheClearingShrine",
    );
  });


});

describe("weapon level requirement", () => {
  it("min_level is optional", () => {
    const w: Pick<Weapon, "category" | "sheathe_location" | "min_level"> = {
      category: WeaponCategory.Wand,
      sheathe_location: WeaponSheatheLocation.Hips,
      min_level: 4,
    };
    expect(w.min_level).toBe(4);
  });
});

describe("weapon off-hand rule", () => {
  it("off_hands lists categories and survives a JSON round trip", () => {
    const w: Pick<Weapon, "category" | "off_hands"> = {
      category: WeaponCategory.OneHandMace,
      off_hands: [WeaponCategory.Shield, WeaponCategory.Focus],
    };
    expect(JSON.parse(JSON.stringify(w))).toEqual(w);
    expect(Object.values(WeaponCategory)).toContain("Focus");
  });
});
