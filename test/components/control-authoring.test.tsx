import { afterEach, expect, it, vi } from "vitest";
import { SkillPropertiesSection } from "@components/skill-form/skill-properties-section";
import { useFileOperations } from "@hooks/use-file-operations";
import { EntityType } from "@models/common.types";
import { useSkillStore } from "@store/skill.store";
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { scanFolderForEntities } from "@utils/entity-scanner";
import { fileUtils } from "@utils/file-utils";

const ref = { owner: "Octoio", type: EntityType.Status, key: "Renamed", version: 2, id: "Octoio:Status:Renamed:2" };
const control = { ...ref, entity: { mechanic: { type: "Control", mode: "Dominate" } } };
const decoy = { ...control, version: 1, id: "Octoio:Status:Renamed:1", entity: { mechanic: { type: "Control", mode: "Shuffle" } } };
const skill = (target: unknown) => JSON.stringify({
  ...useSkillStore.getInitialState().skillData, key: "Shortcut", id: "Octoio:Skill:Shortcut:1",
  entity: { ...useSkillStore.getInitialState().skillData?.entity, future: 42, releases_status: target },
});

function folder(target: unknown) {
  const files: Record<string, string> = {
    "shortcut.skill.json": skill(target),
    "decoy.status.json": JSON.stringify(decoy),
    "actual.status.json": JSON.stringify(control),
  };
  return {
    async *values() {
      for (const name of Object.keys(files)) yield { name, kind: "file" };
    },
    async getFileHandle(name: string) {
      return { getFile: async () => ({ text: async () => files[name] }) };
    },
  } as unknown as FileSystemDirectoryHandle;
}

afterEach(() => {
  vi.restoreAllMocks();
  useSkillStore.setState(useSkillStore.getInitialState());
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
    if (current) read.mockResolvedValue(JSON.stringify(current));
    else read.mockRejectedValue(new Error("deleted"));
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
