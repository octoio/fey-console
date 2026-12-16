import { Card, Space, Typography } from "antd";
import React from "react";
import { QuestTier } from "@models/quest.types";
import { NumberField, withField } from "./fields";
import { AffixList } from "./tier-knobs";

const { Text } = Typography;

export const createDefaultTier = (): QuestTier => ({ order: 0 });

interface TierCardProps {
  tier: QuestTier;
  onChange: (tier: QuestTier) => void;
}

export const TierCard: React.FC<TierCardProps> = ({ tier, onChange }) => {
  const set = (patch: Partial<QuestTier>) => onChange(withField(tier, patch));

  return (
    <Card size="small" title={<Text strong>tier</Text>}>
      <Space direction="vertical" style={{ width: "100%" }}>
        <Space wrap>
          <NumberField
            label="order"
            value={tier.order}
            min={0}
            onChange={(order) => set({ order: Math.max(0, Math.round(order ?? 0)) })}
          />
          <NumberField label="rate" value={tier.rate} min={0.1} step={0.1} onChange={(rate) => set({ rate })} />
          <NumberField
            label="extra adds"
            value={tier.extra_adds}
            min={0}
            step={0.05}
            onChange={(extra_adds) => set({ extra_adds })}
          />
          <NumberField
            label="rarity tilt"
            value={tier.rarity_tilt}
            min={0}
            step={0.1}
            onChange={(rarity_tilt) => set({ rarity_tilt })}
          />
          <NumberField
            label="gold multiplier"
            value={tier.gold_multiplier}
            min={0.1}
            step={0.1}
            onChange={(gold_multiplier) => set({ gold_multiplier })}
          />
        </Space>
        <AffixList affixes={tier.affixes} onChange={(affixes) => set({ affixes })} />
      </Space>
    </Card>
  );
};
