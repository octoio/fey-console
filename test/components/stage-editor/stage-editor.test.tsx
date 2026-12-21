import { describe, it, expect, vi, beforeEach } from "vitest";
import { StageEditor } from "@components/stage-editor";
import {
  createAnchorDefinition,
  createStageDefinition,
  serializeDefinition,
} from "@components/stage-editor/stage-file-utils";
import { AnchorType, createDefaultAnchor } from "@models/anchor.types";
import { EntityType, getDefaultEntityReferences } from "@models/common.types";
import { createDefaultStage } from "@models/stage.types";
import { act, render, screen, waitFor, fireEvent } from "@testing-library/react";
import { FileInfo } from "@utils/entity-scanner";
import { fileUtils } from "@utils/file-utils";

const mockNotification = {
  success: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
  info: vi.fn(),
  open: vi.fn(),
  destroy: vi.fn(),
};

vi.mock("antd", async () => {
  const actual = await vi.importActual<typeof import("antd")>("antd");
  return {
    ...actual,
    App: Object.assign(actual.App, {
      useApp: () => ({
        notification: mockNotification,
        message: { success: vi.fn(), error: vi.fn() },
        modal: { confirm: vi.fn() },
      }),
    }),
  };
});

vi.mock("@utils/file-utils", () => ({
  fileUtils: {
    readFile: vi.fn(),
    writeFile: vi.fn(),
    requestDirectoryHandle: vi.fn(),
    navigateToDirectory: vi.fn(),
  },
}));

const mockReadFile = vi.mocked(fileUtils.readFile);
const mockWriteFile = vi.mocked(fileUtils.writeFile);

const directoryHandle = {} as FileSystemDirectoryHandle;

const villageStage = createStageDefinition("TheVillage", {
  ...createDefaultStage(),
  scene_name: "Scenes/TheVillage/TheVillage",
  anchors: [
    {
      owner: "Octoio",
      type: EntityType.Anchor,
      key: "TheVillagePortal",
      version: 1,
      id: "Octoio:Anchor:TheVillagePortal:1",
    },
  ],
});

const villagePortal = createAnchorDefinition(
  "TheVillagePortal",
  createDefaultAnchor(AnchorType.Portal),
);

const stageFiles: FileInfo[] = [
  {
    name: "thevillage.stage.json",
    path: "stage/thevillage.stage.json",
    isEntity: true,
    entityType: EntityType.Stage,
  },
  {
    name: "thevillageportal.anchor.json",
    path: "anchor/thevillageportal.anchor.json",
    isEntity: true,
    entityType: EntityType.Anchor,
  },
];

const renderEditor = (files: FileInfo[] = stageFiles) =>
  render(
    <StageEditor
      entityReferences={getDefaultEntityReferences()}
      files={files}
      directoryHandle={directoryHandle}
    />,
  );

const openVillage = () => {
  fireEvent.mouseDown(screen.getByRole("combobox", { name: "Stage file" }));
  fireEvent.click(screen.getByText("thevillage.stage.json"));
};

describe("StageEditor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows an empty state until a stage is opened", () => {
    renderEditor();
    expect(
      screen.getByText("Open a stage file or create a new stage"),
    ).toBeInTheDocument();
  });

  it("creates a new stage from a key", async () => {
    renderEditor();

    fireEvent.change(
      screen.getByPlaceholderText("New stage key (e.g. TheSwamp)"),
      { target: { value: "TheSwamp" } },
    );
    fireEvent.click(screen.getByText("Create Stage"));

    await waitFor(() => {
      expect(screen.getByText("Stage: TheSwamp")).toBeInTheDocument();
    });
    expect(screen.getByText("No anchors in this stage")).toBeInTheDocument();
  });

  it("loads a stage and its anchors from disk", async () => {
    mockReadFile.mockImplementation(async (_handle, path) => {
      if (path === "stage/thevillage.stage.json")
        return serializeDefinition(villageStage);
      if (path === "anchor/thevillageportal.anchor.json")
        return serializeDefinition(villagePortal);
      throw new Error(`Unexpected read: ${path}`);
    });

    renderEditor();

    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Stage file" }));
    fireEvent.click(screen.getByText("thevillage.stage.json"));

    await waitFor(() => {
      expect(screen.getByText("Stage: TheVillage")).toBeInTheDocument();
    });
    expect(screen.getByText("TheVillagePortal")).toBeInTheDocument();
    expect(screen.getByText("Anchors (1)")).toBeInTheDocument();
  });

  it("ignores a late load after a newer selection fails", async () => {
    let finish!: (content: string) => void;
    const pending = new Promise<string>((resolve) => {
      finish = resolve;
    });
    mockReadFile
      .mockReturnValueOnce(pending)
      .mockRejectedValueOnce(new Error("Unavailable"));
    renderEditor();
    openVillage();
    openVillage();
    await waitFor(() => expect(mockNotification.error).toHaveBeenCalled());
    await act(async () => {
      finish(
        serializeDefinition(createStageDefinition("Old", createDefaultStage())),
      );
      await pending;
    });
    expect(screen.queryByText("Save Stage & Anchors")).toBeNull();
    expect(mockWriteFile).not.toHaveBeenCalled();
  });

  it.each([
    ["malformed JSON", "{"],
    ["permission denial", new DOMException("Denied", "NotAllowedError")],
    ["read failure", new Error("Unavailable")],
    [
      "wrong anchor key",
      serializeDefinition({ ...villagePortal, key: "Other" }),
    ],
  ] as const)(
    "blocks saving after %s until a successful reload",
    async (_, failure) => {
      mockReadFile.mockResolvedValueOnce(serializeDefinition(villageStage));
      if (typeof failure === "string")
        mockReadFile.mockResolvedValueOnce(failure);
      else mockReadFile.mockRejectedValueOnce(failure);
      renderEditor();
      fireEvent.change(
        screen.getByPlaceholderText("New stage key (e.g. TheSwamp)"),
        { target: { value: "Previous" } },
      );
      fireEvent.click(screen.getByText("Create Stage"));
      expect(screen.getByText("Stage: Previous")).toBeInTheDocument();

      openVillage();
      await waitFor(() =>
        expect(mockNotification.error).toHaveBeenCalledWith(
          expect.objectContaining({
            description: expect.stringContaining(stageFiles[1].path),
          }),
        ),
      );
      expect(screen.queryByText("Save Stage & Anchors")).toBeNull();
      expect(mockWriteFile).not.toHaveBeenCalled();

      const repaired = { ...villagePortal, extra: { keep: true } };
      mockReadFile
        .mockResolvedValueOnce(serializeDefinition(villageStage))
        .mockResolvedValueOnce(serializeDefinition(repaired));
      openVillage();
      fireEvent.click(await screen.findByText("Save Stage & Anchors"));
      await waitFor(() => expect(mockWriteFile).toHaveBeenCalledTimes(2));
      expect(
        mockWriteFile.mock.calls.map(([, path, json]) => [
          path,
          JSON.parse(json),
        ]),
      ).toEqual([
        [stageFiles[0].path, villageStage],
        [stageFiles[1].path, repaired],
      ]);
    },
  );

  it("creates a default only for a missing anchor file", async () => {
    mockReadFile
      .mockResolvedValueOnce(serializeDefinition(villageStage))
      .mockRejectedValueOnce(new DOMException("Missing", "NotFoundError"));
    renderEditor([stageFiles[0]]);
    openVillage();
    expect(await screen.findByText("not saved yet")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Save Stage & Anchors"));
    await waitFor(() => expect(mockWriteFile).toHaveBeenCalledTimes(2));
    expect(JSON.parse(mockWriteFile.mock.calls[1][2]).entity.type).toBe(
      AnchorType.SpawnPoint,
    );
  });

  it("adds an anchor to a new stage", async () => {
    renderEditor();

    fireEvent.change(
      screen.getByPlaceholderText("New stage key (e.g. TheSwamp)"),
      { target: { value: "TheSwamp" } },
    );
    fireEvent.click(screen.getByText("Create Stage"));
    await waitFor(() => {
      expect(screen.getByText("Stage: TheSwamp")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText("New anchor key"), {
      target: { value: "TheSwampZone" },
    });
    fireEvent.click(screen.getByText("Add Anchor"));

    await waitFor(() => {
      expect(screen.getByText("TheSwampZone")).toBeInTheDocument();
    });
    expect(screen.getByText("not saved yet")).toBeInTheDocument();
    // Default anchor type is Zone, so zone fields are editable
    expect(
      screen.getByRole("spinbutton", { name: "TheSwampZone zone radius" }),
    ).toBeInTheDocument();
  });

  it("saves the stage and all anchors to disk", async () => {
    renderEditor([]);

    fireEvent.change(
      screen.getByPlaceholderText("New stage key (e.g. TheSwamp)"),
      { target: { value: "TheSwamp" } },
    );
    fireEvent.click(screen.getByText("Create Stage"));
    await waitFor(() => {
      expect(screen.getByText("Stage: TheSwamp")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText("New anchor key"), {
      target: { value: "TheSwampZone" },
    });
    fireEvent.click(screen.getByText("Add Anchor"));

    fireEvent.click(screen.getByText("Save Stage & Anchors"));

    await waitFor(() => {
      expect(mockWriteFile).toHaveBeenCalledTimes(2);
    });
    expect(mockWriteFile).toHaveBeenCalledWith(
      directoryHandle,
      "stage/theswamp.stage.json",
      expect.stringContaining("\"key\": \"TheSwamp\""),
    );
    expect(mockWriteFile).toHaveBeenCalledWith(
      directoryHandle,
      "anchor/theswampzone.anchor.json",
      expect.stringContaining("\"key\": \"TheSwampZone\""),
    );

    // The saved stage must reference the anchor
    const stageJson = JSON.parse(
      mockWriteFile.mock.calls.find(
        (call) => call[1] === "stage/theswamp.stage.json",
      )?.[2] as string,
    );
    expect(stageJson.entity.anchors).toEqual([
      {
        owner: "Octoio",
        type: EntityType.Anchor,
        key: "TheSwampZone",
        version: 1,
        id: "Octoio:Anchor:TheSwampZone:1",
      },
    ]);

    expect(mockNotification.success).toHaveBeenCalled();
  });

  it("removes an anchor and its stage reference", async () => {
    renderEditor([]);

    fireEvent.change(
      screen.getByPlaceholderText("New stage key (e.g. TheSwamp)"),
      { target: { value: "TheSwamp" } },
    );
    fireEvent.click(screen.getByText("Create Stage"));
    await waitFor(() => {
      expect(screen.getByText("Stage: TheSwamp")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText("New anchor key"), {
      target: { value: "TheSwampZone" },
    });
    fireEvent.click(screen.getByText("Add Anchor"));
    await waitFor(() => {
      expect(screen.getByText("TheSwampZone")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Remove"));

    await waitFor(() => {
      expect(screen.queryByText("TheSwampZone")).not.toBeInTheDocument();
    });
    expect(screen.getByText("No anchors in this stage")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Save Stage & Anchors"));
    await waitFor(() => {
      expect(mockWriteFile).toHaveBeenCalledTimes(1);
    });
    const stageJson = JSON.parse(mockWriteFile.mock.calls[0][2] as string);
    expect(stageJson.entity.anchors).toEqual([]);
  });

  it("warns when adding a duplicate anchor key", async () => {
    renderEditor([]);

    fireEvent.change(
      screen.getByPlaceholderText("New stage key (e.g. TheSwamp)"),
      { target: { value: "TheSwamp" } },
    );
    fireEvent.click(screen.getByText("Create Stage"));
    await waitFor(() => {
      expect(screen.getByText("Stage: TheSwamp")).toBeInTheDocument();
    });

    for (let i = 0; i < 2; i++) {
      fireEvent.change(screen.getByPlaceholderText("New anchor key"), {
        target: { value: "TheSwampZone" },
      });
      fireEvent.click(screen.getByText("Add Anchor"));
    }

    await waitFor(() => {
      expect(mockNotification.warning).toHaveBeenCalledWith({
        message: "Anchor TheSwampZone is already in the stage",
      });
    });
    expect(screen.getByText("Anchors (1)")).toBeInTheDocument();
  });

  it("adds, edits and saves obstacles", async () => {
    renderEditor([]);

    fireEvent.change(
      screen.getByPlaceholderText("New stage key (e.g. TheSwamp)"),
      { target: { value: "TheSwamp" } },
    );
    fireEvent.click(screen.getByText("Create Stage"));
    await waitFor(() => {
      expect(screen.getByText("Stage: TheSwamp")).toBeInTheDocument();
    });
    expect(
      screen.getByText("No obstacles: the stage is open ground"),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByText("Add Obstacle"));
    await waitFor(() => {
      expect(screen.getByText("Obstacles (1)")).toBeInTheDocument();
    });
    // A new obstacle is a circle: only the radius is editable
    expect(
      screen.getByRole("spinbutton", { name: "obstacle 0 radius" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("spinbutton", { name: "obstacle 0 half_x" }),
    ).not.toBeInTheDocument();

    fireEvent.change(
      screen.getByRole("spinbutton", { name: "obstacle 0 radius" }),
      { target: { value: "2.5" } },
    );
    fireEvent.click(screen.getByText("Save Stage & Anchors"));

    await waitFor(() => {
      expect(mockWriteFile).toHaveBeenCalledTimes(1);
    });
    const written = mockWriteFile.mock.calls[0][2] as string;
    const saved = JSON.parse(written);
    expect(saved.entity.obstacles).toEqual([
      { kind: "Rock", shape: "Circle", x: 0, z: 0, radius: 2.5 },
    ]);
  });

  it("writes walls_block_sight when checked and drops the field when unchecked", async () => {
    renderEditor([]);

    fireEvent.change(
      screen.getByPlaceholderText("New stage key (e.g. TheSwamp)"),
      { target: { value: "TheMaze" } },
    );
    fireEvent.click(screen.getByText("Create Stage"));
    await waitFor(() => {
      expect(screen.getByText("Stage: TheMaze")).toBeInTheDocument();
    });
    const box = screen.getByRole("checkbox", { name: "walls block sight" });
    expect(box).not.toBeChecked();
    fireEvent.click(box);
    fireEvent.click(screen.getByText("Save Stage & Anchors"));
    await waitFor(() => {
      expect(mockWriteFile).toHaveBeenCalledTimes(1);
    });
    expect(JSON.parse(mockWriteFile.mock.calls[0][2] as string).entity.walls_block_sight).toBe(true);
    fireEvent.click(box);
    fireEvent.click(screen.getByText("Save Stage & Anchors"));
    await waitFor(() => {
      expect(mockWriteFile).toHaveBeenCalledTimes(2);
    });
    const saved = JSON.parse(mockWriteFile.mock.calls[1][2] as string);
    expect("walls_block_sight" in saved.entity).toBe(false);
  });

  it("removes the last obstacle and drops the field", async () => {
    renderEditor([]);

    fireEvent.change(
      screen.getByPlaceholderText("New stage key (e.g. TheSwamp)"),
      { target: { value: "TheSwamp" } },
    );
    fireEvent.click(screen.getByText("Create Stage"));
    await waitFor(() => {
      expect(screen.getByText("Stage: TheSwamp")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText("Add Obstacle"));
    await waitFor(() => {
      expect(screen.getByText("Obstacles (1)")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText("Remove"));
    await waitFor(() => {
      expect(screen.getByText("Obstacles (0)")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText("Save Stage & Anchors"));
    await waitFor(() => {
      expect(mockWriteFile).toHaveBeenCalledTimes(1);
    });
    const saved = JSON.parse(mockWriteFile.mock.calls[0][2] as string);
    expect("obstacles" in saved.entity).toBe(false);
  });

  it("adds a gate, saves it, then removes it and drops the field", async () => {
    renderEditor([]);

    fireEvent.change(
      screen.getByPlaceholderText("New stage key (e.g. TheSwamp)"),
      { target: { value: "TheSwamp" } },
    );
    fireEvent.click(screen.getByText("Create Stage"));
    await waitFor(() => {
      expect(screen.getByText("Stage: TheSwamp")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText("Add Gate"));
    await waitFor(() => {
      expect(screen.getByText("Gates (1)")).toBeInTheDocument();
    });
    fireEvent.change(screen.getByRole("textbox", { name: "gate 0 id" }), {
      target: { value: "G" },
    });
    fireEvent.click(screen.getByText("Save Stage & Anchors"));
    await waitFor(() => {
      expect(mockWriteFile).toHaveBeenCalledTimes(1);
    });
    const first = JSON.parse(mockWriteFile.mock.calls[0][2] as string);
    expect(first.entity.gates).toEqual([
      {
        id: "G",
        opening: "Quest",
        obstacle: { kind: "Wall", shape: "Box", x: 0, z: 0, half_x: 1, half_z: 1, yaw: 0 },
      },
    ]);

    // the gate card has its own Remove; the gate's obstacle has none
    fireEvent.click(screen.getByText("Remove"));
    await waitFor(() => {
      expect(screen.getByText("Gates (0)")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText("Save Stage & Anchors"));
    await waitFor(() => {
      expect(mockWriteFile).toHaveBeenCalledTimes(2);
    });
    const second = JSON.parse(mockWriteFile.mock.calls[1][2] as string);
    expect("gates" in second.entity).toBe(false);
  });

  it("adds a ground zone, saves it, then removes it and drops the field", async () => {
    renderEditor([]);

    fireEvent.change(
      screen.getByPlaceholderText("New stage key (e.g. TheSwamp)"),
      { target: { value: "TheSwamp" } },
    );
    fireEvent.click(screen.getByText("Create Stage"));
    await waitFor(() => {
      expect(screen.getByText("Stage: TheSwamp")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText("Add Ground"));
    await waitFor(() => {
      expect(screen.getByText("Ground (1)")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText("Save Stage & Anchors"));
    await waitFor(() => {
      expect(mockWriteFile).toHaveBeenCalledTimes(1);
    });
    const first = JSON.parse(mockWriteFile.mock.calls[0][2] as string);
    expect(first.entity.ground).toEqual([
      { kind: "Water", shape: "Circle", x: 0, z: 0, radius: 1 },
    ]);

    fireEvent.click(screen.getByText("Remove"));
    await waitFor(() => {
      expect(screen.getByText("Ground (0)")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText("Save Stage & Anchors"));
    await waitFor(() => {
      expect(mockWriteFile).toHaveBeenCalledTimes(2);
    });
    const second = JSON.parse(mockWriteFile.mock.calls[1][2] as string);
    expect("ground" in second.entity).toBe(false);
  });
});

describe("StageEditor ground spans", { timeout: 30000 }, () => {
  const box = { shape: "Box", x: 0, z: 0, half_x: 7, half_z: 2 };
  const deck = { group: "stream", deck_id: "east" };
  const ground = [
    { ...box, kind: "Water", span: ["River", "stream"] },
    { ...box, kind: "Paved", span: ["Deck", deck], yaw: 15, effects: [] },
    {
      ...box,
      kind: "Paved",
      span: ["Bay", { ...deck, positive: true, negative: false }],
      yaw: 15,
    },
  ];

  beforeEach(async () => {
    vi.clearAllMocks();
    mockReadFile
      .mockResolvedValueOnce(
        JSON.stringify({
          ...villageStage,
          entity: { ...villageStage.entity, ground },
        }),
      )
      .mockResolvedValueOnce(serializeDefinition(villagePortal));
    renderEditor();
    openVillage();
    await screen.findByText("Ground (3)");
  });

  const save = () =>
    screen.getByRole("button", { name: "Save Stage & Anchors" });
  const blocked = (reason: RegExp) => {
    fireEvent.click(save());
    expect(mockWriteFile).not.toHaveBeenCalled();
    expect(screen.getByText(reason)).toBeInTheDocument();
  };
  const pick = (name: string, value: string) => {
    fireEvent.mouseDown(screen.getByRole("combobox", { name }));
    fireEvent.click(
      screen
        .getAllByText(value, { selector: ".ant-select-item-option-content" })
        .at(-1)!,
    );
  };

  it("blocks a Circle Deck and restores its authored box on repair", async () => {
    pick("ground 1 shape", "Circle");
    blocked(/ground 1.*Deck.*Box/i);
    pick("ground 1 shape", "Box");
    fireEvent.click(save());
    await waitFor(() => expect(mockWriteFile).toHaveBeenCalledTimes(2));
    expect(
      JSON.parse(String(mockWriteFile.mock.calls[0][2])).entity.ground,
    ).toEqual(ground);
  });

  it("checks kind and matching yaw after edits and saves a repaired pair", async () => {
    pick("ground 0 kind", "Dry");
    blocked(/ground 0.*River.*Water/i);
    pick("ground 0 kind", "Water");
    const turn = (i: number) =>
      fireEvent.change(screen.getByLabelText(`ground ${i} yaw`), {
        target: { value: "30" },
      });
    turn(2);
    blocked(/ground 2.*Bay.*yaw.*15/i);
    turn(1);
    fireEvent.click(save());
    await waitFor(() => expect(mockWriteFile).toHaveBeenCalledTimes(2));
    expect(
      JSON.parse(String(mockWriteFile.mock.calls[0][2])).entity.ground,
    ).toEqual([
      ground[0],
      { ...ground[1], yaw: 30 },
      { ...ground[2], yaw: 30 },
    ]);
  });

  it("blocks orphaned spans until their dependents are removed", async () => {
    const remove = () =>
      fireEvent.click(
        screen
          .getByText("ground 0")
          .closest(".ant-card-head")!
          .querySelector("button")!,
      );
    remove();
    blocked(/Deck.*River.*stream/i);
    remove();
    blocked(/Bay.*Deck.*east/i);
    remove();
    fireEvent.click(save());
    await waitFor(() => expect(mockWriteFile).toHaveBeenCalledTimes(2));
    expect(
      JSON.parse(String(mockWriteFile.mock.calls[0][2])).entity,
    ).not.toHaveProperty("ground");
  });
});
