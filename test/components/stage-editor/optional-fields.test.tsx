import { describe, it, expect, vi } from "vitest";
import { AnchorCard } from "@components/stage-editor/anchor-card";
import { GateCard } from "@components/stage-editor/gate-card";
import { GeneratorCard } from "@components/stage-editor/generator-card";
import { createAnchorDefinition } from "@components/stage-editor/stage-file-utils";
import {
  AnchorSpawnPoint,
  AnchorType,
  createDefaultAnchor,
} from "@models/anchor.types";
import {
  GENERATOR_VERSION,
  AnchorSlot,
  createDefaultGeneratorSpec,
  GeneratorKind,
  GeneratorSpec,
} from "@models/generator.types";
import { createDefaultGate, Gate } from "@models/stage.types";
import { fireEvent, render, screen } from "@testing-library/react";

// The reference picker needs the entity store: a stub that shows the key and can clear it
vi.mock("@components/common/entity-reference-select", () => ({
  EntityReferenceSelect: ({
    value,
    onChange,
  }: {
    value?: string;
    onChange: (r: { key: string }) => void;
  }) => (
    <>
      <input aria-label="reference key" readOnly value={value ?? ""} />
      <button onClick={() => onChange({ key: "" })}>clear reference</button>
      <button onClick={() => onChange({ key: "NewLever" })}>
        set reference
      </button>
    </>
  ),
}));

// What an editor change saves: the JSON text, so a key left undefined counts as absent
const saved = (onChange: ReturnType<typeof vi.fn>) =>
  JSON.parse(JSON.stringify(onChange.mock.calls.at(-1)?.[0]));

describe("GeneratorCard maze", { timeout: 30000 }, () => {
  const renderSpec = (spec: GeneratorSpec) => {
    const onChange = vi.fn();
    render(
      <GeneratorCard
        spec={spec}
        lookupPrefab={() => undefined}
        onChange={onChange}
        onRemove={vi.fn()}
      />,
    );
    return onChange;
  };

  it("shows unchecked when absent and checking writes maze: true", () => {
    const onChange = renderSpec(createDefaultGeneratorSpec());
    const box = screen.getByRole("checkbox", { name: "Maze" });
    expect(box).not.toBeChecked();
    fireEvent.click(box);
    expect(saved(onChange).connections.maze).toBe(true);
  });

  it("shows checked and unchecking removes the key", () => {
    const spec = createDefaultGeneratorSpec();
    spec.connections.maze = true;
    const onChange = renderSpec(spec);
    const box = screen.getByRole("checkbox", { name: "Maze" });
    expect(box).toBeChecked();
    fireEvent.click(box);
    expect("maze" in saved(onChange).connections).toBe(false);
  });

  it("shows a Swamp generator (the kind list is checked against the ATD in atd-variants.test.ts)", () => {
    renderSpec(createDefaultGeneratorSpec(GeneratorKind.Swamp));
    expect(
      screen.getByText(`Generator (Swamp, version ${GENERATOR_VERSION})`),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Swamp", { selector: ".ant-select-selection-item" }),
    ).toBeInTheDocument();
  });
});

describe("AnchorCard binding min count", { timeout: 30000 }, () => {
  const template = (min_count?: number) =>
    createAnchorDefinition("Pack", {
      ...(createDefaultAnchor(AnchorType.SpawnPoint) as AnchorSpawnPoint),
      binding: {
        slot: AnchorSlot.PackSpawn,
        every: true,
        ...(min_count ? { min_count } : {}),
      },
    });
  const name = "Pack binding min count";

  it("shows the value, writes it and removes the key when cleared", () => {
    const onChange = vi.fn();
    render(
      <AnchorCard
        definition={template(3)}
        isNew={false}
        onChange={onChange}
        onRemove={vi.fn()}
      />,
    );
    const input = screen.getByRole("spinbutton", { name }) as HTMLInputElement;
    expect(input.value).toBe("3");
    fireEvent.change(input, { target: { value: "5" } });
    expect(saved(onChange).entity.binding).toEqual({
      slot: "PackSpawn",
      every: true,
      min_count: 5,
    });
    fireEvent.change(input, { target: { value: "" } });
    expect(saved(onChange).entity.binding).toEqual({
      slot: "PackSpawn",
      every: true,
    });
  });

  it("is only there for a template (every)", () => {
    const single = createAnchorDefinition("P", {
      ...(createDefaultAnchor(AnchorType.SpawnPoint) as AnchorSpawnPoint),
      binding: { slot: AnchorSlot.PackSpawn },
    });
    render(
      <AnchorCard
        definition={single}
        isNew={false}
        onChange={vi.fn()}
        onRemove={vi.fn()}
      />,
    );
    expect(
      screen.queryByRole("spinbutton", { name: "P binding min count" }),
    ).toBeNull();
  });
});

describe("GateCard", { timeout: 30000 }, () => {
  const full: Gate = {
    ...createDefaultGate(),
    id: "QuestGate",
    open_prop: "VFence1Broken",
  };
  const renderGate = (gate: Gate) => {
    const onChange = vi.fn();
    render(
      <GateCard index={0} gate={gate} onChange={onChange} onRemove={vi.fn()} />,
    );
    return onChange;
  };

  it("shows the quest opening, id, open prop and obstacle", () => {
    renderGate(full);
    expect(
      (screen.getByRole("textbox", { name: "gate 0 id" }) as HTMLInputElement)
        .value,
    ).toBe("QuestGate");
    expect(
      screen.getByText("Quest", { selector: ".ant-select-selection-item" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("checkbox", { name: "gate 0 starts open" }),
    ).toBeNull();
    expect(screen.queryByRole("textbox", { name: "gate 0 side_x" })).toBeNull();
    expect(
      screen.queryByRole("combobox", { name: "gate 0 drains" }),
    ).toBeNull();
    expect(
      screen.getByRole("spinbutton", { name: "gate 0 obstacle half_x" }),
    ).toBeInTheDocument();
  });

  it("writes the id and open prop", () => {
    const onChange = renderGate(full);
    fireEvent.change(screen.getByRole("textbox", { name: "gate 0 id" }), {
      target: { value: "Other" },
    });
    expect(saved(onChange).id).toBe("Other");
    const input = screen.getByRole("textbox", {
      name: "gate 0 open prop",
    }) as HTMLInputElement;
    fireEvent.change(input, { target: { value: "VFence2Broken" } });
    expect(saved(onChange).open_prop).toBe("VFence2Broken");
  });

  it("clearing open prop removes the key", () => {
    const onChange = renderGate(full);
    fireEvent.change(
      screen.getByRole("textbox", { name: "gate 0 open prop" }),
      { target: { value: "" } },
    );
    expect("open_prop" in saved(onChange)).toBe(false);
  });

  it("edits the obstacle of the gate", () => {
    const onChange = renderGate(full);
    fireEvent.change(
      screen.getByRole("spinbutton", { name: "gate 0 obstacle half_x" }),
      { target: { value: "3" } },
    );
    expect(saved(onChange).obstacle.half_x).toBe(3);
  });
});
