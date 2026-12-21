import { describe, expect, it } from "vitest";
import { groundSpanProblem } from "@components/stage-editor/ground-span";
import { GroundKind, GroundZone, ObstacleShape } from "@models/stage.types";

const river: GroundZone = {
  shape: ObstacleShape.Circle,
  kind: GroundKind.Water,
  x: 0,
  z: 0,
  radius: 2,
  span: ["River", "a"],
};
const ref = { group: "a", deck_id: "one" };
const deck: GroundZone = {
  shape: ObstacleShape.Box,
  kind: GroundKind.Paved,
  x: 0,
  z: 0,
  half_x: 1,
  half_z: 2,
  span: ["Deck", ref],
};
const bay: GroundZone = {
  ...deck,
  yaw: 0,
  span: ["Bay", { ...ref, positive: false, negative: true }],
};

describe("groundSpanProblem", () => {
  it("allows forward references, repeated bays, implicit zero yaw and scoped deck ids", () => {
    expect(
      groundSpanProblem([
        bay,
        bay,
        deck,
        river,
        { ...river, span: ["River", "b"] },
        { ...deck, span: ["Deck", { ...ref, group: "b" }] },
      ]),
    ).toBeUndefined();
  });

  it("requires distinct, nonempty river groups and deck ids within each group", () => {
    expect(groundSpanProblem([river, river])).toMatch(/duplicates River/);
    expect(groundSpanProblem([river, deck, deck])).toMatch(/duplicates Deck/);
    expect(groundSpanProblem([{ ...river, span: ["River", ""] }])).toMatch(
      /group/,
    );
    expect(
      groundSpanProblem([
        river,
        { ...deck, span: ["Deck", { ...ref, deck_id: "" }] },
      ]),
    ).toMatch(/deck_id/);
  });

  it("requires a Paved Box bay with a side and a deck in the same group", () => {
    const check = (patch: Partial<GroundZone>) =>
      groundSpanProblem([river, deck, { ...bay, ...patch }]);
    expect(check({ kind: GroundKind.Dry })).toMatch(/Paved/);
    expect(check({ shape: ObstacleShape.Circle })).toMatch(/Box/);
    expect(
      check({ span: ["Bay", { ...ref, positive: false, negative: false }] }),
    ).toMatch(/positive/);
    expect(
      check({
        span: ["Bay", { ...ref, group: "b", positive: true, negative: true }],
      }),
    ).toMatch(/group b/);
  });
});
