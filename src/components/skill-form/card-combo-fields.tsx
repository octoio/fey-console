import { Form, Switch } from "antd";
import { EntityType, validReference } from "@models/common.types";
import { useSkillStore } from "@store/skill.store";

export function CardComboFields() {
  const { skillData, updateSkillEntity } = useSkillStore();
  const triggers = skillData?.entity.triggers;
  if (!Array.isArray(triggers)) return null;
  return triggers.flatMap((trigger, i) => {
    if (!Array.isArray(trigger?.effects)) return [];
    return trigger.effects.map((effect, j) => {
      if (!validReference(effect?.skill, EntityType.Skill)) return null;
      const marker = trigger.status?.id ?? "No marker";
      const label = `Card combo · ${trigger.key} (effect ${j + 1})`;
      const detail = `${marker} × ${trigger.min_stacks ?? "?"} → ${effect.skill.id}`;
      return (
        <Form.Item key={`${i}-${j}`} label={label} extra={detail}>
          <Switch
            aria-label={`${label} · ${detail}`}
            checked={effect.card_combo === true}
            onChange={(card_combo) => updateSkillEntity((skill) => ({
              ...skill,
              triggers: skill.triggers?.map((current, t) => t !== i ? current : {
                ...current,
                effects: current.effects.map((item, e) => e === j ? { ...item, card_combo } : item),
              }),
            }))}
          />
        </Form.Item>
      );
    });
  });
}
