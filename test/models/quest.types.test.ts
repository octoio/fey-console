import { describe, expect, it } from "vitest";
import { EntityType } from "@models/common.types";
import {
  collectDuplicateQuestNodeIds,
  nextQuestNodeId,
  QuestNode,
  questNodeChildren,
  questNodesDepthFirst,
} from "@models/quest.types";

const objective = (id: number, name = `objective-${id}`): QuestNode => ({
  type: "Objective",
  id,
  name,
  metadata: { title: name, description: "" },
  is_optional: false,
  condition: { type: "Teleport" },
});

const action = (id: number): QuestNode => ({
  type: "Action",
  id,
  name: `action-${id}`,
  action: { type: "Message", message: "hello" },
});

const sampleTree = (): QuestNode => ({
  type: "Sequence",
  id: 0,
  name: "root",
  children: [
    objective(1),
    {
      type: "Sequence",
      id: 2,
      name: "race",
      children: [
        objective(3),
        objective(4),
      ],
    },
    action(5),
  ],
});

describe("questNodeChildren", () => {
  it("returns children of control nodes", () => {
    const root = sampleTree();
    expect(questNodeChildren(root).map((node) => node.id)).toEqual([1, 2, 5]);
  });

  it("returns nothing for leaf nodes", () => {
    expect(questNodeChildren(objective(1))).toEqual([]);
    expect(questNodeChildren(action(2))).toEqual([]);
  });
});

describe("questNodesDepthFirst", () => {
  it("visits every node in pre-order", () => {
    expect(questNodesDepthFirst(sampleTree()).map((node) => node.id)).toEqual([
      0, 1, 2, 3, 4, 5,
    ]);
  });

  it("yields only the leaf for a leaf root", () => {
    const leaf = objective(7);
    expect(questNodesDepthFirst(leaf)).toEqual([leaf]);
  });
});

describe("LitAtLeast", () => {
  it("represents the lamp anchors and required count", () => {
    const objectiveNode: QuestNode = {
      type: "Objective", id: 8, name: "braziers",
      metadata: { title: "Burn the nests", description: "" }, is_optional: false,
      condition: { type: "LitAtLeast", anchors: [{ owner: "Octoio", type: EntityType.Anchor, key: "MireBrazier0", version: 1, id: "Octoio:Anchor:MireBrazier0:1" }], amount: 1 },
    };
    expect(questNodesDepthFirst(objectiveNode)[0]).toEqual(objectiveNode);
  });
});

describe("Escort and StartReinforcements (#479)", () => {
  it("represent the route, the near distance and the shore groups", () => {
    const ref = (type: EntityType, key: string) => ({ owner: "Octoio", type, key, version: 1, id: `Octoio:${type}:${key}:1` });
    const tree: QuestNode = {
      type: "Sequence", id: 0, name: "root", children: [
        { type: "Action", id: 150, name: "shore", action: { type: "StartReinforcements", interval: 60, cap: 8, rewards: false,
          spawn: { spawn_count: 1, character: ref(EntityType.Character, "BanditBowman"), anchor: ref(EntityType.Anchor, "LongSpanShore"), target_adventurer_on_spawn: false, assault: ref(EntityType.Character, "TheMerchant") } } },
        { type: "Objective", id: 164, name: "escort", metadata: { title: "Walk the merchant across", description: "" }, is_optional: false,
          condition: { type: "Escort", character: ref(EntityType.Character, "TheMerchant"), route: [ref(EntityType.Anchor, "LongSpanRoute1")], near: 8 } },
      ],
    };
    expect(questNodesDepthFirst(tree).map((node) => node.id)).toEqual([0, 150, 164]);
    expect(JSON.parse(JSON.stringify(tree))).toEqual(tree);
  });
});

describe("collectDuplicateQuestNodeIds", () => {
  it("finds no duplicates in a valid tree", () => {
    expect(collectDuplicateQuestNodeIds(sampleTree())).toEqual([]);
  });

  it("reports duplicated ids once", () => {
    const tree: QuestNode = {
      type: "Parallel",
      id: 1,
      name: "root",
      children: [objective(1), objective(1), objective(2)],
    };
    expect(collectDuplicateQuestNodeIds(tree)).toEqual([1]);
  });
});

describe("nextQuestNodeId", () => {
  it("returns the smallest unused id", () => {
    expect(nextQuestNodeId(sampleTree())).toBe(6);
  });

  it("fills gaps in the id sequence", () => {
    const tree: QuestNode = {
      type: "Sequence",
      id: 0,
      name: "root",
      children: [objective(2)],
    };
    expect(nextQuestNodeId(tree)).toBe(1);
  });
});
