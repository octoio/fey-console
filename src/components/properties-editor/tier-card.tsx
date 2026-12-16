import { Card, Space, Typography } from "antd";
import React from "react";
import { QualityType, ALL_QUALITIES } from "@models/quality.types";
import { QuestTier } from "@models/quest.types";
import { NumberField, SelectField, withField } from "./fields";
import { AffixList, PackTraitsField } from "./tier-knobs";

const { Text } = Typography;

// validate_guarantee_quality (fey-data validation.ml): quality None marks a bare item and is never a
// rarity to demand, every other quality is accepted.
const GUARANTEE_QUALITIES = ALL_QUALITIES.filter((q) => q !== QualityType.None);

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
          <SelectField
            label="guarantee min quality"
            value={tier.guarantee_min_quality}
            options={GUARANTEE_QUALITIES}
            allowClear
            onChange={(guarantee_min_quality: QualityType | undefined) => set({ guarantee_min_quality })}
          />
        </Space>
        <AffixList affixes={tier.affixes} onChange={(affixes) => set({ affixes })} />
        <PackTraitsField value={tier.pack_traits} onChange={(pack_traits) => set({ pack_traits })} />
      </Space>
    </Card>
  );
};
