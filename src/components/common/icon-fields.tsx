import { Button, Space, Typography } from "antd";
import { SelectField } from "@components/properties-editor/fields";
import {
  SkillIcon, StatusIcon, invalidIconField, skillIconFields, statusIconFields,
} from "@models/icon.types";

type IconFieldsProps = {
  kind: "skill" | "status";
  entity: SkillIcon & StatusIcon;
  onChange: (patch: SkillIcon & StatusIcon) => void;
};

const labelFor = (value: string | boolean) =>
  typeof value === "boolean" ? (value ? "Yes" : "No") : value;

export function IconFields({ kind, entity, onChange }: IconFieldsProps) {
  const fields = kind === "skill" ? skillIconFields : statusIconFields;
  return (
    <Space direction="vertical">
      <Space wrap>
        {fields.map((field) => {
          const { key, label, choices } = field;
          const value = entity[key];
          if (invalidIconField(entity, field)) {
            return (
              <Button key={key} danger onClick={() => onChange({ [key]: undefined })}>
                Clear invalid {key}
              </Button>
            );
          }
          return (
            <SelectField
              key={key}
              label={label}
              allowClear
              value={value == null ? undefined : labelFor(value)}
              options={choices.map(labelFor)}
              onChange={(next) => onChange({ [key]: choices.find((v) => labelFor(v) === next) })}
            />
          );
        })}
      </Space>
      <Typography.Text type="secondary">
        {kind === "skill"
          ? "Heal and Ward intents set tint first, then the icon element, VFX element or damage kind. Effects stay unchanged. Glyph defaults to the tint, then the category frame. Weapon defaults to the only distinct direct root weapon category, otherwise none."
          : "Damage over time with a kind always uses its tick glyph and tint. Other glyphs default to the mechanic. Live harm wins. Without it, a harmful mechanic, harmful stack magnitude or Yes makes the badge harmful. No cannot cancel other harm."}
      </Typography.Text>
    </Space>
  );
}
