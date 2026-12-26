import { describe, expect, it, vi } from "vitest";
import { ItemForm } from "@components/properties-editor/item-form";
import type { Weapon } from "@models/weapon.types";
import { fireEvent, render, screen } from "@testing-library/react";

function edit(item: object) {
  const onChange = vi.fn();
  render(<ItemForm entity={item as Weapon} onChange={onChange} />);
  return (): Weapon => onChange.mock.calls.at(-1)?.[0];
}

describe("item passives", () => {
  it("changes the bonus without losing the condition or other weapon fields", () => {
    const rule = { chance: 0.3, text: "Slowed", affliction: "Slow" };
    const saved = edit({ critical_against: rule, category: "Bow" });
    fireEvent.change(screen.getByLabelText("extra chance"), { target: { value: "0.4" } });
    expect(saved()).toEqual({ critical_against: { ...rule, chance: 0.4 }, category: "Bow" });
    fireEvent.click(screen.getByLabelText("conditional critical chance"));
    expect(saved()).toEqual({ category: "Bow" });
  });

  it("sets a collapse factor or counts once per swing", () => {
    const collapse = { status: { key: "Bleed" } };
    const trigger = { key: "burst", on: "Hit", effects: [{ collapse }] };
    const saved = edit({ triggers: [trigger] });
    fireEvent.change(screen.getByLabelText("collapse factor"), { target: { value: "1.5" } });
    expect(saved().triggers?.[0].effects).toEqual([{ collapse: { ...collapse, factor: 1.5 } }]);
    fireEvent.click(screen.getByLabelText("once per blow"));
    expect(saved().triggers).toEqual([{ ...trigger, once_per_blow: true }]);
  });
});
