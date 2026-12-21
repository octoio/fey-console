import { Button, InputNumber, Space, Typography } from "antd";
import { SelectField } from "@components/properties-editor/fields";
import { StageLook } from "@models/stage.types";

export type LookProps = { look: StageLook; set: (patch: Partial<StageLook>) => void };
export type Colour = StageLook["light"]["sky"];
export type Pair = StageLook["light"]["fog"];

export const fieldLabel = (key: string) => key[0].toUpperCase() + key.slice(1).replaceAll("_", " ");

// File data can be malformed. Keep fallbacks local to the controls until edited.
export const list = <T,>(value: T[]): T[] => (Array.isArray(value) ? value : []);

export function Choice<T extends string>({
  label,
  value,
  options,
  allowClear,
  onChange,
}: {
  label: string;
  value?: T | null;
  options: readonly T[];
  allowClear?: boolean;
  onChange: (value: T | undefined) => void;
}) {
  return (
    <SelectField
      label={label}
      options={options}
      allowClear={allowClear}
      value={typeof value === "string" ? value : undefined}
      onChange={onChange}
    />
  );
}

export function Scalar({
  label,
  value,
  onChange,
}: {
  label: string;
  value?: number | null;
  onChange: (value: number | undefined) => void;
}) {
  return (
    <Space size={4}>
      <Typography.Text>{label}</Typography.Text>
      <InputNumber
        size="small"
        aria-label={label}
        style={{ width: 120 }}
        value={Number.isFinite(value) ? value : null}
        onChange={(n) => onChange(n ?? undefined)}
      />
    </Space>
  );
}

// These are unbounded numeric tuples, including the colour triples.
export function Tuple({
  label,
  value,
  axes,
  onChange,
}:
  | { label: string; value: Colour; axes?: undefined; onChange: (value: Colour) => void }
  | { label: string; value: Pair; axes: [string, string]; onChange: (value: Pair) => void }) {
  const component = (i: number) =>
    Array.isArray(value) && Number.isFinite(value[i]) ? value[i] : null;
  return (
    <Space wrap>
      <Typography.Text strong>{label}</Typography.Text>
      {(axes ?? ["R", "G", "B"]).map((axis, i) => (
        <InputNumber
          key={axis}
          prefix={axis}
          size="small"
          aria-label={`${label} ${axis}`}
          style={{ width: 115 }}
          value={component(i)}
          onChange={(n) => {
            const at = (j: number) => (i === j ? (n ?? 0) : (component(j) ?? 0));
            if (axes) onChange([at(0), at(1)]);
            else onChange([at(0), at(1), at(2)]);
          }}
        />
      ))}
    </Space>
  );
}

export function OptionalBlock<T>({
  name,
  value,
  create,
  onChange,
  children,
}: {
  name: string;
  value?: T | null;
  create: () => T;
  onChange: (value?: T) => void;
  children: (current: T, change: (value: T) => void) => React.ReactNode;
}) {
  if (value == null) {
    return (
      <Button size="small" onClick={() => onChange(create())}>
        Add {name}
      </Button>
    );
  }
  return (
    <Space direction="vertical">
      <Button size="small" danger onClick={() => onChange(undefined)}>
        Remove {name}
      </Button>
      {children(value, onChange)}
    </Space>
  );
}
