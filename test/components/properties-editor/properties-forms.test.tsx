import { afterEach, describe, it, expect, vi } from "vitest";
import { CharacterForm } from "@components/properties-editor/character-form";
import { CurseForm } from "@components/properties-editor/curse-form";
import { DifficultyForm } from "@components/properties-editor/difficulty-form";
import { parsePropertiesFile } from "@components/properties-editor/properties-file";
import { QuestForm } from "@components/properties-editor/quest-form";
import { StatForm } from "@components/properties-editor/stat-form";
import { StatusForm } from "@components/properties-editor/status-form";
import { serializeDefinition } from "@components/stage-editor/stage-file-utils";
import { Character, CharacterType } from "@models/character.types";
import { EntityType, getDefaultEntityReferences } from "@models/common.types";
import { Curse } from "@models/curse.types";
import { Quest, QuestDifficulty } from "@models/quest.types";
import { Stat, StatType } from "@models/stat.types";
import { Status, StatusEffectMechanicType, StatusStackScalingStrategy } from "@models/status.types";
import { useSkillStore } from "@store/skill.store";
import { fireEvent, render, screen } from "@testing-library/react";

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
      <button aria-label={`clear ${placeholder}`} onClick={() => onChange({ key: undefined })} />
      <button aria-label={`pick ${placeholder}`} onClick={() => onChange({ key: "Picked" })} />
    </>
  ),
}));

// What an editor change saves: the JSON text, so a key left undefined counts as absent
const saved = (onChange: ReturnType<typeof vi.fn>) =>
  JSON.parse(JSON.stringify(onChange.mock.calls.at(-1)?.[0]));

afterEach(() => useSkillStore.getState().setEntityReferences(getDefaultEntityReferences()));

const color = { r: 1, g: 0, b: 0, a: 1 };
const difficulty = (tier?: QuestDifficulty["tier"]): QuestDifficulty => ({
  metadata: { title: "T", description: "" },
  type: "Custom",
  color,
  ...(tier ? { tier } : {}),
});

describe("DifficultyForm tier", { timeout: 30000 }, () => {
  const renderForm = (entity: QuestDifficulty) => {
    const onChange = vi.fn();
    render(<DifficultyForm entity={entity} onChange={onChange} />);
    return onChange;
  };

  it("adds the tier record with the switch", () => {
    const onChange = renderForm(difficulty());
    fireEvent.click(screen.getByRole("switch", { name: "has tier" }));
    expect(saved(onChange).tier).toEqual({ order: 0 });
  });

  it("removes the whole record with the switch", () => {
    const onChange = renderForm(difficulty({ order: 1, rate: 1.5 }));
    fireEvent.click(screen.getByRole("switch", { name: "has tier" }));
    expect("tier" in saved(onChange)).toBe(false);
  });

  it("edits a tier field and clearing an optional one removes its key", () => {
    const onChange = renderForm(difficulty({ order: 1, rate: 1.5 }));
    fireEvent.change(screen.getByLabelText("gold multiplier"), { target: { value: "2.5" } });
    expect(saved(onChange).tier).toEqual({ order: 1, rate: 1.5, gold_multiplier: 2.5 });
    fireEvent.change(screen.getByLabelText("rate"), { target: { value: "" } });
    expect(saved(onChange).tier).toEqual({ order: 1 });
  });

  it("adds and removes affixes, dropping the list when empty", () => {
    const onChange = renderForm(difficulty({ order: 1 }));
    fireEvent.click(screen.getByRole("button", { name: "Add affix" }));
    expect(saved(onChange).tier.affixes).toEqual([{ name: "New affix", stat: "Health", multiplier: 1 }]);
  });

  it("edits an affix and removes the last one with the list key", () => {
    const tier = { order: 1, affixes: [{ name: "Fortified", stat: "Health" as never, multiplier: 1.1, min_rank: "Strong" as never }] };
    const onChange = renderForm(difficulty(tier));
    fireEvent.change(screen.getByLabelText("affix 0 multiplier"), { target: { value: "1.3" } });
    expect(saved(onChange).tier.affixes[0]).toMatchObject({ name: "Fortified", multiplier: 1.3, min_rank: "Strong" });
    fireEvent.click(screen.getByRole("button", { name: "Remove affix" }));
    expect("affixes" in saved(onChange).tier).toBe(false);
  });
});

const curse = (ranks: Curse["ranks"]): Curse => ({
  metadata: { title: "Restless", description: "" },
  order: 2,
  ranks,
});

describe("CurseForm", { timeout: 30000 }, () => {
  const renderForm = (entity: Curse) => {
    const onChange = vi.fn();
    render(<CurseForm entity={entity} onChange={onChange} />);
    return onChange;
  };

  it("edits a rank knob and clearing it removes its key", () => {
    const onChange = renderForm(curse([{ rate: 1.25 }, { rate: 1.5 }]));
    fireEvent.change(screen.getByLabelText("rank 2 extra adds"), { target: { value: "0.5" } });
    expect(saved(onChange).ranks).toEqual([{ rate: 1.25 }, { rate: 1.5, extra_adds: 0.5 }]);
    fireEvent.change(screen.getByLabelText("rank 1 rate"), { target: { value: "" } });
    expect(saved(onChange).ranks[0]).toEqual({});
  });

  it("edits the healing and price multipliers of a rank (octoio/fey-rs#591)", () => {
    const onChange = renderForm(curse([{ rate: 1.25 }]));
    fireEvent.change(screen.getByLabelText("rank 1 healing multiplier"), { target: { value: "0.7" } });
    expect(saved(onChange).ranks).toEqual([{ rate: 1.25, healing_multiplier: 0.7 }]);
    fireEvent.change(screen.getByLabelText("rank 1 price multiplier"), { target: { value: "1.5" } });
    expect(saved(onChange).ranks).toEqual([{ rate: 1.25, price_multiplier: 1.5 }]);
  });

  it("requires a status before adding shells and clears it at zero", () => {
    const view = render(<CurseForm entity={curse([{ rate: 1.25 }])} onChange={vi.fn()} />);
    expect(screen.getByLabelText("rank 1 shells")).toBeDisabled();
    const shell_status = { owner: "Mod", type: EntityType.Status, key: "Plate", version: 2, id: "Mod:Status:Plate:2" };
    const onChange = vi.fn();
    view.rerender(<CurseForm entity={curse([{ rate: 1.25, shells: 1, shell_status }])} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("rank 1 shells"), { target: { value: "2.4" } });
    expect(saved(onChange).ranks).toEqual([{ rate: 1.25, shells: 2, shell_status }]);
    fireEvent.change(screen.getByLabelText("rank 1 shells"), { target: { value: "0" } });
    expect(saved(onChange).ranks).toEqual([{ rate: 1.25, shells: 0 }]);
  });

  it("edits the volatile factor of a rank (octoio/fey-rs#664)", () => {
    const onChange = renderForm(curse([{ rate: 1.25 }]));
    fireEvent.change(screen.getByLabelText("rank 1 volatile"), { target: { value: "1.5" } });
    expect(saved(onChange).ranks).toEqual([{ rate: 1.25, volatile: 1.5 }]);
  });

  it("edits the order", () => {
    const onChange = renderForm(curse([{ rate: 1.25 }]));
    fireEvent.change(screen.getByLabelText("order"), { target: { value: "5" } });
    expect(saved(onChange).order).toBe(5);
  });

  it("adds a rank up to four and never removes the last one", () => {
    const onChange = renderForm(curse([{ rate: 1.25 }]));
    expect(screen.getByRole("button", { name: "Remove rank 1" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Add rank" }));
    expect(saved(onChange).ranks).toEqual([{ rate: 1.25 }, { rate: 1.25 }]);
  });

  it("disables adding a fifth rank and removes a rank", () => {
    const onChange = renderForm(curse([{ rate: 1.1 }, { rate: 1.2 }, { rate: 1.3 }, { rate: 1.4 }]));
    expect(screen.getByRole("button", { name: "Add rank" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Remove rank 2" }));
    expect(saved(onChange).ranks).toEqual([{ rate: 1.1 }, { rate: 1.3 }, { rate: 1.4 }]);
  });

  it("edits a rank's affixes with the tier's editor, dropping the list when empty", () => {
    const affix = { name: "Tough Hides", stat: "Health" as never, multiplier: 1.1 };
    const onChange = renderForm(curse([{ affixes: [affix] }]));
    fireEvent.change(screen.getByLabelText("rank 1 affix 0 multiplier"), { target: { value: "1.2" } });
    expect(saved(onChange).ranks[0].affixes).toEqual([{ ...affix, multiplier: 1.2 }]);
    fireEvent.click(screen.getByRole("button", { name: "Remove affix" }));
    expect(saved(onChange).ranks[0]).toEqual({});
    fireEvent.click(screen.getByRole("button", { name: "Add rank 1 affix" }));
    expect(saved(onChange).ranks[0].affixes).toEqual([affix, { name: "New affix", stat: "Health", multiplier: 1 }]);
  });

  it("adds and removes a rank's pack traits with the switch", () => {
    const traits = { share: 0.25, traits: [] };
    const onChange = renderForm(curse([{ pack_traits: traits }]));
    fireEvent.click(screen.getByRole("switch", { name: "has rank 1 pack traits" }));
    expect(saved(onChange).ranks[0]).toEqual({});
  });

  it("adds a rank's pack traits with every known trait on and edits the share", () => {
    const swift = { owner: "Octoio", type: EntityType.PackTrait, key: "Swift", version: 1, id: "Octoio:PackTrait:Swift:1" };
    const references = getDefaultEntityReferences();
    references[EntityType.PackTrait] = [swift];
    useSkillStore.getState().setEntityReferences(references);
    const onChange = vi.fn();
    const { rerender } = render(<CurseForm entity={curse([{ rate: 1.25 }])} onChange={onChange} />);
    fireEvent.click(screen.getByRole("switch", { name: "has rank 1 pack traits" }));
    expect(saved(onChange).ranks[0].pack_traits).toEqual({ share: 0.25, traits: [swift] });
    rerender(<CurseForm entity={curse([{ rate: 1.25, pack_traits: { share: 0.25, traits: [swift] } }])} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("rank 1 pack traits share"), { target: { value: "0.5" } });
    expect(saved(onChange).ranks[0].pack_traits).toEqual({ share: 0.5, traits: [swift] });
  });

  it("cannot switch a rank's pack traits on while no trait is known: an empty list is invalid data", () => {
    const onChange = renderForm(curse([{ rate: 1.25 }]));
    fireEvent.click(screen.getByRole("switch", { name: "has rank 1 pack traits" }));
    expect(onChange).not.toHaveBeenCalled();
  });
});

const quest = (extra: Partial<Quest> = {}): Quest =>
  ({
    metadata: { title: "Q", description: "" },
    origin: "QuestBoard",
    difficulty: { key: "Normal" },
    stage: { key: "Forest" },
    root: { type: "Sequence", id: 0, name: "root", children: [] },
    achievement_on_complete: "None",
    required_achievements: ["None"],
    ...extra,
  }) as unknown as Quest;

describe("QuestForm ends_run", { timeout: 30000 }, () => {
  it("checking writes ends_run: true and leaves the tree as read", () => {
    const onChange = vi.fn();
    const entity = quest();
    render(<QuestForm entity={entity} onChange={onChange} />);
    const box = screen.getByRole("checkbox", { name: "ends run" });
    expect(box).not.toBeChecked();
    fireEvent.click(box);
    expect(saved(onChange).ends_run).toBe(true);
    expect(saved(onChange).root).toEqual(entity.root);
  });

  it("unchecking removes the key", () => {
    const onChange = vi.fn();
    render(<QuestForm entity={quest({ ends_run: true })} onChange={onChange} />);
    const box = screen.getByRole("checkbox", { name: "ends run" });
    expect(box).toBeChecked();
    fireEvent.click(box);
    expect("ends_run" in saved(onChange)).toBe(false);
  });

  it("the reward gold writes a number and clearing removes the key (#357)", () => {
    const onChange = vi.fn();
    render(<QuestForm entity={quest({ reward_gold: 15 })} onChange={onChange} />);
    const field = screen.getByLabelText("reward gold");
    expect(field).toHaveValue("15");
    fireEvent.change(field, { target: { value: "20" } });
    expect(saved(onChange).reward_gold).toBe(20);
    fireEvent.change(field, { target: { value: "" } });
    expect("reward_gold" in saved(onChange)).toBe(false);
  });

  it("keeps the tree structure read-only", () => {
    render(<QuestForm entity={quest()} onChange={vi.fn()} />);
    expect(screen.getByText(/structure stays read-only/)).toBeInTheDocument();
  });

  it("edits tier adds on a scripted spawn", () => {
    const onChange = vi.fn();
    const root = {
      type: "Action", id: 12, name: "forest pack",
      action: { type: "Spawn", spawn: {
        spawn_count: 2,
        character: { owner: "Octoio", type: "Character", key: "GreenSlime", version: 1, id: "Octoio:Character:GreenSlime:1" },
        anchor: { owner: "Octoio", type: "Anchor", key: "TheForestSlimeSpawn2", version: 1, id: "Octoio:Anchor:TheForestSlimeSpawn2:1" },
        target_adventurer_on_spawn: false,
      } },
    } as unknown as Quest["root"];
    render(<QuestForm entity={quest({ root })} onChange={onChange} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "forest pack" }));
    expect(saved(onChange).root.action.spawn.tier_adds).toBe(true);
  });

  it("edits a RemainingAtMost objective threshold", () => {
    const onChange = vi.fn();
    const root = {
      type: "Objective", id: 12, name: "wave",
      metadata: { title: "Wave", description: "" }, is_optional: false,
      condition: { type: "RemainingAtMost", characters: [{ owner: "Octoio", type: "Character", key: "WildBoar", version: 1, id: "Octoio:Character:WildBoar:1" }], at_most: 1 },
    } as unknown as Quest["root"];
    render(<QuestForm entity={quest({ root })} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("wave at most"), { target: { value: "0" } });
    expect(saved(onChange).root.condition.at_most).toBe(0);
  });

  it("edits a LitAtLeast objective amount", () => {
    const onChange = vi.fn();
    const root = {
      type: "Objective", id: 13, name: "braziers",
      metadata: { title: "Burn the nests", description: "" }, is_optional: false,
      condition: { type: "LitAtLeast", anchors: [0, 1].map((i) => ({ owner: "Octoio", type: "Anchor", key: `MireBrazier${i}`, version: 1, id: `Octoio:Anchor:MireBrazier${i}:1` })), amount: 2 },
    } as unknown as Quest["root"];
    render(<QuestForm entity={quest({ root })} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("braziers amount"), { target: { value: "1" } });
    expect(saved(onChange).root.condition.amount).toBe(1);
  });

  it("edits an Escort objective's near distance and keeps its route (#479)", () => {
    const onChange = vi.fn();
    const route = [1, 2].map((i) => ({ owner: "Octoio", type: "Anchor", key: `LongSpanRoute${i}`, version: 1, id: `Octoio:Anchor:LongSpanRoute${i}:1` }));
    const condition = { type: "Escort", character: { owner: "Octoio", type: "Character", key: "TheMerchant", version: 1, id: "Octoio:Character:TheMerchant:1" }, route, near: 8 };
    const root = {
      type: "Objective", id: 164, name: "escort",
      metadata: { title: "Walk the merchant across", description: "" }, is_optional: false, condition,
    } as unknown as Quest["root"];
    render(<QuestForm entity={quest({ root })} onChange={onChange} />);
    expect(screen.getByLabelText("Escort escort")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("escort near"), { target: { value: "10" } });
    expect(saved(onChange).root.condition).toEqual({ ...condition, near: 10 });
  });

  it("sets what a Protect's fall costs and leaves the run as absent (fey-rs#675)", () => {
    const onChange = vi.fn();
    const root = {
      type: "Protect", id: 160, name: "guard", title: "The merchant",
      character: { owner: "Octoio", type: "Character", key: "TheMerchant", version: 1, id: "Octoio:Character:TheMerchant:1" },
      fallen: "The merchant fell",
      child: { type: "Wait", id: 161, name: "wait", duration: 1 },
    } as unknown as Quest["root"];
    render(<QuestForm entity={quest({ root })} onChange={onChange} />);
    fireEvent.mouseDown(screen.getByRole("combobox", { name: "guard fall costs" }));
    fireEvent.click(document.querySelector(".ant-select-item-option[title='Quest']") as Element);
    expect(saved(onChange).root.costs).toBe("Quest");
    expect(saved(onChange).root.child).toEqual({ type: "Wait", id: 161, name: "wait", duration: 1 });
  });

  it("edits the interval, cap and rewards of reinforcements and lists their spawn for tier adds (#479)", () => {
    const onChange = vi.fn();
    const root = {
      type: "Action", id: 150, name: "shore",
      action: { type: "StartReinforcements", interval: 60, cap: 8, rewards: false, spawn: {
        spawn_count: 1,
        character: { owner: "Octoio", type: "Character", key: "BanditCutthroat", version: 1, id: "Octoio:Character:BanditCutthroat:1" },
        anchor: { owner: "Octoio", type: "Anchor", key: "LongSpanShore", version: 1, id: "Octoio:Anchor:LongSpanShore:1" },
        target_adventurer_on_spawn: false,
      } },
    } as unknown as Quest["root"];
    render(<QuestForm entity={quest({ root })} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("shore interval"), { target: { value: "45" } });
    expect(saved(onChange).root.action.interval).toBe(45);
    fireEvent.change(screen.getByLabelText("shore cap"), { target: { value: "4" } });
    expect(saved(onChange).root.action.cap).toBe(4);
    fireEvent.click(screen.getByRole("checkbox", { name: "rewards" }));
    expect(saved(onChange).root.action.rewards).toBe(true);
    fireEvent.click(screen.getByRole("checkbox", { name: "shore" }));
    expect(saved(onChange).root.action.spawn.tier_adds).toBe(true);
  });
});

const character = (extra: Partial<Character> = {}): Character =>
  ({ metadata: { title: "C", description: "" }, type: CharacterType.Slime, vision_range: 8, ...extra }) as unknown as Character;

describe("CharacterForm level", { timeout: 30000 }, () => {
  it("sets the level", () => {
    const onChange = vi.fn();
    render(<CharacterForm entity={character()} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("level"), { target: { value: "3" } });
    expect(saved(onChange).level).toBe(3);
  });

  it("clearing the level removes the key", () => {
    const onChange = vi.fn();
    render(<CharacterForm entity={character({ level: 3 })} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("level"), { target: { value: "" } });
    expect("level" in saved(onChange)).toBe(false);
  });

  it("an absent level stays absent when another field changes", () => {
    const onChange = vi.fn();
    render(<CharacterForm entity={character()} onChange={onChange} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "swims" }));
    expect(saved(onChange)).toEqual({ ...character(), swims: true });
  });
});

describe("CharacterForm damage growth", { timeout: 30000 }, () => {
  it("sets the damage growth", () => {
    const onChange = vi.fn();
    render(<CharacterForm entity={character()} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("damage growth"), { target: { value: "1.5" } });
    expect(saved(onChange).damage_growth).toBe(1.5);
  });

  it("clearing the damage growth removes the key", () => {
    const onChange = vi.fn();
    render(<CharacterForm entity={character({ damage_growth: 2 })} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("damage growth"), { target: { value: "" } });
    expect("damage_growth" in saved(onChange)).toBe(false);
  });
});

describe("CharacterForm health growth", { timeout: 30000 }, () => {
  it("sets the health growth", () => {
    const onChange = vi.fn();
    render(<CharacterForm entity={character()} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("health growth"), { target: { value: "1.5" } });
    expect(saved(onChange).health_growth).toBe(1.5);
  });

  it("clearing the health growth removes the key", () => {
    const onChange = vi.fn();
    render(<CharacterForm entity={character({ health_growth: 2 })} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("health growth"), { target: { value: "" } });
    expect("health_growth" in saved(onChange)).toBe(false);
  });
});

describe("CharacterForm skittish", { timeout: 30000 }, () => {
  it("ticking it adds the block and unticking removes it", () => {
    const onChange = vi.fn();
    render(<CharacterForm entity={character()} onChange={onChange} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "skittish" }));
    expect(saved(onChange).skittish).toEqual({ alarm_radius: 6, stroll_pace: 0.4 });
  });

  it("edits the alarm radius and unticking drops the key", () => {
    const onChange = vi.fn();
    const skittish = { alarm_radius: 5, stroll_pace: 0.5 };
    render(<CharacterForm entity={character({ skittish })} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("alarm radius"), { target: { value: "7" } });
    expect(saved(onChange).skittish).toEqual({ alarm_radius: 7, stroll_pace: 0.5 });
    fireEvent.click(screen.getByRole("checkbox", { name: "skittish" }));
    expect("skittish" in saved(onChange)).toBe(false);
  });

  it("ticks wild beside the other skittish fields and unticking drops the key (fey-rs #11)", () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <CharacterForm entity={character({ skittish: { alarm_radius: 10, stroll_pace: 0.25 } })} onChange={onChange} />,
    );
    fireEvent.click(screen.getByRole("checkbox", { name: "wild" }));
    expect(saved(onChange).skittish).toEqual({ alarm_radius: 10, stroll_pace: 0.25, wild: true });
    rerender(
      <CharacterForm
        entity={character({ skittish: { alarm_radius: 10, stroll_pace: 0.25, wild: true } })}
        onChange={onChange}
      />,
    );
    fireEvent.click(screen.getByRole("checkbox", { name: "wild" }));
    expect("wild" in saved(onChange).skittish!).toBe(false);
  });
});

describe("CharacterForm carried prop (fey-rs #479)", { timeout: 30000 }, () => {
  it("naming a prop adds it at the feet and clearing the name removes the key", () => {
    const onChange = vi.fn();
    const { rerender } = render(<CharacterForm entity={character()} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("carried prop"), { target: { value: "VCart" } });
    expect(saved(onChange).carried_prop).toEqual({ prop: "VCart", x: 0, z: 0 });
    rerender(<CharacterForm entity={character({ carried_prop: { prop: "VCart", x: 0, z: 0 } })} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("carried prop"), { target: { value: "" } });
    expect("carried_prop" in saved(onChange)).toBe(false);
  });

  it("edits its place and clearing the yaw drops that key", () => {
    const onChange = vi.fn();
    const carried_prop = { prop: "VCart", x: 0, z: 2.4, yaw: -90 };
    render(<CharacterForm entity={character({ carried_prop })} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("carried z"), { target: { value: "3" } });
    expect(saved(onChange).carried_prop).toEqual({ prop: "VCart", x: 0, z: 3, yaw: -90 });
    fireEvent.change(screen.getByLabelText("carried yaw"), { target: { value: "" } });
    expect(saved(onChange).carried_prop).toEqual({ prop: "VCart", x: 0, z: 2.4 });
  });

  it("adds, edits and removes body discs, an empty list writing no field (fey-rs #589)", () => {
    const onChange = vi.fn();
    const front = { x: 0, z: -0.95, radius: 0.55 };
    const carried_prop = { prop: "VCart", x: 0, z: -0.95, bodies: [front] };
    const { rerender } = render(<CharacterForm entity={character({ carried_prop })} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Add body disc" }));
    expect(saved(onChange).carried_prop.bodies).toEqual([front, { x: 0, z: -1, radius: 0.5 }]);
    fireEvent.change(screen.getByLabelText("carried body 0 z"), { target: { value: "-1.2" } });
    expect(saved(onChange).carried_prop.bodies).toEqual([{ ...front, z: -1.2 }]);
    fireEvent.change(screen.getByLabelText("carried body 0 radius"), { target: { value: "0.5" } });
    expect(saved(onChange).carried_prop.bodies).toEqual([{ ...front, radius: 0.5 }]);
    fireEvent.click(screen.getByRole("button", { name: "Remove body disc" }));
    expect(saved(onChange).carried_prop).toEqual({ prop: "VCart", x: 0, z: -0.95 });
    rerender(<CharacterForm entity={character({ carried_prop: { prop: "VCart", x: 0, z: 0 } })} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Add body disc" }));
    expect(saved(onChange).carried_prop.bodies).toEqual([{ x: 0, z: -1, radius: 0.5 }]);
  });

  it("holds at most four body discs (fey-rs #589)", () => {
    const disc = { x: 0, z: -1, radius: 0.5 };
    const carried_prop = { prop: "VCart", x: 0, z: 0, bodies: [disc, disc, disc, disc] };
    render(<CharacterForm entity={character({ carried_prop })} onChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Add body disc" })).toBeDisabled();
  });
});

describe("CharacterForm auto attack", { timeout: 30000 }, () => {
  const gore = { owner: "Octoio", type: "Skill", key: "Gore", version: 1, id: "Octoio:Skill:Gore:1" };
  const skittish = { alarm_radius: 5, stroll_pace: 0.5 };

  it("clearing it removes the key", () => {
    const onChange = vi.fn();
    render(<CharacterForm entity={character({ auto_attack: gore, structure: true } as Partial<Character>)} onChange={onChange} />);
    fireEvent.click(screen.getByLabelText("clear none"));
    expect("auto_attack" in saved(onChange)).toBe(false);
  });

  it("a monster with one and an animal or a structure without one show no message", () => {
    render(<CharacterForm entity={character({ auto_attack: gore } as Partial<Character>)} onChange={vi.fn()} />);
    render(<CharacterForm entity={character({ skittish })} onChange={vi.fn()} />);
    render(<CharacterForm entity={character({ structure: true })} onChange={vi.fn()} />);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("a monster without one is shown the validation message", () => {
    render(<CharacterForm entity={character()} onChange={vi.fn()} />);
    expect(screen.getByRole("alert").textContent).toContain("Names no auto attack");
  });

  it("an animal with one is shown the validation message", () => {
    render(<CharacterForm entity={character({ auto_attack: gore, skittish } as Partial<Character>)} onChange={vi.fn()} />);
    expect(screen.getByRole("alert").textContent).toContain("names no auto attack (it names Gore)");
  });
});

describe("CharacterForm effort sounds (#121)", { timeout: 30000 }, () => {
  const grunt = { owner: "Octoio", type: EntityType.Sound, key: "HeroMaleEffort", version: 1, id: "Octoio:Sound:HeroMaleEffort:1" };

  it("shows the effort sound and picks the female one", () => {
    const onChange = vi.fn();
    render(<CharacterForm entity={character({ effort_sound: grunt })} onChange={onChange} />);
    expect(screen.getByLabelText("effort sound key")).toHaveValue("HeroMaleEffort");
    fireEvent.click(screen.getByLabelText("pick female effort sound"));
    expect(saved(onChange).female_effort_sound.key).toBe("Picked");
    expect(saved(onChange).effort_sound).toEqual(grunt);
  });

  it("clearing the effort sound removes the key", () => {
    const onChange = vi.fn();
    render(<CharacterForm entity={character({ effort_sound: grunt })} onChange={onChange} />);
    fireEvent.click(screen.getByLabelText("clear effort sound"));
    expect("effort_sound" in saved(onChange)).toBe(false);
  });
});

describe("QuestForm required achievements", { timeout: 30000 }, () => {
  it("cannot save an empty list: removing the last tag is ignored", () => {
    const onChange = vi.fn();
    render(<QuestForm entity={quest({ required_achievements: ["BoarDefender"] })} onChange={onChange} />);
    fireEvent.click(document.querySelector(".ant-select-selection-item-remove")!);
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("StatForm display rule (fey-rs#396)", { timeout: 30000 }, () => {
  const stat = (display: Stat["display"]): Stat => ({
    metadata: { title: "Damage Taken Modifier", description: "" },
    type: StatType.DamageTakenModifier,
    color,
    clamp: { min: 0 },
    display,
  });
  const renderForm = (entity: Stat) => {
    const onChange = vi.fn();
    render(<StatForm entity={entity} onChange={onChange} />);
    return onChange;
  };
  const base = { format: "Change", decimals: 0, unit: "", lower_is_better: true, label: "Damage taken" } as const;

  it("shows the display rule", () => {
    renderForm(stat(base));
    expect(screen.getByLabelText("decimals")).toHaveValue("0");
    expect(screen.getByLabelText("label")).toHaveValue("Damage taken");
    expect(screen.getByRole("checkbox", { name: "lower is better" })).toBeChecked();
  });

  it("edits the decimals and the unit and keeps the rest of the stat", () => {
    const onChange = renderForm(stat(base));
    fireEvent.change(screen.getByLabelText("decimals"), { target: { value: "2" } });
    expect(saved(onChange).display).toEqual({ ...base, decimals: 2 });
    expect(saved(onChange).clamp).toEqual({ min: 0 });
    fireEvent.change(screen.getByLabelText("unit"), { target: { value: " /s" } });
    expect(saved(onChange).display.unit).toBe(" /s");
  });

  it("sets the scale and clearing it removes its key", () => {
    const onChange = renderForm(stat(base));
    fireEvent.change(screen.getByLabelText("scale"), { target: { value: "3" } });
    expect(saved(onChange).display.scale).toBe(3);
    fireEvent.change(screen.getByLabelText("scale"), { target: { value: "" } });
    expect("scale" in saved(onChange).display).toBe(false);
  });

  it("clearing the label removes its key, unchecking the flag writes false", () => {
    const onChange = renderForm(stat(base));
    fireEvent.change(screen.getByLabelText("label"), { target: { value: "" } });
    expect("label" in saved(onChange).display).toBe(false);
    fireEvent.click(screen.getByRole("checkbox", { name: "lower is better" }));
    expect(saved(onChange).display.lower_is_better).toBe(false);
  });
});

describe("StatusForm duration (fey-rs #559)", { timeout: 30000 }, () => {
  const status = (duration?: number): Status => ({
    metadata: { title: "Bleed", description: "" },
    mechanic: { type: StatusEffectMechanicType.HitOverTime, hit: "Damage", tick_rate: 1 } as Status["mechanic"],
    stack: { size: 255, scaling_strategy: StatusStackScalingStrategy.Additive },
    ...(duration === undefined ? {} : { duration }),
  });
  const renderForm = (entity: Status) => {
    const onChange = vi.fn();
    render(<StatusForm entity={entity} onChange={onChange} />);
    return onChange;
  };

  it("shows the duration the status owns", () => {
    renderForm(status(7.5));
    expect(screen.getByLabelText("duration (s)")).toHaveValue("7.5");
  });

  it("sets a duration and clearing it removes its key", () => {
    const onChange = renderForm(status());
    fireEvent.change(screen.getByLabelText("duration (s)"), { target: { value: "6" } });
    expect(saved(onChange).duration).toBe(6);
    expect(saved(onChange).stack).toEqual({ size: 255, scaling_strategy: "Additive" });
    fireEvent.change(screen.getByLabelText("duration (s)"), { target: { value: "" } });
    expect("duration" in saved(onChange)).toBe(false);
  });
});

// The sounds of fey-rs#121: each picker writes its reference and clearing it removes the key
describe("sound fields (fey-rs #121)", { timeout: 30000 }, () => {
  it.each(["aggro sound", "attack sound", "call sound"])("CharacterForm %s: picking writes it and clearing removes the key", (label) => {
    const key = label.replace(" ", "_");
    const onChange = vi.fn();
    const { rerender } = render(<CharacterForm entity={character()} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: `pick ${label}` }));
    expect(saved(onChange)[key]).toEqual({ key: "Picked" });
    rerender(<CharacterForm entity={character({ [key]: { key: "Picked" } })} onChange={onChange} />);
    expect(screen.getByLabelText(`${label} key`)).toHaveValue("Picked");
    fireEvent.click(screen.getByRole("button", { name: `clear ${label}` }));
    expect(key in saved(onChange)).toBe(false);
  });

  it.each([
    ["apply sound", "apply_sound"],
    ["hold sound", "hold_sound"],
    ["end sound", "end_sound"],
  ] as const)("StatusForm %s: picking writes it and clearing removes the key", (label, key) => {
    const status = {
      metadata: { title: "Evasive", description: "" },
      mechanic: { type: StatusEffectMechanicType.StatChange } as Status["mechanic"],
      stack: { size: 1, scaling_strategy: StatusStackScalingStrategy.Additive },
    } as Status;
    const onChange = vi.fn();
    const { rerender } = render(<StatusForm entity={status} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: `pick ${label}` }));
    expect(saved(onChange)[key]).toEqual({ key: "Picked" });
    rerender(<StatusForm entity={{ ...status, [key]: { key: "Picked" } } as Status} onChange={onChange} />);
    expect(screen.getByLabelText(`${label} key`)).toHaveValue("Picked");
    fireEvent.click(screen.getByRole("button", { name: `clear ${label}` }));
    expect(key in saved(onChange)).toBe(false);
  });
});

// fixed_strength (fey-rs#550): a status whose strength and duration the applying skill does not scale
describe("StatusForm fixed strength (fey-rs #550)", { timeout: 30000 }, () => {
  const definition = (fixed?: boolean) => ({
    id: "Octoio:Status:Bleed:1",
    owner: "Octoio",
    type: EntityType.Status,
    key: "Bleed",
    version: 1,
    entity: {
      metadata: { title: "Bleed", description: "" },
      mechanic: { type: StatusEffectMechanicType.HitOverTime, hit: "Damage", tick_rate: 1 },
      stack: { size: 255, scaling_strategy: StatusStackScalingStrategy.Additive },
      ...(fixed === undefined ? {} : { fixed_strength: fixed }),
    },
  });

  it("marks it on check and unchecking removes the key", () => {
    const onChange = vi.fn();
    const { rerender } = render(<StatusForm entity={definition().entity as Status} onChange={onChange} />);
    const box = screen.getByRole("checkbox", { name: "fixed strength" });
    expect(box).not.toBeChecked();
    fireEvent.click(box);
    expect(saved(onChange).fixed_strength).toBe(true);
    rerender(<StatusForm entity={definition(true).entity as Status} onChange={onChange} />);
    expect(screen.getByRole("checkbox", { name: "fixed strength" })).toBeChecked();
    fireEvent.click(screen.getByRole("checkbox", { name: "fixed strength" }));
    expect("fixed_strength" in saved(onChange)).toBe(false);
  });

  it.each([true, false, undefined])("load, edit and save keeps fixed_strength %s as read", (fixed) => {
    const text = serializeDefinition(definition(fixed));
    const loaded = parsePropertiesFile(text);
    const onChange = vi.fn();
    render(<StatusForm entity={loaded.entity as Status} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("duration (s)"), { target: { value: "6" } });
    fireEvent.change(screen.getByLabelText("duration (s)"), { target: { value: "" } });
    expect(serializeDefinition({ ...loaded, entity: saved(onChange) })).toBe(text);
  });
});

describe("StatusForm enrage badge", () => {
  it.each([undefined, null, false, true])("preserves %s on other edits and toggles independently", (badge) => {
    const text = JSON.stringify({ type: "Status", entity: { enrage_badge: badge, future: 42 } });
    const loaded = parsePropertiesFile(text);
    const onChange = vi.fn();
    render(<StatusForm entity={loaded.entity as Status} onChange={onChange} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "fixed strength" }));
    expect(JSON.parse(serializeDefinition({ ...loaded, entity: saved(onChange) })).entity)
      .toEqual({ ...JSON.parse(text).entity, fixed_strength: true });
    fireEvent.click(screen.getByRole("checkbox", { name: "enrage badge" }));
    expect(saved(onChange)).toStrictEqual(badge ? { future: 42 } : { future: 42, enrage_badge: true });
  });
});
