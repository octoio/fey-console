import { App } from "antd";
import { afterEach, expect, it, vi } from "vitest";
import { PropertiesEditor } from "@components/properties-editor";
import { EntityType, getDefaultEntityReferences } from "@models/common.types";
import { curseRankError } from "@models/curse.types";
import { useSkillStore } from "@store/skill.store";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { scanFolderForEntities } from "@utils/entity-scanner";
import { fileUtils } from "@utils/file-utils";

afterEach(() => {
  if (vi.isMockFunction(fileUtils.readFile)) fileUtils.readFile.mockRestore();
  if (vi.isMockFunction(fileUtils.writeFile)) fileUtils.writeFile.mockRestore();
  useSkillStore.getState().setEntityReferences(getDefaultEntityReferences());
});

const saveButton = () => screen.getByRole("button", { name: "Save" });
const save = async () => {
  await act(async () => {
    fireEvent.click(saveButton());
  });
};

const status = (version: number) => ({
  owner: "Mod",
  type: EntityType.Status,
  key: "Plate",
  version,
  id: `Mod:Status:Plate:${version}`,
});

const folder = (disk: Record<string, string>) =>
  ({
    async *values() {
      for (const name of Object.keys(disk)) yield { name, kind: "file" };
    },
    getFileHandle: (name: string) => ({
      getFile: () => ({ text: () => disk[name] }),
    }),
  }) as unknown as FileSystemDirectoryHandle;

const scan = async () => {
  const shield = { mechanic: { type: "HitShield" }, stack: { size: 4 } };
  const definitions = [
    { mechanic: { type: "HitOverTime" }, stack: { size: 10 } },
    { ...shield, stack: { size: 1, accumulate: true } },
    { ...shield, duration: 3 },
    shield,
    { ...shield, break_burst: 1 },
    { ...shield, stack: { size: 2 } },
  ].map((entity, i) => ({ ...status(i || 6), entity }));
  const directory = folder(
    Object.fromEntries(
      definitions.map((def, i) => [i + ".json", JSON.stringify(def)]),
    ),
  );
  return scanFolderForEntities("fixture", directory);
};

it("rejects unpaired, unresolved, inconsistent and out-of-range shells", () => {
  const ref = status(3);
  const shields = [{ reference: ref, capacity: 2 ** 32 - 1 }];
  for (const rank of [
    { shell_status: ref },
    { shells: 0, shell_status: ref },
    { shells: 1 },
    { shells: 1, shell_status: status(1) },
    { shells: 1, shell_status: { ...ref, version: 1 } },
    ...[-1, 1.5, 2 ** 32].map((shells) => ({ shells, shell_status: ref })),
  ])
    expect(curseRankError({ rate: 2, ...rank }, shields)).toBeTruthy();
  expect(curseRankError({ shells: 0, rate: 2 }, [])).toBeUndefined();
  expect(
    curseRankError({ shells: 2 ** 32 - 1, shell_status: ref }, shields),
  ).toBeUndefined();
});

it("repairs a count-only rank, saves the chosen Status by id, reloads and clears both fields", async () => {
  const { entities: refs, shellStatuses } = await scan();
  expect(shellStatuses.map((s) => s.reference)).toEqual([
    status(1),
    status(3),
    status(5),
  ]);
  refs.Stat = [{ ...status(3), type: EntityType.Stat, id: "Mod:Stat:Plate:3" }];
  const name = "test.curse.json";
  const path = "curse/" + name;
  const rank = { rate: 2, future: { keep: true } };
  const other = { shells: 1, shell_status: { ...status(1), extra: true } };
  const entity = {
    order: 1,
    ranks: [{ ...rank, shells: 4 }, other],
    extra: 42,
  };
  const definition = { type: "Curse", key: "Test", entity, extra: "keep" };
  let disk = JSON.stringify(definition);
  vi.spyOn(fileUtils, "readFile").mockImplementation(async () => disk);
  const write = vi
    .spyOn(fileUtils, "writeFile")
    .mockImplementation(async (_, destination, text) => {
      expect(destination).toBe(path);
      disk = text;
    });
  const open = async () => {
    const view = render(
      <App>
        <PropertiesEditor
          directoryHandle={{} as FileSystemDirectoryHandle}
          files={[{ name, path, entityType: EntityType.Curse, isEntity: true }]}
          entityReferences={refs}
          shellStatuses={shellStatuses}
        />
      </App>,
    );
    fireEvent.mouseDown(
      screen.getByRole("combobox", { name: "Properties file" }),
    );
    fireEvent.click(
      await screen.findByText(name, {
        selector: ".ant-select-item-option-content",
      }),
    );
    await screen.findByLabelText("rank 1 shells");
    return view;
  };
  const view = await open();
  expect(saveButton()).toBeDisabled();
  await save();
  expect(write).not.toHaveBeenCalled();
  fireEvent.mouseDown(
    screen.getByRole("combobox", { name: "rank 1 shell status" }),
  );
  expect(screen.queryByText("Mod:Stat:Plate:3")).toBeNull();
  for (const v of [6, 2, 4, 5])
    expect(screen.queryByText(status(v).id)).toBeNull();
  fireEvent.click(
    await screen.findByText(status(3).id, {
      selector: ".ant-select-item-option-content",
    }),
  );
  const count = screen.getByLabelText("rank 1 shells");
  fireEvent.change(count, { target: { value: "5" } });
  expect(saveButton()).toBeDisabled();
  fireEvent.change(count, { target: { value: "4" } });
  await save();
  expect(JSON.parse(disk)).toEqual({
    ...definition,
    entity: {
      ...entity,
      ranks: [{ ...rank, shells: 4, shell_status: status(3) }, other],
    },
  });
  view.unmount();
  const reopened = await open();
  expect(screen.getByText(status(3).id)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("rank 1 shells"), {
    target: { value: "" },
  });
  await save();
  expect(JSON.parse(disk).entity.ranks).toEqual([rank, other]);

  fireEvent.mouseDown(
    screen.getByRole("combobox", { name: "rank 1 shell status" }),
  );
  fireEvent.click(
    await screen.findByText(status(3).id, {
      selector: ".ant-select-item-option-content",
    }),
  );
  await save();
  expect(JSON.parse(disk).entity.ranks[0]).toEqual({
    ...rank,
    shells: 1,
    shell_status: status(3),
  });

  const clear = reopened.container.querySelectorAll(".ant-select-clear");
  fireEvent.mouseDown(clear[0]);
  await save();
  expect(JSON.parse(disk).entity.ranks).toEqual([rank, other]);
  fireEvent.mouseDown(clear[1]);
  expect(saveButton()).toBeDisabled();
  expect(
    screen.getByText("A rank must change at least one effect."),
  ).toBeInTheDocument();
}, 30000);

it("shows an incompatible reference for repair and discards the file on folder change", async () => {
  const { entities, shellStatuses } = await scan();
  const name = "test.curse.json";
  const def = JSON.stringify({
    type: "Curse",
    key: "Test",
    entity: { ranks: [{ shells: 2, shell_status: status(6) }] },
  });
  const read = vi.spyOn(fileUtils, "readFile").mockResolvedValue(def);
  const write = vi.spyOn(fileUtils, "writeFile").mockResolvedValue();
  const editor = () => (
    <App>
      <PropertiesEditor
        directoryHandle={{} as FileSystemDirectoryHandle}
        files={[
          { name, path: name, isEntity: true, entityType: EntityType.Curse },
        ]}
        entityReferences={entities}
        shellStatuses={shellStatuses}
      />
    </App>
  );
  const open = async () => {
    fireEvent.mouseDown(
      screen.getByRole("combobox", { name: "Properties file" }),
    );
    fireEvent.click(
      await screen.findByText(name, {
        selector: ".ant-select-item-option-content",
      }),
    );
  };
  const view = render(editor());
  await open();
  expect(await screen.findByText(status(6).id)).toBeInTheDocument();
  expect(saveButton()).toBeDisabled();
  fireEvent.mouseDown(
    screen.getByRole("combobox", { name: "rank 1 shell status" }),
  );
  fireEvent.click(
    await screen.findByText(status(1).id, {
      selector: ".ant-select-item-option-content",
    }),
  );
  expect(saveButton()).toBeEnabled();
  view.rerender(editor());
  expect(saveButton()).toBeDisabled();
  let finish!: (text: string) => void;
  read.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  await open();
  view.rerender(editor());
  await act(async () => finish(def));
  expect(screen.queryByLabelText("rank 1 shells")).toBeNull();
  await save();
  expect(write).not.toHaveBeenCalled();
});

it("excludes shield inventory with a missing, non-positive, fractional or mismatched version", async () => {
  const invalid = [
    { ...status(1), version: undefined },
    status(0),
    status(-1),
    status(1.5),
    { ...status(2), id: status(3).id },
    { ...status(1), key: "Different" },
    { ...status(1), owner: "Other" },
  ];
  const entity = { mechanic: { type: "HitShield" }, stack: { size: 3 } };
  const directory = folder(
    Object.fromEntries(
      invalid.map((ref, i) => [
        i + ".json",
        JSON.stringify({ ...ref, entity }),
      ]),
    ),
  );
  expect(
    (await scanFolderForEntities("fixture", directory)).shellStatuses,
  ).toEqual([]);
});

it("protects only shields referenced by the latest saved curse ranks", async () => {
  const entity = { mechanic: { type: "HitShield" }, stack: { size: 3 } };
  const disk: Record<string, string> = {
    "first.status.json": JSON.stringify({ ...status(1), entity }),
    "second.status.json": JSON.stringify({ ...status(2), entity }),
    "test.curse.json": JSON.stringify({
      type: "Curse",
      key: "Test",
      owner: "Mod",
      version: 1,
      id: "Mod:Curse:Test:1",
      entity: {
        order: 0,
        ranks: [{ rate: 2 }, { rate: 2, shells: 2, shell_status: status(1) }],
      },
    }),
  };
  const directory = folder(disk);
  const { entities, files, shellStatuses } = await scanFolderForEntities(
    "fixture",
    directory,
  );
  const write = vi
    .spyOn(fileUtils, "writeFile")
    .mockImplementation(async (_, path, text) => {
      disk[path] = text;
    });
  render(
    <App>
      <PropertiesEditor
        directoryHandle={directory}
        files={files}
        entityReferences={entities}
        shellStatuses={shellStatuses}
      />
    </App>,
  );
  const choose = async (label: string, name: string) => {
    fireEvent.mouseDown(screen.getByRole("combobox", { name: label }));
    fireEvent.click(
      await screen.findByText(name, {
        selector: ".ant-select-item-option-content",
      }),
    );
  };
  const open = async (file: string) => {
    await choose("Properties file", file);
    await screen.findByLabelText(
      file.endsWith("status.json") ? "duration (s)" : "rank 2 shells",
    );
  };
  const addDuration = async (file: string) => {
    await open(file);
    fireEvent.change(screen.getByLabelText("duration (s)"), {
      target: { value: "4" },
    });
    await save();
  };
  await addDuration("first.status.json");
  expect(write).not.toHaveBeenCalled();
  expect(
    await screen.findByText(/test.curse.json.*rank 2/i),
  ).toBeInTheDocument();
  await open("test.curse.json");
  await choose("rank 2 shell status", status(2).id);
  await save();
  expect(
    JSON.parse(disk["test.curse.json"]).entity.ranks[1].shell_status,
  ).toEqual(status(2));
  await addDuration("first.status.json");
  expect(JSON.parse(disk["first.status.json"]).entity.duration).toBe(4);
  await addDuration("second.status.json");
  expect(write).toHaveBeenCalledTimes(2);
  await open("test.curse.json");
  fireEvent.change(screen.getByLabelText("rank 2 shells"), {
    target: { value: "" },
  });
  await save();
  await addDuration("second.status.json");
  expect(JSON.parse(disk["second.status.json"]).entity.duration).toBe(4);
}, 30000);

it("abandons a pending status check when the folder changes", async () => {
  const disk = {
    "plate.status.json": JSON.stringify({
      ...status(1),
      entity: { mechanic: { type: "HitShield" }, stack: { size: 2 } },
    }),
    "test.curse.json": JSON.stringify({
      type: "Curse",
      key: "Test",
      owner: "Mod",
      version: 1,
      id: "Mod:Curse:Test:1",
      entity: { ranks: [{ rate: 2 }] },
    }),
  };
  const directory = folder(disk);
  const { entities, files, shellStatuses } = await scanFolderForEntities(
    "fixture",
    directory,
  );
  const editor = (handle: FileSystemDirectoryHandle) => (
    <App>
      <PropertiesEditor
        directoryHandle={handle}
        files={files}
        entityReferences={entities}
        shellStatuses={shellStatuses}
      />
    </App>
  );
  const view = render(editor(directory));
  fireEvent.mouseDown(
    screen.getByRole("combobox", { name: "Properties file" }),
  );
  fireEvent.click(
    await screen.findByText("plate.status.json", {
      selector: ".ant-select-item-option-content",
    }),
  );
  fireEvent.change(await screen.findByLabelText("duration (s)"), {
    target: { value: "4" },
  });
  let finish!: (value: string) => void;
  const read = vi.spyOn(fileUtils, "readFile").mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  const write = vi.spyOn(fileUtils, "writeFile").mockResolvedValue();
  fireEvent.click(saveButton());
  expect(read).toHaveBeenCalledWith(directory, "test.curse.json");
  view.rerender(editor(folder(disk)));
  await act(async () => finish(disk["test.curse.json"]));
  expect(write).not.toHaveBeenCalled();
  expect(saveButton()).toBeDisabled();
});
