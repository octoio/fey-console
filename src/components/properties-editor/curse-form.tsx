import { Button, Card, InputNumber, Select, Space, Typography } from "antd";
import React from "react";
import { BombLook, Curse, CurseEffect, MAX_CURSE_RANKS, MAX_SHELLS, ShellStatus, VolatileBomb, bombError, bombLookError, curseRankError, volatilePatch, withBombLook } from "@models/curse.types";
import { NumberField, TextField, withField } from "./fields";
import { AffixList, PackTraitsField } from "./tier-knobs";

const { Text } = Typography;

// A new rank changes one knob, so it is valid as added (a rank that changes nothing is refused).
const createDefaultRank = (): CurseEffect => ({ rate: 1.25 });

interface ShellFieldsProps {
  statuses: ShellStatus[];
  rank: CurseEffect;
  label: string;
  set: (patch: Partial<CurseEffect>) => void;
}

const ShellFields = ({ rank, label, set, statuses }: ShellFieldsProps) => {
  const eligible = statuses.filter((s) => s.capacity >= (rank.shells || 1));
  const error = curseRankError(rank, statuses);
  return (
    <Space wrap>
      <Text type="secondary">{label} shell status</Text>
      <Select
        size="small"
        style={{ minWidth: 240 }}
        aria-label={`${label} shell status`}
        placeholder="Select a Status"
        allowClear
        showSearch
        value={rank.shell_status?.id ?? null}
        options={eligible.map(({ reference: { id } }) => ({ value: id, label: id }))}
        onChange={(id) => {
          const status = eligible.find((s) => s.reference.id === id)?.reference;
          set(status
            ? { shell_status: status, shells: rank.shells || 1 }
            : { shell_status: undefined, shells: undefined });
        }}
      />
      <InputNumber
        size="small"
        prefix={<Text type="secondary">{label} shells</Text>}
        aria-label={`${label} shells`}
        disabled={!rank.shell_status && !rank.shells}
        min={0}
        max={MAX_SHELLS}
        value={rank.shells ?? null}
        onChange={(value) => {
          const shells = value === null ? undefined : Math.round(value);
          set(shells ? { shells } : { shells, shell_status: undefined });
        }}
      />
      {error && <Text type="danger">{error}</Text>}
    </Space>
  );
};

interface BombFieldsProps {
  rank: CurseEffect;
  label: string;
  set: (patch: Partial<CurseEffect>) => void;
}

const BombFields = ({ rank, label, set }: BombFieldsProps) => {
  const { bomb } = rank;
  const error = bombError(rank);
  const change = (patch: Partial<VolatileBomb>) => bomb && set({ bomb: { ...bomb, ...patch } });
  return (
    <Space wrap>
      {bomb && (
        <>
          <NumberField
            label={`${label} bomb radius`}
            value={bomb.radius}
            min={0.5}
            step={0.5}
            onChange={(radius) => radius && change({ radius })}
          />
          <NumberField
            label={`${label} bomb fuse seconds`}
            value={bomb.fuse_seconds}
            min={0.1}
            max={10}
            step={0.1}
            onChange={(fuse_seconds) => fuse_seconds && change({ fuse_seconds })}
          />
        </>
      )}
      {error && <Text type="danger">{error}</Text>}
    </Space>
  );
};

const BombLookFields = ({ entity, onChange }: { entity: Curse; onChange: (entity: Curse) => void }) => {
  const { bomb_look: look } = entity;
  const error = bombLookError(entity);
  const change = (patch: Partial<BombLook>) => look && onChange({ ...entity, bomb_look: { ...look, ...patch } });
  return (
    <Space wrap>
      {look && (
        <>
          <TextField label="bomb title" value={look.title} onChange={(title = "") => change({ title })} />
          <TextField label="bomb mark effect" value={look.mark_fx} onChange={(mark_fx = "") => change({ mark_fx })} />
          <TextField label="bomb burst effect" value={look.burst_fx} onChange={(burst_fx = "") => change({ burst_fx })} />
        </>
      )}
      {error && <Text type="danger">{error}</Text>}
    </Space>
  );
};

interface RankCardProps {
  statuses: ShellStatus[];
  number: number;
  rank: CurseEffect;
  canRemove: boolean;
  onChange: (rank: CurseEffect) => void;
  onRemove: () => void;
}

const RankCard: React.FC<RankCardProps> = ({ number, rank, statuses, canRemove, onChange, onRemove }) => {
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
            label={`${label} volatile`}
            value={rank.volatile}
            min={0}
            step={0.1}
            onChange={(volatile) => set(volatilePatch(rank, volatile))}
          />
        </Space>
        <ShellFields statuses={statuses} rank={rank} label={label} set={set} />
        <BombFields rank={rank} label={label} set={set} />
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
  shellStatuses?: ShellStatus[];
  entity: Curse;
  onChange: (entity: Curse) => void;
}

/** A curse (fey-rs docs/systems/curses.md): its lobby row and 1 to 4 ranks, each the whole effect of that rank. */
export const CurseForm: React.FC<CurseFormProps> = ({ entity, onChange, shellStatuses = [] }) => {
  const setRanks = (ranks: CurseEffect[]) => onChange(withBombLook({ ...entity, ranks }));
  return (
    <Space direction="vertical" style={{ width: "100%" }}>
      <NumberField
        label="order"
        value={entity.order}
        min={0}
        onChange={(order) => onChange({ ...entity, order: Math.max(0, Math.round(order ?? 0)) })}
      />
      <BombLookFields entity={entity} onChange={onChange} />
      {entity.ranks.map((rank, index) => (
        <RankCard
          statuses={shellStatuses}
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
