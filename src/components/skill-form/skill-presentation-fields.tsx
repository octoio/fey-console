import { Alert, Button, Form, InputNumber, Select, Space, Switch } from "antd";
import { SelectField, TextField, withField } from "@components/properties-editor/fields";
import { AttackTiming, isVfxRecord, Skill, skillPresentationProblem, validReleaseScale, validTiming } from "@models/skill.types";
import type { SkillVfx } from "@models/vfx.types";
import { ALL_WEAPON_CATEGORIES } from "@models/weapon.types";

const timings: AttackTiming[] = [
  { type: "Strike" },
  ...ALL_WEAPON_CATEGORIES.map((weapon) => ({ type: "FirstEffectFor" as const, weapon })),
];
const timingLabel = (timing: AttackTiming) =>
  timing.type === "FirstEffectFor" ? `First effect for ${timing.weapon}` : timing.type;

function Flag({ label, value, onChange }: {
  label: string;
  value?: boolean | null;
  onChange: (value?: boolean) => void;
}) {
  if (value != null && typeof value !== "boolean")
    return <Button danger onClick={() => onChange()}>Clear invalid {label}</Button>;
  return <SelectField label={label} allowClear options={["Yes", "No"]}
    value={value == null ? undefined : value ? "Yes" : "No"}
    onChange={(next) => onChange(next == null ? undefined : next === "Yes")} />;
}

function VfxFields({ vfx, onChange }: {
  vfx?: SkillVfx;
  onChange: (next?: SkillVfx) => void;
}) {
  if (vfx != null && !isVfxRecord(vfx))
    return <Button danger onClick={() => onChange()}>Clear invalid vfx</Button>;

  const patchVfx = (patch: SkillVfx) => {
    const updated = withField<SkillVfx>(vfx ?? {}, patch);
    onChange(Object.keys(updated).length ? updated : undefined);
  };
  const release = vfx?.triggered_release;
  const scale = release?.duration_scale;
  const setScale = (value: number | null) =>
    patchVfx({ triggered_release: withField(release ?? {}, { duration_scale: value ?? undefined }) });

  return <>
    <Flag label="Show all links" value={vfx?.show_all_links} onChange={(show_all_links) => patchVfx({ show_all_links })} />
    {vfx?.release != null && (typeof vfx.release !== "string" || !vfx.release)
      ? <Button danger onClick={() => patchVfx({ release: undefined })}>Clear invalid vfx.release</Button>
      : <TextField label="Release key" value={vfx?.release} onChange={(key) => patchVfx({ release: key })} />}
    {release != null && !isVfxRecord(release)
      ? <Button danger onClick={() => patchVfx({ triggered_release: undefined })}>Clear invalid triggered_release</Button>
      : <Space>Triggered release <Switch aria-label="Triggered release" checked={release != null}
          onChange={(enabled) => patchVfx({ triggered_release: enabled ? {} : undefined })} /></Space>}
    {release != null && isVfxRecord(release) && <>
      <Flag label="Mirror" value={release.mirror}
        onChange={(mirror) => patchVfx({ triggered_release: withField(release, { mirror }) })} />
      {scale != null && !validReleaseScale(scale)
        ? <Button danger onClick={() => setScale(null)}>Clear invalid duration_scale</Button>
        : <Space>Duration scale <InputNumber aria-label="Duration scale" step={0.1} placeholder="1"
            value={scale ?? null} onChange={setScale} /></Space>}
    </>}
  </>;
}

export function SkillPresentationFields({ entity, onChange }: {
  entity: Skill;
  onChange: (patch: Partial<Skill>) => void;
}) {
  const { attack_timing: timing, vfx } = entity;
  const problem = skillPresentationProblem(entity);
  const setTiming = (label?: string) => {
    const next = timings.find((option) => timingLabel(option) === label);
    // Keep extension fields, dropping the payload when leaving FirstEffectFor.
    const fields = { ...timing, weapon: undefined };
    onChange({
      attack_timing: next && withField(next, { ...fields, ...next }),
      hit_delay: next?.type === "Strike" ? entity.hit_delay : undefined,
    });
  };
  return <>
    <Form.Item label="Attack timing">
      {timing != null && !validTiming(timing)
        ? <Button danger onClick={() => setTiming()}>Clear invalid attack_timing</Button>
        : <Select aria-label="Attack timing" allowClear placeholder="Cast (default)"
            value={timing == null ? undefined : timingLabel(timing)} onChange={setTiming}
            options={[{ value: "Cast" }, ...timings.map((option) => ({ value: timingLabel(option) }))]} />}
    </Form.Item>
    {timing?.type === "Strike" && <Form.Item label="Hit delay (seconds)">
      <InputNumber aria-label="Hit delay (seconds)" min={0.05} step={0.01}
        value={entity.hit_delay ?? null} onChange={(value) => onChange({ hit_delay: value ?? undefined })} />
    </Form.Item>}
    <Form.Item label="Presentation" extra="Cleared flags default to No. Triggered release defaults to normal duration (1).">
      <Space direction="vertical">
        {problem && <Alert type="error" message={problem} />}
        <Flag label="Clamp cursor" value={entity.clamp_cursor} onChange={(clamp_cursor) => onChange({ clamp_cursor })} />
        <VfxFields vfx={vfx} onChange={(next) => onChange({ vfx: next })} />
      </Space>
    </Form.Item>
  </>;
}
