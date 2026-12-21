import { App } from "antd";
import { afterEach, expect, it, vi } from "vitest";
import { PropertiesEditor } from "@components/properties-editor";
import { EntityType, getDefaultEntityReferences } from "@models/common.types";
import { curseRankError } from "@models/curse.types";
import { useSkillStore } from "@store/skill.store";
import { fireEvent, render, screen } from "@testing-library/react";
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

it("rejects unpaired, unresolved, inconsistent and out-of-range shells", () => {
  const ref = status(3);
  for (const rank of [
    { shell_status: ref },
    { shells: 0, shell_status: ref },
    { shells: 1 },
    { shells: 1, shell_status: status(1) },
    { shells: 1, shell_status: { ...ref, version: 1 } },
    ...[-1, 1.5, 2 ** 32].map((shells) => ({ shells, shell_status: ref })),
  ])
    expect(curseRankError({ rate: 2, ...rank }, [ref])).toBeTruthy();
  expect(curseRankError({ shells: 0, rate: 2 }, [])).toBeUndefined();
  expect(
    curseRankError({ shells: 2 ** 32 - 1, shell_status: ref }, [ref]),
  ).toBeUndefined();
});

it("repairs a count-only rank, saves the chosen Status by id, reloads and clears both fields", async () => {
  const refs = getDefaultEntityReferences();
  refs.Status = [status(1), status(3)];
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
        />
      </App>,
    );
    fireEvent.mouseDown(
      screen.getByRole("combobox", { name: "Properties file" }),
    );
    fireEvent.click(await screen.findByText(name));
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
  fireEvent.click(
    await screen.findByText(status(3).id, {
      selector: ".ant-select-item-option-content",
    }),
  );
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
