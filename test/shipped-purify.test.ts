import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { SkillActionNodeType } from "@models/skill.types";
import { useSkillStore } from "@store/skill.store";
import { SHIPPED_JSON_DIR, hasShippedData, shippedTitle } from "@test-utils/shipped-data";

// Purify of the game data (fey-rs #49) through the editor: one Cleanse node on the selected ally,
// which survives the editor's own load and save.
describe.skipIf(!hasShippedData)(shippedTitle("Purify"), () => {
  it("opens and saves its Cleanse node", () => {
    const text = readFileSync(join(SHIPPED_JSON_DIR ?? "", "skill/purify.skill.json"), "utf8");
    useSkillStore.getState().importFromJson(text);
    const cleanses = useSkillStore
      .getState()
      .nodes.filter((n) => n.type === SkillActionNodeType.Cleanse);
    expect(cleanses).toHaveLength(1);
    expect(cleanses[0].data.target).toBe("Ally");
    const saved = JSON.stringify(JSON.parse(useSkillStore.getState().exportToJson()));
    expect(saved).toContain(
      "{\"type\":\"Cleanse\",\"name\":\"Cleanse\",\"target_mechanic\":{\"type\":\"Selected\"},\"target\":\"Ally\"}",
    );
  });
});
