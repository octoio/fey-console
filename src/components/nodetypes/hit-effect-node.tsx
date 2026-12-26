import { Checkbox } from "antd";
import { NodeProps } from "reactflow";
import {
  createNodeComponent,
  NODE_COLORS,
  HitEffectEditor,
  AlongField,
  NodeInteractive,
  ZoneField,
} from "@components/node-common";
import { SkillActionNodeType } from "@models/skill.types";
import { createNodeDataHandler, useNodeOperations } from "@utils/node-operations";

export const HitEffectNode = createNodeComponent({
  nodeType: SkillActionNodeType.Hit,
  backgroundColor: NODE_COLORS.LIGHT_RED_BG,
  borderColor: NODE_COLORS.RED_BORDER,
  renderContent: ({ id, data }: NodeProps) => {
    const { updateNodeData } = useNodeOperations(id);
    const hitEffectHandler = createNodeDataHandler(
      id,
      data.hit_effect,
      "hit_effect",
    );

    return (
      <>
        <HitEffectEditor
          hitEffect={hitEffectHandler.data}
          onChange={hitEffectHandler.onChange}
        />
        <AlongField value={data.along} onChange={(along) => updateNodeData({ along })} />
        <ZoneField value={data.zone} onChange={(zone) => updateNodeData({ zone })} />
        <NodeInteractive>
          <Checkbox
            checked={data.subdued_impact === true}
            onChange={(event) => updateNodeData({ subdued_impact: event.target.checked || undefined })}
          >
            Subdued impact
          </Checkbox>
        </NodeInteractive>
      </>
    );
  },
});
