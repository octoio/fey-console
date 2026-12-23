import { Typography } from "antd";
import {
  createNodeComponent,
  NODE_COLORS,
  NodeField,
} from "@components/node-common";
import { SkillActionNodeType } from "@models/skill.types";

const { Text } = Typography;

export const AttackVoiceNode = createNodeComponent({
  nodeType: SkillActionNodeType.AttackVoice,
  backgroundColor: NODE_COLORS.LIGHT_YELLOW_BG,
  borderColor: NODE_COLORS.YELLOW_BORDER,
  renderContent: () => (
    <NodeField label="Plays">
      <Text type="secondary">
        The attack sound of the caster, as set on its character (silent for a caster without one).
      </Text>
    </NodeField>
  ),
});
