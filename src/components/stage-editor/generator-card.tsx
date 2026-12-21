import {
  Alert,
  Button,
  Card,
  Checkbox,
  Empty,
  InputNumber,
  Select,
  Space,
  Tag,
  Typography,
} from "antd";
import React from "react";
import { EntityReferenceSelect } from "@components/common/entity-reference-select";
import { EntityType } from "@models/common.types";
import {
  ALL_ANCHOR_SLOTS,
  AnchorSlot,
  SlotRoom,
  ALL_GENERATOR_KINDS,
  ALL_PATH_RULES,
  ALL_ROOM_ROLES,
  ALL_ROOM_SIZES,
  createDefaultRequirement,
  dropUndefined,
  GeneratorKind,
  GeneratorSpec,
  RoomRole,
  PinnedPrefab,
  RoomRequirement,
} from "@models/generator.types";
import { hintsFor, PrefabLookup, specProblems } from "@utils/mapgen-check";
import { GeneratorSchematic } from "./generator-schematic";
import { MazeRulesCard } from "./maze-rules-card";
import { WaterRulesCard } from "./water-rules-card";

const { Text } = Typography;

interface GeneratorCardProps {
  spec: GeneratorSpec;
  lookupPrefab: PrefabLookup;
  onChange: (spec: GeneratorSpec) => void;
  onRemove: () => void;
}

// An optional field is absent from the JSON when cleared
const num = (v: number | null): number | undefined => v ?? undefined;

const roleOptions = ALL_ROOM_ROLES.map((r) => ({ value: r, label: r }));

const Field: React.FC<{
  label: string;
  value: number | undefined;
  onChange: (v: number | undefined) => void;
  min?: number;
  step?: number;
}> = ({ label, value, onChange, min, step }) => (
  <InputNumber
    size="small"
    style={{ width: 150 }}
    min={min}
    step={step}
    prefix={<Text type="secondary">{label.replace(/^requirement \d+ /, "")}</Text>}
    aria-label={label}
    value={value}
    onChange={(v) => onChange(num(v))}
  />
);

const RequirementRow: React.FC<{
  index: number;
  r: RoomRequirement;
  onChange: (r: RoomRequirement) => void;
  onRemove: () => void;
}> = ({ index, r, onChange, onRemove }) => {
  const label = `requirement ${index}`;
  const placement = r.placement ?? {};
  const setPlacement = (patch: Partial<NonNullable<RoomRequirement["placement"]>>) => {
    const next = dropUndefined({ ...placement, ...patch });
    // false is the default: do not write it
    const clean = Object.fromEntries(
      Object.entries(next).filter(([, v]) => v !== false),
    );
    onChange({
      ...r,
      placement: Object.keys(clean).length > 0 ? clean : undefined,
    });
  };
  const setTags = (patch: Partial<NonNullable<RoomRequirement["tags"]>>) => {
    const next = dropUndefined({ ...r.tags, ...patch });
    onChange({ ...r, tags: Object.keys(next).length > 0 ? next : undefined });
  };
  return (
    <Card
      size="small"
      title={<Text strong>{`${label}: ${r.role}`}</Text>}
      extra={
        <Button danger size="small" onClick={onRemove}>
          Remove
        </Button>
      }
    >
      <Space direction="vertical" style={{ width: "100%" }}>
        <Space wrap>
          <Select size="small" style={{ width: 120 }} aria-label={`${label} role`} value={r.role} options={roleOptions} onChange={(role) => onChange({ ...r, role })} />
          <InputNumber size="small" min={0} prefix={<Text type="secondary">min</Text>} aria-label={`${label} min`} value={r.min} onChange={(v) => onChange({ ...r, min: v ?? 0 })} />
          <InputNumber size="small" min={0} prefix={<Text type="secondary">max</Text>} aria-label={`${label} max`} value={r.max} onChange={(v) => onChange({ ...r, max: v ?? 0 })} />
          <Select size="small" style={{ width: 100 }} aria-label={`${label} size`} value={r.size} options={ALL_ROOM_SIZES.map((s) => ({ value: s, label: s }))} onChange={(size) => onChange({ ...r, size })} />
          <Select size="small" style={{ width: 110 }} aria-label={`${label} path`} value={r.path} allowClear placeholder="path (Any)" options={ALL_PATH_RULES.map((s) => ({ value: s, label: s }))} onChange={(path) => onChange({ ...r, path: path ?? undefined })} />
          <Checkbox checked={r.hard ?? true} onChange={(e) => onChange({ ...r, hard: e.target.checked ? undefined : false })}>hard</Checkbox>
          {r.hard === false && (
            <Field label={`${label} weight`} value={r.weight} min={0} step={0.5} onChange={(weight) => onChange({ ...r, weight })} />
          )}
        </Space>
        <Space wrap>
          <Checkbox checked={placement.farthest ?? false} onChange={(e) => setPlacement({ farthest: e.target.checked })}>farthest</Checkbox>
          <Checkbox checked={placement.chokepoint ?? false} onChange={(e) => setPlacement({ chokepoint: e.target.checked })}>chokepoint</Checkbox>
          <Field label={`${label} min depth`} value={placement.min_depth} min={0} onChange={(min_depth) => setPlacement({ min_depth })} />
          <Field label={`${label} min spacing`} value={r.min_spacing} min={0} onChange={(min_spacing) => onChange({ ...r, min_spacing })} />
        </Space>
        <Space wrap>
          <Field label={`${label} max enemies`} value={r.tags?.max_enemies} min={0} onChange={(max_enemies) => setTags({ max_enemies })} />
          <Field label={`${label} min exits`} value={r.tags?.min_exits} min={0} onChange={(min_exits) => setTags({ min_exits })} />
          <Checkbox checked={r.tags?.torches ?? false} onChange={(e) => setTags({ torches: e.target.checked || undefined })}>torches</Checkbox>
          <Checkbox aria-label={`${label} guard`} checked={r.tags?.guard ?? false} onChange={(e) => setTags({ guard: e.target.checked || undefined })}>guard</Checkbox>
        </Space>
        <Space>
          <Text strong>prefab</Text>
          <EntityReferenceSelect
            entityType={EntityType.RoomPrefab}
            value={r.prefab?.key}
            onChange={(reference) => onChange({ ...r, prefab: reference.key ? reference : undefined })}
          />
        </Space>
      </Space>
    </Card>
  );
};

const SlotRooms: React.FC<{
  kind: GeneratorKind;
  rows: SlotRoom[];
  onChange: (rows: SlotRoom[]) => void;
}> = ({ kind, rows, onChange }) => {
  const shrine = kind === GeneratorKind.Swamp
    ? { slot: AnchorSlot.Shrine }
    : { slot: AnchorSlot.Shrine, role: RoomRole.Rest };
  const update = (index: number, patch: Partial<SlotRoom>) =>
    onChange(rows.map((row, i) => i === index ? dropUndefined({ ...row, ...patch }) : row));
  return (
    <Card size="small" title="Slot rooms" extra={
      <Button size="small" onClick={() => onChange([...rows, shrine])}>Add slot room</Button>
    }>
      <Space direction="vertical">
        {rows.map((row, i) => (
          <Space key={i} wrap>
            <Select size="small" style={{ width: 180 }} aria-label={`slot room ${i} slot`}
              value={row.slot} options={ALL_ANCHOR_SLOTS.map((value) => ({ value }))}
              onChange={(slot) => update(i, { slot })} />
            <Select size="small" style={{ width: 160 }} aria-label={`slot room ${i} role`}
              allowClear placeholder="Builder places it" value={row.role} options={roleOptions}
              onChange={(role) => update(i, { role })} />
            <Button size="small" danger aria-label={`Remove slot room ${i}`}
              onClick={() => onChange(rows.filter((_, j) => i !== j))}>Remove</Button>
          </Space>
        ))}
      </Space>
    </Card>
  );
};

export const GeneratorCard: React.FC<GeneratorCardProps> = ({
  spec,
  lookupPrefab,
  onChange,
  onRemove,
}) => {
  const problems = specProblems(spec, lookupPrefab);
  const hints = hintsFor(spec);
  const set = (patch: Partial<GeneratorSpec>) => onChange({ ...spec, ...patch });
  const c = spec.connections;
  const setConn = (patch: Partial<GeneratorSpec["connections"]>) =>
    set({ connections: { ...c, ...patch } });
  const pinned = spec.pinned ?? [];
  const setPinned = (next: PinnedPrefab[]) =>
    set({ pinned: next.length > 0 ? next : undefined });
  const forbidden = spec.forbidden_adjacent ?? [];
  const setForbidden = (next: typeof forbidden) =>
    set({ forbidden_adjacent: next.length > 0 ? next : undefined });

  return (
    <Card
      size="small"
      title={`Generator (${spec.generator}, version ${spec.version})`}
      extra={
        <Button danger size="small" onClick={onRemove}>
          Remove generator
        </Button>
      }
    >
      <Space direction="vertical" style={{ width: "100%" }} size="middle">
        <Space wrap>
          <Select size="small" style={{ width: 100 }} aria-label="Generator kind" value={spec.generator} options={ALL_GENERATOR_KINDS.map((k) => ({ value: k, label: k }))} onChange={(generator) => set({ generator })} />
          <InputNumber size="small" min={1} prefix={<Text type="secondary">version</Text>} aria-label="Generator version" value={spec.version} onChange={(v) => set({ version: v ?? 1 })} />
          <Select size="small" style={{ width: 120 }} aria-label="Fill role" value={spec.fill} options={roleOptions} onChange={(fill) => set({ fill })} />
          <Text type="secondary">fill role</Text>
        </Space>
        <Space wrap>
          <Field label="Healing shrines" value={spec.healing_shrines} min={2} onChange={(v) => set({ healing_shrines: v ?? 2 })} />
          <Field label="Party size" value={spec.party_size} min={1} onChange={(party_size) => set({ party_size })} />
          <Field label="Corridor width" value={spec.corridor_width} min={1} step={0.5} onChange={(corridor_width) => set({ corridor_width })} />
          <Field label="Corridor body class (optional)" value={spec.corridor_body_class} min={0.1} step={0.05} onChange={(corridor_body_class) => set({ corridor_body_class })} />
          <Field label="Max attempts" value={spec.max_attempts} min={1} onChange={(max_attempts) => set({ max_attempts })} />
          <Field label="Candidates" value={spec.candidates} min={1} onChange={(candidates) => set({ candidates })} />
          <Field
            label="Wild open toward camera"
            value={spec.wildlife?.open_clearance}
            min={0.5}
            step={0.5}
            onChange={(v) => set({ wildlife: v === undefined ? undefined : { open_clearance: v } })}
          />
        </Space>

        <Space wrap>
          <Text strong>par boss path</Text>
          <InputNumber size="small" min={0} prefix={<Text type="secondary">min</Text>} aria-label="Par boss path min" value={spec.par?.boss_path.min} onChange={(v) => set({ par: v === null && spec.par?.boss_path.max === undefined ? undefined : { boss_path: { min: v ?? 0, max: spec.par?.boss_path.max ?? v ?? 0 } } })} />
          <InputNumber size="small" min={0} prefix={<Text type="secondary">max</Text>} aria-label="Par boss path max" value={spec.par?.boss_path.max} onChange={(v) => set({ par: v === null ? undefined : { boss_path: { min: spec.par?.boss_path.min ?? 0, max: v } } })} />
        </Space>

        <Space wrap>
          <Text strong>main path</Text>
          <InputNumber size="small" min={0} prefix={<Text type="secondary">min</Text>} aria-label="Main path min" value={c.main_path.min} onChange={(v) => setConn({ main_path: { ...c.main_path, min: v ?? 0 } })} />
          <InputNumber size="small" min={0} prefix={<Text type="secondary">max</Text>} aria-label="Main path max" value={c.main_path.max} onChange={(v) => setConn({ main_path: { ...c.main_path, max: v ?? 0 } })} />
          <Text strong>loops</Text>
          <InputNumber size="small" min={0} aria-label="Loops min" value={c.loops.min} onChange={(v) => setConn({ loops: { ...c.loops, min: v ?? 0 } })} />
          <InputNumber size="small" min={0} aria-label="Loops max" value={c.loops.max} onChange={(v) => setConn({ loops: { ...c.loops, max: v ?? 0 } })} />
          <Text strong>branch length</Text>
          <InputNumber size="small" min={0} aria-label="Branch length min" value={c.branch_len.min} onChange={(v) => setConn({ branch_len: { ...c.branch_len, min: v ?? 0 } })} />
          <InputNumber size="small" min={0} aria-label="Branch length max" value={c.branch_len.max} onChange={(v) => setConn({ branch_len: { ...c.branch_len, max: v ?? 0 } })} />
          <Field label="Branch slack" value={c.branch_slack} min={0} onChange={(branch_slack) => setConn({ branch_slack })} />
          <Checkbox checked={c.dead_ends} onChange={(e) => setConn({ dead_ends: e.target.checked })}>dead ends</Checkbox>
          {/* maze is optional and absent means false: unchecking drops the key */}
          <Checkbox checked={c.maze ?? false} aria-label="Maze" onChange={(e) => set({ connections: dropUndefined({ ...c, maze: e.target.checked ? true : undefined }) })}>maze</Checkbox>
        </Space>

        <Card
          size="small"
          title={`Requirements (${spec.requirements.length})`}
          extra={
            <Button size="small" onClick={() => set({ requirements: [...spec.requirements, createDefaultRequirement()] })}>
              Add Requirement
            </Button>
          }
        >
          <Space direction="vertical" style={{ width: "100%" }}>
            {spec.requirements.length === 0 && <Empty description="No requirements" />}
            {spec.requirements.map((r, i) => (
              <RequirementRow
                key={i}
                index={i}
                r={r}
                onChange={(next) => set({ requirements: spec.requirements.map((x, j) => (j === i ? next : x)) })}
                onRemove={() => set({ requirements: spec.requirements.filter((_, j) => j !== i) })}
              />
            ))}
          </Space>
        </Card>

        <Card
          size="small"
          title={`Pinned prefabs (${pinned.length})`}
          extra={
            <Button size="small" onClick={() => setPinned([...pinned, { prefab: { owner: "Octoio", type: EntityType.RoomPrefab, key: "", version: 1, id: "" }, role: spec.fill }])}>
              Add Pinned
            </Button>
          }
        >
          <Space direction="vertical" style={{ width: "100%" }}>
            {pinned.map((p, i) => {
              const upd = (patch: Partial<PinnedPrefab>) => setPinned(pinned.map((x, j) => (j === i ? { ...x, ...patch } : x)));
              return (
                <Space key={i} wrap>
                  <EntityReferenceSelect entityType={EntityType.RoomPrefab} value={p.prefab.key} onChange={(prefab) => upd({ prefab })} />
                  <Select size="small" style={{ width: 120 }} aria-label={`pinned ${i} role`} value={p.role} options={roleOptions} onChange={(role) => upd({ role })} />
                  <Button danger size="small" onClick={() => setPinned(pinned.filter((_, j) => j !== i))}>Remove</Button>
                </Space>
              );
            })}
          </Space>
        </Card>

        <Card
          size="small"
          title={`Forbidden adjacent roles (${forbidden.length})`}
          extra={<Button size="small" onClick={() => setForbidden([...forbidden, { a: spec.fill, b: spec.fill }])}>Add Pair</Button>}
        >
          <Space direction="vertical">
            {forbidden.map((pair, i) => (
              <Space key={i}>
                <Select size="small" style={{ width: 120 }} aria-label={`forbidden ${i} a`} value={pair.a} options={roleOptions} onChange={(a) => setForbidden(forbidden.map((x, j) => (j === i ? { ...x, a } : x)))} />
                <Select size="small" style={{ width: 120 }} aria-label={`forbidden ${i} b`} value={pair.b} options={roleOptions} onChange={(b) => setForbidden(forbidden.map((x, j) => (j === i ? { ...x, b } : x)))} />
                <Button danger size="small" onClick={() => setForbidden(forbidden.filter((_, j) => j !== i))}>Remove</Button>
              </Space>
            ))}
          </Space>
        </Card>

        <SlotRooms kind={spec.generator} rows={spec.slot_rooms ?? []} onChange={(rows) => set({ slot_rooms: rows.length ? rows : undefined })} />
        <WaterRulesCard label="sewer" rules={spec.sewer} onChange={(sewer) => set({ sewer })} />
        <WaterRulesCard label="water" rules={spec.water} onChange={(water) => set({ water })} />
        <MazeRulesCard rules={spec.maze} onChange={(maze) => set({ maze })} />

        <Card size="small" title="Requirements schematic (not the generator)">
          <GeneratorSchematic spec={spec} />
        </Card>

        <Space direction="vertical" style={{ width: "100%" }} aria-label="Generator checks">
          {problems.length === 0 && <Tag color="green">spec checks pass</Tag>}
          {problems.map((p) => (
            <Alert key={p} type="error" showIcon message={p} />
          ))}
          {hints.map((h) => (
            <Alert key={h} type="info" showIcon message={h} />
          ))}
        </Space>
      </Space>
    </Card>
  );
};
