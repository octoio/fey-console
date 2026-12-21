import { afterEach, expect, it, vi } from "vitest";
import { JsonImportExport } from "@components/json-import-export";
import { useSkillStore } from "@store/skill.store";
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import { fileUtils } from "@utils/file-utils";
import { useNodeOperations } from "@utils/node-operations";

vi.mock("@monaco-editor/react", () => ({
  default: ({
    value,
    onChange,
  }: {
    value: string;
    onChange: (text: string) => void;
  }) => (
    <textarea
      aria-label="JSON"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
}));

const store = useSkillStore.getState;
const skill = (name: string, radius: number) =>
  JSON.stringify({
    type: "Skill",
    entity: {
      metadata: { title: name },
      execution_root: { type: "Bubble", name, radius, duration: 2 },
    },
  });

afterEach(() => {
  vi.restoreAllMocks();
  act(() => {
    useSkillStore.setState(useSkillStore.getInitialState());
  });
});

async function setup() {
  const directory = {} as FileSystemDirectoryHandle;
  const path = "b.skill.json";
  const read = vi.spyOn(fileUtils, "readFile").mockResolvedValue(skill("B", 2));
  const write = vi.spyOn(fileUtils, "writeFile").mockResolvedValue();
  store().importFromJson(skill("A", 1));
  const pane = (handle: FileSystemDirectoryHandle | null) => (
    <JsonImportExport
      directoryHandle={handle}
      files={[path, "c.skill.json"].map((name) => ({
        name,
        path: name,
        isEntity: true,
      }))}
    />
  );
  const { rerender } = render(pane(directory));
  const switchFolder = (handle: FileSystemDirectoryHandle | null) =>
    rerender(pane(handle));
  const exportButton = screen.getByText("Export Current Skill");
  const save = screen.getByRole("button", { name: "Save to File" });
  const editor = await screen.findByLabelText("JSON");
  fireEvent.click(exportButton);
  const draft = JSON.stringify(JSON.parse(skill("A", 1)), null, 2);
  return {
    read,
    write,
    directory,
    path,
    save,
    editor,
    draft,
    exportButton,
    switchFolder,
  };
}

async function select(path: string) {
  fireEvent.mouseDown(screen.getByRole("combobox"));
  fireEvent.click(
    await screen.findByText(path, {
      selector: ".ant-select-item-option-content",
    }),
  );
}

it("warns standalone authors until the full weapon context is available", async () => {
  await setup();
  expect(screen.getByText(/weapon validation is unavailable/i)).toHaveTextContent(/full data folder/i);
  act(() => store().setManaFacts({ ...store().manaFacts, weaponScanComplete: true }));
  expect(screen.queryByText(/weapon validation is unavailable/i)).toBeNull();
});

it.each(["validation", "write"])(
  "holds Save until the pending %s finishes and then saves the latest edit",
  async (phase) => {
    const { read, write, path, save, editor, directory } = await setup();
    fireEvent.change(screen.getByPlaceholderText("Destination file path"), {
      target: { value: path },
    });
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    if (phase === "validation")
      read.mockReturnValueOnce(pending.then(() => skill("B", 2)));
    else write.mockReturnValueOnce(pending);
    fireEvent.click(save);
    await waitFor(() =>
      expect(phase === "validation" ? read : write).toHaveBeenCalled(),
    );
    const latest = skill("Latest", 7);
    fireEvent.change(editor, { target: { value: latest } });
    expect(save).toBeDisabled();
    fireEvent.click(save);
    await act(async () => finish());
    expect(write).toHaveBeenCalledTimes(phase === "validation" ? 0 : 1);
    expect(save).toBeEnabled();
    fireEvent.click(save);
    await waitFor(() =>
      expect(write).toHaveBeenLastCalledWith(directory, path, latest),
    );
    expect(save).toBeEnabled();
  },
);

it("cancels validation on manual import and releases Save after a failed write", async () => {
  const { read, write, path, save } = await setup();
  const destination = screen.getByPlaceholderText("Destination file path");
  fireEvent.change(destination, { target: { value: path } });
  let finish!: (text: string) => void;
  read.mockReturnValueOnce(
    new Promise<string>((resolve) => {
      finish = resolve;
    }),
  );
  fireEvent.click(save);
  await waitFor(() => expect(read).toHaveBeenCalled());
  fireEvent.click(screen.getByText("Import JSON"));
  await screen.findByText(/imported successfully/);
  await act(async () => finish(skill("B", 2)));
  expect(write).not.toHaveBeenCalled();
  expect(destination).toHaveValue("");

  fireEvent.change(destination, { target: { value: "copy.skill.json" } });
  write.mockRejectedValueOnce(new Error("write failed"));
  fireEvent.click(save);
  await screen.findByText(/Failed to save/);
  expect(save).toBeEnabled();
  fireEvent.click(save);
  await screen.findByText(/Successfully wrote/);
  expect(write).toHaveBeenCalledTimes(2);
});

it("invalidates graph exports during validation but keeps selections and manual copies usable", async () => {
  const { path, save, exportButton, editor, write, read, directory } =
    await setup();
  await select(path);
  await screen.findByText(/Successfully loaded/);
  fireEvent.click(exportButton);
  const id = store().nodes[0].id;
  act(() => store().onNodesChange([{ type: "select", id, selected: true }]));
  expect(save).toBeEnabled();
  let finish!: (text: string) => void;
  read.mockClear().mockReturnValueOnce(
    new Promise<string>((resolve) => {
      finish = resolve;
    }),
  );
  fireEvent.click(save);
  await waitFor(() => expect(read).toHaveBeenCalled());
  act(() => store().updateNode(id, { name: "Updated" }));
  await act(async () => finish(skill("B", 2)));
  expect(write).not.toHaveBeenCalled();
  expect(save).toBeDisabled();
  expect(screen.getByRole("button", { name: "Import JSON" })).toBeDisabled();
  fireEvent.click(exportButton);
  fireEvent.click(save);
  await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
  expect(JSON.parse(write.mock.calls[0][2]).entity.execution_root.name).toBe(
    "Updated",
  );

  act(() => store().updateMetadata("New title", "Description"));
  expect(save).toBeDisabled();
  const manual = skill("Manual", 5);
  fireEvent.change(editor, { target: { value: manual } });
  fireEvent.change(screen.getByPlaceholderText("Destination file path"), {
    target: { value: "copy.skill.json" },
  });
  act(() => store().updateNode(id, { name: "Again" }));
  fireEvent.click(save);
  await waitFor(() =>
    expect(write).toHaveBeenLastCalledWith(
      directory,
      "copy.skill.json",
      manual,
    ),
  );
});

it("requires Save As after editing a fresh export, even for whitespace", async () => {
  const { path, save, editor, write, exportButton, directory } = await setup();
  await select(path);
  await screen.findByText(/Successfully loaded/);
  fireEvent.click(exportButton);
  const destination = screen.getByPlaceholderText("Destination file path");
  expect(destination).toHaveValue(path);
  const edited = JSON.stringify(JSON.parse(skill("B", 2)), null, 2) + " ";
  fireEvent.change(editor, { target: { value: edited } });
  act(() => store().updateNode(store().nodes[0].id, { name: "Changed" }));
  await act(async () => {
    fireEvent.click(save);
  });
  expect(write).not.toHaveBeenCalled();
  expect(destination).toHaveValue("");

  fireEvent.change(destination, { target: { value: "copy.skill.json" } });
  fireEvent.change(editor, { target: { value: edited + " " } });
  fireEvent.click(save);
  await waitFor(() =>
    expect(write).toHaveBeenCalledWith(
      directory,
      "copy.skill.json",
      edited + " ",
    ),
  );
});

it.each(["load", "failed export"])(
  "detaches the implicit target on the first stale edit after %s",
  async (operation) => {
    const { path, save, editor, write, exportButton, draft, directory } =
      await setup();
    await select(path);
    await screen.findByText(/Successfully loaded/);
    if (operation === "failed export") {
      const bubbleId = store().nodes[0].id;
      const { result } = renderHook(() => useNodeOperations(bubbleId));
      act(() => result.current.updateNodeData({ radius: null }));
      fireEvent.click(exportButton);
      await screen.findByText(/Failed to export JSON/);
    }

    const destination = screen.getByPlaceholderText("Destination file path");
    expect(destination).toHaveValue(path);
    expect(editor).toHaveValue(draft);
    fireEvent.change(editor, { target: { value: draft + " " } });
    await act(async () => {
      fireEvent.click(save);
    });
    expect(write).not.toHaveBeenCalled();
    expect(destination).toHaveValue("");

    const manual = skill("Manual", 5);
    fireEvent.change(editor, { target: { value: manual } });
    fireEvent.change(destination, { target: { value: "copy.skill.json" } });
    fireEvent.click(save);
    await waitFor(() =>
      expect(write).toHaveBeenCalledWith(directory, "copy.skill.json", manual),
    );
  },
);

it("cannot import A over B from the stale pane or inherit B's target after a manual import", async () => {
  const { path, save, editor, write, exportButton, draft, directory } =
    await setup();
  await select(path);
  await screen.findByText(/Successfully loaded/);
  const load = screen.getByRole("button", { name: "Import JSON" });
  expect(editor).toHaveValue(draft);
  expect(load).toBeDisabled();
  fireEvent.click(load);
  fireEvent.click(exportButton);
  fireEvent.click(save);
  await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
  expect(JSON.parse(write.mock.calls[0][2])).toEqual(JSON.parse(skill("B", 2)));

  fireEvent.change(editor, { target: { value: draft } });
  fireEvent.click(load);
  await screen.findByText(/imported successfully/);
  fireEvent.click(exportButton);
  const destination = screen.getByPlaceholderText("Destination file path");
  expect(destination).toHaveValue("");
  await act(async () => {
    fireEvent.click(save);
  });
  expect(write).toHaveBeenCalledTimes(1);
  fireEvent.change(destination, { target: { value: "copy.skill.json" } });
  fireEvent.click(save);
  await waitFor(() =>
    expect(write).toHaveBeenLastCalledWith(directory, "copy.skill.json", draft),
  );
});

it("clears both targets and invalidates the editable draft when switching folders", async () => {
  const { switchFolder, path, save, write, editor, exportButton } =
    await setup();
  await select(path);
  await screen.findByText(/Successfully loaded/);
  fireEvent.click(exportButton);
  const destination = screen.getByPlaceholderText("Destination file path");
  fireEvent.change(destination, { target: { value: "copy.skill.json" } });
  const next = {} as FileSystemDirectoryHandle;
  switchFolder(null);
  switchFolder(next);
  expect(destination).toHaveValue("");
  expect(save).toBeDisabled();
  expect(screen.getByRole("button", { name: "Import JSON" })).toBeDisabled();
  fireEvent.change(editor, { target: { value: skill("B", 2) + " " } });
  await act(async () => {
    fireEvent.click(save);
  });
  expect(write).not.toHaveBeenCalled();
  fireEvent.click(exportButton);
  await act(async () => {
    fireEvent.click(save);
  });
  expect(write).not.toHaveBeenCalled();
  const manual = skill("Manual", 5);
  fireEvent.change(editor, { target: { value: manual } });
  fireEvent.change(destination, { target: { value: path } });
  fireEvent.click(save);
  await waitFor(() => expect(write).toHaveBeenCalledWith(next, path, manual));
});

it.each(["load", "save"])(
  "ignores a pending %s after switching folders",
  async (operation) => {
    const { switchFolder, path, read, save, write } = await setup();
    let finish!: (value: string) => void;
    read.mockReturnValueOnce(
      new Promise<string>((resolve) => {
        finish = resolve;
      }),
    );
    if (operation === "load") await select(path);
    else {
      fireEvent.change(screen.getByPlaceholderText("Destination file path"), {
        target: { value: path },
      });
      fireEvent.click(save);
    }
    await waitFor(() => expect(read).toHaveBeenCalledTimes(1));
    switchFolder({} as FileSystemDirectoryHandle);
    await act(async () => finish(skill("B", 2)));
    expect(write).not.toHaveBeenCalled();
    expect(store().nodes[0].data.name).toBe("A");
    expect(screen.getByPlaceholderText("Destination file path")).toHaveValue(
      "",
    );
  },
);

it.each([
  undefined,
  { type: "Sequence", children: [null] },
  { type: "Parallel", children: [{}] },
  { type: "Requirement", child: null },
])(
  "rejects manual saves of an invalid action tree %j even after editing",
  async (root) => {
    const { path, editor, save, write } = await setup();
    await select(path);
    await screen.findByText(/Successfully loaded/);
    const text = JSON.stringify({
      type: "Skill",
      entity: { execution_root: root },
    });
    fireEvent.change(editor, { target: { value: text } });
    fireEvent.click(screen.getByText("Import JSON"));
    fireEvent.change(editor, { target: { value: text + " " } });
    fireEvent.change(screen.getByPlaceholderText("Destination file path"), {
      target: { value: "copy.skill.json" },
    });
    await act(async () => {
      fireEvent.click(save);
    });
    expect(write).not.toHaveBeenCalled();
    expect(screen.getByText(/action node/i)).toBeInTheDocument();
  },
);

it("invalidates a draft immediately and never targets a failed load", async () => {
  const { read, write, path, save, editor, draft, exportButton } =
    await setup();
  let fail!: () => void;
  read.mockReturnValueOnce(
    new Promise<string>((_, reject) => {
      fail = () => reject(new Error("read failed"));
    }),
  );
  await select(path);
  expect(save).toBeDisabled();
  fireEvent.click(exportButton);
  fireEvent.click(save);
  await act(async () => fail());
  await screen.findByText(/Failed to load/);
  expect(editor).toHaveValue(draft);
  expect(save).toBeDisabled();
  fireEvent.click(exportButton);
  await act(async () => {
    fireEvent.click(save);
  });
  expect(write).not.toHaveBeenCalled();
});

it("does not assign a destination when the file installs no graph", async () => {
  const { read, path, save, write, exportButton } = await setup();
  const before = store();
  read.mockResolvedValueOnce(
    JSON.stringify({ type: "Skill", entity: { metadata: { title: "Other" } } }),
  );
  await select(path);
  await screen.findByText(/Failed to load/);
  expect(save).toBeDisabled();
  expect(screen.getByPlaceholderText("Destination file path")).toHaveValue("");
  expect(store().skillData).toBe(before.skillData);
  expect(store().nodes).toBe(before.nodes);
  expect(store().edges).toBe(before.edges);
  fireEvent.click(exportButton);
  expect(screen.getByLabelText("JSON")).toHaveValue(
    JSON.stringify(JSON.parse(skill("A", 1)), null, 2),
  );
  await act(async () => {
    fireEvent.click(save);
  });
  expect(write).not.toHaveBeenCalled();
});

it.each([
  "invalid JSON",
  JSON.stringify({ entity: { metadata: { title: "Other" } } }),
  JSON.stringify({
    entity: {
      metadata: { title: "Other" },
      execution_root: { type: "Sequence", children: [{ type: "Hit" }, null] },
    },
  }),
])(
  "keeps the previous skill intact after a failed manual import of %s",
  async (input) => {
    const { write, path, editor, exportButton, save } = await setup();
    await select(path);
    await screen.findByText(/Successfully loaded/);
    fireEvent.click(exportButton);
    const before = store();
    fireEvent.change(editor, { target: { value: input } });
    fireEvent.click(screen.getByText("Import JSON"));
    expect(screen.queryByText(/imported successfully/)).toBeNull();
    expect(screen.getByText(/Failed to import JSON/)).toBeInTheDocument();
    expect(store().skillData).toBe(before.skillData);
    expect(store().nodes).toBe(before.nodes);
    expect(store().edges).toBe(before.edges);
    expect(save).toBeDisabled();
    fireEvent.click(save);
    expect(write).not.toHaveBeenCalled();
    fireEvent.click(exportButton);
    expect(editor).toHaveValue(
      JSON.stringify(JSON.parse(skill("B", 2)), null, 2),
    );
    fireEvent.click(save);
    await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
    expect(JSON.parse(write.mock.calls[0][2])).toEqual(
      JSON.parse(skill("B", 2)),
    );
  },
);

it.each(["success", "failure"])(
  "ignores a late %s after another selection",
  async (outcome) => {
    const { read, write, path, save, exportButton } = await setup();
    let finish!: () => void;
    read.mockReturnValueOnce(
      new Promise<string>((resolve, reject) => {
        finish = () =>
          outcome === "success"
            ? resolve(skill("C", 4))
            : reject(new Error("late"));
      }),
    );
    await select("c.skill.json");
    fireEvent.click(exportButton);
    await select(path);
    await screen.findByText(/Successfully loaded/);
    expect(save).toBeDisabled();
    fireEvent.click(exportButton);
    await act(async () => finish());
    expect(screen.queryByText(/Failed to load/)).toBeNull();
    expect(store().nodes[0].data.name).toBe("B");
    fireEvent.click(save);
    await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
    expect(write.mock.calls[0][1]).toBe(path);
    expect(JSON.parse(write.mock.calls[0][2])).toEqual(
      JSON.parse(skill("B", 2)),
    );
  },
);

it("blocks stale saves after export fails and accepts a corrected export or manual Save As", async () => {
  const { write, directory, path, save, editor, draft, exportButton } =
    await setup();
  expect(editor).toHaveValue(draft);
  await select(path);
  await screen.findByText(/Successfully loaded/);
  const bubble = store().nodes.find((node) => node.data.name === "B")!;
  const { result } = renderHook(() => useNodeOperations(bubble.id));
  const setRadius = (radius: number | null) =>
    act(() => result.current.updateNodeData({ radius }));
  setRadius(null);
  fireEvent.click(exportButton);
  expect(
    screen.getByText(/Failed to export JSON: .*radius/i),
  ).toBeInTheDocument();
  await act(async () => {
    fireEvent.click(save);
  });
  expect(write).not.toHaveBeenCalled();
  expect(editor).toHaveValue(draft);
  expect(save).toBeDisabled();

  setRadius(3);
  fireEvent.click(exportButton);
  fireEvent.click(save);
  await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
  expect(write.mock.calls[0].slice(0, 2)).toEqual([directory, path]);
  expect(JSON.parse(write.mock.calls[0][2])).toEqual(JSON.parse(skill("B", 3)));

  setRadius(null);
  fireEvent.click(exportButton);
  fireEvent.change(screen.getByPlaceholderText("Destination file path"), {
    target: { value: "copy.skill.json" },
  });
  expect(save).toBeDisabled();
  const manual = skill("Manual", 4);
  fireEvent.change(editor, { target: { value: manual } });
  fireEvent.click(save);
  await waitFor(() =>
    expect(write).toHaveBeenCalledWith(directory, "copy.skill.json", manual),
  );
});

it("preserves imported Strike on manual Save As into an empty folder", async () => {
  const directory = {
    name: "empty",
    values: () => [],
    getFileHandle: async () => {
      throw new DOMException("missing", "NotFoundError");
    },
  } as unknown as FileSystemDirectoryHandle;
  vi.spyOn(fileUtils, "requestDirectoryHandle").mockResolvedValue(directory);
  const write = vi.spyOn(fileUtils, "writeFile").mockResolvedValue();
  render(<JsonImportExport files={[]} directoryHandle={null} />);
  const editor = await screen.findByLabelText("JSON");
  const save = screen.getByRole("button", { name: "Save to File" });
  const draft = (key: string, action: string, timing = {}) =>
    JSON.stringify({
      type: "Skill",
      owner: "Octoio",
      key,
      version: 1,
      id: `Octoio:Skill:${key}:1`,
      entity: {
        ...timing,
        execution_root: { type: "Requirement", child: { type: action } },
      },
    });
  const strike = draft("Slash", "Hit", {
    attack_timing: { type: "Strike" },
    hit_delay: 0.2,
  });
  fireEvent.change(editor, { target: { value: strike } });
  fireEvent.click(screen.getByText("Import JSON"));
  await screen.findByText(/imported successfully/);
  const path = "copy.skill.json";
  fireEvent.change(screen.getByPlaceholderText("Destination file path"), {
    target: { value: path },
  });
  async function saveDraft(value: string) {
    fireEvent.change(editor, { target: { value } });
    await act(async () => {
      fireEvent.click(save);
    });
  }

  await saveDraft(draft("Slash", "Hit"));
  expect(write).not.toHaveBeenCalled();
  expect(screen.getByText(/Keep Strike timing/)).toBeInTheDocument();

  fireEvent.click(screen.getByText("Import JSON"));
  await screen.findByText(/imported successfully/);
  expect(() => store().exportToJson()).toThrow(/Keep Strike timing/);
  fireEvent.change(screen.getByPlaceholderText("Destination file path"), {
    target: { value: path },
  });
  await saveDraft(strike);
  expect(write).toHaveBeenCalledWith(directory, path, strike);
  const standalone = draft("New", "Hit");
  await saveDraft(standalone);
  expect(write).toHaveBeenLastCalledWith(directory, path, standalone);
  const projectile = draft("Slash", "Projectile");
  await saveDraft(projectile);
  expect(write).toHaveBeenLastCalledWith(directory, path, projectile);
});
