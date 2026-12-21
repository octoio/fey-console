import { afterEach, expect, it } from "vitest";
import { SkillPropertiesSection } from "@components/skill-form/skill-properties-section";
import { useSkillStore } from "@store/skill.store";
import { fireEvent, render, screen } from "@testing-library/react";
import { scanFolderForEntities } from "@utils/entity-scanner";
import { skillSaveProblem } from "@utils/release-status";

const reference = (type: string, key: string) => ({
  owner: "Octoio", type, key, version: 2, id: `Octoio:${type}:${key}:2`,
});
const marker = reference("Status", "Rhythm");
const cast = reference("Skill", "Renamed");
const other = reference("Skill", "Other");
const trigger = {
  key: "chain", on: "StatusApplied", status: marker, min_stacks: 3, chance: 1, cooldown: 0,
  label_skill: other, effects: [
    { skill: other, card_combo: false }, { status: { dispel: true } },
    { skill: cast, exclude_other: true, future: 42 },
  ],
};
const root = { type: "Status", name: "Apply", status_effect: { status: marker } };
function text(triggers: unknown, execution_root: unknown = root) {
  const base = useSkillStore.getInitialState().skillData!;
  return JSON.stringify({ ...base, entity: { ...base.entity, execution_root, triggers } });
}

afterEach(() => {
  useSkillStore.setState(useSkillStore.getInitialState());
});

it("marks the selected cast across reorder and round trip without changing sibling payloads", () => {
  const store = useSkillStore.getState();
  const unrelated = { ...trigger, key: "other", effects: [{ skill: cast }] };
  store.importFromJson(text([unrelated, trigger]));
  store.updateEffort(true);
  expect(JSON.parse(store.exportToJson()).entity.triggers).toEqual([unrelated, trigger]);
  const view = render(<SkillPropertiesSection />);
  const name = /chain.*Rhythm:2.*3.*Renamed:2/;
  fireEvent.click(screen.getByRole("switch", { name }));
  const marked = { ...trigger.effects[2], card_combo: true };
  expect(JSON.parse(store.exportToJson()).entity.triggers).toEqual([
    unrelated, { ...trigger, effects: [...trigger.effects.slice(0, 2), marked] },
  ]);
  view.unmount();
  store.importFromJson(text([{ ...trigger, effects: [marked, ...trigger.effects.slice(0, 2)] }]));
  render(<SkillPropertiesSection />);
  const toggle = screen.getByRole("switch", { name });
  expect(toggle.getAttribute("aria-checked")).toBe("true");
  fireEvent.click(toggle);
  expect(JSON.parse(store.exportToJson()).entity.triggers[0].effects[0]).toEqual({ ...marked, card_combo: false });
});

const hit = { type: "Hit", hit_effect: {}, combo_summary: true };
const claim = { skill: cast, card_combo: true };
async function problem(triggers: unknown, hits: unknown[] = [hit], ownerRoot = root, stale = false) {
  const files = [
    { ...cast, path: "renamed.skill.json", entity: { execution_root: { type: "Requirement", child: { type: "Parallel", children: hits } } } },
    { ...marker, path: "rhythm.status.json", entity: {} },
  ];
  const directory = {
    async *values() {
      for (const file of files) yield { kind: "file", name: file.path };
    },
    async getFileHandle(path: string) {
      const file = files.find((f) => f.path === path);
      if (!file) throw new DOMException("missing", "NotFoundError");
      return { getFile: async () => ({ text: async () => JSON.stringify(file) }) };
    },
  } as unknown as FileSystemDirectoryHandle;
  const { comboFiles } = await scanFolderForEntities("test", directory);
  if (stale) Object.assign(files[0], other);
  return skillSaveProblem(directory, "new.skill.json", text(triggers, ownerRoot), [], comboFiles);
}

it("resolves the marked cast and summary after decoys, leaving absent and false alone", async () => {
  expect(await problem([{ ...trigger, effects: [...trigger.effects, claim] }], [{ type: "Hit" }, hit])).toBeUndefined();
  expect(await problem([trigger])).toBeUndefined();
});

it.each([
  { effects: [{ skill: cast, card_combo: "false" }] }, { effects: [{ card_combo: null }] },
  { effects: [{ status: {}, card_combo: true }] }, { effects: [{ ...claim, hit: {} }] },
  { effects: [{ ...claim, skill: other }] }, { effects: [{ ...claim, skill: { ...cast, version: 1 } }] },
  { status: undefined }, { status: reference("Status", "Missing") }, { on: "Hit" },
  { min_stacks: 0 }, { min_stacks: 1.5 }, { effects: [claim, claim] },
])("rejects invalid card_combo claims in the JSON pane %j", async (patch) => {
  expect(await problem([{ ...trigger, effects: [claim], ...patch }])).toMatch(/card_combo/);
});

it("requires the applied marker and exactly one summary Hit", async () => {
  const triggers = [{ ...trigger, effects: [claim] }];
  expect(await problem(triggers, [hit], root, true)).toMatch(/card_combo/);
  expect(await problem(triggers, [])).toMatch(/card_combo/);
  expect(await problem(triggers, [hit, hit])).toMatch(/card_combo/);
  expect(await problem(triggers, [{ ...hit, type: "Status" }])).toMatch(/card_combo/);
  expect(await problem(triggers, [hit], { ...root, status_effect: { status: other } })).toMatch(/card_combo/);
});
