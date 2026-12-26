import { describe, expect, it, vi } from "vitest";
import { EntityType } from "@models/common.types";
import { QualityType } from "@models/quality.types";
import {
  SINGLE_CHILD_NODE_TYPES,
  SkillActionNode,
  SkillActionNodeType,
  SkillEntityDefinition,
  SkillTargetType,
} from "@models/skill.types";
import { useSkillStore } from "@store/skill.store";

// How each node type holds the nodes under it. A new type does not compile until it is listed, and
// the tests below then hold the store to it: a type the tree conversion forgets loses its child on save.
const SHAPE: Record<SkillActionNodeType, "children" | "child" | "leaf"> = {
  Sequence: "children",
  Parallel: "children",
  Requirement: "child",
  Trap: "child",
  Delay: "leaf",
  Animation: "leaf",
  Sound: "leaf",
  AttackVoice: "leaf",
  Hit: "leaf",
  Status: "leaf",
  Bubble: "leaf",
  Summon: "leaf",
  CallDrain: "leaf",
  Projectile: "leaf",
  Move: "leaf",
  Interrupt: "leaf",
  Cleanse: "leaf",
};

const TYPES = Object.values(SkillActionNodeType);

const delay = (name: string) => ({ type: SkillActionNodeType.Delay, name, delay: 0.5 });

// what a type's own rule asks of it before the skill saves
const NEEDS: Partial<Record<SkillActionNodeType, object>> = { Bubble: { radius: 2, duration: 1 } };

const nodeOf = (type: SkillActionNodeType): SkillActionNode =>
  ({
    ...NEEDS[type],
    type,
    name: type,
    // a key the conversion does not name: it must come back too
    carried: { through: [type] },
    ...(SHAPE[type] === "children" ? { loop: 2, children: [delay("first"), delay("second")] } : {}),
    ...(SHAPE[type] === "child" ? { child: delay("only") } : {}),
  }) as unknown as SkillActionNode;

const skillOf = (execution_root: SkillActionNode): SkillEntityDefinition => ({
  id: "Octoio:Skill:Shape:1",
  owner: "Octoio",
  type: EntityType.Skill,
  key: "Shape",
  version: 1,
  entity: {
    metadata: { title: "Shape", description: "" },
    quality: QualityType.None,
    categories: [],
    cost: { mana: 0 },
    cooldown: 0,
    target_type: SkillTargetType.Position,
    kind: "Physical",
    execution_root,
    icon_reference: { id: "Octoio:Image:Icon:1", type: EntityType.Image, owner: "Octoio", key: "Icon", version: 1 },
    cast_distance: { max: 5 },
  },
});

const load = (type: SkillActionNodeType) => {
  expect(useSkillStore.getState().importFromJson(JSON.stringify(skillOf(nodeOf(type))))).toBe(true);
  return useSkillStore.getState();
};

const saved = () => JSON.parse(useSkillStore.getState().exportToJson()).entity.execution_root;

describe("every skill node type through the tree editor's graph", () => {
  it("knows which types take a single child", () => {
    expect([...SINGLE_CHILD_NODE_TYPES].sort()).toEqual(TYPES.filter((t) => SHAPE[t] === "child").sort());
  });

  it.each(TYPES)("%s loads and saves as it was, its children drawn as nodes", (type) => {
    const { nodes, edges } = load(type);
    const under = { children: 2, child: 1, leaf: 0 }[SHAPE[type]];
    expect(nodes).toHaveLength(1 + under);
    expect(edges).toHaveLength(under);
    expect(saved()).toEqual(nodeOf(type));
  });

  it.each(TYPES.filter((t) => SHAPE[t] === "child"))("%s takes no second child", (type) => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { nodes, addNode } = load(type);
    const parent = nodes.find((n) => n.type === type)!;
    addNode(SkillActionNodeType.Delay, parent.id);
    expect(useSkillStore.getState().nodes).toHaveLength(2);
    useSkillStore.getState().onConnect({ source: parent.id, target: "other", sourceHandle: null, targetHandle: null });
    expect(useSkillStore.getState().edges).toHaveLength(1);
  });

  // the deleted child is not written back from the loaded file, and a node with none is refused
  it.each(TYPES.filter((t) => SHAPE[t] === "child"))("%s does not save the child whose edge is gone", (type) => {
    const { nodes } = load(type);
    useSkillStore.setState({ nodes: nodes.filter((n) => n.type === type), edges: [] });
    expect(saved).toThrow("Expected a skill action node with a type.");
  });

  // Bubble is drawn but has no editor to start one with
  it.each(TYPES.filter((t) => t !== SkillActionNodeType.Bubble))("%s can be added", (type) => {
    useSkillStore.setState({ nodes: [], edges: [] });
    useSkillStore.getState().addNode(type, null);
    expect(useSkillStore.getState().nodes.map((n) => [n.type, n.data.type])).toEqual([[type, type]]);
  });
});
