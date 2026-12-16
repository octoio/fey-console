import { Button, Select, Space, Switch, Typography } from "antd";
import React from "react";
import { ALL_MONSTER_RANKS, MonsterRank } from "@models/character.types";
import { EntityType } from "@models/common.types";
import { PackTraits } from "@models/curse.types";
import { TierAffix } from "@models/quest.types";
import { ALL_STAT_TYPES, StatType } from "@models/stat.types";
import { useSkillStore } from "@store/skill.store";
import { NumberField, SelectField, TextField, withField } from "./fields";

// The knob editors a tier and a curse rank share (quest.atd tier_affix and pack_traits).

const { Text } = Typography;

const createDefaultAffix = (): TierAffix => ({
  name: "New affix",
  stat: StatType.Health,
  multiplier: 1,
});

interface AffixRowProps {
  label: string;
  affix: TierAffix;
  onChange: (affix: TierAffix) => void;
  onRemove: () => void;
}

const AffixRow: React.FC<AffixRowProps> = ({ label, affix, onChange, onRemove }) => (
  <Space wrap>
    <TextField
      label={`${label} name`}
      value={affix.name}
      onChange={(name) => onChange({ ...affix, name: name ?? "" })}
    />
    <SelectField
      label={`${label} stat`}
      value={affix.stat}
      options={ALL_STAT_TYPES}
      onChange={(stat) => onChange(withField(affix, { stat }))}
    />
    <NumberField
      label={`${label} multiplier`}
      value={affix.multiplier}
      min={0.05}
      step={0.05}
      onChange={(multiplier) => onChange({ ...affix, multiplier: multiplier ?? 1 })}
    />
    <SelectField
      label={`${label} min rank`}
      value={affix.min_rank}
      options={ALL_MONSTER_RANKS}
      allowClear
      onChange={(min_rank: MonsterRank | undefined) => onChange(withField(affix, { min_rank }))}
    />
    <Button danger size="small" onClick={onRemove}>
      Remove affix
    </Button>
  </Space>
);

interface AffixListProps {
  /** Prefix of every field label ("affix 0 name"); a curse rank passes "rank 1 affix". */
  label?: string;
  affixes: TierAffix[] | undefined;
  /** An empty list is passed as undefined: the ATD field is optional and saved as no field at all. */
  onChange: (affixes: TierAffix[] | undefined) => void;
}

export const AffixList: React.FC<AffixListProps> = ({ label = "affix", affixes = [], onChange }) => {
  const set = (next: TierAffix[]) => onChange(next.length > 0 ? next : undefined);
  return (
    <>
      {affixes.map((affix, index) => (
        <AffixRow
          key={index}
          label={`${label} ${index}`}
          affix={affix}
          onChange={(next) => set(affixes.map((a, i) => (i === index ? next : a)))}
          onRemove={() => set(affixes.filter((_, i) => i !== index))}
        />
      ))}
      <Button size="small" onClick={() => set([...affixes, createDefaultAffix()])}>
        {label === "affix" ? "Add affix" : `Add ${label}`}
      </Button>
    </>
  );
};

interface PackTraitsFieldProps {
  /** Prefix of every field label ("pack traits share"). */
  label?: string;
  value: PackTraits | undefined;
  onChange: (value: PackTraits | undefined) => void;
}

/** A share in (0, 1] and the PackTrait entities a pack draws from (validate_pack_traits). */
export const PackTraitsField: React.FC<PackTraitsFieldProps> = ({ label = "pack traits", value, onChange }) => {
  const known = useSkillStore((state) => state.getEntityReferencesByType(EntityType.PackTrait));
  return (
    <Space wrap>
      <Switch
        size="small"
        checked={value !== undefined}
        aria-label={`has ${label}`}
        disabled={value === undefined && known.length === 0}
        onChange={(on) => onChange(on ? { share: 0.25, traits: known } : undefined)}
      />
      <Text type="secondary">{label}</Text>
      {value && (
        <>
          <NumberField
            label={`${label} share`}
            value={value.share}
            min={0.01}
            max={1}
            step={0.05}
            onChange={(share) => onChange({ ...value, share: share ?? 0.25 })}
          />
          <Select
            mode="multiple"
            size="small"
            style={{ minWidth: 240 }}
            aria-label={`${label} traits`}
            value={value.traits.map((t) => t.key)}
            options={known.map((r) => ({ value: r.key, label: r.key }))}
            onChange={(keys: string[]) =>
              onChange({
                ...value,
                traits: keys.flatMap(
                  (key) => value.traits.find((t) => t.key === key) ?? known.find((r) => r.key === key) ?? [],
                ),
              })
            }
          />
        </>
      )}
    </Space>
  );
};
