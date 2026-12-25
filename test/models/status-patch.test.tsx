import { describe, expect, it, vi } from "vitest";
import {
  checkStatusSave,
  parsePropertiesFile,
} from "@components/properties-editor/properties-file";
import { StatusForm } from "@components/properties-editor/status-form";
import { serializeDefinition } from "@components/stage-editor/stage-file-utils";
import { EntityType } from "@models/common.types";
import { EffectTarget, EffectTargetMechanicType } from "@models/effect.types";
import {
  Patch,
  Status,
  StatusEntityDefinition,
  patchSummary,
  statusPatchProblem,
} from "@models/status.types";
import { render, screen } from "@testing-library/react";

// #803: patches a status leaves on the ground, the same rules as fey-data's `validate_patch`.
vi.mock("@components/common/entity-reference-select", () => ({
  EntityReferenceSelect: () => null,
}));

const burns = {
  status: {
    target_mechanic: { type: EffectTargetMechanicType.Selected as const },
    target: EffectTarget.Enemy,
    durations: [],
    scalers: [],
    status: {
      id: "Test:Status:Burn:1",
      owner: "Test",
      type: EntityType.Status,
      key: "Burn",
      version: 1,
    },
  },
};

const trail = (over: Partial<Patch> = {}): Patch => ({
  when: ["Steps", 1.5],
  radius: 0.8,
  every: 1,
  seconds: 4,
  effects: [burns],
  vfx: "fire/zone",
  ...over,
});

const problem = (patch: Patch) =>
  statusPatchProblem({ patches: [patch] } as Status);

describe("status patches (#803)", () => {
  it.each([
    ["a trail", trail()],
    [
      "one pulse on death",
      trail({ when: "Death", every: undefined, seconds: undefined, delay: 1 }),
    ],
    ["the shortest pulses", trail({ every: 0.1, seconds: 0.3 })],
  ])("accepts %s", (_, patch) => {
    expect(problem(patch)).toBeUndefined();
  });

  it("accepts a status without patches", () => {
    expect(statusPatchProblem({} as Status)).toBeUndefined();
  });

  it.each<[Partial<Patch>, RegExp]>([
    [{ when: ["Steps", 0] }, /when/],
    [{ when: "Never" as never }, /when/],
    [{ radius: 0 }, /radius/],
    [{ delay: 0 }, /delay/],
    [{ seconds: undefined }, /every and seconds/],
    [{ every: undefined }, /every and seconds/],
    [{ every: 0.05, seconds: 1 }, /every must be/],
    [{ every: 0.11, seconds: 0.22 }, /every must be/],
    [{ every: 1, seconds: 2.5 }, /whole multiple/],
    [{ every: 2, seconds: 1 }, /whole multiple/],
    [{ vfx: "Fire" }, /vfx/],
    [{ effects: [] }, /effects/],
    [{ effects: [{ ...burns, card_combo: false }] }, /effects/],
    [{ effects: [{ ...burns, exclude_other: true }] }, /effects/],
    [{ effects: [{ ...burns, echo: { delay: 1, share: 0.5 } }] }, /effects/],
    [{ effects: [{ ...burns, summon: { character: burns.status!.status, lifetime: 10, health_share: 1, damage_share: 1, max_alive: 1 } }] }, /effects/],
    [{ effects: [{ ...burns, spread: { scalers: [] } }] }, /effects/],
    [{ effects: [{ ...burns, imbue: { marks: [] } }] }, /effects/],
    [{ effects: [{ ...burns, imbued: true }] }, /effects/],
    [{ effects: [{ skill: burns.status.status }] }, /effects/],
    [
      { effects: [{ status: { ...burns.status, target: EffectTarget.Ally } }] },
      /effects/,
    ],
    [
      {
        effects: [
          {
            status: {
              ...burns.status,
              target_mechanic: { type: EffectTargetMechanicType.Self },
            },
          },
        ],
      },
      /effects/,
    ],
  ])("refuses %j", (over, message) => {
    expect(problem(trail(over))).toMatch(message);
  });

  it("says each patch in plain English", () => {
    expect(patchSummary(trail())).toBe(
      "every 1.5 m walked in a fight: radius 0.8 m, pulses at once, then every 1 s for 4 s, applies Burn, shows fire/zone",
    );
    expect(
      patchSummary(
        trail({
          when: "Death",
          delay: 1,
          every: undefined,
          seconds: undefined,
        }),
      ),
    ).toBe(
      "where it dies: radius 0.8 m, pulses once after 1 s, applies Burn, shows fire/zone",
    );
  });

  const definition = (patches: Patch[]) => ({
    id: "Test:Status:Elite:1",
    owner: "Test",
    type: "Status",
    key: "Elite",
    version: 1,
    entity: { metadata: { title: "t", description: "d" }, patches },
  });

  it("shows the patches and writes them back as read", () => {
    const text = serializeDefinition(definition([trail()]));
    const loaded = parsePropertiesFile(text);
    render(<StatusForm entity={loaded.entity as Status} onChange={vi.fn()} />);
    expect(
      screen.getByText(/^Patch 1: every 1.5 m walked/),
    ).toBeInTheDocument();
    expect(serializeDefinition(loaded)).toBe(text);
  });

  it("refuses to save a status with a patch fey-data refuses", async () => {
    const bad = definition([
      trail({ radius: -1 }),
    ]) as unknown as StatusEntityDefinition;
    await expect(
      checkStatusSave(
        {} as FileSystemDirectoryHandle,
        [],
        "a.status.json",
        bad,
      ),
    ).rejects.toThrow("Patch 1: radius must be above 0.");
  });
});
