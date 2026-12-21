import { App } from "antd";
import { afterEach, expect, expectTypeOf, it, vi } from "vitest";
import { PropertiesEditor } from "@components/properties-editor";
import { SkillPropertiesSection } from "@components/skill-form/skill-properties-section";
import { useFileOperations } from "@hooks/use-file-operations";
import type { Character } from "@models/character.types";
import { EntityType } from "@models/common.types";
import { WeaponCategory } from "@models/weapon.types";
import { useSkillStore } from "@store/skill.store";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { scanFolderForEntities } from "@utils/entity-scanner";
import { fileUtils } from "@utils/file-utils";

const ref = { owner: "Octoio", type: EntityType.Status, key: "Renamed", version: 2, id: "Octoio:Status:Renamed:2" };
const control = { ...ref, entity: { mechanic: { type: "Control", mode: "Dominate" } } };
const decoy = { ...control, version: 1, id: "Octoio:Status:Renamed:1", entity: { mechanic: { type: "Control", mode: "Shuffle" } } };
const skill = (target: unknown) => JSON.stringify({
  ...useSkillStore.getInitialState().skillData, key: "Shortcut", id: "Octoio:Skill:Shortcut:1",
  entity: { ...useSkillStore.getInitialState().skillData?.entity, future: 42, releases_status: target },
});

function folder(target: unknown, overrides: Record<string, string> = {}) {
  const files: Record<string, string> = {
    "shortcut.skill.json": skill(target),
    "decoy.status.json": JSON.stringify(decoy),
    "actual.status.json": JSON.stringify(control),
    ...overrides,
  };
  return {
    async *values() {
      for (const name of Object.keys(files)) yield { name, kind: "file" };
    },
    async getFileHandle(name: string) {
      if (!(name in files)) throw new DOMException("missing", "NotFoundError");
      return {
        getFile: async () => ({ text: async () => files[name] }),
        createWritable: async () => ({
          write: async (text: string) => { files[name] = text; },
          close: async () => undefined,
        }),
      };
    },
  } as unknown as FileSystemDirectoryHandle;
}

afterEach(() => {
  if (vi.isMockFunction(fileUtils.readFile)) fileUtils.readFile.mockRestore();
  if (vi.isMockFunction(fileUtils.writeFile)) fileUtils.writeFile.mockRestore();
  useSkillStore.setState(useSkillStore.getInitialState());
});

function weaponFolder() {
  const slash = { type: "Skill", owner: "Octoio", key: "Slash", version: 1, id: "Octoio:Skill:Slash:1" };
  const weapon = { type: "Weapon", owner: "Octoio", key: "Falchion", version: 1, id: "Octoio:Weapon:Falchion:1",
    entity: { basic_attack: slash } };
  const text = (timing: object, action = { type: "Hit" }) => JSON.stringify({
    ...slash,
    entity: { ...timing, execution_root: { type: "Requirement", child: {
      type: "Sequence", loop: 1, children: [{ type: "Parallel", loop: 1, children: [action] }],
    } } },
  });
  const directory = folder(null, {
    "blade.weapon.json": JSON.stringify(weapon),
    "renamed.skill.json": text({ attack_timing: { type: "Strike" }, hit_delay: 0.2 }),
  });
  return { directory, text };
}

it.each([{}, { attack_timing: { type: "FirstEffectFor", weapon: "Bow" } }])(
  "requires Strike on direct weapon hits for export and Save As with %j", async (timing) => {
    const { directory, text } = weaponFolder();
    const { manaFacts } = await scanFolderForEntities("test", directory);
    const store = useSkillStore.getState();
    store.setManaFacts(manaFacts);
    store.importFromJson(text(timing));
    expect(() => store.exportToJson()).toThrow(/Strike.*hit_delay/);
    const write = vi.spyOn(fileUtils, "writeFile").mockResolvedValue();
    const error = vi.fn();
    const { result, rerender } = renderHook((input: string) =>
      useFileOperations(directory, input, vi.fn(), error), { initialProps: text(timing) });
    const expectBlocked = async (path: string) => {
      error.mockClear();
      act(() => result.current.setDestinationFile(path));
      await act(() => result.current.handleSaveToFile());
      expect(error).toHaveBeenLastCalledWith(expect.stringMatching(/Strike.*hit_delay/));
      expect(write).not.toHaveBeenCalled();
    };
    await expectBlocked("renamed.skill.json");
    await expectBlocked("copy.skill.json");
    const repaired = text({ attack_timing: { type: "Strike" }, hit_delay: 0.2 });
    rerender(repaired);
    await act(() => result.current.handleSaveToFile());
    expect(write).toHaveBeenCalledWith(directory, "copy.skill.json", repaired);

    const projectile = text(timing, { type: "Projectile" });
    act(() => { store.importFromJson(projectile); });
    act(() => { expect(JSON.parse(store.exportToJson())).toEqual(JSON.parse(projectile)); });
    rerender(projectile);
    await act(() => result.current.handleSaveToFile());
    expect(write).toHaveBeenLastCalledWith(directory, "copy.skill.json", projectile);
  },
);

it.each(["skill-only", "partial", "full"])(
  "protects authored Strike timing with a %s scan without restricting standalone hits", async (scan) => {
    const { text } = weaponFolder();
    const strike = text({ attack_timing: { type: "Strike" }, hit_delay: 0.2 });
    const files: Record<string, string> = { "renamed.skill.json": strike };
    if (scan !== "skill-only") {
      files["other.weapon.json"] = JSON.stringify({
        type: "Weapon", owner: "Octoio", key: "Other", version: 1, id: "Octoio:Weapon:Other:1",
        entity: { basic_attack: { type: "Skill", owner: "Octoio", key: "Other", version: 1, id: "Octoio:Skill:Other:1" } },
      });
    }
    if (scan === "partial") files["broken.weapon.json"] = "{";
    const directory = folder(null, files);
    const { manaFacts } = await scanFolderForEntities("test", directory);
    const complete = scan === "full";
    expect(manaFacts.weaponScanComplete).toBe(complete);
    const store = useSkillStore.getState();
    store.setManaFacts(manaFacts);
    store.importFromJson(strike);
    store.updateSkillEntity((entity) => ({ ...entity, attack_timing: undefined, hit_delay: undefined }));
    if (complete) expect(() => store.exportToJson()).not.toThrow();
    else expect(() => store.exportToJson()).toThrow(/full data folder/i);

    const write = vi.spyOn(fileUtils, "writeFile").mockResolvedValue();
    const error = vi.fn();
    const { result, rerender } = renderHook((input: string) =>
      useFileOperations(directory, input, vi.fn(), error), { initialProps: text({}) });
    act(() => result.current.setDestinationFile("copy.skill.json"));
    await act(() => result.current.handleSaveToFile());
    expect(write).toHaveBeenCalledTimes(complete ? 1 : 0);
    const standalone = JSON.stringify({ ...JSON.parse(text({})), id: "Octoio:Skill:New:1", key: "New" });
    act(() => {
      store.importFromJson(standalone);
      expect(JSON.parse(store.exportToJson())).toEqual(JSON.parse(standalone));
    });
    rerender(standalone);
    await act(() => result.current.handleSaveToFile());
    expect(write).toHaveBeenCalledWith(directory, "copy.skill.json", standalone);
    write.mockClear();
    act(() => result.current.setDestinationFile("renamed.skill.json"));
    await act(() => result.current.handleSaveToFile());
    expect(write).toHaveBeenCalledTimes(complete ? 1 : 0);
    if (!complete) expect(error).toHaveBeenLastCalledWith(expect.stringMatching(/full data folder/i));
    rerender(text({}, { type: "Projectile" }));
    await act(() => result.current.handleSaveToFile());
    expect(write).toHaveBeenLastCalledWith(directory, "renamed.skill.json", text({}, { type: "Projectile" }));
  },
);

it("keeps a standalone imported Strike until weapon validation is available", () => {
  const { text } = weaponFolder();
  const store = useSkillStore.getState();
  store.importFromJson(text({ attack_timing: { type: "Strike" }, hit_delay: 0.2 }));
  store.updateSkillEntity((entity) => ({
    ...entity, attack_timing: { type: "FirstEffectFor", weapon: WeaponCategory.Bow }, hit_delay: undefined,
  }));
  expect(() => store.exportToJson()).toThrow(/full data folder/i);
});

it("checks the picked folder and protects a weapon attack from a different skill id", async () => {
  const { directory, text } = weaponFolder();
  const pick = vi.spyOn(fileUtils, "requestDirectoryHandle").mockResolvedValue(directory);
  const write = vi.spyOn(fileUtils, "writeFile").mockResolvedValue();
  const error = vi.fn();
  try {
    const { result, rerender } = renderHook((input: string) =>
      useFileOperations(null, input, vi.fn(), error), { initialProps: text({}) });
    act(() => result.current.setDestinationFile("renamed.skill.json"));
    await act(() => result.current.handleSaveToFile());
    expect(error).toHaveBeenCalledWith(expect.stringMatching(/Strike.*hit_delay/));
    rerender(skill(null));
    await act(() => result.current.handleSaveToFile());
    expect(error).toHaveBeenLastCalledWith(expect.stringContaining("weapon"));
    expect(write).not.toHaveBeenCalled();
  } finally {
    pick.mockRestore();
  }
});

it("picks the renamed Dominate by identity and clears the shortcut", async () => {
  const { dominateStatuses, releaseProblems } = await scanFolderForEntities("test", folder(ref));
  expect(releaseProblems).toEqual([]);
  expect(dominateStatuses.map((s) => s.reference)).toEqual([ref]);
  useSkillStore.setState({ dominateStatuses });
  const store = useSkillStore.getState();
  store.importFromJson(skill(undefined));
  const { unmount } = render(<SkillPropertiesSection />);
  fireEvent.mouseDown(screen.getByRole("combobox", { name: "Release status" }));
  fireEvent.click(await screen.findByText(ref.id, { selector: ".ant-select-item-option-content" }));
  act(() => { expect(JSON.parse(store.exportToJson()).entity.releases_status).toEqual(ref); });
  fireEvent.mouseDown(document.querySelector(".ant-select-clear")!);
  unmount();
  expect(JSON.parse(store.exportToJson()).entity).not.toHaveProperty("releases_status");
});

it.each([undefined, null, { ...ref, future: true }])("keeps %j across an unrelated skill edit", (target) => {
  const store = useSkillStore.getState();
  store.importFromJson(skill(target));
  store.updateEffort(true);
  const entity = JSON.parse(store.exportToJson()).entity;
  expect(entity.future).toBe(42);
  expect(entity.releases_status).toEqual(target);
  expect("releases_status" in entity).toBe(target !== undefined);
});

it.each([decoy, {}, { ...ref, type: "Skill" }, { ...ref, key: "Old" }, { ...ref, version: 1 },
  { ...ref, owner: "Other" }, { ...ref, id: "missing" }])("reports an invalid release %j", async (target) => {
  const result = await scanFolderForEntities("test", folder(target));
  expect(result.releaseProblems).toEqual([expect.stringMatching(/Shortcut.*releases_status/)]);
});

it.each([
  undefined,
  decoy,
  { ...control, type: "Skill" },
  { ...control, entity: decoy.entity },
  { ...control, entity: { mechanic: { type: "CrowdControl", mode: "Dominate" } } },
  control,
])(
  "rechecks the scanned target on save against %j", async (current) => {
    const directory = folder(ref);
    const { dominateStatuses } = await scanFolderForEntities("test", directory);
    useSkillStore.setState({ dominateStatuses });
    const read = vi.spyOn(fileUtils, "readFile");
    read.mockImplementation(async (_, path) => {
      if (path === "shortcut.skill.json") return skill(ref);
      if (!current) throw new Error("deleted");
      return JSON.stringify(current);
    });
    const write = vi.spyOn(fileUtils, "writeFile").mockResolvedValue();
    const error = vi.fn();
    const { result } = renderHook(() => useFileOperations(directory, skill(ref), vi.fn(), error));
    act(() => result.current.setSelectedFile("shortcut.skill.json"));
    await act(() => result.current.handleSaveToFile());
    expect(read).toHaveBeenCalledWith(directory, "actual.status.json");
    expect(write).toHaveBeenCalledTimes(current === control ? 1 : 0);
    if (current !== control) expect(error).toHaveBeenCalledWith(expect.stringContaining("releases_status"));
  },
);

it.each([
  ["actual.status.json", skill(ref)],
  ["ACTUAL.STATUS.JSON", skill(null)],
  ["shortcut.skill.json", JSON.stringify(decoy)],
  ["new.skill.json", JSON.stringify({ entity: {} })],
  ["new.skill.json", JSON.stringify({ type: "Skill" })],
  ["alias.skill.json", skill(ref)],
  ["broken.skill.json", skill(null)],
  ["SELF.skill.json", skill(ref)],
  ["new.skill.json", skill(ref)],
])("protects the skill destination %s for %s", async (path, text) => {
  const directory = folder(ref, {
    "alias.skill.json": skill(null),
    "self.skill.json": JSON.stringify(control),
  });
  const { dominateStatuses } = await scanFolderForEntities("test", directory);
  if (path === "broken.skill.json") vi.spyOn(fileUtils, "readFile").mockResolvedValue("{");
  if (path === "alias.skill.json") {
    const read = fileUtils.readFile;
    vi.spyOn(fileUtils, "readFile").mockImplementation((dir, file) =>
      file === path ? Promise.resolve(JSON.stringify(decoy)) : read(dir, file));
  }
  useSkillStore.setState({ dominateStatuses });
  const write = vi.spyOn(fileUtils, "writeFile").mockResolvedValue();
  const error = vi.fn();
  const { result } = renderHook(() => useFileOperations(directory, text, vi.fn(), error));
  act(() => result.current.setDestinationFile(path));
  await act(() => result.current.handleSaveToFile());
  if (path === "new.skill.json" && text === skill(ref))
    expect(write).toHaveBeenCalledWith(directory, path, text);
  else {
    expect(write).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalled();
  }
});

async function openProperties(path: string, definition: object, label: string) {
  const directory = folder(null, { [path]: JSON.stringify(definition) });
  const { entities, files, shellStatuses } = await scanFolderForEntities("test", directory);
  const write = vi.spyOn(fileUtils, "writeFile");
  render(<App><PropertiesEditor directoryHandle={directory} files={files}
    entityReferences={entities} shellStatuses={shellStatuses} /></App>);
  fireEvent.mouseDown(screen.getByRole("combobox", { name: "Properties file" }));
  fireEvent.click(await screen.findByText(path, { selector: ".ant-select-item-option-content" }));
  await screen.findByLabelText(label, { selector: "input" });
  return write;
}

async function openStatus(entity: object) {
  return openProperties("actual.status.json", { ...ref, entity }, "duration (s)");
}

it("refuses malformed enrage_badge until explicitly repaired and preserves siblings", async () => {
  const entity = { ...control.entity, fixed_strength: false, future: null };
  const write = await openStatus({ ...entity, enrage_badge: "false" });
  const save = screen.getByRole("button", { name: "Save" });
  fireEvent.click(save);
  expect(await screen.findByText(/enrage_badge must/)).toBeInTheDocument();
  expect(write).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Clear invalid enrage badge" }));
  fireEvent.click(save);
  await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
  expect(JSON.parse(write.mock.calls[0][2])).toEqual({ ...ref, entity });
});

it("rechecks changed skill references before saving a non-Dominate status", async () => {
  const write = await openStatus(decoy.entity);
  const read = fileUtils.readFile;
  let target: unknown = ref;
  vi.spyOn(fileUtils, "readFile").mockImplementation((directory, path) =>
    path === "shortcut.skill.json" ? Promise.resolve(skill(target)) : read(directory, path));
  const save = screen.getByRole("button", { name: "Save" });
  fireEvent.click(save);
  expect(await screen.findByText(/shortcut.skill.json.*releases_status/)).toBeInTheDocument();
  expect(write).not.toHaveBeenCalled();
  target = null;
  fireEvent.click(save);
  await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
});

it("does not overwrite a status replaced after opening Properties", async () => {
  const write = await openStatus(control.entity);
  const read = fileUtils.readFile;
  vi.spyOn(fileUtils, "readFile").mockImplementation((directory, path) =>
    path === "actual.status.json" ? Promise.resolve(JSON.stringify(decoy)) : read(directory, path));
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByText(/actual.status.json.*changed/)).toBeInTheDocument();
  expect(write).not.toHaveBeenCalled();
});

it("preserves a same-ID Dominate edit made after opening Shuffle", async () => {
  const write = await openStatus(decoy.entity);
  vi.spyOn(fileUtils, "readFile").mockImplementation(async (_, path) =>
    path === "actual.status.json" ? JSON.stringify(control) : skill(null));
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByText(/actual.status.json.*changed/)).toBeInTheDocument();
  expect(write).not.toHaveBeenCalled();
});

it("refreshes the status snapshot after a successful write", async () => {
  const write = await openStatus(control.entity);
  const read = fileUtils.readFile;
  vi.spyOn(fileUtils, "readFile").mockImplementation((dir, path) =>
    path === "actual.status.json" && write.mock.calls.length
      ? Promise.resolve(write.mock.calls[0][2]) : read(dir, path));
  const toggleAndSave = async (count: number) => {
    fireEvent.click(screen.getByLabelText("enrage badge"));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(write).toHaveBeenCalledTimes(count));
  };
  await toggleAndSave(1);
  await toggleAndSave(2);
});

async function pickChoice(label: string, choice: string) {
  fireEvent.mouseDown(screen.getByRole("combobox", { name: label }));
  fireEvent.click(await screen.findByText(choice, { selector: ".ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option-content" }));
}

function clearChoice(label: string) {
  const select = screen.getByRole("combobox", { name: label }).closest(".ant-select")!;
  fireEvent.mouseDown(select.querySelector(".ant-select-clear")!);
}

it("authors skill icons and clears overrides without changing other fields", async () => {
  const store = useSkillStore.getState();
  const original = JSON.parse(skill(null));
  original.entity.icon_element = null;
  store.importFromJson(JSON.stringify(original));
  store.updateEffort(true);
  const entity = () => useSkillStore.getState().skillData!.entity;
  expect(entity().icon_element).toBeNull();
  expect(entity()).not.toHaveProperty("icon_glyph");
  render(<SkillPropertiesSection />);
  await pickChoice("Icon glyph", "Bolt");
  await pickChoice("Icon element", "Frost");
  await pickChoice("Icon weapon", "Bow");
  expect(entity()).toMatchObject({ icon_glyph: "Bolt", icon_element: "Frost", icon_weapon: "Bow", future: 42 });
  const directory = folder(null);
  const write = vi.spyOn(fileUtils, "writeFile").mockResolvedValue();
  let text = "";
  act(() => { text = store.exportToJson(); });
  const { result } = renderHook(() => useFileOperations(directory, text, vi.fn(), vi.fn()));
  act(() => result.current.setSelectedFile("shortcut.skill.json"));
  await act(() => result.current.handleSaveToFile());
  expect(JSON.parse(write.mock.calls[0][2]).entity).toEqual(entity());
  for (const label of ["Icon glyph", "Icon element", "Icon weapon"]) clearChoice(label);
  for (const key of ["icon_glyph", "icon_element", "icon_weapon"]) expect(entity()).not.toHaveProperty(key);
});

it.each([
  { icon_glyph: ["Bolt"] }, { icon_element: "Ward" }, { icon_weapon: {} },
  { attack_timing: "Cast" }, { attack_timing: { type: "Cast" } }, { attack_timing: { type: "Future" } },
  { attack_timing: { type: "FirstEffectFor" } }, { attack_timing: { type: "FirstEffectFor", weapon: "Stick" } },
  { clamp_cursor: 1 }, { vfx: [] }, { vfx: { show_all_links: "false" } },
  { vfx: { release: "Bad" } }, { vfx: { release: 42 } }, { vfx: { release: "" } },
  { vfx: { triggered_release: true } }, { vfx: { triggered_release: { mirror: 0 } } },
  ...[0, -1, "1"].map((duration_scale) => ({ vfx: { triggered_release: { duration_scale } } })),
  { fallback_clip: "" }, { fallback_clip: ["roar"] }, { fallback_clip: false },
])(
  "blocks malformed skill JSON %j", async (patch) => {
    const definition = JSON.parse(skill(null));
    Object.assign(definition.entity, patch);
    const directory = folder(null);
    const write = vi.spyOn(fileUtils, "writeFile").mockResolvedValue();
    const error = vi.fn();
    const { result } = renderHook(() => useFileOperations(directory, JSON.stringify(definition), vi.fn(), error));
    act(() => result.current.setSelectedFile("shortcut.skill.json"));
    await act(() => result.current.handleSaveToFile());
    expect(write).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith(expect.stringContaining(Object.keys(patch)[0]));
  },
);

it("preserves null and false on unrelated status edits and clears icon overrides", async () => {
  const base = { ...control.entity, future: 42, fixed_strength: true };
  const write = await openStatus({ ...control.entity, future: 42, icon_glyph: null, icon_harmful: false });
  const read = fileUtils.readFile;
  vi.spyOn(fileUtils, "readFile").mockImplementation((dir, path) =>
    path === "actual.status.json" && write.mock.calls.length
      ? Promise.resolve(write.mock.calls.at(-1)![2]) : read(dir, path));
  const save = async (expected: object) => {
    const index = write.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(write).toHaveBeenCalledTimes(index + 1));
    expect(JSON.parse(write.mock.calls[index][2]).entity).toEqual(expected);
  };
  fireEvent.click(screen.getByLabelText("fixed strength"));
  await save({ ...base, icon_glyph: null, icon_harmful: false });
  await pickChoice("Icon glyph", "Cross");
  await pickChoice("Icon harmful", "Yes");
  await save({ ...base, icon_glyph: "Cross", icon_harmful: true });
  await pickChoice("Icon harmful", "No");
  await save({ ...base, icon_glyph: "Cross", icon_harmful: false });
  clearChoice("Icon glyph");
  clearChoice("Icon harmful");
  await save(base);
});

it("requires explicit repair of malformed status icons", async () => {
  const write = await openStatus({ ...control.entity, icon_harmful: "false", icon_glyph: {} });
  const save = screen.getByRole("button", { name: "Save" });
  fireEvent.click(save);
  expect(await screen.findByText(/icon_glyph must/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Clear invalid icon_glyph" }));
  fireEvent.click(save);
  expect(await screen.findByText(/icon_harmful must/)).toBeInTheDocument();
  expect(write).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Clear invalid icon_harmful" }));
  fireEvent.click(save);
  await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
  expect(JSON.parse(write.mock.calls[0][2]).entity).toEqual(control.entity);
});

it.each([undefined, null, "roar", {}])("round-trips and repairs fallback_clip %j", (fallback_clip) => {
  const store = useSkillStore.getState();
  const original = JSON.parse(skill(null));
  original.entity.fallback_clip = fallback_clip;
  store.importFromJson(JSON.stringify(original));
  store.updateEffort(true);
  const entity = () => JSON.parse(store.exportToJson()).entity;
  expect(entity().fallback_clip).toEqual(fallback_clip);
  expect("fallback_clip" in entity()).toBe(fallback_clip !== undefined);
  render(<SkillPropertiesSection />);
  if (fallback_clip && typeof fallback_clip !== "string")
    fireEvent.click(screen.getByRole("button", { name: "Clear invalid fallback_clip" }));
  const input = screen.getByLabelText("Fallback clip");
  fireEvent.change(input, { target: { value: "shout" } });
  act(() => { expect(entity()).toMatchObject({ fallback_clip: "shout", future: 42 }); });
  fireEvent.change(input, { target: { value: "" } });
  act(() => { expect(entity()).not.toHaveProperty("fallback_clip"); });
});

it.each([undefined, null, {}, "lp-rat"])("keeps model_key %j independent of family", async (model_key) => {
  const entity = { model_key, step_body: null, model_family: "rat", structure: true, future: 42 };
  const write = await openProperties("rat.character.json", {
    ...ref, type: EntityType.Character, key: "Rat", id: "Octoio:Character:Rat:2", entity,
  }, "model family");
  const save = screen.getByRole("button", { name: "Save" });
  const checkSave = async (key?: unknown) => {
    const index = write.mock.calls.length;
    fireEvent.click(save);
    await waitFor(() => expect(write).toHaveBeenCalledTimes(index + 1));
    expect(JSON.parse(write.mock.calls[index][2]).entity).toStrictEqual(
      JSON.parse(JSON.stringify({ ...entity, model_family: "wolf", model_key: key })));
  };
  fireEvent.change(screen.getByLabelText("model family"), { target: { value: "wolf" } });
  if (model_key && typeof model_key !== "string") {
    fireEvent.click(save);
    expect(await screen.findByText(/model_key must/)).toBeInTheDocument();
    expect(write).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Clear invalid model_key" }));
  } else await checkSave(model_key);
  const input = screen.getByLabelText("model key");
  fireEvent.change(input, { target: { value: "lp-wolf.2_a" } });
  await checkSave("lp-wolf.2_a");
  fireEvent.change(input, { target: { value: "" } });
  await checkSave();
});

const legacySounds = {
  foot_step_sound: { ...ref, type: EntityType.Sound, key: "Step", id: "Octoio:Sound:Step:2" },
  hit_sound: { ...ref, type: EntityType.Sound, key: "Hit", id: "Octoio:Sound:Hit:2" },
};

it.each([{}, legacySounds])("edits step_body without changing legacy sound keys %j", async (sounds) => {
  expectTypeOf<Extract<keyof Character, keyof typeof legacySounds>>().toBeNever();
  const entity = { structure: true, future: 42, ...sounds };
  const write = await openProperties("rat.character.json", {
    ...ref, type: EntityType.Character, key: "Rat", id: "Octoio:Character:Rat:2", entity,
  }, "model family");
  await pickChoice("Step body", "Light");
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
  expect(JSON.parse(write.mock.calls[0][2]).entity).toStrictEqual({ ...entity, step_body: "Light" });
});

it.each([
  [EntityType.Sound, "family", "Sound family", "Vocal"],
  [EntityType.Sound, "suppress_generic", "Suppress generic", "No"],
  [EntityType.Character, "step_body", "Step body", "Skeleton"],
] as const)("repairs, sets and clears %s %s", async (type, field, label, choice) => {
  const base = type === EntityType.Sound ? { future: 42, volume: 1 } : { future: 42, structure: true };
  const write = await openProperties(`slime.${type.toLowerCase()}.json`, {
    ...ref, type, key: "Slime", id: `Octoio:${type}:Slime:2`, entity: { ...base, [field]: field === "suppress_generic" ? "false" : {} },
  }, type === EntityType.Character ? "model family" : field === "family" ? "Suppress generic" : "Sound family");
  const save = screen.getByRole("button", { name: "Save" });
  fireEvent.click(save);
  expect(await screen.findByText(new RegExp(field + " must"))).toBeInTheDocument();
  expect(write).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Clear invalid " + field }));
  await pickChoice(label, choice);
  fireEvent.click(save);
  await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
  expect(JSON.parse(write.mock.calls[0][2]).entity).toStrictEqual({ ...base, [field]: choice === "No" ? false : choice });
  clearChoice(label);
  fireEvent.click(save);
  await waitFor(() => expect(write).toHaveBeenCalledTimes(2));
  expect(JSON.parse(write.mock.calls[1][2]).entity).toStrictEqual(base);
});

it("keeps null and false on Sound until edited", async () => {
  const entity = { family: null, suppress_generic: false, future: [1] };
  const write = await openProperties("hit.sound.json", {
    ...ref, type: EntityType.Sound, key: "Hit", id: "Octoio:Sound:Hit:2", entity,
  }, "Sound family");
  const save = screen.getByRole("button", { name: "Save" });
  fireEvent.click(save);
  await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
  expect(JSON.parse(write.mock.calls[0][2]).entity).toStrictEqual(entity);
  await pickChoice("Suppress generic", "Yes");
  fireEvent.click(save);
  await waitFor(() => expect(write).toHaveBeenCalledTimes(2));
  expect(JSON.parse(write.mock.calls[1][2]).entity).toStrictEqual({ ...entity, suppress_generic: true });
});

function openBody(fields: object) {
  return openProperties("rat.character.json", {
    ...ref, type: EntityType.Character, key: "Rat", id: "Octoio:Character:Rat:2",
    entity: { structure: true, ...fields },
  }, "model family");
}

async function selectProperty(label: string, choice: string) {
  fireEvent.mouseDown(screen.getByRole("combobox", { name: label }));
  fireEvent.click(await screen.findByText(choice, { selector: ".ant-select-item-option-content" }));
}

it("rejects a Hero with a fixed family and saves independent kit and mana choices", async () => {
  const write = await openBody({ model_family: "rat", future: 42 });
  await selectProperty("body rig", "Hero");
  fireEvent.click(screen.getByLabelText("include player kit"));
  fireEvent.click(screen.getByLabelText("always show mana"));
  const save = screen.getByRole("button", { name: "Save" });
  fireEvent.click(save);
  expect(await screen.findByText(/Hero.*model_family/)).toBeInTheDocument();
  expect(write).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("model family"), { target: { value: "" } });
  fireEvent.click(save);
  await waitFor(() => expect(write).toHaveBeenCalledOnce());
  expect(JSON.parse(write.mock.calls[0][2]).entity).toEqual({
    structure: true, future: 42, body_rig: "Hero", include_player_kit: true, always_show_mana: true,
  });
});

it("preserves null and explicit false on unrelated character edits", async () => {
  const fields = { body_rig: null, include_player_kit: null, always_show_mana: false };
  const write = await openBody(fields);
  fireEvent.click(screen.getByLabelText("swims"));
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(write).toHaveBeenCalledOnce());
  expect(JSON.parse(write.mock.calls[0][2]).entity).toEqual({ ...fields, structure: true, swims: true });
});

it.each(["body_rig", "include_player_kit", "always_show_mana"])("blocks malformed %s", async (field) => {
  const write = await openBody({ [field]: ["Hero"] });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByText(new RegExp(field + " must"))).toBeInTheDocument();
  expect(write).not.toHaveBeenCalled();
});

it("creates a complete status VFX record for the borrowed ring", async () => {
  const write = await openStatus(control.entity);
  fireEvent.click(screen.getByLabelText("replaces borrowed ring"));
  const save = screen.getByRole("button", { name: "Save" });
  fireEvent.click(save);
  expect(await screen.findByText(/vfx.effect must/)).toBeInTheDocument();
  expect(write).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("status effect key"), { target: { value: "arcane/aura" } });
  await selectProperty("status kind", "Arcane");
  fireEvent.click(save);
  await waitFor(() => expect(write).toHaveBeenCalledOnce());
  expect(JSON.parse(write.mock.calls[0][2]).entity).toEqual({
    ...control.entity, kind: "Arcane", vfx: { effect: "arcane/aura", replaces_borrowed_ring: true },
  });
});

it("removes only the ring flag from existing VFX", async () => {
  const entity = { ...control.entity, kind: "Fire", vfx: { effect: "fire/aura", future: false } };
  const write = await openStatus({ ...entity, vfx: { ...entity.vfx, replaces_borrowed_ring: true } });
  fireEvent.click(screen.getByLabelText("replaces borrowed ring"));
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(write).toHaveBeenCalledOnce());
  expect(JSON.parse(write.mock.calls[0][2]).entity).toEqual(entity);
});

it.each([[], "bad", { effect: "fire/aura", replaces_borrowed_ring: "false" }].map((vfx) => ({ vfx })))(
  "protects malformed status VFX $vfx", async ({ vfx }) => {
    const write = await openStatus({ ...control.entity, kind: "Fire", vfx });
    expect(screen.queryByLabelText("replaces borrowed ring")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/vfx.*must/)).toBeInTheDocument();
    expect(write).not.toHaveBeenCalled();
  });

it.each([null, false])("retains a %j ring flag during unrelated edits", async (replaces_borrowed_ring) => {
  const entity = { ...control.entity, kind: "Void", vfx: { effect: "control/dominate", replaces_borrowed_ring } };
  const write = await openStatus(entity);
  expect(screen.getByLabelText("replaces borrowed ring")).not.toBeChecked();
  fireEvent.click(screen.getByLabelText("fixed strength"));
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(write).toHaveBeenCalledOnce());
  expect(JSON.parse(write.mock.calls[0][2]).entity).toEqual({ ...entity, fixed_strength: true });
});

it("refreshes the character snapshot and refuses a later same-ID external edit", async () => {
  const write = await openBody({});
  const save = screen.getByRole("button", { name: "Save" });
  fireEvent.click(screen.getByLabelText("include player kit"));
  fireEvent.click(save);
  await screen.findByText("Saved Rat");
  fireEvent.click(screen.getByLabelText("always show mana"));
  fireEvent.click(save);
  await waitFor(() => expect(write).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(save).toBeEnabled());
  const external = JSON.parse(write.mock.calls[1][2]);
  external.entity.future = "changed";
  vi.spyOn(fileUtils, "readFile").mockResolvedValue(JSON.stringify(external));
  await selectProperty("body rig", "Hero");
  fireEvent.click(save);
  expect(await screen.findByText(/rat.character.json.*changed/)).toBeInTheDocument();
  expect(write).toHaveBeenCalledTimes(2);
});

it.each([{}, { kind: "Fire" }, { kind: null, vfx: null }])(
  "restores the original kind when abandoning new VFX on %j", async (fields) => {
    const entity = { ...control.entity, ...fields };
    const write = await openStatus(entity);
    fireEvent.click(screen.getByLabelText("replaces borrowed ring"));
    await selectProperty("status kind", "Arcane");
    fireEvent.click(screen.getByLabelText("fixed strength"));
    fireEvent.click(screen.getByLabelText("replaces borrowed ring"));
    expect(screen.queryByLabelText("status kind")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(write).toHaveBeenCalledOnce());
    expect(JSON.parse(write.mock.calls[0][2]).entity).toStrictEqual({ ...entity, fixed_strength: true });
  });

it("keeps existing VFX editable when the effect is cleared and the ring unchecked", async () => {
  const write = await openStatus({
    ...control.entity, kind: "Fire", vfx: { effect: "fire/aura", replaces_borrowed_ring: true },
  });
  fireEvent.change(screen.getByLabelText("status effect key"), { target: { value: "" } });
  await selectProperty("status kind", "Arcane");
  fireEvent.click(screen.getByLabelText("replaces borrowed ring"));
  expect(screen.getByLabelText("status effect key")).toHaveValue("");
  expect(screen.getByRole("combobox", { name: "status kind" })).toBeInTheDocument();
  const save = screen.getByRole("button", { name: "Save" });
  fireEvent.click(save);
  expect(await screen.findByText(/vfx\.effect must/)).toBeInTheDocument();
  expect(write).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("status effect key"), { target: { value: "arcane/aura" } });
  fireEvent.click(save);
  await waitFor(() => expect(write).toHaveBeenCalledOnce());
  expect(JSON.parse(write.mock.calls[0][2]).entity).toStrictEqual({
    ...control.entity, kind: "Arcane", vfx: { effect: "arcane/aura" },
  });
});

it("saves timing, cursor and release edits without losing extension fields or explicit false", async () => {
  const store = useSkillStore.getState();
  store.setManaFacts((await scanFolderForEntities("test", weaponFolder().directory)).manaFacts);
  const original = JSON.parse(skill(null));
  const release = { future: 3, mirror: false };
  const vfx = { future: 2, cast: "fire/gather", release: "fire/burst", triggered_release: release };
  Object.assign(original.entity, {
    attack_timing: { type: "Strike", future: 1 }, hit_delay: 0.1, vfx,
    execution_root: { type: "Hit", name: "Impact" },
  });
  store.importFromJson(JSON.stringify(original));
  const entity = () => useSkillStore.getState().skillData!.entity;
  render(<SkillPropertiesSection />);
  await pickChoice("Attack timing", "First effect for Bow");
  expect(entity()).not.toHaveProperty("hit_delay");
  await pickChoice("Clamp cursor", "No");
  await pickChoice("Show all links", "Yes");
  fireEvent.change(screen.getByLabelText("Duration scale"), { target: { value: "0.7" } });
  let text = "";
  act(() => { text = store.exportToJson(); });
  const directory = folder(null);
  const { result } = renderHook(() => useFileOperations(directory, text, vi.fn(), vi.fn()));
  act(() => result.current.setSelectedFile("shortcut.skill.json"));
  await act(() => result.current.handleSaveToFile());
  expect(JSON.parse(await fileUtils.readFile(directory, "shortcut.skill.json")).entity).toMatchObject({
    future: 42, attack_timing: { type: "FirstEffectFor", weapon: "Bow", future: 1 }, clamp_cursor: false,
    vfx: { ...vfx, show_all_links: true, triggered_release: { ...release, duration_scale: 0.7 } },
  });
  await pickChoice("Attack timing", "Cast");
  expect(entity()).not.toHaveProperty("attack_timing");
  await pickChoice("Attack timing", "Strike");
  expect(screen.getByText(/requires hit_delay/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Hit delay (seconds)"), { target: { value: "0.12" } });
  expect(entity().hit_delay).toBe(0.12);
  expect(entity().attack_timing).toEqual({ type: "Strike" });
  clearChoice("Attack timing");
  expect(entity()).not.toHaveProperty("hit_delay");
  clearChoice("Clamp cursor");
  clearChoice("Show all links");
  fireEvent.click(screen.getByLabelText("Triggered release"));
  expect(entity()).not.toHaveProperty("attack_timing");
  expect(entity()).not.toHaveProperty("clamp_cursor");
  expect(entity().vfx).toEqual({ future: 2, cast: "fire/gather", release: "fire/burst" });
  fireEvent.click(screen.getByLabelText("Triggered release"));
  expect(entity().vfx?.triggered_release).toEqual({});
  await pickChoice("Mirror", "Yes");
  expect(entity().vfx?.triggered_release).toEqual({ mirror: true });
});

it("keeps unknown timing and malformed release values until explicit repair", () => {
  const store = useSkillStore.getState();
  const original = JSON.parse(skill(null));
  const attack_timing = { type: "Future", weapon: "Bow" };
  const vfx = { show_all_links: false, triggered_release: { future: 3, duration_scale: "bad" } };
  Object.assign(original.entity, { attack_timing, vfx });
  store.importFromJson(JSON.stringify(original));
  const entity = () => useSkillStore.getState().skillData!.entity;
  const { unmount } = render(<SkillPropertiesSection />);
  fireEvent.click(screen.getByLabelText("Effort"));
  expect(entity()).toMatchObject({ attack_timing, vfx });
  expect(entity()).not.toHaveProperty("clamp_cursor");
  fireEvent.click(screen.getByText("Clear invalid attack_timing"));
  fireEvent.click(screen.getByText("Clear invalid duration_scale"));
  expect(entity()).not.toHaveProperty("attack_timing");
  expect(entity().vfx).toEqual({ show_all_links: false, triggered_release: { future: 3 } });
  unmount();
});

it("rejects duration overflow before export and allows a repaired release to round-trip", () => {
  const store = useSkillStore.getState();
  const original = JSON.parse(skill(null));
  original.entity.vfx = { release: "fire/burst", triggered_release: { mirror: false, duration_scale: "overflow" } };
  store.importFromJson(JSON.stringify(original).replace("\"overflow\"", "1e400"));
  expect(() => store.exportToJson()).toThrow(/duration_scale/);
  const { unmount } = render(<SkillPropertiesSection />);
  fireEvent.click(screen.getByText("Clear invalid duration_scale"));
  unmount();
  expect(JSON.parse(store.exportToJson()).entity.vfx.triggered_release).toEqual({ mirror: false });
});

it("keeps an explicit null duration scale on export", () => {
  const store = useSkillStore.getState();
  const original = JSON.parse(skill(null));
  original.entity.vfx = { release: "fire/burst", triggered_release: { duration_scale: null } };
  store.importFromJson(JSON.stringify(original));
  expect(JSON.parse(store.exportToJson()).entity.vfx).toEqual(original.entity.vfx);
});

it("keeps an invalid release key blocked after disabling the trigger until repaired or cleared", () => {
  const store = useSkillStore.getState();
  const original = JSON.parse(skill(null));
  original.entity.vfx = { release: "Bad", triggered_release: {}, future: 4 };
  expect(store.importFromJson(JSON.stringify(original))).toBe(true);
  const { unmount } = render(<SkillPropertiesSection />);
  fireEvent.click(screen.getByLabelText("Triggered release"));
  expect(useSkillStore.getState().skillData?.entity.vfx).toEqual({ release: "Bad", future: 4 });
  expect(() => store.exportToJson()).toThrow("vfx.release");
  const field = screen.getByLabelText("Release key");
  fireEvent.change(field, { target: { value: "fire/burst-2" } });
  fireEvent.click(screen.getByLabelText("Triggered release"));
  let text = "";
  act(() => { text = store.exportToJson(); });
  expect(JSON.parse(text).entity.vfx).toEqual({ release: "fire/burst-2", triggered_release: {}, future: 4 });
  fireEvent.change(field, { target: { value: "" } });
  expect(() => store.exportToJson()).toThrow("vfx.release");
  fireEvent.click(screen.getByLabelText("Triggered release"));
  unmount();
  expect(JSON.parse(store.exportToJson()).entity.vfx).toEqual({ future: 4 });
});

it.each(["", 42])("clears an invalid imported release key %j", (release) => {
  const store = useSkillStore.getState();
  const original = JSON.parse(skill(null));
  original.entity.vfx = { release };
  store.importFromJson(JSON.stringify(original));
  const { unmount } = render(<SkillPropertiesSection />);
  fireEvent.click(screen.getByText("Clear invalid vfx.release"));
  unmount();
  expect(JSON.parse(store.exportToJson()).entity).not.toHaveProperty("vfx");
});
