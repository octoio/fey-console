import { Button, Space, Typography } from "antd";
import { EntityReferenceSelect } from "@components/common/entity-reference-select";
import { EntityType } from "@models/common.types";
import type { Equipment } from "@models/equipment.types";
import { Affliction, TriggerCentre, TriggerEffect, TriggerOn } from "@models/trigger.types";
import { CriticalAgainst, PurseBonus, Weapon } from "@models/weapon.types";
import { FlagField, NumberField, SelectField, TextField, withField } from "./fields";

function PurseFields({ rule, set }: { rule?: PurseBonus; set: (rule?: PurseBonus) => void }) {
  return <Space wrap>
    <FlagField label="basic attack bonus from gold" value={rule ? true : undefined}
      onChange={(enabled) => set(enabled ? { gold: 10, damage: 0.04, steps: 5, text: "" } : undefined)} />
    {rule && <>
      <TextField label="purse card text" value={rule.text} onChange={(text) => set({ ...rule, text: text ?? "" })} />
      <NumberField label="gold per step" min={1} step={1} value={rule.gold}
        onChange={(gold) => set({ ...rule, gold: gold ?? 0 })} />
      <NumberField label="damage per step" min={0} step={0.01} value={rule.damage}
        onChange={(damage) => set({ ...rule, damage: damage ?? 0 })} />
      <NumberField label="maximum steps" min={1} step={1} value={rule.steps}
        onChange={(steps) => set({ ...rule, steps: steps ?? 0 })} />
    </>}
  </Space>;
}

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

function EffectFields({ effect, set, copies }: {
  effect: TriggerEffect; set: (e: TriggerEffect) => void; copies: boolean;
}) {
  const { collapse } = effect;
  return <Space wrap>
    {copies && (effect.hit?.hit_type === "Heal" || effect.status) &&
      <NumberField label="share of heal" value={effect.heal_share} min={0} max={1} step={0.01}
        onChange={(heal_share) => set(withField(effect, { heal_share }))} />}
    {effect.shorten_cooldowns != null &&
      <NumberField label="shorten cooldowns (s)" value={effect.shorten_cooldowns} min={0} step={0.1}
        onChange={(shorten_cooldowns) => set({ ...effect, shorten_cooldowns: shorten_cooldowns ?? 0 })} />}
    {collapse && <NumberField label="collapse factor" value={collapse.factor} min={0} step={0.1}
      onChange={(factor) => set({ ...effect, collapse: withField(collapse, { factor }) })} />}
  </Space>;
}

export function ItemForm({ entity, onChange }: { entity: Weapon | Equipment; onChange: (item: Weapon | Equipment) => void }) {
  const triggers = entity.triggers ?? [];
  return <Space direction="vertical">
    {"hand" in entity ? <CriticalFields rule={entity.critical_against}
      set={(critical_against) => onChange(withField(entity, { critical_against }))} />
      : <TextField label="item title" value={entity.metadata.title}
          onChange={(title) => onChange({ ...entity, metadata: { ...entity.metadata, title: title ?? "" } })} />}
    {"hand" in entity && <PurseFields rule={entity.purse}
      set={(purse) => onChange(withField(entity, { purse }))} />}
    {triggers.map((trigger, i) => {
      const set = (value: typeof trigger) =>
        onChange({ ...entity, triggers: triggers.map((t, index) => index === i ? value : t) });
      return <Space key={trigger.key} direction="vertical">
        <Typography.Text strong>{trigger.key} ({trigger.on})</Typography.Text>
        {trigger.effects.some((e) => e.summon) &&
          <FlagField label="call one random summon" value={trigger.random_summon}
            onChange={(random_summon) => set(withField(trigger, { random_summon }))} />}
        <TextField label="trigger text" value={trigger.text} onChange={(text) => set(withField(trigger, { text }))} />
        {[TriggerOn.Hit, TriggerOn.Crit, TriggerOn.StatusApplied].includes(trigger.on) &&
          <FlagField label="once per blow" value={trigger.once_per_blow}
            onChange={(once_per_blow) => set(withField(trigger, { once_per_blow }))} />}
        {[TriggerOn.Hit, TriggerOn.Crit].includes(trigger.on) && <>
          <NumberField label="minimum enemies hit" value={trigger.min_enemies} min={1} step={1}
            onChange={(min_enemies) => set(withField(trigger, { min_enemies }))} />
          <SelectField label="centre" options={Object.values(TriggerCentre)} value={trigger.centre} allowClear
            onChange={(centre) => set(withField(trigger, { centre }))} />
        </>}
        {trigger.on === TriggerOn.Hit && trigger.own_basic_attack &&
          <FlagField label="one target per charge" value={trigger.per_charge}
            onChange={(per_charge) => set(withField(trigger, { per_charge }))} />}
        <NumberField label="every" value={trigger.every} min={2} step={1}
          onChange={(every) => set(withField(trigger, { every }))} />
        {trigger.effects.map((effect, j) => <EffectFields key={j} effect={effect}
          copies={!!trigger.terminal && [TriggerOn.Heal, TriggerOn.Crit].includes(trigger.on)}
          set={(value) => set({ ...trigger, effects: trigger.effects.map((e, index) => j === index ? value : e) })} />)}
        {!trigger.effects.some((e) => e.shorten_cooldowns != null) ?
          <Button size="small" onClick={() => set({ ...trigger, effects: [...trigger.effects, { shorten_cooldowns: 1 }] })}>
            Add cooldown reduction
          </Button> : trigger.effects.some((e) => e.shorten_cooldowns == null) &&
          <Button size="small" onClick={() => set({ ...trigger, effects: trigger.effects.filter((e) => e.shorten_cooldowns == null) })}>
            Remove cooldown reduction
          </Button>}
      </Space>;
    })}
  </Space>;
}
