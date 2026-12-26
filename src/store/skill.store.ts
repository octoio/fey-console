import {
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
  Connection,
  Edge,
  EdgeChange,
  Node,
  NodeChange,
} from "reactflow";
import { create } from "zustand";
import { devtools } from "zustand/middleware";
import {
  getDefaultEntityReferences,
  EntityReference,
  EntityReferences,
  EntityType,
  HitType,
} from "@models/common.types";
import { DamageKind, EffectTarget, EffectTargetMechanicType } from "@models/effect.types";
import { QualityType } from "@models/quality.types";
import { RequirementOperator } from "@models/requirement.types";
import {
  Skill,
  ActionPresentation,
  SkillActionNode,
  SkillActionNodeType,
  SkillCategory,
  SkillChannel,
  SkillEntityDefinition,
  SkillMoveMode,
  SkillTargetType,
  SINGLE_CHILD_NODE_TYPES,
} from "@models/skill.types";
import { actionProblem, authoredStrike, strikeRequirement, isActionNode, projectileProblem, type PreviewProjectile } from "@utils/action-presentation";
import { ManaFacts, emptyManaFacts, withSkillCost } from "@utils/free-skill-check";
import type { DominateStatus } from "@utils/release-status";
import type { DamageTicks } from "@utils/status-drain-check";
import { StatusDurations } from "@utils/status-duration";

interface SkillEditorState {
  // Skill data
  skillData: SkillEntityDefinition | null;
  setSkillData: (data: SkillEntityDefinition) => boolean;

  // React Flow state
  nodes: Node[];
  edges: Edge[];
  onNodesChange: (changes: NodeChange[]) => void;
  onEdgesChange: (changes: EdgeChange[]) => void;
  onConnect: (connection: Connection) => void;

  // Update specific parts of skill data
  updateMetadata: (title: string, description: string) => void;
  updateBasicInfo: (
    quality: QualityType,
    categories: SkillCategory[],
    cooldown: number,
    targetType: SkillTargetType,
  ) => void;
  updateCost: (mana: number) => void;
  updateCastDistance: (max: number) => void;
  updateChannel: (channel: SkillChannel | undefined) => void;
  updateBreaksOnHit: (breaksOnHit: boolean) => void;
  updateKind: (kind: DamageKind) => void;

  // Node management
  addNode: (nodeType: SkillActionNodeType, parentId: string | null) => void;
  updateNode: (nodeId: string, data: Partial<SkillActionNode> & ActionPresentation) => void;
  removeNode: (nodeId: string) => void;

  // Export/Import
  exportToJson: () => string;
  importFromJson: (json: string) => boolean;

  nodesToSkill: () => boolean;

  // Update the reorderNode function signature
  reorderNode: (nodeId: string, direction: "left" | "right") => void;

  // Entity references
  entityReferences: EntityReferences;
  setEntityReferences: (references: EntityReferences) => void;

  // What the free-skill rule (#478) reads of the scanned folder
  manaFacts: ManaFacts;
  loadedStrikeId: string | undefined;
  setManaFacts: (facts: ManaFacts) => void;

  // The statuses that own their duration (#559), by id
  projectiles: PreviewProjectile[];
  comboFiles: { id: string; path: string }[];
  dominateStatuses: DominateStatus[];
  statusDurations: StatusDurations;
  damageTicks: DamageTicks;
  setStatusDurations: (durations: StatusDurations) => void;

  // Helper to get entity references by type
  getEntityReferencesByType: (type: EntityType) => EntityReference[];

  // Add this missing method
  setNodes: (updatedNodes: Node[]) => void;

  setIconReference: (iconReference: EntityReference) => void;

  updateEntityDefinition: (definition: SkillEntityDefinition) => void;

  // Helper function to update skill entity while preserving root properties
  updateSkillEntity: (updateEntityFn: (entity: Skill) => Skill) => void;
}

// Initialize with default empty skill
const defaultSkill: SkillEntityDefinition = {
  id: "",
  owner: "Octoio",
  type: EntityType.Skill,
  key: "",
  version: 1,
  entity: {
    metadata: {
      title: "",
      description: "",
    },
    quality: QualityType.None,
    categories: [],
    cost: {
      mana: 0,
    },
    cooldown: 0,
    target_type: SkillTargetType.None,
    kind: "Physical",
    execution_root: {
      type: SkillActionNodeType.Parallel,
      name: "Root",
      children: [],
      loop: 1,
    } as SkillActionNode,
    icon_reference: {
      id: "Octoio:Image:DefaultIcon:1",
      type: EntityType.Image,
      owner: "Octoio",
      key: "DefaultIcon",
      version: 1,
    },
    cast_distance: {
      max: 1,
    },
  },
};

// Helper to create a unique ID for React Flow nodes
const generateId = () => `node_${Math.random().toString(36).substr(2, 9)}`;

// Convert skill execution tree to React Flow nodes and edges
const convertExecutionTreeToFlow = (
  executionTree: SkillActionNode,
): { nodes: Node[]; edges: Edge[] } => {
  const nodes: Node[] = [];
  const edges: Edge[] = [];

  const processNode = (
    node: SkillActionNode,
    parentId: string | null = null,
    position = { x: 0, y: 0 },
  ): string => {
    if (!isActionNode(node))
      throw new Error("Missing skill action type");
    const id = generateId();

    // Create the React Flow node
    nodes.push({
      id,
      type: node.type, // Use the node type as React Flow node type
      position,
      data: { ...node },
    });

    // Connect to parent if it exists
    if (parentId) {
      edges.push({
        id: `e${parentId}-${id}`,
        source: parentId,
        target: id,
      });
    }

    // Process children for container nodes
    if ("children" in node && Array.isArray(node.children)) {
      const childNodes = node.children as SkillActionNode[];
      childNodes.forEach((child, index) => {
        // Position children in a grid or list
        const childPos = {
          x: position.x + index * 500,
          y: position.y + 800,
        };
        processNode(child, id, childPos);
      });
    }

    // Process the single child of requirement and trap nodes
    if (SINGLE_CHILD_NODE_TYPES.includes(node.type) && "child" in node && node.child) {
      const childPos = {
        x: position.x,
        y: position.y + 200,
      };
      processNode(node.child as SkillActionNode, id, childPos);
    }

    return id;
  };

  processNode(executionTree);
  return { nodes, edges };
};

// A single-child node that has its child takes no other: it would be left out of the saved tree
const isFull = (node: Node, edges: Edge[]) =>
  SINGLE_CHILD_NODE_TYPES.includes(node.type ?? "") && edges.some((edge) => edge.source === node.id);

// Convert React Flow nodes and edges back to skill execution tree
const convertFlowToExecutionTree = (
  nodes: Node[],
  edges: Edge[],
): SkillActionNode | null => {
  if (!nodes.length) return null;

  // Find root node (node with no incoming edges)
  const edgeTargets = edges.map((e) => e.target);
  const rootNode = nodes.find((node) => !edgeTargets.includes(node.id));

  if (!rootNode) return null;

  const buildTree = (nodeId: string): SkillActionNode => {
    const node = nodes.find((n) => n.id === nodeId);
    if (!node) throw new Error(`Node ${nodeId} not found`);

    // Prepare node data without React Flow specific properties
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { id, position, ...nodeData } = node;
    const treeNode = nodeData.data as SkillActionNode;

    // For container nodes, find and process children
    if (
      treeNode.type === SkillActionNodeType.Sequence ||
      treeNode.type === SkillActionNodeType.Parallel
    ) {
      const childEdges = edges.filter((e) => e.source === nodeId);
      const childNodeIds = childEdges.map((e) => e.target);

      // Sort children by their x position
      const childrenWithPositions = childNodeIds
        .map((childId) => {
          const childNode = nodes.find((n) => n.id === childId);
          return {
            id: childId,
            x: childNode?.position.x || 0,
          };
        })
        .sort((a, b) => a.x - b.x);

      const children = childrenWithPositions.map((child) =>
        buildTree(child.id),
      );

      return {
        ...treeNode,
        children,
      } as SkillActionNode;
    }

    // Nodes with a single child: the edge says which, and without one the loaded child is gone
    if (SINGLE_CHILD_NODE_TYPES.includes(treeNode.type)) {
      const childEdge = edges.find((e) => e.source === nodeId);
      const rest = { ...treeNode } as SkillActionNode & { child?: SkillActionNode };
      delete rest.child;
      return (childEdge ? { ...rest, child: buildTree(childEdge.target) } : rest) as SkillActionNode;
    }

    return treeNode;
  };

  return buildTree(rootNode.id);
};

function checkPresentation(skill: Skill, state: SkillEditorState) {
  const { projectiles, manaFacts, loadedStrikeId, skillData } = state;
  if (!skillData) return;
  const problem = actionProblem(skill, (id) =>
    projectileProblem(skill, projectiles.find((p) => p.id === id)?.entity), strikeRequirement(skillData.id, manaFacts, loadedStrikeId));
  if (problem) throw new Error(problem);
}

export const useSkillStore = create<SkillEditorState>()(
  devtools(
    (set, get) => ({
      skillData: defaultSkill,
      nodes: [],
      edges: [],

      updateSkillEntity: (updateEntityFn: (entity: Skill) => Skill) => {
        const skillData = get().skillData;
        if (!skillData) return;

        const entity = updateEntityFn(skillData.entity);
        set(
          {
            skillData: { ...skillData, entity },
            // The free-skill rule (#478) reads the cost being edited, not the one of the last scan.
            manaFacts: withSkillCost(get().manaFacts, skillData.id, entity.cost?.mana ?? 0),
          },
          false,
          "updateSkillEntity",
        );
      },

      setSkillData: (data) => {
        const root = data?.entity?.execution_root;
        if (!root || (data.type !== undefined && data.type !== EntityType.Skill))
          return false;

        let graph;
        try {
          graph = convertExecutionTreeToFlow(root);
        } catch {
          return false;
        }

        const { manaFacts, loadedStrikeId } = get();
        // Reimporting a manual edit of the same skill must not erase its known timing.
        const keepStrike = authoredStrike(data.entity) || loadedStrikeId === data.id;
        set(
          {
            skillData: data,
            loadedStrikeId: keepStrike ? data.id : undefined,
            ...graph,
            manaFacts: data.id
              ? withSkillCost(manaFacts, data.id, data.entity.cost?.mana ?? 0)
              : manaFacts,
          },
          false,
          "setSkillData",
        );
        return true;
      },

      onNodesChange: (changes) => {
        set(
          {
            nodes: applyNodeChanges(changes, get().nodes),
          },
          false,
          "onNodesChange",
        );
      },

      onEdgesChange: (changes) => {
        set(
          {
            edges: applyEdgeChanges(changes, get().edges),
          },
          false,
          "onEdgesChange",
        );
      },

      onConnect: (connection) => {
        const { nodes, edges } = get();

        // Check if the source node takes a single child
        const sourceNode = nodes.find((n) => n.id === connection.source);
        if (sourceNode && isFull(sourceNode, edges)) {
          console.warn(`${sourceNode.type} nodes can only have one child connection`);
          return;
        }

        set(
          {
            edges: addEdge(connection, get().edges),
          },
          false,
          "onConnect",
        );
      },

      updateMetadata: (title, description) => {
        get().updateSkillEntity((entity) => ({
          ...entity,
          metadata: { title, description },
        }));
      },

      updateBasicInfo: (quality, categories, cooldown, targetType) => {
        get().updateSkillEntity((entity) => ({
          ...entity,
          quality,
          categories,
          cooldown,
          target_type: targetType,
        }));
      },

      updateCost: (mana) => {
        get().updateSkillEntity((entity) => ({
          ...entity,
          cost: { mana },
        }));
      },

      updateCastDistance: (max) => {
        get().updateSkillEntity((entity) => ({
          ...entity,
          cast_distance: { max },
        }));
      },

      updateChannel: (channel) => {
        get().updateSkillEntity((entity) => {
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          const { channel: _old, ...rest } = entity;
          return channel ? { ...rest, channel } : rest;
        });
      },

      updateBreaksOnHit: (breaksOnHit) => {
        get().updateSkillEntity((entity) => {
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          const { breaks_on_hit: _old, ...rest } = entity;
          return breaksOnHit ? { ...rest, breaks_on_hit: true } : rest;
        });
      },

      updateKind: (kind) => {
        get().updateSkillEntity((entity) => {
          // A look override equal to the new kind repeats it (fey-data refuses it): drop it,
          // keep every other vfx key.
          if (entity.vfx?.element !== kind) return { ...entity, kind };
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          const { element: _same, ...vfx } = entity.vfx;
          return { ...entity, kind, vfx };
        });
      },

      addNode: (nodeType, parentId) => {
        if (nodeType === SkillActionNodeType.Bubble) return;
        // A second child of a single-child node would be left out of the saved tree
        const parent = get().nodes.find((node) => node.id === parentId);
        if (parent && isFull(parent, get().edges)) {
          console.warn(`${parent.type} nodes can only have one child connection`);
          return;
        }
        // Create a new node of the specified type
        const newNodeId = generateId();

        // Calculate position based on parent and its existing children
        let position = { x: 100, y: 100 };

        if (parentId) {
          const parentNode = get().nodes.find((node) => node.id === parentId);
          if (parentNode) {
            // Find all children of this parent
            const childEdges = get().edges.filter(
              (edge) => edge.source === parentId,
            );
            const childNodes = childEdges
              .map((edge) =>
                get().nodes.find((node) => node.id === edge.target),
              )
              .filter(Boolean) as Node[];

            if (childNodes.length > 0) {
              // Find the rightmost child
              const rightmostChild = childNodes.reduce(
                (rightmost, current) =>
                  current.position.x > rightmost.position.x
                    ? current
                    : rightmost,
                childNodes[0],
              );

              // Position new node below and to the right of the rightmost child
              position = {
                x: rightmostChild.position.x + 250,
                y: rightmostChild.position.y + 100,
              };
            } else {
              // If no children, position below parent
              position = {
                x: parentNode.position.x + 150,
                y: parentNode.position.y + 200,
              };
            }
          }
        }

        const newNode: Node = {
          id: newNodeId,
          type: nodeType,
          position: position,
          data: {
            type: nodeType,
            name: `New ${nodeType}`,
          },
        };

        // Add specific properties based on node type
        switch (nodeType) {
          case SkillActionNodeType.Sequence:
          case SkillActionNodeType.Parallel:
            newNode.data.children = [];
            newNode.data.loop = 1;
            break;
          case SkillActionNodeType.Delay:
            newNode.data.delay = 1.0;
            break;
          case SkillActionNodeType.Animation:
            newNode.data.duration = 1.0;
            newNode.data.animations = [];
            break;
          case SkillActionNodeType.Sound:
            newNode.data.sound = {
              id: "",
              owner: "Octoio",
              type: EntityType.Sound,
              key: "",
              version: 1,
            };
            break;
          case SkillActionNodeType.Hit:
            newNode.data.hit_effect = {
              hit_type: HitType.Damage,
              scalers: [],
              target_mechanic: {
                type: EffectTargetMechanicType.Self,
              },
              target: EffectTarget.Enemy,
              hit_sound: {
                id: "",
                owner: "Octoio",
                type: EntityType.Sound,
                key: "",
                version: 1,
              },
              can_crit: true,
              can_miss: true,
            };
            break;
          case SkillActionNodeType.Status:
            newNode.data.status_effect = {
              target_mechanic: {
                type: EffectTargetMechanicType.Self,
              },
              target: EffectTarget.Ally,
              durations: [],
              scalers: [],
              status: {
                id: "",
                owner: "Octoio",
                type: EntityType.Status,
                key: "",
                version: 1,
              },
            };
            break;
          case SkillActionNodeType.Summon:
            newNode.data.summon_entity = {
              id: "",
              owner: "Octoio",
              type: EntityType.Character,
              key: "",
              version: 1,
            };
            newNode.data.position_offset = { x: 0, y: 0, z: 0 };
            break;
          case SkillActionNodeType.Move:
            newNode.data.mode = SkillMoveMode.Dash;
            newNode.data.distance = 4;
            newNode.data.duration = 0.25;
            break;
          case SkillActionNodeType.Projectile:
            newNode.data.projectile = {
              id: "",
              owner: "Octoio",
              type: EntityType.Projectile,
              key: "",
              version: 1,
            };
            newNode.data.spawn_position = {
              type: "Character",
              position: { x: 0, y: 1.5, z: 0 },
              offset: { x: 0, y: 0, z: 1 },
            };
            newNode.data.direction = { x: 0, y: 0, z: 1 };
            break;
          case SkillActionNodeType.Interrupt:
            newNode.data.target_mechanic = {
              type: EffectTargetMechanicType.Selected,
            };
            newNode.data.target = EffectTarget.Enemy;
            break;
          case SkillActionNodeType.Cleanse:
            newNode.data.target_mechanic = {
              type: EffectTargetMechanicType.Selected,
            };
            newNode.data.target = EffectTarget.Ally;
            break;
          case SkillActionNodeType.Trap:
            newNode.data.model = "";
            newNode.data.flight = 0.5;
            newNode.data.arm = 0.5;
            newNode.data.lifetime = 30;
            newNode.data.radius = 1;
            newNode.data.set_off_by = "Enemy";
            break;
          case SkillActionNodeType.Requirement:
            newNode.data.requirements = {
              operator: RequirementOperator.All,
              requirements: [],
            };
            break;
        }

        // Add the node
        set({
          nodes: [...get().nodes, newNode],
        });

        // If parent is specified, connect the new node to it
        if (parentId) {
          // Add edge
          set({
            edges: [
              ...get().edges,
              {
                id: `e${parentId}-${newNodeId}`,
                source: parentId,
                target: newNodeId,
              },
            ],
          });

          // Update parent's children array (only for container nodes)
          const parentNode = get().nodes.find((n) => n.id === parentId);
          if (
            parentNode &&
            (parentNode.type === SkillActionNodeType.Sequence ||
              parentNode.type === SkillActionNodeType.Parallel)
          ) {
            set({
              nodes: get().nodes.map((node) => {
                if (node.id === parentId) {
                  // Make sure children array exists
                  const children = node.data.children || [];
                  return {
                    ...node,
                    data: {
                      ...node.data,
                      children: [...children, newNode.data],
                    },
                  };
                }
                return node;
              }),
            });
          }
        }
      },

      updateNode: (nodeId, data) => {
        set({
          nodes: get().nodes.map((node) =>
            node.id === nodeId
              ? { ...node, data: { ...node.data, ...data } }
              : node,
          ),
        });
      },

      removeNode: (nodeId) => {
        // Remove the node and all its connected edges
        set({
          nodes: get().nodes.filter((node) => node.id !== nodeId),
          edges: get().edges.filter(
            (edge) => edge.source !== nodeId && edge.target !== nodeId,
          ),
        });
      },

      exportToJson: () => {
        const synced = get().nodesToSkill();
        const { skillData } = get();
        if (!synced && skillData) checkPresentation(skillData.entity, get());
        return JSON.stringify(skillData, null, 2);
      },

      importFromJson: (json) => {
        let data: SkillEntityDefinition;
        try {
          data = JSON.parse(json);
        } catch {
          return false;
        }
        return get().setSkillData(data);
      },

      nodesToSkill: () => {
        const { skillData, nodes, edges } = get();
        if (!skillData) return false;
        const execution_root = convertFlowToExecutionTree(nodes, edges);
        if (!execution_root) return false;

        const skill = { ...skillData.entity, execution_root };
        checkPresentation(skill, get());
        get().updateSkillEntity(() => skill);
        return true;
      },

      reorderNode: (nodeId, direction) => {
        const { nodes, edges } = get();

        // Find the node and its parent
        const node = nodes.find((n) => n.id === nodeId);
        if (!node) return;

        const parentEdge = edges.find((e) => e.target === nodeId);
        if (!parentEdge) return;

        const parentId = parentEdge.source;

        // Get all edges from this parent
        const siblingEdges = edges.filter((e) => e.source === parentId);

        // Sort them by node position to get current order
        const sortedEdges = [...siblingEdges].sort((a, b) => {
          const nodeA = nodes.find((n) => n.id === a.target);
          const nodeB = nodes.find((n) => n.id === b.target);
          if (!nodeA || !nodeB) return 0;
          return nodeA.position.x - nodeB.position.x;
        });

        // Find the current index
        const currentIndex = sortedEdges.findIndex((e) => e.target === nodeId);
        if (currentIndex === -1) return;

        // Determine the swap index
        const swapIndex =
          direction === "left" ? currentIndex - 1 : currentIndex + 1;
        if (swapIndex < 0 || swapIndex >= sortedEdges.length) return;

        // Get the node to swap with
        const swapNodeId = sortedEdges[swapIndex].target;
        const swapNode = nodes.find((n) => n.id === swapNodeId);
        if (!node || !swapNode) return;

        // Swap the x positions of the nodes
        const nodePosition = { ...node.position };
        const swapPosition = { ...swapNode.position };

        // Update nodes with swapped positions
        set({
          nodes: nodes.map((n) => {
            if (n.id === nodeId)
              return { ...n, position: { ...n.position, x: swapPosition.x } };

            if (n.id === swapNodeId)
              return { ...n, position: { ...n.position, x: nodePosition.x } };

            return n;
          }),
        });
      },

      entityReferences: getDefaultEntityReferences(),

      setEntityReferences: (references) => {
        set({ entityReferences: references });
      },

      manaFacts: emptyManaFacts(),
      loadedStrikeId: undefined,
      setManaFacts: (facts) => {
        set({ manaFacts: facts });
      },
      projectiles: [],
      comboFiles: [],
      dominateStatuses: [],
      statusDurations: {},
      damageTicks: {},
      setStatusDurations: (statusDurations) => {
        set({ statusDurations });
      },

      getEntityReferencesByType: (type) => {
        return get().entityReferences[type];
      },

      setNodes: (updatedNodes) => set({ nodes: updatedNodes }),

      setIconReference: (iconReference) => {
        get().updateSkillEntity((entity) => ({
          ...entity,
          icon_reference: iconReference,
        }));
      },

      updateEntityDefinition: (definition: SkillEntityDefinition) => {
        set(
          {
            skillData: definition,
          },
          false,
          "updateEntityDefinition",
        );
      },
    }),
    {
      name: "skill-store",
      enabled: process.env.NODE_ENV === "development",
    },
  ),
);
