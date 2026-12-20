import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { ArmourRules, RaritySizes } from "@models/balance.types";
import { Equipment, EquipmentCategory, Purpose } from "@models/equipment.types";
import { StatType } from "@models/stat.types";
import { Trigger, TriggerOn } from "@models/trigger.types";
import { SHIPPED_JSON_DIR, hasShippedData } from "@test-utils/shipped-data";
import {
  ARMOUR_SLOTS,
  armourPieceProblems,
  armourProblems,
  armourRulesProblems,
  collectArmourFacts,
  emptyArmourFacts,
} from "@utils/armour-check";

// #484: the console holds the rule fey-data holds (armour_error_messages in validate.ml), with its messages.

const size: RaritySizes = {
  common: 1,
  uncommon: 2,
  rare: 3,
  epic: 4,
  legendary: 5,
};
const range = { min: 1, max: 1 };

const rule = (purpose: Purpose, events: TriggerOn[] = []) => ({
  purpose,
  primary: [StatType.Str],
  lines: [StatType.Armor],
  trigger_events: events,
});

const rules = (over: Partial<ArmourRules> = {}): ArmourRules => ({
  jobs: ARMOUR_SLOTS.map((slot) => ({
    slot: slot as EquipmentCategory,
    stat: StatType.MagicResist,
    size,
  })),
  armor: size,
  primary: size,
  extra_lines: {
    common: range,
    uncommon: range,
    rare: range,
    epic: range,
    legendary: range,
  },
  line_sizes: [{ stat: StatType.Armor, size }],
  purposes: [
    rule(Purpose.Guardian, [TriggerOn.Hit]),
    rule(Purpose.Mender),
    rule(Purpose.Striker, [TriggerOn.Hit]),
    rule(Purpose.Arcanist),
  ],
  ...over,
});

const piece = (purposes: Purpose[], over: Partial<Equipment> = {}): Equipment =>
  ({ category: EquipmentCategory.Head, purposes, ...over }) as Equipment;

const onHit = { key: "Thorns", on: TriggerOn.Hit } as Trigger;

describe("armour (#484)", () => {
  it("passes good rules and a good piece", () => {
    expect(armourRulesProblems(rules())).toEqual([]);
    expect(
      armourPieceProblems(
        rules(),
        "Cap",
        piece([Purpose.Guardian, Purpose.Striker], { triggers: [onHit] }),
      ),
    ).toEqual([]);
  });

  it("refuses a piece without a purpose or with one twice", () => {
    expect(armourPieceProblems(rules(), "Cap", piece([]))).toEqual([
      "Equipment Cap: it lists no purpose",
    ]);
    expect(
      armourPieceProblems(
        rules(),
        "Cap",
        piece([Purpose.Mender, Purpose.Mender]),
      ),
    ).toEqual(["Equipment Cap: it lists the purpose Mender twice"]);
  });

  it("refuses a piece whose slot has no job", () => {
    expect(
      armourPieceProblems(
        rules(),
        "Belt",
        piece([Purpose.Guardian], { category: EquipmentCategory.Waist }),
      ),
    ).toEqual([
      "Equipment Belt: its slot Waist has no job in the armour rules",
    ]);
  });

  it("refuses a trigger outside the events of a purpose it lists", () => {
    expect(
      armourPieceProblems(
        rules(),
        "Cap",
        piece([Purpose.Guardian, Purpose.Mender], { triggers: [onHit] }),
      ),
    ).toEqual([
      "Equipment Cap: its trigger Thorns fires on Hit, which the purpose Mender does not allow",
    ]);
  });

  it("refuses bad rules", () => {
    const head = { slot: EquipmentCategory.Head, stat: StatType.Armor, size };
    const bad = rules({
      jobs: [...rules().jobs, head],
      line_sizes: [],
      purposes: [
        rule(Purpose.Guardian),
        rule(Purpose.Guardian),
        { ...rule(Purpose.Mender), primary: [] },
      ],
    });
    expect(armourRulesProblems(bad)).toEqual([
      "Armour rules: the slot Head has two jobs",
      "Armour rules: the purpose Guardian has two rules",
      "Armour rules: the purpose Striker has no rule",
      "Armour rules: the purpose Arcanist has no rule",
      "Armour rules: the purpose Guardian draws the line Armor, which has no size in line_sizes",
      "Armour rules: the purpose Guardian draws the line Armor, which has no size in line_sizes",
      "Armour rules: the purpose Mender has no primary stat",
      "Armour rules: the purpose Mender draws the line Armor, which has no size in line_sizes",
    ]);
  });

  it("refuses rules missing a slot's job or sizing a stat twice", () => {
    const jobs = rules().jobs.filter(
      (job) =>
        job.slot !== EquipmentCategory.Feet &&
        job.slot !== EquipmentCategory.Hands,
    );
    expect(armourRulesProblems(rules({ jobs }))).toEqual([
      "Armour rules: the slot Hands has no job",
      "Armour rules: the slot Feet has no job",
    ]);
    const twice = rules({
      line_sizes: [...rules().line_sizes, ...rules().line_sizes],
    });
    expect(armourRulesProblems(twice)).toEqual([
      "Armour rules: the stat Armor has two sizes in line_sizes",
    ]);
  });

  it("reports duplicates in the order of their first occurrence, as fey-data does", () => {
    expect(
      armourPieceProblems(
        rules(),
        "Cap",
        piece([
          Purpose.Mender,
          Purpose.Guardian,
          Purpose.Guardian,
          Purpose.Mender,
        ]),
      ),
    ).toEqual([
      "Equipment Cap: it lists the purpose Mender twice",
      "Equipment Cap: it lists the purpose Guardian twice",
    ]);
  });

  it("refuses a Balance entity without armour rules, which fey-data cannot parse", () => {
    const f = emptyArmourFacts();
    collectArmourFacts(f, { type: "Balance", key: "Global", entity: {} });
    expect(armourProblems(f)).toEqual([
      "Balance Global: it has no armour rules",
    ]);
  });

  it("gathers the rules of the Balance entity and the pieces by key; no rules, nothing to check", () => {
    const f = emptyArmourFacts();
    collectArmourFacts(f, {
      type: "Equipment",
      key: "Belt",
      entity: { category: "Waist", purposes: [] },
    });
    expect(armourProblems(f)).toEqual([]);
    collectArmourFacts(f, {
      type: "Balance",
      key: "Global",
      entity: { armour: rules() },
    });
    expect(armourProblems(f)).toEqual([
      "Equipment Belt: it lists no purpose",
      "Equipment Belt: its slot Waist has no job in the armour rules",
    ]);
  });

  it.skipIf(!hasShippedData)("the shipped data passes the rule", () => {
    const dir = SHIPPED_JSON_DIR ?? "";
    const f = emptyArmourFacts();
    readdirSync(dir, { recursive: true, encoding: "utf8" })
      .filter((p) => p.endsWith(".json"))
      .forEach((p) =>
        collectArmourFacts(f, JSON.parse(readFileSync(join(dir, p), "utf8"))),
      );
    expect(f.rules).toBeDefined();
    // The rule is the check; the count only proves the shipped pieces were read.
    expect(Object.keys(f.pieces).length).toBeGreaterThan(0);
    expect(armourProblems(f)).toEqual([]);
  });
});
