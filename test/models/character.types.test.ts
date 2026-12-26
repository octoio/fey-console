import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ALL_FACTIONS,
  modelKeyProblem,
  Faction,
  type CharacterEntityDefinition,
} from "@models/character.types";
import { SHIPPED_JSON_DIR, hasShippedData, shippedTitle } from "@test-utils/shipped-data";

describe("character.types faction", () => {
  it("lists the factions of the ATD schema", () => {
    expect(ALL_FACTIONS).toEqual([
      "Adventurers",
      "Wilds",
      "Slimes",
      "Crypt",
      "Neutral",
      "Bandits",
      "Folk",
    ]);
  });

  it("is optional on a character and independent of anything a controller does", () => {
    const withFaction: Pick<CharacterEntityDefinition["entity"], "faction"> = {
      faction: Faction.Wilds,
    };
    const without: Pick<CharacterEntityDefinition["entity"], "faction"> = {};
    expect(withFaction.faction).toBe("Wilds");
    expect(without.faction).toBeUndefined();
  });

  it.skipIf(!hasShippedData)(shippedTitle("is filled in every character of the game data checkout"), () => {
    const dir = join(SHIPPED_JSON_DIR!, "character");
    const files = readdirSync(dir).filter((f) => f.endsWith(".character.json"));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const json = JSON.parse(readFileSync(join(dir, file), "utf8"));
      expect(ALL_FACTIONS, file).toContain(json.entity.faction);
    }
  });
});

describe("character.types body_radius", () => {
  it("is optional: absent means the type's base radius times the variant scale", () => {
    const stated: Pick<CharacterEntityDefinition["entity"], "body_radius"> = { body_radius: 0.6 };
    const absent: Pick<CharacterEntityDefinition["entity"], "body_radius"> = {};
    expect(stated.body_radius).toBe(0.6);
    expect(absent.body_radius).toBeUndefined();
  });

  it.skipIf(!hasShippedData)(shippedTitle("is at least 0.1 where the game data states it, including the barn doors, the barricade, the farm and forest animals, Plague Rat, the Pale Rat, Spider Nest, the sentries and bearers and the wax bodies"), () => {
    const dir = join(SHIPPED_JSON_DIR!, "character");
    const stated: Record<string, number> = {};
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".character.json"))) {
      const json = JSON.parse(readFileSync(join(dir, file), "utf8"));
      if (json.entity.body_radius !== undefined) {
        expect(json.entity.body_radius, file).toBeGreaterThanOrEqual(0.1);
        stated[json.key] = json.entity.body_radius;
      }
    }
    expect(stated).toEqual({
      BarnDoors: 2,
      Barricade: 3.2,
      CandleBearer: 0.4,
      CandleHand: 0.4,
      ColdBearer: 0.45,
      ColdHand: 0.4,
      Deer: 0.6,
      EmberBearer: 0.4,
      EmberHand: 0.4,
      Goat: 0.45,
      Hen: 0.3,
      HollowBearer: 0.4,
      HollowHand: 0.4,
      IceSpike: 0.45,
      PaleRat: 0.3,
      Pig: 0.45,
      PlagueRat: 0.6,
      Rabbit: 0.25,
      Rooster: 0.25,
      RuneBearer: 0.4,
      RuneHand: 0.4,
      SewerRat: 0.3,
      Sheep: 0.5,
      SparkBearer: 0.4,
      SparkHand: 0.4,
      SpiderNest: 0.3,
      ThornBearer: 0.4,
      ThornHand: 0.4,
      VenomBearer: 0.4,
      VenomHand: 0.4,
      VillageCat: 0.25,
      VillageDog: 0.35,
      WaxAxeStatue: 0.6,
      WaxBowStatue: 0.6,
      WaxHero: 1.5,
      WaxPlug: 1.7,
      WaxStaffStatue: 0.6,
      WaxSwordStatue: 0.6,
    });
  });
});

describe("model key syntax", () => {
  it.each(["A", "1rat", "-rat", "rat-", "rat.", "a/b", "a\n", "a".repeat(65), "", ["rat"]])(
    "rejects %j", (key) => expect(modelKeyProblem(key)).toBeTruthy(),
  );
  it.each(["a", "a".repeat(64), "a..b--c_", null, undefined])(
    "accepts %j", (key) => expect(modelKeyProblem(key)).toBeUndefined(),
  );
});
