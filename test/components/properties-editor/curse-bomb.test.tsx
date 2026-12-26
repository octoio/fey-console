import { describe, expect, it, vi } from "vitest";
import { CurseForm } from "@components/properties-editor/curse-form";
import { Curse, CurseEffect, DEFAULT_BOMB, DEFAULT_BOMB_LOOK, bombError, bombLookError } from "@models/curse.types";
import { fireEvent, render, screen } from "@testing-library/react";

const curse = (ranks: CurseEffect[]): Curse => ({ metadata: { title: "Volatile", description: "" }, order: 0, ranks });

const renderCurse = (entity: Curse) => {
  const onChange = vi.fn();
  render(<CurseForm entity={entity} onChange={onChange} />);
  return (): Curse => JSON.parse(JSON.stringify(onChange.mock.calls.at(-1)?.[0]));
};

const renderRank = (rank: CurseEffect) => {
  const saved = renderCurse(curse([rank]));
  return (): CurseEffect => saved().ranks[0];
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

  it("is refused without volatile and when missing", () => {
    expect(bombError({ volatile: 1, bomb: DEFAULT_BOMB })).toBeUndefined();
    expect(bombError({ rate: 1.25 })).toBeUndefined();
    expect(bombError({ volatile: 1 })).toBeDefined();
    expect(bombError({ bomb: DEFAULT_BOMB })).toBeDefined();
  });
});

describe("the look of a curse's bombs", { timeout: 30000 }, () => {
  const bombs = [{ volatile: 1, bomb: DEFAULT_BOMB }];

  it("comes with the first rank that leaves bombs", () => {
    const saved = renderCurse(curse([{ rate: 1.25 }]));
    expect(screen.queryByLabelText("bomb title")).toBeNull();
    fireEvent.change(screen.getByLabelText("rank 1 volatile"), { target: { value: "1" } });
    expect(saved().bomb_look).toEqual(DEFAULT_BOMB_LOOK);
  });

  it("goes when no rank leaves bombs any more", () => {
    const saved = renderCurse({ ...curse([{ rate: 1.25, ...bombs[0] }]), bomb_look: DEFAULT_BOMB_LOOK });
    fireEvent.change(screen.getByLabelText("rank 1 volatile"), { target: { value: "" } });
    expect("bomb_look" in saved()).toBe(false);
  });

  it("is one for every rank and saves its name", () => {
    const saved = renderCurse({ ...curse([...bombs, ...bombs]), bomb_look: DEFAULT_BOMB_LOOK });
    fireEvent.change(screen.getByLabelText("bomb title"), { target: { value: "Ember burst" } });
    expect(saved().bomb_look).toEqual({ ...DEFAULT_BOMB_LOOK, title: "Ember burst" });
    expect(saved().ranks).toEqual([...bombs, ...bombs]);
  });

  it("is refused without a name, when missing and when no rank leaves bombs", () => {
    expect(bombLookError({ ...curse(bombs), bomb_look: DEFAULT_BOMB_LOOK })).toBeUndefined();
    expect(bombLookError(curse([{ rate: 1.25 }]))).toBeUndefined();
    expect(bombLookError(curse(bombs))).toBeDefined();
    expect(bombLookError({ ...curse(bombs), bomb_look: { ...DEFAULT_BOMB_LOOK, title: "" } })).toBeDefined();
    expect(bombLookError({ ...curse([{ rate: 1.25 }]), bomb_look: DEFAULT_BOMB_LOOK })).toBeDefined();
  });
});
