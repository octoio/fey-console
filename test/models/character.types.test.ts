import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ALL_FACTIONS,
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

  it.skipIf(!hasShippedData)(shippedTitle("checks every stated radius and the authored sizes of structures and creatures"), () => {
    const dir = join(SHIPPED_JSON_DIR!, "character");
    const structures: Record<string, number> = {};
    const creatures: Record<string, number> = {};
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".character.json"))) {
      const { key, entity }: CharacterEntityDefinition = JSON.parse(readFileSync(join(dir, file), "utf8"));
      if (key === "IceSpike")
        expect(entity, file).toMatchObject({ structure: true, body_radius: 0.45 });
      if (entity.body_radius !== undefined) {
        expect(entity.body_radius, file).toBeGreaterThanOrEqual(0.1);
        const radii = entity.structure ? structures : creatures;
        radii[key] = entity.body_radius;
      }
    }
    expect(structures).toMatchObject({ BarnDoors: 2, Barricade: 3.2, SpiderNest: 0.3 });
    expect(creatures).toEqual({
      Deer: 0.6,
      Goat: 0.45,
      Hen: 0.3,
      Pig: 0.45,
      PaleRat: 0.3,
      PlagueRat: 0.6,
      Rabbit: 0.25,
      Rooster: 0.25,
      SewerRat: 0.3,
      Sheep: 0.5,
      VillageCat: 0.25,
      VillageDog: 0.35,
    });
  });
});
