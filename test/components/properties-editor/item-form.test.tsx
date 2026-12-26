import { describe, expect, it, vi } from "vitest";
import { ItemForm } from "@components/properties-editor/item-form";
import type { Weapon } from "@models/weapon.types";
import { fireEvent, render, screen } from "@testing-library/react";

function edit(item: object) {
  const onChange = vi.fn();
  render(<ItemForm entity={{ hand: "MainHand", ...item } as Weapon} onChange={onChange} />);
  return (): Weapon => onChange.mock.calls.at(-1)?.[0];
}

describe("item passives", () => {
  it("changes the bonus without losing the condition or other weapon fields", () => {
    const rule = { chance: 0.3, text: "Slowed", affliction: "Slow" };
    const saved = edit({ critical_against: rule, category: "Bow" });
    fireEvent.change(screen.getByLabelText("extra chance"), { target: { value: "0.4" } });
    expect(saved()).toEqual({ hand: "MainHand", critical_against: { ...rule, chance: 0.4 }, category: "Bow" });
    fireEvent.click(screen.getByLabelText("conditional critical chance"));
    expect(saved()).toEqual({ hand: "MainHand", category: "Bow" });
  });

  it("edits the copied fraction and seconds saved independently", () => {
    const effects = [{ hit: { hit_type: "Heal" }, heal_share: 0.3 }, { shorten_cooldowns: 4 }];
    const saved = edit({ triggers: [{ key: "care", on: "Heal", terminal: true, effects }] });
    fireEvent.change(screen.getByLabelText("share of heal"), { target: { value: "0.5" } });
    expect(saved().triggers?.[0].effects[0].heal_share).toBe(0.5);
    fireEvent.change(screen.getByLabelText("shorten cooldowns (s)"), { target: { value: "2" } });
    expect(saved().triggers?.[0].effects[1].shorten_cooldowns).toBe(2);
    fireEvent.click(screen.getByText("Remove cooldown reduction"));
    expect(saved().triggers?.[0].effects).toEqual([effects[0]]);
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
