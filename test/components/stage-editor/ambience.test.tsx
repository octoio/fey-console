import { describe, it, expect, vi } from "vitest";
import { StageEditor } from "@components/stage-editor";
import { getDefaultEntityReferences } from "@models/common.types";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { fileUtils } from "@utils/file-utils";

// The reference picker needs the entity store; a picker is told apart by its placeholder
vi.mock("@components/common/entity-reference-select", () => ({
  EntityReferenceSelect: ({
    value,
    placeholder = "reference",
    onChange,
  }: {
    value?: string;
    placeholder?: string;
    onChange: (r: { key?: string }) => void;
  }) => (
    <>
      <input aria-label={`${placeholder} key`} readOnly value={value ?? ""} />
      <button
        aria-label={`clear ${placeholder}`}
        onClick={() => onChange({ key: undefined })}
      />
      <button
        aria-label={`pick ${placeholder}`}
        onClick={() => onChange({ key: "Picked" })}
      />
    </>
  ),
}));

// The editor reports a save through antd's App notifications
vi.mock("antd", async () => {
  const actual = await vi.importActual<typeof import("antd")>("antd");
  const notification = {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  };
  return {
    ...actual,
    App: Object.assign(actual.App, {
      useApp: () => ({
        notification,
        message: { success: vi.fn(), error: vi.fn() },
        modal: { confirm: vi.fn() },
      }),
    }),
  };
});

vi.mock("@utils/file-utils", () => ({
  fileUtils: {
    readFile: vi.fn().mockRejectedValue(new DOMException("Missing", "NotFoundError")),
    writeFile: vi.fn(),
    requestDirectoryHandle: vi.fn(),
    navigateToDirectory: vi.fn(),
  },
}));

const mockWriteFile = vi.mocked(fileUtils.writeFile);

// The stage's own ambience bed (fey-rs#121): picking writes it, clearing drops the key (the theme's bed)
describe("StageEditor ambience (fey-rs #121)", { timeout: 30000 }, () => {
  it("writes the picked ambience and drops the key when cleared", async () => {
    render(
      <StageEditor
        entityReferences={getDefaultEntityReferences()}
        files={[]}
        directoryHandle={{ values: () => [] } as unknown as FileSystemDirectoryHandle}
      />,
    );
    fireEvent.change(
      screen.getByPlaceholderText("New stage key (e.g. TheSwamp)"),
      {
        target: { value: "TheSpan" },
      },
    );
    fireEvent.click(screen.getByText("Create Stage"));
    await waitFor(() =>
      expect(screen.getByText("Stage: TheSpan")).toBeInTheDocument(),
    );
    fireEvent.click(screen.getByRole("button", { name: "pick ambience" }));
    fireEvent.click(screen.getByText("Save Stage & Anchors"));
    await waitFor(() => expect(mockWriteFile).toHaveBeenCalledTimes(1));
    expect(
      JSON.parse(mockWriteFile.mock.calls[0][2] as string).entity.ambience,
    ).toEqual({ key: "Picked" });
    expect(screen.getByLabelText("ambience key")).toHaveValue("Picked");
    vi.mocked(fileUtils.readFile).mockResolvedValueOnce(mockWriteFile.mock.calls[0][2]);
    fireEvent.click(screen.getByRole("button", { name: "clear ambience" }));
    fireEvent.click(screen.getByText("Save Stage & Anchors"));
    await waitFor(() => expect(mockWriteFile).toHaveBeenCalledTimes(2));
    expect(
      "ambience" in JSON.parse(mockWriteFile.mock.calls[1][2] as string).entity,
    ).toBe(false);
  });
});
