import { describe, it, expect, vi, beforeEach, onTestFinished } from "vitest";
import { App } from "@/app";
import { StageEditor } from "@components/stage-editor";
import {
  createAnchorDefinition,
  createStageDefinition,
  serializeDefinition,
} from "@components/stage-editor/stage-file-utils";
import { stageLookProblems } from "@components/stage-editor/stage-look";
import { AnchorType, createDefaultAnchor } from "@models/anchor.types";
import { EntityType, getDefaultEntityReferences } from "@models/common.types";
import {
  AnchorSlot, GeneratorKind, RoomRole, createDefaultGeneratorSpec,
  createDefaultMazeRules, createDefaultRequirement, createDefaultWaterRules,
} from "@models/generator.types";
import { createDefaultGate, createDefaultStage, StageLook } from "@models/stage.types";
import { act, render, screen, waitFor, fireEvent } from "@testing-library/react";
import * as scanner from "@utils/entity-scanner";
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

const folders = ["first", "slow", "latest"].map(
  (name) => ({ name }) as FileSystemDirectoryHandle,
);
vi.mock("@components/folder-selector", () => ({
  FolderSelector: ({
    onFolderSelect,
  }: {
    onFolderSelect: (path: string, handle: FileSystemDirectoryHandle) => void;
  }) =>
    folders.map((handle) => (
      <button
        key={handle.name}
        onClick={() => onFolderSelect(handle.name, handle)}
      >
        {handle.name}
      </button>
    )),
}));

const mockReadFile = vi.mocked(fileUtils.readFile);
const mockWriteFile = vi.mocked(fileUtils.writeFile);

const entries = vi.fn<() => { kind: string; name: string }[]>();
const openDirectory = vi.fn();
const directoryHandle = {
  values: entries,
  getDirectoryHandle: openDirectory,
} as unknown as FileSystemDirectoryHandle;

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

const stageFiles: scanner.FileInfo[] = [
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

// Repeat saves reread the files created by earlier writes.
const readWrittenFile = async (_: FileSystemDirectoryHandle, path: string) => {
  const written = mockWriteFile.mock.calls.findLast(([, target]) => target === path);
  if (written) return written[2];
  throw new DOMException("Missing", "NotFoundError");
};

const renderEditor = (files: scanner.FileInfo[] = stageFiles) =>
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

const pick = (name: string, value: string) => {
  fireEvent.mouseDown(screen.getByRole("combobox", { name }));
  fireEvent.click(
    screen
      .getAllByText(value, { selector: ".ant-select-item-option-content" })
      .at(-1)!,
  );
};

const add = (key: string) => {
  fireEvent.change(screen.getByPlaceholderText("New anchor key"), {
    target: { value: key },
  });
  fireEvent.click(screen.getByText("Add Anchor"));
};

describe("StageEditor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    entries.mockReset().mockReturnValue([]);
    openDirectory.mockReset();
    mockReadFile.mockReset().mockImplementation(readWrittenFile);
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

  const savedEntity = async () => {
    fireEvent.click(screen.getByText("Save Stage & Anchors"));
    await waitFor(() => expect(mockWriteFile).toHaveBeenCalledTimes(1));
    return JSON.parse(mockWriteFile.mock.calls[0][2]).entity;
  };

  const openLaunchStage = async (fields: Record<string, unknown>) => {
    const entity = { ...villageStage.entity, anchors: [], ...fields };
    const disk = new Map([[stageFiles[0].path, JSON.stringify({ ...villageStage, entity })]]);
    mockReadFile.mockImplementation(async (_, path) => {
      const text = disk.get(path);
      if (text === undefined) throw new DOMException("Missing", "NotFoundError");
      return text;
    });
    mockWriteFile.mockImplementation(async (_, path, text) => { disk.set(path, text); });
    onTestFinished(() => { mockWriteFile.mockReset(); });
    renderEditor();
    openVillage();
    const box = await screen.findByRole("checkbox", { name: "open lobby on launch" });
    return { box, entity };
  };

  it.each([undefined, null, false, true])("preserves opens_lobby %s on unrelated edits", async (value) => {
    const { box, entity } = await openLaunchStage(value === undefined ? {} : { opens_lobby: value });
    expect((box as HTMLInputElement).checked).toBe(value === true);
    fireEvent.change(screen.getByLabelText("Scene name"), { target: { value: "Edited" } });
    expect(await savedEntity()).toStrictEqual({ ...entity, scene_name: "Edited" });
  });

  it("writes true when enabled and removes opens_lobby when disabled", async () => {
    const { box } = await openLaunchStage({});
    fireEvent.click(box);
    expect((await savedEntity()).opens_lobby).toBe(true);
    mockWriteFile.mockClear();
    fireEvent.click(box);
    expect(await savedEntity()).not.toHaveProperty("opens_lobby");
  });

  it("blocks malformed opens_lobby until explicitly repaired", async () => {
    const { box } = await openLaunchStage({ opens_lobby: "false" });
    expect(box).not.toBeChecked();
    expect(screen.getByText(/opens_lobby/)).toBeInTheDocument();
    expect(screen.getByText("Save Stage & Anchors").closest("button")).toBeDisabled();
    expect(mockWriteFile).not.toHaveBeenCalled();
    fireEvent.click(box);
    expect((await savedEntity()).opens_lobby).toBe(true);
  });

  const look: StageLook = {
    paint: "Grass", backdrop: "Grass", torches: [],
    light: {
      moon: 6750, ambient: 1, lamps: 1, moon_colour: [1, 1, 1],
      ambient_colour: [1, 1, 1], sky: [0, 0, 1], fog: [1, 2], sun: [45, 1],
      dark: false, lantern: false, outside: true, indoor: false,
    },
  };

  const sound = {
    sound: { owner: "Octoio", type: EntityType.Sound, key: "Rumble", version: 1, id: "Octoio:Sound:Rumble:1" },
    gain: 0, offset_ticks: [0, 2],
  };
  const warning = { sounds: [sound], eye_rows: 1, eye_columns: 16, notice: "", notice_gap_ticks: 0 };

  it("retains the gate cue and drain warning when editing a scene", async () => {
    const { entity } = await openLaunchStage({
      gates: [{ ...createDefaultGate(), id: "yard", opening_cue: "FenceBreak" }],
      look: { ...look, drain_warning: warning },
    });
    fireEvent.change(screen.getByLabelText("Scene name"), { target: { value: "Edited" } });
    expect(await savedEntity()).toStrictEqual({ ...entity, scene_name: "Edited" });
  });

  it("blocks a zone cue on a gate", async () => {
    await openLaunchStage({ gates: [{ ...createDefaultGate(), opening_cue: "SilkPuff" }] });
    expect(screen.getByText(/opening_cue/)).toBeInTheDocument();
    expect(screen.getByText("Save Stage & Anchors").closest("button")).toBeDisabled();
  });

  it.each([
    { eye_rows: 0 }, { eye_columns: 17 }, { notice_gap_ticks: -1 }, { notice: null },
    { sounds: null }, { sounds: [null] },
    ...[ { gain: -1 }, { sound: villageStage.entity.anchors[0] },
      ...[[], [-1], [0.5], [2, 2], [2, 1]].map((offset_ticks) => ({ offset_ticks })),
    ].map((patch) => ({ sounds: [{ ...sound, ...patch }] })),
  ])("rejects malformed drain warnings (%#)", (patch) => {
    const invalid = { ...look, drain_warning: { ...warning, ...patch } } as StageLook;
    expect(stageLookProblems(invalid).join()).toContain("drain_warning");
  });

  it("blocks stage and anchor writes and identifies invalid look fields", async () => {
    const invalid = {
      ...look, grass: [], light: { ...look.light, fog: [2, 2] },
      water: { stretch: 0 }, brazier: { anchors: [] }, wade_depth: -1,
    };
    mockReadFile.mockResolvedValueOnce(serializeDefinition({
      ...villageStage, entity: { ...villageStage.entity, look: invalid },
    })).mockResolvedValueOnce(serializeDefinition(villagePortal));
    renderEditor();
    openVillage();
    const save = await screen.findByText("Save Stage & Anchors");
    expect(save.closest("button")).toBeDisabled();
    for (const field of ["grass", "light.fog", "water.stretch", "brazier.anchors", "wade_depth"])
      expect(screen.getByText(new RegExp("look\\." + field))).toBeInTheDocument();
    fireEvent.click(save);
    expect(mockWriteFile).not.toHaveBeenCalled();
  });

  it.each([
    null,
    {
      ...look, light: { ...look.light, tone_reference: null, vault: null, gloom: null },
      grass: null, water: null, dress: null, pack_parent: null, dry_step: null,
      drain_warning: null, music_scene: null, water_step: null, wade_depth: null, brazier: null,
    },
  ])("preserves explicit null in optional look data (%#)", async (value) => {
    const entity = { ...createDefaultStage(), look: value };
    mockReadFile.mockResolvedValue(serializeDefinition(createStageDefinition("TheVillage", entity)));
    renderEditor();
    openVillage();
    await screen.findByText("Save Stage & Anchors");
    expect(await savedEntity()).toEqual(entity);
  });

  it("rejects missing or null required look fields", async () => {
    const invalid = {
      ...look, torches: null, light: { ...look.light, fog: null, moon: undefined },
      water: {}, brazier: {},
    };
    mockReadFile.mockResolvedValueOnce(serializeDefinition({
      ...villageStage, entity: { ...createDefaultStage(), look: invalid },
    }));
    renderEditor();
    openVillage();
    const save = await screen.findByText("Save Stage & Anchors");
    expect(save.closest("button")).toBeDisabled();
    for (const field of ["torches", "light.fog", "light.moon", "water.stretch", "brazier.anchors"])
      expect(screen.getByText(new RegExp("look\\." + field))).toBeInTheDocument();
    expect(mockWriteFile).not.toHaveBeenCalled();
  });

  it.each([
    { ...stageFiles[0], name: "other.stage.json", path: "sub/other.stage.json" },
    { name: "other.STAGE.JSON", path: "sub/other.STAGE.JSON", isEntity: false },
  ])("checks $path for duplicate daylight references on each save", async (other) => {
    const reference = {
      ...look, light: { ...look.light, tone_reference: true, future: 42 },
      wade_depth: 0, grass: [look.light.sky, look.light.sky, look.light.sky],
    };
    const entity = { ...createDefaultStage(), look: reference };
    mockReadFile.mockResolvedValueOnce(serializeDefinition(createStageDefinition("TheVillage", entity)))
      .mockResolvedValueOnce("{")
      .mockResolvedValueOnce(serializeDefinition(createStageDefinition("Other", entity)))
      .mockResolvedValueOnce(serializeDefinition(createStageDefinition("Other", createDefaultStage())))
      .mockResolvedValueOnce(serializeDefinition(createStageDefinition("TheVillage", entity)));
    renderEditor([...stageFiles, other]);
    openVillage();
    fireEvent.click(await screen.findByText("Save Stage & Anchors"));
    await waitFor(() => expect(mockNotification.error).toHaveBeenCalledWith(
      expect.objectContaining({ description: expect.stringContaining("Cannot check daylight reference in " + other.path) }),
    ));
    expect(mockWriteFile).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Save Stage & Anchors"));
    await waitFor(() => expect(mockNotification.error).toHaveBeenCalledWith(
      expect.objectContaining({ description: expect.stringContaining("Clear look.light.tone_reference in " + other.path) }),
    ));
    expect(mockWriteFile).not.toHaveBeenCalled();
    expect(await savedEntity()).toEqual(entity);
    expect(mockReadFile.mock.calls.map(([, path]) => path)).toEqual([
      stageFiles[0].path, other.path, other.path, other.path, stageFiles[0].path,
    ]);
  });

  const openLook = async (value: unknown) => {
    mockReadFile.mockImplementation(async (_, path) => path === stageFiles[0].path
      ? serializeDefinition({ ...villageStage, entity: { ...createDefaultStage(), look: value } })
      : readWrittenFile(_, path));
    renderEditor();
    openVillage();
    await screen.findByText("Save Stage & Anchors");
  };

  const click = (text: string) => fireEvent.click(screen.getByText(text));
  const editNumber = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });

  it.each([true, false])("repairs music_scene and saves the explicit choice or clears it (%s)", async (clear) => {
    const base = { ...look, future: 42 };
    await openLook({ ...base, music_scene: ["Explore"] });
    expect(screen.getByText("Save Stage & Anchors").closest("button")).toBeDisabled();
    expect(screen.getByText(/look\.music_scene/)).toBeInTheDocument();
    click("Music");
    click("Clear invalid music_scene");
    pick("Music scene", "Village");
    if (clear) {
      const select = screen.getByRole("combobox", { name: "Music scene" }).closest(".ant-select")!;
      fireEvent.mouseDown(select.querySelector(".ant-select-clear")!);
    }
    expect((await savedEntity()).look).toStrictEqual(clear ? base : { ...base, music_scene: "Village" });
  });

  it("authors a stage look from explicit choices and adds optional details", async () => {
    renderEditor([]);
    fireEvent.change(screen.getByPlaceholderText("New stage key (e.g. TheSwamp)"), {
      target: { value: "NewStage" },
    });
    click("Create Stage");
    click("Add stage look");
    await screen.findByText("Create look");
    pick("Paint", "Slab");
    pick("Backdrop", "Mire");
    expect(screen.getByText("Create look").closest("button")).toBeDisabled();
    pick("Lighting source", "Manual lighting");
    click("Create look");
    expect(screen.getByText(/lighting is blank/i)).toBeInTheDocument();
    expect(screen.getByText("Save Stage & Anchors").closest("button")).toBeDisabled();
    click("Ground and steps");
    pick("Dry step", "Stone");
    editNumber("Wade depth", "0.25");
    click("Lighting");
    click("Daylight reference");
    editNumber("Sun Elevation", "35");
    editNumber("Fog Far", "62");
    editNumber("Ambient", "25");
    editNumber("Ambient colour R", "1");
    expect(screen.getByText(/daylight reference requires/i)).toBeInTheDocument();
    expect(screen.getByText("Save Stage & Anchors").closest("button")).toBeDisabled();
    editNumber("Moon", "200");
    editNumber("Moon colour G", "1");
    click("Add vault");
    editNumber("Stone R", "5.125");
    click("Add gloom");
    editNumber("Sight near", "30");
    expect(screen.getByText(/sight_near no further than sight_far/i)).toBeInTheDocument();
    editNumber("Sight near", "3");
    click("Grass and water");
    click("Add grass");
    click("Add water");
    editNumber("Stretch", "0");
    expect(screen.getByText("Save Stage & Anchors").closest("button")).toBeDisabled();
    editNumber("Stretch", "2");
    click("Dressing");
    click("Add dress");
    click("Door frames");
    const saved = (await savedEntity()).look;
    expect(saved).toMatchObject({
      paint: "Slab", backdrop: "Mire", dry_step: "Stone", wade_depth: 0.25,
      light: { tone_reference: true, vault: { stone: [5.125, 0, 0] }, gloom: { levels: 10, sight_near: 3 } },
      water: { stretch: 2 }, dress: { door_frames: true }, torches: [],
    });
    expect(saved.grass).toHaveLength(3);
    expect(saved.pack_parent).toBeUndefined();
  }, 20000);

  it("copies only authored lighting from a chosen source without its daylight designation", async () => {
    const source = { ...stageFiles[0], name: "source.stage.json", path: "sub/source.stage.json" };
    const light = { ...look.light, tone_reference: true, vault: null, future: { keep: 1 } };
    const sourceText = serializeDefinition(createStageDefinition("Source", {
      ...createDefaultStage(), look: { ...look, light, wade_depth: 7 },
    }));
    mockReadFile.mockImplementation(async (_, path) => path === source.path ? sourceText :
      serializeDefinition(createStageDefinition("TheVillage", createDefaultStage())));
    renderEditor([...stageFiles, source]);
    openVillage();
    fireEvent.click(await screen.findByText("Add stage look"));
    await screen.findByText("Create look");
    pick("Paint", "Slab");
    pick("Backdrop", "Mire");
    pick("Lighting source", source.path);
    await waitFor(() => expect(screen.getByText("Create look").closest("button")).toBeEnabled());
    click("Create look");
    click("Lighting");
    editNumber("Moon colour G", "3.75");
    expect((await savedEntity()).look).toEqual({
      paint: "Slab", backdrop: "Mire", torches: [],
      light: { ...look.light, moon_colour: [1, 3.75, 1], vault: null, future: { keep: 1 } },
    });
    expect(mockWriteFile.mock.calls[0][1]).toBe(stageFiles[0].path);
    expect(mockReadFile.mock.calls.some(([, path]) => path === source.path)).toBe(true);
  });

  it("offers manual lighting when a source is missing and never silently creates a look", async () => {
    const missing = { ...stageFiles[0], name: "missing.stage.json", path: "missing.stage.json" };
    const current = serializeDefinition(createStageDefinition("TheVillage", createDefaultStage()));
    mockReadFile.mockResolvedValueOnce(current);
    renderEditor([...stageFiles, missing]);
    openVillage();
    fireEvent.click(await screen.findByText("Add stage look"));
    await screen.findByText(/No usable lighting/i);
    mockReadFile.mockResolvedValueOnce(current);
    pick("Paint", "Grass");
    pick("Backdrop", "Mire");
    expect(screen.getByText("Create look").closest("button")).toBeDisabled();
    pick("Lighting source", "Manual lighting");
    click("Cancel");
    expect(await savedEntity()).not.toHaveProperty("look");
  });

  it("checks every typed look block even when required keys are present", () => {
    const malformed = {
      ...look, backdrop: "Unknown", pack_parent: "Unknown", dry_step: false, water_step: "Unknown",
      grass: [[1, 2], look.light.sky, look.light.sky],
      light: {
        ...look.light, sky: [1, 2, Infinity], ambient: "1",
        vault: { fill_intensity: 1, fill_height: 0, fill_reach: "3", rock_self_lit: false, stone: [] },
      },
      torches: [{ anchor: "Lamp", offsets: "invalid" }],
      brazier: { anchors: ["Zone", "Unknown"], offset: [1, 2, 3] },
      dress: { rock_shell: 1, slab_floor: true, door_frames: false, channel_dress: false },
      water: {
        deep_a: [0, 1, 2], deep_b: [0, 1, 2], sheen: [0, 1, 2], sheen_strength: null,
        shallows: [0, "1", 2], flow: [1, 2, 3], stretch: 1, ripple_mix: 1, crest: 1, trough: 0, shore_strength: 1,
      },
    };
    const problems = stageLookProblems(malformed as unknown as StageLook).join("\n");
    for (const path of [
      "backdrop", "pack_parent", "dry_step", "water_step", "grass", "light.sky", "light.ambient",
      "light.vault.fill_reach", "light.vault.rock_self_lit", "light.vault.stone", "torches[0].anchor",
      "torches[0].offsets", "brazier.anchors", "brazier.offset", "dress.rock_shell", "water.sheen_strength",
      "water.shallows", "water.flow",
    ]) expect(problems).toContain("look." + path);
  });

  const ring = { within: 0.5, cover: 0.7, sheet: 0.2, drip: 0.1, torch: 0, pool: 1, candles: 0.4, floors: [4, 3, 1, 0] };
  const dressed = { rock_shell: true, slab_floor: true, door_frames: false, channel_dress: false };
  const tint = { swatches: [[0.1, 0.2, 0.3]], fill: [1, 1, 1], fire: { edge: [1, 0, 1], heart: [1, 1, 1], light: [1, 0, 1] } };

  it("accepts a poured stage with colours of its own and names what is wrong in one", () => {
    const good = { ...look, dress: { ...dressed, pour: [ring, { ...ring, within: 1 }] }, tint };
    expect(stageLookProblems(good as StageLook)).toEqual([]);
    const bad = {
      ...look,
      dress: { ...dressed, pour: [{ ...ring, cover: 2 }, { ...ring, floors: [-1] }] },
      tint: { swatches: [[1, 2]], lantern: "white", fire: { ...tint.fire, heart: null } },
    };
    const problems = stageLookProblems(bad as unknown as StageLook).join("\n");
    for (const path of [
      "dress.pour[0].cover", "dress.pour[1].within", "dress.pour[1].floors", "tint.swatches", "tint.lantern",
      "tint.fire.heart",
    ]) expect(problems).toContain("look." + path);
    expect(stageLookProblems({ ...look, dress: { ...dressed, pour: 3 } } as unknown as StageLook).join())
      .toContain("look.dress.pour");
  });

  it("edits the rings of a pour and the colours of a stage", async () => {
    await openLook({ ...look, dress: { ...dressed, pour: [ring] }, tint: { swatches: [] } });
    click("Dressing");
    editNumber("Ring 1 cover", "0.25");
    editNumber("Ring 1 floor 4", "2");
    click("Add ring");
    click("Add swatch");
    editNumber("Swatch 1 G", "0.5");
    click("Add fire");
    editNumber("Fire edge R", "0.6");
    const saved = (await savedEntity()).look as unknown as StageLook;
    expect(saved.dress?.pour).toEqual([
      { ...ring, cover: 0.25, floors: [4, 3, 1, 2] },
      { within: 1, cover: 0, sheet: 0, drip: 0, torch: 0, pool: 0, candles: 0, floors: [1, 0, 0, 0] },
    ]);
    expect(saved.tint).toEqual({
      swatches: [[0, 0.5, 0]],
      fire: { edge: [0.6, 1, 1], heart: [1, 1, 1], light: [1, 1, 1] },
    });
  });

  it("blocks malformed stage look values until explicitly repaired", async () => {
    await openLook({
      ...look, paint: "Bogus", grass: null, future: 3,
      light: { ...look.light, moon_colour: "bad", sun: [0, 31], dark: "no", lamps: "2" },
      torches: [{ anchor: "Zone", offsets: [[null, 7]] }],
    });
    const save = screen.getByText("Save Stage & Anchors").closest("button");
    expect(save).toBeDisabled();
    click("Ground and steps");
    pick("Paint", "Mire");
    click("Lighting");
    editNumber("Moon colour G", "2");
    click("Dark");
    editNumber("Lamps", "3");
    click("Torches and brazier");
    editNumber("Torch 1 offset 1 X", "4");
    expect(save).toBeDisabled();
    editNumber("Sun Elevation", "42");
    expect((await savedEntity()).look).toEqual({
      ...look, paint: "Mire", grass: null, future: 3,
      light: { ...look.light, moon_colour: [0, 2, 0], sun: [42, 31], dark: true, lamps: 3 },
      torches: [{ anchor: "Zone", offsets: [[4, 7]] }],
    });
  }, 15000);

  it("edits a stage look without rounding siblings or replacing unknowns and nulls", async () => {
    const original = {
      ...look, future: 11, water: null, dry_step: null,
      light: { ...look.light, vault: null, moon_colour: [2, -0.123456789012, 3], extra: true },
      torches: [{ anchor: "Zone", offsets: [[1, 2]], future: "keep" }],
      brazier: { anchors: ["Board"], offset: [9, 4], extra: 1 },
    };
    await openLook(original);
    click("Lighting");
    editNumber("Moon colour R", "4.5");
    click("Torches and brazier");
    click("Add offset to torch 1");
    editNumber("Torch 1 offset 2 X", "-7");
    click("Remove torch 1 offset 1");
    click("Add Portal anchor");
    click("Remove brazier anchor 1");
    expect((await savedEntity()).look).toEqual({
      ...original, light: { ...original.light, moon_colour: [4.5, -0.123456789012, 3] },
      torches: [{ ...original.torches[0], offsets: [[-7, 0]] }],
      brazier: { ...original.brazier, anchors: ["Portal"] },
    });
  }, 15000);

  it("clears optional blocks and builds new light groups without filling absent fields", async () => {
    await openLook({ ...look, grass: [look.light.sky, look.light.sky, look.light.sky] });
    click("Grass and water");
    click("Remove grass");
    click("Torches and brazier");
    click("Add Board torch");
    click("Add Zone torch");
    click("Remove torch 1");
    click("Add offset to torch 1");
    click("Add Portal brazier");
    editNumber("Brazier offset Z", "3.75");
    expect((await savedEntity()).look).toEqual({
      ...look, torches: [{ anchor: "Zone", offsets: [[0, 0]] }],
      brazier: { anchors: ["Portal"], offset: [0, 3.75] },
    });
  }, 15000);

  it("opens malformed stage look sections safely and clears the look", async () => {
    await openLook({
      ...look, light: { fog: {}, sun: null, moon_colour: "bad" }, grass: [null],
      water: {}, torches: [null, { offsets: {} }], brazier: { anchors: {} },
      dress: {}, paint: {},
    });
    for (const section of ["Ground and steps", "Lighting", "Grass and water", "Dressing", "Torches and brazier"])
      click(section);
    click("Remove stage look");
    expect(await savedEntity()).not.toHaveProperty("look");
  }, 15000);

  const openGenerator = async (generator: ReturnType<typeof createDefaultGeneratorSpec>) => {
    const entity = {
      ...createDefaultStage(), generator,
      look,
    };
    mockReadFile.mockResolvedValue(serializeDefinition(createStageDefinition("TheVillage", entity)));
    renderEditor();
    openVillage();
    await screen.findByRole("combobox", { name: "Generator kind" });
    return entity;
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

  it.each([
    [0, { ...villageStage, type: EntityType.Status }],
    [1, { ...villagePortal, type: EntityType.Status }],
    [1, { ...villagePortal, id: "different" }],
    [1, { ...villagePortal, version: 2 }],
  ] as const)("aborts the entire batch when loaded destination %i changes (%#)", async (index, replacement) => {
    const disk = [villageStage, villagePortal].map(serializeDefinition);
    mockReadFile.mockImplementation(async (_, path) => disk[path === stageFiles[0].path ? 0 : 1]);
    renderEditor();
    openVillage();
    const save = await screen.findByText("Save Stage & Anchors");
    disk[index] = serializeDefinition(replacement);
    fireEvent.click(save);
    await waitFor(() => expect(mockNotification.error).toHaveBeenCalledWith(
      expect.objectContaining({ description: expect.stringContaining(stageFiles[index].path) }),
    ));
    expect(mockWriteFile).not.toHaveBeenCalled();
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

  it.each(["loaded", "pending"])(
    "drops a %s stage on folder change",
    async (state) => {
      let finish!: (content: string) => void;
      const pending = new Promise<string>((resolve) => {
        finish = resolve;
      });
      mockReadFile
        .mockResolvedValueOnce(serializeDefinition(villageStage))
        .mockReturnValueOnce(pending);
      const { rerender } = renderEditor();
      openVillage();
      await waitFor(() => expect(mockReadFile).toHaveBeenCalledTimes(2));
      const complete = () =>
        act(async () => {
          finish(serializeDefinition(villagePortal));
          await pending;
        });
      if (state === "loaded") {
        await complete();
        expect(screen.getByText("Save Stage & Anchors")).toBeInTheDocument();
      }
      rerender(
        <StageEditor
          files={stageFiles}
          directoryHandle={{} as FileSystemDirectoryHandle}
          entityReferences={getDefaultEntityReferences()}
        />,
      );
      if (state === "pending") await complete();
      expect(screen.queryByText("Save Stage & Anchors")).toBeNull();
      expect(mockWriteFile).not.toHaveBeenCalled();
    },
  );

  it("finds an untyped malformed anchor in the scanned subfolder", async () => {
    const nested = {
      values: () => [{ kind: "file", name: stageFiles[1].name }],
      getFileHandle: async () => ({
        getFile: async () => ({ text: async () => "{" }),
      }),
    };
    const root = {
      values: () => [{ kind: "directory", name: "nested" }],
      getDirectoryHandle: async () => nested,
    } as unknown as FileSystemDirectoryHandle;
    const { files } = await scanner.scanFolderForEntities("test", root);
    expect(files[0].entityType).toBeUndefined();
    mockReadFile.mockImplementation(async (_, path) => {
      if (path === stageFiles[0].path) return serializeDefinition(villageStage);
      if (path === files[0].path) return "{";
      throw new DOMException("Missing", "NotFoundError");
    });
    renderEditor([stageFiles[0], ...files]);
    openVillage();
    await waitFor(() =>
      expect(mockNotification.error).toHaveBeenCalledWith(
        expect.objectContaining({
          description: expect.stringContaining(files[0].path),
        }),
      ),
    );
    expect(screen.queryByText("Save Stage & Anchors")).toBeNull();
    expect(mockWriteFile).not.toHaveBeenCalled();
  });

  it("rejects ambiguous filenames before opening an anchor", async () => {
    mockReadFile.mockResolvedValueOnce(serializeDefinition(villageStage));
    renderEditor([
      ...stageFiles,
      {
        ...stageFiles[1],
        entityType: undefined,
        path: "other/" + stageFiles[1].name,
      },
    ]);
    openVillage();
    await waitFor(() =>
      expect(mockNotification.error).toHaveBeenCalledWith(
        expect.objectContaining({
          description: expect.stringContaining(stageFiles[1].name),
        }),
      ),
    );
    expect(mockReadFile).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Save Stage & Anchors")).toBeNull();
    expect(mockWriteFile).not.toHaveBeenCalled();
  });

  it.each([
    [
      "missing transform",
      serializeDefinition({
        ...villagePortal,
        entity: { ...villagePortal.entity, transform: undefined },
      }),
    ],
    ["wrong owner", serializeDefinition({ ...villagePortal, owner: "Other" })],
    ["wrong version", serializeDefinition({ ...villagePortal, version: 2 })],
    ["wrong id", serializeDefinition({ ...villagePortal, id: "Other" })],
    [
      "wrong type",
      serializeDefinition({ ...villagePortal, type: EntityType.Stage }),
    ],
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
      mockReadFile.mockImplementation(async (_directory, path) =>
        serializeDefinition(path === stageFiles[0].path ? villageStage : repaired));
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
    mockReadFile.mockImplementation(async (_, path) =>
      path === stageFiles[0].path ? serializeDefinition(villageStage) : readWrittenFile(_, path));
    fireEvent.click(screen.getByText("Save Stage & Anchors"));
    await waitFor(() => expect(mockWriteFile).toHaveBeenCalledTimes(2));
    expect(JSON.parse(mockWriteFile.mock.calls[1][2]).entity.type).toBe(
      AnchorType.SpawnPoint,
    );
  });

  it("uses only the latest completed scan for a shared stage in the app", async () => {
    const empty = await scanner.scanFolderForEntities("empty", {
      values: () => [],
    } as unknown as FileSystemDirectoryHandle);
    const old = { ...empty, files: stageFiles };
    const nested = "nested/" + stageFiles[1].name;
    const latest = {
      ...empty,
      files: [stageFiles[0], { ...stageFiles[1], path: nested }],
    };
    let slowDone!: (result: typeof old) => void;
    let latestDone!: (result: typeof latest) => void;
    const slow = new Promise<typeof old>((resolve) => {
      slowDone = resolve;
    });
    const last = new Promise<typeof latest>((resolve) => {
      latestDone = resolve;
    });
    const scan = vi
      .spyOn(scanner, "scanFolderForEntities")
      .mockResolvedValueOnce(old)
      .mockReturnValueOnce(slow)
      .mockReturnValueOnce(last);
    mockReadFile.mockImplementation(async (handle, path) => {
      if (path === stageFiles[0].path) return serializeDefinition(villageStage);
      if (path === (handle === folders[0] ? stageFiles[1].path : nested))
        return serializeDefinition(villagePortal);
      throw new DOMException("Missing", "NotFoundError");
    });
    try {
      render(<App />);
      fireEvent.click(screen.getByText("first"));
      await waitFor(() => expect(mockNotification.success).toHaveBeenCalled());
      fireEvent.click(screen.getByText("Stage Editor"));
      await screen.findByRole("combobox", { name: "Stage file" });
      openVillage();
      await screen.findByText("Save Stage & Anchors");
      fireEvent.click(screen.getByText("Load Files"));
      fireEvent.click(screen.getByText("slow"));
      fireEvent.click(screen.getByText("latest"));
      fireEvent.click(screen.getByText("Stage Editor"));
      expect(screen.queryByText("Save Stage & Anchors")).toBeNull();
      const select = screen.getByRole("combobox", { name: "Stage file" });
      fireEvent.mouseDown(select);
      expect(screen.queryByText(stageFiles[0].name)).toBeNull();
      fireEvent.keyDown(select, { key: "Escape", keyCode: 27 });
      await act(async () => {
        latestDone(latest);
        await last;
      });
      await act(async () => {
        slowDone(old);
        await slow;
      });
      openVillage();
      fireEvent.click(await screen.findByText("Save Stage & Anchors"));
      await waitFor(() => expect(mockWriteFile).toHaveBeenCalledTimes(2));
      expect(
        mockWriteFile.mock.calls.map(([handle, path]) => [handle, path]),
      ).toEqual([
        [folders[2], stageFiles[0].path],
        [folders[2], nested],
      ]);
      expect(JSON.parse(mockWriteFile.mock.calls[1][2])).toEqual(villagePortal);
    } finally {
      scan.mockRestore();
    }
  });

  const create = (key: string) => {
    fireEvent.change(
      screen.getByPlaceholderText("New stage key (e.g. TheSwamp)"),
      { target: { value: key } },
    );
    fireEvent.click(screen.getByText("Create Stage"));
  };

  it("keeps the first daylight reference when creating another stage without rescanning", async () => {
    const seed = stageFiles[0];
    const first = "stage/first.stage.json";
    const disk = new Map([[seed.path, serializeDefinition(createStageDefinition("TheVillage", {
      ...createDefaultStage(), look,
    }))]]);
    entries.mockReturnValue([{ kind: "directory", name: "stage" }]);
    openDirectory.mockResolvedValue({
      values: () => [...disk.keys()].map((path) => ({ kind: "file", name: path.slice("stage/".length) })),
    });
    mockReadFile.mockImplementation(async (_, path) => {
      const text = disk.get(path);
      if (!text) throw new DOMException("Missing", "NotFoundError");
      return text;
    });
    mockWriteFile.mockImplementationOnce(async (_, path, text) => { disk.set(path, text); });
    renderEditor([seed]);
    const startReference = async (key: string, source: string) => {
      create(key);
      click("Add stage look");
      await screen.findByText("Create look");
      pick("Paint", "Grass");
      pick("Backdrop", "Stone");
      pick("Lighting source", source);
      click("Create look");
      click("Lighting");
      click("Daylight reference");
    };
    await startReference("First", seed.path);
    await savedEntity();
    const saved = disk.get(first)!;
    expect(JSON.parse(saved).entity.look.light.tone_reference).toBe(true);
    await startReference("Second", first);
    add("SecondPortal");
    click("Save Stage & Anchors");
    await waitFor(() => expect(mockNotification.error).toHaveBeenCalledWith(
      expect.objectContaining({ description: expect.stringContaining("Clear look.light.tone_reference in " + first) }),
    ));
    expect(mockWriteFile).toHaveBeenCalledTimes(1);
    expect(disk.get(first)).toBe(saved);
  }, 15000);

  it("checks late nested stage files before overwriting an existing daylight reference", async () => {
    await openLook({ ...look, light: { ...look.light, tone_reference: true } });
    entries.mockReturnValue([{ kind: "directory", name: "late" }]);
    openDirectory.mockResolvedValue({ values: () => [{ kind: "file", name: "new.STAGE.JSON" }] });
    click("Save Stage & Anchors");
    await waitFor(() => expect(mockNotification.error).toHaveBeenCalledWith(
      expect.objectContaining({ description: expect.stringContaining("Cannot check daylight reference in late/new.STAGE.JSON") }),
    ));
    expect(mockWriteFile).not.toHaveBeenCalled();
  });

  it("blocks an existing daylight reference when a new folder cannot be listed", async () => {
    await openLook({ ...look, light: { ...look.light, tone_reference: true } });
    entries.mockReturnValue([{ kind: "directory", name: "private" }]);
    openDirectory.mockRejectedValue(new DOMException("Denied", "NotAllowedError"));
    click("Save Stage & Anchors");
    await waitFor(() => expect(mockNotification.error).toHaveBeenCalledWith(
      expect.objectContaining({ description: expect.stringContaining("Cannot verify private") }),
    ));
    expect(mockWriteFile).not.toHaveBeenCalled();
  });

  it("requires positive sun elevation across lighting transitions", async () => {
    await openLook({ ...look, light: { ...look.light, sun: [-18, 9] } });
    expect(screen.getByText("Save Stage & Anchors").closest("button")).toBeDisabled();
    expect(screen.getByText(/positive elevation/)).toBeInTheDocument();
    click("Lighting");
    editNumber("Sun Elevation", "18");
    expect((await savedEntity()).look.light.sun).toEqual([18, 9]);
  });

  it("rejects manual creation over scanned files including untyped case variants", () => {
    renderEditor(
      stageFiles.map((file) => ({
        ...file,
        entityType: undefined,
        name: file.name.toUpperCase(),
        path: "nested/" + file.name.toUpperCase(),
      })),
    );
    create("TheVillage");
    expect(screen.queryByText("Save Stage & Anchors")).toBeNull();
    create("Fresh");
    add("TheVillagePortal");
    expect(screen.getByText("Anchors (0)")).toBeInTheDocument();
    add("Other");
    add("OTHER");
    expect(screen.getByText("Anchors (1)")).toBeInTheDocument();
    expect(mockWriteFile).not.toHaveBeenCalled();
  });

  it.each(["stage", "anchor", "missing default"])(
    "preflights a newly occupied %s before any write",
    async (target) => {
      renderEditor([stageFiles[0]]);
      if (target === "missing default") {
        mockReadFile.mockResolvedValueOnce(serializeDefinition(villageStage));
        openVillage();
        await screen.findByText("not saved yet");
      } else {
        create("Fresh");
        add("New");
      }
      mockReadFile.mockImplementation(async (_, path) => {
        if (path.endsWith(target === "stage" ? ".stage.json" : ".anchor.json"))
          return "{";
        throw new DOMException("Missing", "NotFoundError");
      });
      fireEvent.click(screen.getByText("Save Stage & Anchors"));
      await waitFor(() => expect(mockNotification.error).toHaveBeenCalled());
      expect(mockWriteFile).not.toHaveBeenCalled();
    },
  );

  it("blocks creation when the root inventory fails", async () => {
    renderEditor([]);
    create("Fresh");
    entries.mockImplementation(() => {
      throw new Error("Cannot list root");
    });
    fireEvent.click(screen.getByText("Save Stage & Anchors"));
    await waitFor(() =>
      expect(mockNotification.error).toHaveBeenCalledWith(
        expect.objectContaining({
          description: expect.stringContaining("Cannot list root"),
        }),
      ),
    );
    expect(mockWriteFile).not.toHaveBeenCalled();
  });

  it.each(["open", "enumerate"])(
    "stops before writing if it cannot %s a nested folder",
    async (operation) => {
      renderEditor([]);
      create("Fresh");
      add("New");
      entries.mockReturnValue([{ kind: "directory", name: "private" }]);
      const denied = new DOMException("Access denied", "NotAllowedError");
      if (operation === "open") openDirectory.mockRejectedValue(denied);
      else {
        openDirectory.mockResolvedValue({
          async *values() {
            yield { kind: "file", name: "other.json" };
            throw denied;
          },
        });
      }
      fireEvent.click(screen.getByText("Save Stage & Anchors"));
      await waitFor(() =>
        expect(mockNotification.error).toHaveBeenCalledWith(
          expect.objectContaining({
            description: expect.stringContaining("private"),
          }),
        ),
      );
      expect(mockWriteFile).not.toHaveBeenCalled();
    },
  );

  it.each(["THEVILLAGEPORTAL.anchor.json", "Fresh.STAGE.json"])(
    "rejects a late nested collision with %s without reading file contents",
    async (name) => {
      renderEditor([stageFiles[0]]);
      if (name.endsWith(".anchor.json")) {
        mockReadFile.mockResolvedValueOnce(serializeDefinition(villageStage));
        openVillage();
        await screen.findByText("not saved yet");
      } else create("Fresh");
      entries.mockReturnValue([{ kind: "directory", name: "nested" }]);
      openDirectory.mockResolvedValue({
        values: () => [{ kind: "file", name }],
      });
      mockReadFile.mockClear();
      fireEvent.click(screen.getByText("Save Stage & Anchors"));
      await waitFor(() =>
        expect(mockNotification.error).toHaveBeenCalledWith(
          expect.objectContaining({
            description: expect.stringContaining("nested/" + name),
          }),
        ),
      );
      expect(mockReadFile).not.toHaveBeenCalled();
      expect(mockWriteFile).not.toHaveBeenCalled();
    },
  );

  it("blocks the whole save if a new anchor cannot be checked", async () => {
    renderEditor([]);
    create("Fresh");
    add("New");
    mockReadFile
      .mockRejectedValueOnce(new DOMException("Missing", "NotFoundError"))
      .mockRejectedValueOnce(new DOMException("Denied", "NotAllowedError"));
    fireEvent.click(screen.getByText("Save Stage & Anchors"));
    await waitFor(() =>
      expect(mockNotification.error).toHaveBeenCalledWith(
        expect.objectContaining({
          description: expect.stringContaining("new.anchor.json"),
        }),
      ),
    );
    expect(mockWriteFile).not.toHaveBeenCalled();
  });

  it("blocks two missing references with the same destination", async () => {
    const ref = villageStage.entity.anchors[0];
    const duplicate = {
      ...ref,
      key: ref.key.toLowerCase(),
      id: ref.id.replace(ref.key, ref.key.toLowerCase()),
    };
    mockReadFile.mockResolvedValueOnce(
      serializeDefinition({
        ...villageStage,
        entity: { ...villageStage.entity, anchors: [ref, duplicate] },
      }),
    );
    renderEditor([stageFiles[0]]);
    openVillage();
    fireEvent.click(await screen.findByText("Save Stage & Anchors"));
    await waitFor(() => expect(mockNotification.error).toHaveBeenCalled());
    expect(mockWriteFile).not.toHaveBeenCalled();
  });

  it("allows repeat saves after creating new files", async () => {
    renderEditor([]);
    create("Fresh");
    add("New");
    fireEvent.click(screen.getByText("Save Stage & Anchors"));
    await waitFor(() => expect(mockNotification.success).toHaveBeenCalled());
    expect(entries).toHaveBeenCalledTimes(1);
    mockReadFile.mockImplementation(readWrittenFile);
    fireEvent.click(screen.getByText("Save Stage & Anchors"));
    await waitFor(() => expect(mockWriteFile).toHaveBeenCalledTimes(4));
    expect(entries).toHaveBeenCalledTimes(1);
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
      radius: 4.5,
      yaw: 15,
    },
  ];

  beforeEach(async () => {
    vi.clearAllMocks();
    mockReadFile.mockReset().mockImplementation(async (_, path) => {
      if (path === stageFiles[0].path)
        return serializeDefinition({ ...villageStage, entity: { ...villageStage.entity, ground } });
      if (path === stageFiles[1].path) return serializeDefinition(villagePortal);
      return readWrittenFile(_, path);
    });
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

  it("keeps an authored optional Box radius through a Bay shape repair", async () => {
    pick("ground 2 shape", "Circle");
    blocked(/ground 2.*Bay.*Box/i);
    pick("ground 2 shape", "Box");
    fireEvent.click(save());
    await waitFor(() => expect(mockWriteFile).toHaveBeenCalledTimes(2));
    expect(
      JSON.parse(String(mockWriteFile.mock.calls[0][2])).entity.ground,
    ).toEqual(ground);
  });

  it("preflights a new anchor only after span repair and reuses its saved path", async () => {
    entries.mockReset().mockReturnValue([]);
    mockReadFile.mockRejectedValueOnce(
      new DOMException("Missing", "NotFoundError"),
    );
    add("New");
    pick("ground 1 shape", "Circle");
    blocked(/ground 1.*Deck.*Box/i);
    expect(entries).not.toHaveBeenCalled();

    pick("ground 1 shape", "Box");
    fireEvent.click(save());
    await waitFor(() => expect(mockNotification.success).toHaveBeenCalled());
    expect(entries).toHaveBeenCalledTimes(1);
    expect(mockWriteFile.mock.calls[2][1]).toBe("anchor/new.anchor.json");

    mockReadFile.mockImplementation(readWrittenFile);
    fireEvent.click(save());
    await waitFor(() => expect(mockWriteFile).toHaveBeenCalledTimes(6));
    expect(entries).toHaveBeenCalledTimes(1);
    expect(mockWriteFile.mock.calls[5][1]).toBe("anchor/new.anchor.json");
    expect(
      JSON.parse(String(mockWriteFile.mock.calls[3][2])).entity.ground,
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
