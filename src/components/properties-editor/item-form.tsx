import { Space, Typography } from "antd";
import { EntityReferenceSelect } from "@components/common/entity-reference-select";
import { EntityType } from "@models/common.types";
import { Affliction, TriggerEffect, TriggerOn } from "@models/trigger.types";
import { CriticalAgainst, Weapon } from "@models/weapon.types";
import { FlagField, NumberField, SelectField, TextField, withField } from "./fields";

function CriticalFields({ rule, set }: { rule?: CriticalAgainst; set: (rule?: CriticalAgainst) => void }) {
  return <Space wrap>
    <FlagField label="conditional critical chance" value={rule ? true : undefined}
      onChange={(enabled) => set(enabled ? { chance: 0.3, text: "" } : undefined)} />
    {rule && <>
      <TextField label="card text" value={rule.text} onChange={(text) => set({ ...rule, text: text ?? "" })} />
      <NumberField label="extra chance" min={0} max={1} step={0.01} value={rule.chance}
        onChange={(chance) => set({ ...rule, chance: chance ?? 0 })} />
      <SelectField label="affliction" options={Object.values(Affliction)} value={rule.affliction} allowClear
        onChange={(affliction) => set(withField(rule, { affliction, status: undefined }))} />
      <EntityReferenceSelect entityType={EntityType.Status} placeholder="target status" value={rule.status?.key}
        onChange={(status) => set(withField(rule, { status: status.key ? status : undefined, affliction: undefined }))} />
    </>}
  </Space>;
}

function EffectFields({ effect, set }: { effect: TriggerEffect; set: (e: TriggerEffect) => void }) {
  const { collapse } = effect;
  return <Space wrap>
    {collapse && <NumberField label="collapse factor" value={collapse.factor} min={0} step={0.1}
      onChange={(factor) => set({ ...effect, collapse: withField(collapse, { factor }) })} />}
  </Space>;
}

export function ItemForm({ entity, onChange }: { entity: Weapon; onChange: (item: Weapon) => void }) {
  const triggers = entity.triggers ?? [];
  return <Space direction="vertical">
    <CriticalFields rule={entity.critical_against}
      set={(critical_against) => onChange(withField(entity, { critical_against }))} />
    {triggers.map((trigger, i) => {
      const set = (value: typeof trigger) =>
        onChange({ ...entity, triggers: triggers.map((t, index) => index === i ? value : t) });
      return <Space key={trigger.key} direction="vertical">
        <Typography.Text strong>{trigger.key} ({trigger.on})</Typography.Text>
        <TextField label="trigger text" value={trigger.text} onChange={(text) => set(withField(trigger, { text }))} />
        {[TriggerOn.Hit, TriggerOn.Crit, TriggerOn.StatusApplied].includes(trigger.on) &&
          <FlagField label="once per blow" value={trigger.once_per_blow}
            onChange={(once_per_blow) => set(withField(trigger, { once_per_blow }))} />}
        <NumberField label="every" value={trigger.every} min={2} step={1}
          onChange={(every) => set(withField(trigger, { every }))} />
        {trigger.effects.map((effect, j) => <EffectFields key={j} effect={effect}
          set={(value) => set({ ...trigger, effects: trigger.effects.map((e, index) => j === index ? value : e) })} />)}
      </Space>;
    })}
  </Space>;
}
