import { Input, InputNumber, Select, Typography } from "antd";
import { NodeProps } from "reactflow";
import {
  createNodeComponent,
  NODE_COLORS,
  NodeField,
  NodeInteractive,
} from "@components/node-common";
import { SkillActionNodeType, TRAP_SETTERS } from "@models/skill.types";
import { useSkillStore } from "@store/skill.store";
import { useNodeOperations } from "@utils/node-operations";

const NUMBERS = [
  { field: "flight", label: "Flight (seconds)", min: 0 },
  { field: "arm", label: "Arm (seconds)", min: 0 },
  { field: "lifetime", label: "Lifetime (seconds)", min: 0.1 },
  { field: "radius", label: "Radius", min: 0.1 },
] as const;

/** What can happen at a place without its caster (fey-data validate_trap_node). */
const TRAP_CHILDREN = [
  SkillActionNodeType.Cleanse,
  SkillActionNodeType.Delay,
  SkillActionNodeType.Hit,
  SkillActionNodeType.Interrupt,
  SkillActionNodeType.Parallel,
  SkillActionNodeType.Sequence,
  SkillActionNodeType.Sound,
  SkillActionNodeType.Status,
];

export const TrapNode = createNodeComponent({
  nodeType: SkillActionNodeType.Trap,
  backgroundColor: NODE_COLORS.LIGHT_CYAN_BG,
  borderColor: NODE_COLORS.CYAN_BORDER,
  renderContent: ({ id, data }: NodeProps) => {
    const { updateNodeData } = useNodeOperations(id);
    const { edges } = useSkillStore();
    const hasChild = edges.some((edge) => edge.source === id);

    return (
      <>
        <NodeField label="Model">
          <NodeInteractive>
            <Input
              size="small"
              aria-label="Trap model"
              value={data.model ?? ""}
              onChange={(event) => updateNodeData({ model: event.target.value })}
            />
          </NodeInteractive>
        </NodeField>
        {NUMBERS.map(({ field, label, min }) => (
          <NodeField key={field} label={label}>
            <NodeInteractive>
              <InputNumber
                size="small"
                style={{ width: "100%" }}
                aria-label={label}
                min={min}
                step={0.1}
                value={data[field]}
                onChange={(value) => updateNodeData({ [field]: value ?? min })}
              />
            </NodeInteractive>
          </NodeField>
        ))}
        <NodeField label="Set off by">
          <NodeInteractive>
            <Select
              size="small"
              style={{ width: "100%" }}
              aria-label="Set off by"
              value={data.set_off_by}
              onChange={(set_off_by) => updateNodeData({ set_off_by })}
              options={TRAP_SETTERS.map((value) => ({ value, label: value }))}
            />
          </NodeInteractive>
        </NodeField>
        {!hasChild && (
          <Typography.Text type="secondary">Add the child that runs where the trap is set off</Typography.Text>
        )}
      </>
    );
  },
  getMenuItems: ({ id }) => {
    const addNode = useSkillStore.getState().addNode;
    return TRAP_CHILDREN.map((key) => ({
      key,
      label: `Add ${key}`,
      onClick: () => addNode(key, id),
    }));
  },
});
