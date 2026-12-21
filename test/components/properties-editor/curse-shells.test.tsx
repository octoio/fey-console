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
  vi.restoreAllMocks();
  useSkillStore.getState().setEntityReferences(getDefaultEntityReferences());
});

const status = (version: number) => ({
  owner: "Mod",
  type: EntityType.Status,
  key: "Plate",
  version,
  id: `Mod:Status:Plate:${version}`,
});

const scan = async () => {
  const shield = { mechanic: { type: "HitShield" }, stack: { size: 4 } };
  const definitions = [
    { mechanic: { type: "HitOverTime" }, stack: { size: 10 } },
    { ...shield, stack: { size: 1, accumulate: true } },
    { ...shield, duration: 3 },
    shield,
    { ...shield, break_burst: 1 },
    { ...shield, stack: { size: 2 } },
  ].map((entity, i) => ({ ...status(i), entity }));
  const directory = {
    async *values() {
      for (const def of definitions)
        yield { name: def.version + ".json", kind: "file" };
    },
    getFileHandle: (name: string) => ({
      getFile: () => ({
        text: () => JSON.stringify(definitions[parseInt(name)]),
      }),
    }),
  } as unknown as FileSystemDirectoryHandle;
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
  const save = () => screen.getByRole("button", { name: "Save" });
  const view = await open();
  expect(save()).toBeDisabled();
  fireEvent.click(save());
  expect(write).not.toHaveBeenCalled();
  fireEvent.mouseDown(
    screen.getByRole("combobox", { name: "rank 1 shell status" }),
  );
  expect(screen.queryByText("Mod:Stat:Plate:3")).toBeNull();
  for (const v of [0, 2, 4, 5])
    expect(screen.queryByText(status(v).id)).toBeNull();
  fireEvent.click(
    await screen.findByText(status(3).id, {
      selector: ".ant-select-item-option-content",
    }),
  );
  const count = screen.getByLabelText("rank 1 shells");
  fireEvent.change(count, { target: { value: "5" } });
  expect(save()).toBeDisabled();
  fireEvent.change(count, { target: { value: "4" } });
  fireEvent.click(save());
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
  fireEvent.click(save());
  expect(JSON.parse(disk).entity.ranks).toEqual([rank, other]);

  fireEvent.mouseDown(
    screen.getByRole("combobox", { name: "rank 1 shell status" }),
  );
  fireEvent.click(
    await screen.findByText(status(3).id, {
      selector: ".ant-select-item-option-content",
    }),
  );
  fireEvent.click(save());
  expect(JSON.parse(disk).entity.ranks[0]).toEqual({
    ...rank,
    shells: 1,
    shell_status: status(3),
  });

  const clear = reopened.container.querySelectorAll(".ant-select-clear");
  fireEvent.mouseDown(clear[0]);
  fireEvent.click(save());
  expect(JSON.parse(disk).entity.ranks).toEqual([rank, other]);
  fireEvent.mouseDown(clear[1]);
  expect(save()).toBeDisabled();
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
    entity: { ranks: [{ shells: 2, shell_status: status(0) }] },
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
  expect(await screen.findByText(status(0).id)).toBeInTheDocument();
  const save = () => screen.getByRole("button", { name: "Save" });
  expect(save()).toBeDisabled();
  fireEvent.mouseDown(
    screen.getByRole("combobox", { name: "rank 1 shell status" }),
  );
  fireEvent.click(
    await screen.findByText(status(1).id, {
      selector: ".ant-select-item-option-content",
    }),
  );
  expect(save()).toBeEnabled();
  view.rerender(editor());
  expect(save()).toBeDisabled();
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
  fireEvent.click(save());
  expect(write).not.toHaveBeenCalled();
});
