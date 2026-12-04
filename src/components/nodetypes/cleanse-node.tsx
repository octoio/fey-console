import { NodeProps } from "reactflow";
import {
  createNodeComponent,
  NODE_COLORS,
  TargetMechanicEditor,
} from "@components/node-common";
import { EffectTarget } from "@models/effect.types";
import { SkillActionNodeType } from "@models/skill.types";
import { useNodeOperations } from "@utils/node-operations";

// Takes every harmful status off the allies it reaches (fey-data refuses one aimed at enemies).
export const CleanseNode = createNodeComponent({
  nodeType: SkillActionNodeType.Cleanse,
  backgroundColor: NODE_COLORS.LIGHT_BLUE_BG,
  borderColor: NODE_COLORS.BLUE_BORDER,
  renderContent: ({ id, data }: NodeProps) => {
    const { updateNodeData } = useNodeOperations(id);
    return (
      <TargetMechanicEditor
        target={data.target ?? EffectTarget.Ally}
        targetMechanic={data.target_mechanic}
        onTargetChange={(target) => updateNodeData({ target })}
        onMechanicChange={(target_mechanic) => updateNodeData({ target_mechanic })}
      />
    );
  },
});
