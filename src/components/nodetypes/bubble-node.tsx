import { InputNumber } from "antd";
import {
  createNodeComponent,
  NODE_COLORS,
  NodeField,
  NodeInteractive,
} from "@components/node-common";
import { SkillActionNodeType } from "@models/skill.types";
import { useNodeOperations } from "@utils/node-operations";

export const BubbleNode = createNodeComponent({
  nodeType: SkillActionNodeType.Bubble,
  backgroundColor: NODE_COLORS.LIGHT_BLUE_BG,
  borderColor: NODE_COLORS.BLUE_BORDER,
  renderContent: ({ id, data }) => {
    const { updateNodeData } = useNodeOperations(id);
    return (["radius", "duration"] as const).map((field) => (
      <NodeField
        key={field}
        label={field === "radius" ? "Radius" : "Duration (seconds)"}
      >
        <NodeInteractive>
          <InputNumber
            aria-label={field}
            size="small"
            min={0}
            step={0.1}
            value={data[field]}
            onChange={(value) => updateNodeData({ [field]: value })}
          />
        </NodeInteractive>
      </NodeField>
    ));
  },
});
