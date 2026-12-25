import { describe, expect, it, vi } from "vitest";
import { CurseForm } from "@components/properties-editor/curse-form";
import { Curse, CurseEffect, DEFAULT_BOMB, bombError } from "@models/curse.types";
import { fireEvent, render, screen } from "@testing-library/react";

const renderRank = (rank: CurseEffect) => {
  const onChange = vi.fn();
  const entity: Curse = { metadata: { title: "Volatile", description: "" }, order: 0, ranks: [rank] };
  render(<CurseForm entity={entity} onChange={onChange} />);
  return (): CurseEffect => JSON.parse(JSON.stringify(onChange.mock.calls.at(-1)?.[0])).ranks[0];
};

describe("the bomb of a Volatile rank", { timeout: 30000 }, () => {
  it("comes with volatile", () => {
    const saved = renderRank({ rate: 1.25 });
    expect(screen.queryByLabelText("rank 1 bomb radius")).toBeNull();
    fireEvent.change(screen.getByLabelText("rank 1 volatile"), { target: { value: "1" } });
    expect(saved()).toEqual({ rate: 1.25, volatile: 1, bomb: DEFAULT_BOMB });
  });

  it("leaves with volatile and is kept while volatile changes", () => {
    const bomb = { ...DEFAULT_BOMB, radius: 4 };
    const saved = renderRank({ rate: 1.25, volatile: 1, bomb });
    fireEvent.change(screen.getByLabelText("rank 1 volatile"), { target: { value: "2" } });
    expect(saved()).toEqual({ rate: 1.25, volatile: 2, bomb });
    fireEvent.change(screen.getByLabelText("rank 1 volatile"), { target: { value: "" } });
    expect(saved()).toEqual({ rate: 1.25 });
  });

  it("saves its fuse", () => {
    const saved = renderRank({ volatile: 1, bomb: DEFAULT_BOMB });
    fireEvent.change(screen.getByLabelText("rank 1 bomb fuse seconds"), { target: { value: "2" } });
    expect(saved().bomb).toEqual({ ...DEFAULT_BOMB, fuse_seconds: 2 });
  });

  it("is refused without a name, without volatile and when missing", () => {
    expect(bombError({ volatile: 1, bomb: DEFAULT_BOMB })).toBeUndefined();
    expect(bombError({ rate: 1.25 })).toBeUndefined();
    expect(bombError({ volatile: 1 })).toBeDefined();
    expect(bombError({ bomb: DEFAULT_BOMB })).toBeDefined();
    expect(bombError({ volatile: 1, bomb: { ...DEFAULT_BOMB, title: "" } })).toBeDefined();
  });
});
