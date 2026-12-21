import { describe, it, expect, vi, beforeEach } from "vitest";
import { StageEditor } from "@components/stage-editor";
import {
  createAnchorDefinition,
  createStageDefinition,
  serializeDefinition,
} from "@components/stage-editor/stage-file-utils";
import { AnchorType, createDefaultAnchor } from "@models/anchor.types";
import { EntityType, getDefaultEntityReferences } from "@models/common.types";
import {
  AnchorSlot, GeneratorKind, RoomRole, createDefaultGeneratorSpec,
  createDefaultMazeRules, createDefaultRequirement, createDefaultWaterRules,
} from "@models/generator.types";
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

  const openGenerator = async (generator: ReturnType<typeof createDefaultGeneratorSpec>) => {
    const entity = {
      ...createDefaultStage(), generator,
      look: { paint: "Grass", backdrop: "Grass", light: { moon: 6750 }, torches: [] },
    };
    mockReadFile.mockResolvedValueOnce(serializeDefinition(createStageDefinition("TheVillage", entity)));
    renderEditor();
    openVillage();
    await screen.findByRole("combobox", { name: "Generator kind" });
    return entity;
  };

  const savedEntity = async () => {
    fireEvent.click(screen.getByText("Save Stage & Anchors"));
    await waitFor(() => expect(mockWriteFile).toHaveBeenCalledTimes(1));
    return JSON.parse(mockWriteFile.mock.calls[0][2]).entity;
  };

  it("keeps Forest settings and look on a switch to Crypt, reporting conflicts", async () => {
    const generator = createDefaultGeneratorSpec(GeneratorKind.Forest);
    generator.connections.branch_slack = 0;
    generator.requirements.push({
      ...createDefaultRequirement(RoomRole.Objective), tags: { guard: true, min_exits: 2 },
    });
    generator.water = createDefaultWaterRules();
    generator.wildlife = { open_clearance: 16.5 };
    const entity = await openGenerator(generator);
    expect(screen.getByRole("spinbutton", { name: "Branch slack" })).toHaveDisplayValue("0");
    expect(screen.getByLabelText("requirement 2 guard")).toBeChecked();
    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Generator kind" }));
    fireEvent.click(await screen.findByText("Crypt", { selector: ".ant-select-item-option-content" }));
    expect(screen.getByText(/only a Forest generator places guard packs/)).toBeInTheDocument();
    expect(screen.getByText(/only a Forest or a Swamp generator has water/)).toBeInTheDocument();
    expect(screen.getByText(/only a Forest generator has wildlife/)).toBeInTheDocument();
    expect(await savedEntity()).toEqual({ ...entity, generator: { ...generator, generator: "Crypt" } });
  });

  it("clears optional generator fields without dropping other room tags", async () => {
    const generator = createDefaultGeneratorSpec(GeneratorKind.Forest);
    generator.requirements[1].tags = { guard: true, torches: false };
    generator.connections.branch_slack = 0;
    await openGenerator(generator);
    fireEvent.click(screen.getByLabelText("requirement 1 guard"));
    fireEvent.change(screen.getByRole("spinbutton", { name: "Branch slack" }), { target: { value: "" } });
    fireEvent.click(screen.getByText("Add slot room"));
    fireEvent.click(screen.getByLabelText("Remove slot room 0"));
    const saved = (await savedEntity()).generator;
    expect(saved.requirements[1].tags).toEqual({ torches: false });
    expect(saved.connections).not.toHaveProperty("branch_slack");
    expect(saved).not.toHaveProperty("slot_rooms");
  });

  it("preserves a builder-placed Swamp Shrine while editing the healing count", async () => {
    const generator = createDefaultGeneratorSpec(GeneratorKind.Swamp);
    const entity = await openGenerator(generator);
    expect(screen.getByText("spec checks pass")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("spinbutton", { name: "Healing shrines" }), { target: { value: "3" } });
    expect(await savedEntity()).toEqual({
      ...entity, generator: { ...generator, healing_shrines: 3, slot_rooms: [{ slot: "Shrine" }] },
    });
  });

  it("edits maze centre slot overrides without losing the other row", async () => {
    const generator = createDefaultGeneratorSpec();
    generator.maze = createDefaultMazeRules();
    generator.slot_rooms = [
      { slot: AnchorSlot.Chest, role: RoomRole.Boss },
      { slot: AnchorSlot.ChestGuard, role: RoomRole.Boss },
    ];
    const entity = await openGenerator(generator);
    expect(screen.getByText("spec checks pass")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Remove slot room 0"));
    expect(await savedEntity()).toEqual({
      ...entity, generator: { ...generator, slot_rooms: generator.slot_rooms.slice(1) },
    });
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
