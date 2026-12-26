import { NodeProps } from "reactflow";
import {
  createNodeComponent,
  NODE_COLORS,
  StatusEffectEditor,
  AlongField,
  ZoneField,
} from "@components/node-common";
import { SkillActionNodeType } from "@models/skill.types";
import { createNodeDataHandler, useNodeOperations } from "@utils/node-operations";

export const StatusNode = createNodeComponent({
  nodeType: SkillActionNodeType.Status,
  backgroundColor: NODE_COLORS.LIGHT_BLUE_BG,
  borderColor: NODE_COLORS.BLUE_BORDER,
  renderContent: ({ id, data }: NodeProps) => {
    const { updateNodeData } = useNodeOperations(id);
    const statusEffectHandler = createNodeDataHandler(
      id,
      data.status_effect,
      "status_effect",
    );

    return (
      <>
        <StatusEffectEditor
          statusEffect={statusEffectHandler.data}
          onChange={statusEffectHandler.onChange}
        />
        <AlongField value={data.along} onChange={(along) => updateNodeData({ along })} />
        <ZoneField value={data.zone} onChange={(zone) => updateNodeData({ zone })} />
      </>
    );
  },
});
