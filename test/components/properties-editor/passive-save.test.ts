import { expect, it } from "vitest";
import { checkItem, checkStatusSave, parsePropertiesFile } from "@components/properties-editor/properties-file";
import type { StatusEntityDefinition } from "@models/status.types";

const trigger = { key: "bonus", on: "Hit", own_basic_attack: true, text: "A bonus", effects: [{ gold: 1 }] };
const weapon = (triggers: object[]) => parsePropertiesFile(JSON.stringify({
  type: "Weapon", entity: { hand: "MainHand", triggers },
}));

it("stops invalid item triggers before writing", () => {
  expect(() => checkItem(weapon([trigger]))).not.toThrow();
  for (const bad of [{ text: " " }, { own_basic_attack: undefined }, { by_applier: true }, { key: "" },
    { effects: [{ hit: {}, imbued: true }] }, { effects: [{ gold: 1, card_combo: true }] }])
    expect(() => checkItem(weapon([{ ...trigger, ...bad }]))).toThrow();
  expect(() => checkItem(weapon([trigger, trigger]))).toThrow();
});

it("checks charges, independent elements and status triggers before writing", async () => {
  const save = (entity: object) => checkStatusSave({} as FileSystemDirectoryHandle, [], "copy", {
    type: "Status", id: "test", key: "Copy", entity,
  } as StatusEntityDefinition);
  const invalid = [
    { mechanic: { type: "Charge", spend_on: "Full" }, stack: { size: 5 } },
    { mechanic: { type: "Charge", spend_on: "Skill" }, triggers: [trigger] },
    { mechanic: { type: "ElementPower" }, stack: { size: 5 } },
    { mechanic: { type: "Control", mode: "Dominate" } },
    { mechanic: { type: "Shield" }, triggers: [trigger] },
    { mechanic: { type: "Shield" }, triggers: [{ ...trigger, text: undefined }, { ...trigger, text: undefined }] },
    { mechanic: { type: "Shield" }, keeps_through_death: true },
    { mechanic: { type: "Charge", spend_on: "Skill" }, fixed_strength: true },
  ];
  const acceptable = [
    { mechanic: { type: "Charge", spend_on: "Skill" }, stack: { size: 3 } },
    { mechanic: { type: "Charge", spend_on: "Full" }, stack: { size: 5 }, triggers: [{ ...trigger, text: undefined }] },
    { mechanic: { type: "ElementPower" }, stack: { size: 5, full_stack: "ReplaceOldest" } },
  ];
  await Promise.all(invalid.map((entity) => expect(save(entity)).rejects.toThrow()));
  await Promise.all(acceptable.map((entity) => expect(save(entity)).resolves.toBeUndefined()));
});
