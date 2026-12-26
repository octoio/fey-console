import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { ALL_ACHIEVEMENT_TYPES } from "@models/achievement.types";
import { ALL_GENERATOR_KINDS } from "@models/generator.types";
import { ALL_PROJECTILE_TYPES } from "@models/projectile.types";
import { ALL_QUEST_ACTION_TYPES, ALL_QUEST_DIFFICULTY_TYPES, ALL_QUEST_ORIGINS } from "@models/quest.types";
import { SkillActionNodeType } from "@models/skill.types";
import { ALL_GATE_OPENINGS, ALL_STAGE_THEMES } from "@models/stage.types";
import { ALL_STATUS_EFFECT_MECHANIC_TYPES } from "@models/status.types";
import { ALL_TRIGGER_ONS, ALL_TRIGGER_RELATIONS } from "@models/trigger.types";
import { GENERATOR_ATD, generatorAtdTitle, hasGeneratorAtd } from "@test-utils/shipped-data";

// The variants of `type <name> = [ A | B ]` in an ATD file, comments left out
const variants = (file: string, name: string): string[] => {
  const block = new RegExp(`type ${name} =\\s*\\[([^\\]]*)\\]`).exec(readFileSync(file, "utf8"));
  expect(block).not.toBeNull();
  const code = block![1].replace(/\(\*[\s\S]*?\*\)/g, "");
  return [...code.matchAll(/\b([A-Z]\w*)\b/g)].map((m) => m[1]);
};

describe.skipIf(!hasGeneratorAtd)("enums offer exactly the ATD variants", () => {
  it(generatorAtdTitle("generator_kind (Crypt, Forest, Swamp)"), () => {
    expect([...ALL_GENERATOR_KINDS].sort()).toEqual(variants(GENERATOR_ATD!, "generator_kind").sort());
  });

  it(generatorAtdTitle("gate_opening"), () => {
    const stageAtd = join(dirname(GENERATOR_ATD!), "stage.atd");
    expect([...ALL_GATE_OPENINGS].sort()).toEqual(variants(stageAtd, "gate_opening").sort());
  });

  const atd = (file: string) => join(dirname(GENERATOR_ATD!), file);

  it(generatorAtdTitle("stage_theme"), () => {
    expect([...ALL_STAGE_THEMES].sort()).toEqual(variants(atd("stage.atd"), "stage_theme").sort());
  });

  it(generatorAtdTitle("achievement_type"), () => {
    expect([...ALL_ACHIEVEMENT_TYPES].sort()).toEqual(variants(atd("achievement.atd"), "achievement_type").sort());
  });

  it(generatorAtdTitle("quest_origin"), () => {
    expect([...ALL_QUEST_ORIGINS].sort()).toEqual(variants(atd("quest.atd"), "quest_origin").sort());
  });

  it(generatorAtdTitle("quest_difficulty_type"), () => {
    expect([...ALL_QUEST_DIFFICULTY_TYPES].sort()).toEqual(
      variants(atd("quest.atd"), "quest_difficulty_type").sort(),
    );
  });
});

// The console covers more than one branch of the schema, so it may hold more than the checkout read
// here; it may never hold less.
describe.skipIf(!hasGeneratorAtd)("enums cover every ATD variant", () => {
  it.each([
    ["skill.atd", "skill_action_node_type", Object.values(SkillActionNodeType)],
    ["quest.atd", "quest_action_type", ALL_QUEST_ACTION_TYPES],
    ["projectile.atd", "projectile_type", ALL_PROJECTILE_TYPES],
    ["status.atd", "status_effect_mechanic_type", ALL_STATUS_EFFECT_MECHANIC_TYPES],
    ["trigger.atd", "trigger_on", ALL_TRIGGER_ONS],
    ["trigger.atd", "trigger_relation", ALL_TRIGGER_RELATIONS],
  ])(generatorAtdTitle("%s %s"), (file, name, offered) => {
    const schema = variants(join(dirname(GENERATOR_ATD!), file), name);
    expect(offered).toEqual(expect.arrayContaining(schema));
  });
});
