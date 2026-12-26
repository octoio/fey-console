import { Alert, Button, Card, Select, Space, Typography } from "antd";
import { EntityReferenceSelect } from "@components/common/entity-reference-select";
import { StatusEffectEditor } from "@components/node-common/status-effect-editor";
import { EntityReference, EntityType } from "@models/common.types";
import { EffectTarget, EffectTargetMechanicType, StatusEffect } from "@models/effect.types";
import { questActionProblem, QuestActionNode, QuestNode } from "@models/quest.types";
import { useSkillStore } from "@store/skill.store";
import { NumberField } from "./fields";

const { Text } = Typography;

/** Picks several entities of the given types; the value is the references themselves, by id. */
export function ReferenceList({ label, types, value = [], onChange }: {
  label: string;
  types: EntityType[];
  value: EntityReference[] | undefined;
  onChange: (references: EntityReference[]) => void;
}) {
  const references = useSkillStore((state) => state.entityReferences);
  const known = types.flatMap((type) => references[type]);
  const pick = (id: string) => known.find((r) => r.id === id) ?? value.find((r) => r.id === id)!;
  return (
    <Select
      mode="multiple"
      size="small"
      style={{ minWidth: 260 }}
      aria-label={label}
      placeholder={label}
      value={value.map((r) => r.id)}
      options={known.map((r) => ({ value: r.id, label: r.key }))}
      onChange={(ids: string[]) => onChange(ids.map(pick))}
    />
  );
}

const newEffect = (): StatusEffect => ({
  target_mechanic: { type: EffectTargetMechanicType.Self },
  target: EffectTarget.Ally,
  durations: [],
  scalers: [],
  status: { id: "", key: "", owner: "Octoio", type: EntityType.Status, version: 1 },
});

/** The actions with a field form; a portal to a stage shows where it opens. */
export const EDITABLE_ACTIONS = ["ActivatePortalToStage", "ApplyEffects", "QuietArea", "OfferItems"];

export function QuestActionFields({ node, onChange }: {
  node: QuestActionNode;
  onChange: (action: QuestActionNode["action"]) => void;
}) {
  const { action, name } = node;
  const problem = questActionProblem(node as QuestNode);
  const fields = () => {
    switch (action.type) {
      case "ActivatePortalToStage":
        return (
          <>
            <Text>opens where the latest dead of</Text>
            <ReferenceList label={`${name} remains of`} types={[EntityType.Character]} value={action.remains_of}
              onChange={(refs) => {
                const next = { ...action, remains_of: refs };
                if (!refs.length) delete (next as { remains_of?: EntityReference[] }).remains_of;
                onChange(next);
              }} />
            <Text>fell (empty: at the anchor)</Text>
          </>
        );
      case "QuietArea":
        return (
          <>
            <Text>quiet around</Text>
            <EntityReferenceSelect entityType={EntityType.Anchor} value={action.anchor?.key}
              placeholder={`${name} anchor`} onChange={(anchor) => onChange({ ...action, anchor })} />
            <NumberField label={`${name} radius`} value={action.radius} min={1}
              onChange={(radius) => onChange({ ...action, radius: radius ?? 1 })} />
            <Text>fells</Text>
            <ReferenceList label={`${name} fells`} types={[EntityType.Character]} value={action.fells}
              onChange={(fells) => onChange({ ...action, fells })} />
          </>
        );
      case "OfferItems":
        return (
          <>
            <Text>offers one of</Text>
            <ReferenceList label={`${name} items`} types={[EntityType.Weapon, EntityType.Equipment]}
              value={action.items} onChange={(items) => onChange({ ...action, items })} />
          </>
        );
      case "ApplyEffects": {
        const effects = action.effects ?? [];
        const set = (next: StatusEffect[]) => onChange({ ...action, effects: next });
        return (
          <Space direction="vertical">
            <ReferenceList label={`${name} characters`} types={[EntityType.Character]} value={action.characters}
              onChange={(characters) => onChange({ ...action, characters })} />
            {effects.map((effect, index) => (
              <Card size="small" key={index} title={`${name} effect ${index + 1}`}
                extra={<Button size="small" danger onClick={() => set(effects.filter((_, i) => i !== index))}>
                  {`Remove ${name} effect ${index + 1}`}
                </Button>}>
                <StatusEffectEditor statusEffect={effect}
                  onChange={(next) => set(effects.map((e, i) => (i === index ? next : e)))} />
              </Card>
            ))}
            <Button size="small" onClick={() => set([...effects, newEffect()])}>{`Add ${name} effect`}</Button>
          </Space>
        );
      }
      default:
        return null;
    }
  };
  return (
    <Space wrap aria-label={`${action.type} ${name}`}>
      <Text strong>{name}</Text>
      {fields()}
      {problem && <Alert type="error" showIcon message={problem} />}
    </Space>
  );
}
