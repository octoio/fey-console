import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect, vi } from "vitest";
import { GeneratorCard } from "@components/stage-editor/generator-card";
import {
  AnchorSlot,
  createDefaultMazeTrap,
  GeneratorSpec,
  MazeTrapKind,
  withTrapKind,
} from "@models/generator.types";
import { SHIPPED_JSON_DIR, shippedTitle } from "@test-utils/shipped-data";
import { fireEvent, render, screen } from "@testing-library/react";

const stagePath = join(SHIPPED_JSON_DIR ?? "", "stage/thewarrens.stage.json");

const inline: GeneratorSpec = {
  generator: "Crypt",
  version: 2,
  healing_shrines: 2,
  requirements: [
    { role: "Entrance", min: 1, max: 1, size: "Medium" },
    {
      role: "Ambush",
      min: 2,
      max: 2,
      size: "Medium",
      path: "MainPath",
      placement: { min_depth: 1, chokepoint: true },
      tags: { min_exits: 2, max_enemies: 6 },
      min_spacing: 2,
    },
    { role: "Treasure", min: 1, max: 1, hard: false, weight: 2, size: "Small" },
  ],
  connections: {
    main_path: { min: 7, max: 9 },
    loops: { min: 1, max: 2 },
    dead_ends: true,
    branch_len: { min: 1, max: 2 },
  },
  fill: "Combat",
} as GeneratorSpec;

const shipped = existsSync(stagePath)
  ? (JSON.parse(readFileSync(stagePath, "utf8")).entity.generator as GeneratorSpec)
  : undefined;

describe("Mire lamp slots", () => {
  it("offers the entrance lamp and brazier bindings", () => {
    expect(AnchorSlot.EntranceLamp).toBe("EntranceLamp");
    expect(AnchorSlot.Brazier).toBe("Brazier");
  });
});

const value = (name: string) =>
  (screen.getByRole("spinbutton", { name }) as HTMLInputElement).value;

describe("GeneratorCard field levels", { timeout: 30000 }, () => {
  it("binds each requirement field where the ATD puts it", () => {
    const onChange = vi.fn();
    render(<GeneratorCard spec={inline} lookupPrefab={() => undefined} onChange={onChange} onRemove={vi.fn()} />);
    expect(value("requirement 1 min spacing")).toBe("2");
    expect(value("requirement 1 min depth")).toBe("1");
    expect(value("requirement 1 min exits")).toBe("2");
    expect(value("requirement 1 max enemies")).toBe("6");
    expect(Number(value("requirement 2 weight"))).toBe(2);

    fireEvent.change(screen.getByRole("spinbutton", { name: "requirement 1 min spacing" }), { target: { value: "4" } });
    let r = onChange.mock.calls.at(-1)?.[0].requirements[1];
    expect(r.min_spacing).toBe(4);
    expect(r.placement).toEqual({ min_depth: 1, chokepoint: true });

    fireEvent.change(screen.getByRole("spinbutton", { name: "requirement 1 min depth" }), { target: { value: "3" } });
    r = onChange.mock.calls.at(-1)?.[0].requirements[1];
    expect(r.placement.min_depth).toBe(3);
    expect(r.min_spacing).toBe(2);

    fireEvent.change(screen.getByRole("spinbutton", { name: "requirement 1 max enemies" }), { target: { value: "8" } });
    r = onChange.mock.calls.at(-1)?.[0].requirements[1];
    expect(r.tags).toEqual({ min_exits: 2, max_enemies: 8 });
    expect(r.placement.max_enemies).toBeUndefined();
  });

  it("edits the open clearance in the wildlife record and drops the record when cleared", () => {
    const onChange = vi.fn();
    const forest = { ...inline, generator: "Forest", wildlife: { open_clearance: 16.5 } } as GeneratorSpec;
    render(<GeneratorCard spec={forest} lookupPrefab={() => undefined} onChange={onChange} onRemove={vi.fn()} />);
    expect(value("Wild open toward camera")).toBe("16.5");
    fireEvent.change(screen.getByRole("spinbutton", { name: "Wild open toward camera" }), { target: { value: "12" } });
    expect(onChange.mock.calls.at(-1)?.[0].wildlife).toEqual({ open_clearance: 12 });
    fireEvent.change(screen.getByRole("spinbutton", { name: "Wild open toward camera" }), { target: { value: "" } });
    expect(onChange.mock.calls.at(-1)?.[0].wildlife).toBeUndefined();
  });

  it("adds a maze with TheMaze's rules, edits its numbers and removes the record", () => {
    const onChange = vi.fn();
    const { rerender } = render(<GeneratorCard spec={inline} lookupPrefab={() => undefined} onChange={onChange} onRemove={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Add maze" }));
    const maze = onChange.mock.calls.at(-1)?.[0].maze;
    expect(maze).toEqual({
      cells: 17,
      chamber: 3,
      centre: 5,
      loops: 0.15,
      loop_span: 10,
      dead_ends: { min: 15, max: 25 },
      patrol_circuits: 2,
    });
    rerender(<GeneratorCard spec={{ ...inline, maze }} lookupPrefab={() => undefined} onChange={onChange} onRemove={vi.fn()} />);
    expect(value("Maze cells")).toBe("17");
    expect(value("Maze loops")).toBe("0.15");
    fireEvent.change(screen.getByRole("spinbutton", { name: "Maze cells" }), { target: { value: "21" } });
    expect(onChange.mock.calls.at(-1)?.[0].maze).toEqual({ ...maze, cells: 21 });
    expect(value("Maze centre")).toBe("5");
    fireEvent.change(screen.getByRole("spinbutton", { name: "Maze centre" }), { target: { value: "7" } });
    expect(onChange.mock.calls.at(-1)?.[0].maze).toEqual({ ...maze, centre: 7 });
    fireEvent.change(screen.getByRole("spinbutton", { name: "Maze loop span" }), { target: { value: "6" } });
    expect(onChange.mock.calls.at(-1)?.[0].maze).toEqual({ ...maze, loop_span: 6 });
    fireEvent.change(screen.getByRole("spinbutton", { name: "Maze patrol circuits" }), { target: { value: "1" } });
    expect(onChange.mock.calls.at(-1)?.[0].maze).toEqual({ ...maze, patrol_circuits: 1 });
    expect(value("Maze dead ends min")).toBe("15");
    fireEvent.change(screen.getByRole("spinbutton", { name: "Maze dead ends max" }), { target: { value: "30" } });
    expect(onChange.mock.calls.at(-1)?.[0].maze).toEqual({ ...maze, dead_ends: { min: 15, max: 30 } });
    fireEvent.click(screen.getByRole("button", { name: "Remove maze" }));
    expect(onChange.mock.calls.at(-1)?.[0].maze).toBeUndefined();
  });

  it("adds traps to a maze, a row a kind, edits them and removes them (#541, #898)", () => {
    const onChange = vi.fn();
    const maze = {
      cells: 17,
      chamber: 3,
      centre: 5,
      loops: 0.15,
      loop_span: 10,
      dead_ends: { min: 15, max: 25 },
      patrol_circuits: 2,
    };
    const { rerender } = render(
      <GeneratorCard spec={{ ...inline, maze }} lookupPrefab={() => undefined} onChange={onChange} onRemove={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Add traps" }));
    const withTraps = onChange.mock.calls.at(-1)?.[0].maze;
    expect(withTraps.traps).toHaveLength(1);
    expect(withTraps.traps[0]).toMatchObject({ kind: "Glyph", count: { min: 4, max: 6 }, length: 1.6 });
    expect("cycle" in withTraps.traps[0]).toBe(false);
    expect(withTraps.traps[0].effects).toHaveLength(1);
    const show = (m: typeof withTraps) =>
      rerender(
        <GeneratorCard spec={{ ...inline, maze: m }} lookupPrefab={() => undefined} onChange={onChange} onRemove={vi.fn()} />,
      );
    show(withTraps);
    expect(value("Glyph traps min")).toBe("4");
    fireEvent.change(screen.getByRole("spinbutton", { name: "Glyph traps max" }), { target: { value: "8" } });
    expect(onChange.mock.calls.at(-1)?.[0].maze.traps[0].count).toEqual({ min: 4, max: 8 });
    expect(screen.queryByRole("button", { name: "Glyph traps effect 0 remove" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Add traps" }));
    const two = onChange.mock.calls.at(-1)?.[0].maze;
    expect(two.traps.map((t: { kind: string }) => t.kind)).toEqual(["Glyph", "SoftWax"]);
    show(two);
    fireEvent.click(screen.getByRole("button", { name: "Remove SoftWax traps" }));
    expect(onChange.mock.calls.at(-1)?.[0].maze.traps).toHaveLength(1);
    show(withTraps);
    fireEvent.click(screen.getByRole("button", { name: "Remove Glyph traps" }));
    const without = onChange.mock.calls.at(-1)?.[0].maze;
    expect(without).toEqual(maze);
    expect("traps" in without).toBe(false);
  });

  it("gives spikes a clock and takes it from what has none (#898)", () => {
    const spikes = withTrapKind(createDefaultMazeTrap(), MazeTrapKind.Spikes);
    expect(spikes.cycle).toEqual({ rest: 3, warning: 1, up: 1, sink: 0.5 });
    expect("cycle" in withTrapKind(spikes, MazeTrapKind.SoftWax)).toBe(false);
  });

  it.skipIf(!shipped)(shippedTitle("shows the level fields of the shipped Warrens"), () => {
    render(<GeneratorCard spec={shipped!} lookupPrefab={() => undefined} onChange={vi.fn()} onRemove={vi.fn()} />);
    const i = shipped!.requirements.findIndex((r) => r.role === "Ambush");
    expect(value(`requirement ${i} min spacing`)).toBe("2");
    const rest = shipped!.requirements.findIndex((r) => r.role === "Rest");
    expect(value(`requirement ${rest} min spacing`)).toBe("3");
    const combat = shipped!.requirements.findIndex((r) => r.role === "Combat");
    expect(value(`requirement ${combat} max enemies`)).toBe("6");
  });
});
