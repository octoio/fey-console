import { Button } from "antd";
import { SelectField } from "@components/properties-editor/fields";
import { AudioChoice, audioChoices, audioProblem } from "@models/audio.types";

const display = (value: string | boolean) => typeof value === "string" ? value : value ? "Yes" : "No";

export function AudioField<K extends keyof typeof audioChoices>({ field, label, value, onChange }: {
  field: K;
  label: string;
  value?: AudioChoice<K> | null;
  onChange: (next?: AudioChoice<K>) => void;
}) {
  if (audioProblem(field, value))
    return <Button danger onClick={() => onChange()}>Clear invalid {field}</Button>;
  const choices: readonly AudioChoice<K>[] = audioChoices[field];
  return (
    <SelectField
      label={label}
      allowClear
      options={choices.map(display)}
      value={value == null ? undefined : display(value)}
      onChange={(next) => onChange(choices.find((choice) => display(choice) === next))}
    />
  );
}
