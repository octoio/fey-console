import { Button, Card, Space, Typography } from "antd";
import React from "react";
import { Curse, CurseEffect, MAX_CURSE_RANKS } from "@models/curse.types";
import { NumberField, withField } from "./fields";
import { AffixList, PackTraitsField } from "./tier-knobs";

const { Text } = Typography;

// A new rank changes one knob, so it is valid as added (a rank that changes nothing is refused).
const createDefaultRank = (): CurseEffect => ({ rate: 1.25 });

interface RankCardProps {
  number: number;
  rank: CurseEffect;
  canRemove: boolean;
  onChange: (rank: CurseEffect) => void;
  onRemove: () => void;
}

const RankCard: React.FC<RankCardProps> = ({ number, rank, canRemove, onChange, onRemove }) => {
  const label = `rank ${number}`;
  const set = (patch: Partial<CurseEffect>) => onChange(withField(rank, patch));
  return (
    <Card
      size="small"
      title={<Text strong>{label}</Text>}
      extra={
        <Button danger size="small" disabled={!canRemove} onClick={onRemove}>
          {`Remove ${label}`}
        </Button>
      }
    >
      <Space direction="vertical" style={{ width: "100%" }}>
        <Space wrap>
          <NumberField label={`${label} rate`} value={rank.rate} min={0.1} step={0.05} onChange={(rate) => set({ rate })} />
          <NumberField
            label={`${label} extra adds`}
            value={rank.extra_adds}
            min={0}
            step={0.05}
            onChange={(extra_adds) => set({ extra_adds })}
          />
          <NumberField
            label={`${label} gold multiplier`}
            value={rank.gold_multiplier}
            min={0.1}
            step={0.05}
            onChange={(gold_multiplier) => set({ gold_multiplier })}
          />
          <NumberField
            label={`${label} healing multiplier`}
            value={rank.healing_multiplier}
            min={0.1}
            max={1}
            step={0.05}
            onChange={(healing_multiplier) => set({ healing_multiplier })}
          />
          <NumberField
            label={`${label} price multiplier`}
            value={rank.price_multiplier}
            min={1}
            max={3}
            step={0.05}
            onChange={(price_multiplier) => set({ price_multiplier })}
          />
          <NumberField
            label={`${label} shells`}
            value={rank.shells}
            min={0}
            step={1}
            onChange={(shells) => set({ shells: shells === undefined ? undefined : Math.round(shells) })}
          />
          <NumberField
            label={`${label} volatile`}
            value={rank.volatile}
            min={0}
            step={0.1}
            onChange={(volatile) => set({ volatile })}
          />
        </Space>
        <AffixList label={`${label} affix`} affixes={rank.affixes} onChange={(affixes) => set({ affixes })} />
        <PackTraitsField
          label={`${label} pack traits`}
          value={rank.pack_traits}
          onChange={(pack_traits) => set({ pack_traits })}
        />
      </Space>
    </Card>
  );
};

interface CurseFormProps {
  entity: Curse;
  onChange: (entity: Curse) => void;
}

/** A curse (fey-rs docs/systems/curses.md): its lobby row and 1 to 4 ranks, each the whole effect of that rank. */
export const CurseForm: React.FC<CurseFormProps> = ({ entity, onChange }) => {
  const setRanks = (ranks: CurseEffect[]) => onChange({ ...entity, ranks });
  return (
    <Space direction="vertical" style={{ width: "100%" }}>
      <NumberField
        label="order"
        value={entity.order}
        min={0}
        onChange={(order) => onChange({ ...entity, order: Math.max(0, Math.round(order ?? 0)) })}
      />
      {entity.ranks.map((rank, index) => (
        <RankCard
          key={index}
          number={index + 1}
          rank={rank}
          canRemove={entity.ranks.length > 1}
          onChange={(next) => setRanks(entity.ranks.map((r, i) => (i === index ? next : r)))}
          onRemove={() => setRanks(entity.ranks.filter((_, i) => i !== index))}
        />
      ))}
      <Button
        size="small"
        disabled={entity.ranks.length >= MAX_CURSE_RANKS}
        onClick={() => setRanks([...entity.ranks, createDefaultRank()])}
      >
        Add rank
      </Button>
    </Space>
  );
};
