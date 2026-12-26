import { Alert, Button, Form, Space } from "antd";
import { FlagField, NumberField, SelectField } from "@components/properties-editor/fields";
import { chargeProblem, HEAL_ROLES, Skill, SkillCharge } from "@models/skill.types";

/** What "Add charge" starts from. */
const DEFAULT_CHARGE: SkillCharge = {
  strike: 0.2,
  stages: [{ after: 1, power: 1.5 }],
  overhold: { every: 1, health: 0.05 },
  auto_release_secs: 5,
};

function ChargeFields({ charge, onChange }: {
  charge: SkillCharge;
  onChange: (charge: SkillCharge | undefined) => void;
}) {
  const set = (patch: Partial<SkillCharge>) => onChange({ ...charge, ...patch });
  const stages = charge.stages ?? [];
  const setStage = (index: number, patch: Partial<SkillCharge["stages"][number]>) =>
    set({ stages: stages.map((stage, i) => (i === index ? { ...stage, ...patch } : stage)) });
  const problem = chargeProblem({ charge });
  return (
    <Space direction="vertical">
      <Space wrap>
        <NumberField label="charge strike" value={charge.strike} min={0.05} step={0.05}
          onChange={(strike) => set({ strike: strike ?? 0 })} />
        <NumberField label="auto release (s)" value={charge.auto_release_secs} min={0.1} step={0.5}
          onChange={(auto_release_secs) => set({ auto_release_secs: auto_release_secs ?? 0 })} />
        <NumberField label="overhold every (s)" value={charge.overhold?.every} min={0.1} step={0.1}
          onChange={(every) => set({ overhold: { ...charge.overhold, every: every ?? 0 } })} />
        <NumberField label="overhold Health share" value={charge.overhold?.health} min={0} max={1} step={0.01}
          onChange={(health) => set({ overhold: { ...charge.overhold, health: health ?? 0 } })} />
      </Space>
      {stages.map((stage, index) => (
        <Space wrap key={index}>
          <NumberField label={`stage ${index + 1} after (s)`} value={stage.after} min={0} step={0.1}
            onChange={(after) => setStage(index, { after: after ?? 0 })} />
          <NumberField label={`stage ${index + 1} power`} value={stage.power} min={1} step={0.1}
            onChange={(power) => setStage(index, { power: power ?? 0 })} />
          <Button size="small" danger onClick={() => set({ stages: stages.filter((_, i) => i !== index) })}>
            {`Remove stage ${index + 1}`}
          </Button>
        </Space>
      ))}
      <Space>
        <Button size="small" onClick={() => {
          const last = stages[stages.length - 1] ?? { after: 0, power: 1 };
          set({ stages: [...stages, { after: last.after + 1, power: last.power + 0.5 }] });
        }}>
          Add stage
        </Button>
        <Button size="small" danger onClick={() => onChange(undefined)}>Remove charge</Button>
      </Space>
      {problem && <Alert type="error" showIcon message={problem} />}
    </Space>
  );
}

export function SkillBehaviourFields({ entity, onChange }: {
  entity: Skill;
  onChange: (patch: Partial<Skill>) => void;
}) {
  return (
    <>
      <Form.Item label="Behaviour">
        <Space wrap>
          <SelectField label="heal role" allowClear options={HEAL_ROLES} value={entity.heal_role}
            onChange={(heal_role) => onChange({ heal_role })} />
          <NumberField label="needs Health below" value={entity.needs_health_below} min={0.05} max={1} step={0.05}
            onChange={(needs_health_below) => onChange({ needs_health_below })} />
          <FlagField label="revive as heal" value={entity.revive_as_heal}
            onChange={(revive_as_heal) => onChange({ revive_as_heal })} />
          <FlagField label="fizzle on move failure" value={entity.fizzle_on_move_failure}
            onChange={(fizzle_on_move_failure) => onChange({ fizzle_on_move_failure })} />
          <FlagField label="effort" value={entity.effort} onChange={(effort) => onChange({ effort })} />
        </Space>
      </Form.Item>
      <Form.Item label="Charge" extra="A held cast that grows stronger by stages.">
        {entity.charge
          ? <ChargeFields charge={entity.charge}
              onChange={(charge) => onChange({ charge })} />
          : <Button size="small" onClick={() => onChange({ charge: DEFAULT_CHARGE })}>Add charge</Button>}
      </Form.Item>
    </>
  );
}
