import { Alert, Button, Space, Typography } from "antd";
import React from "react";
import { EntityReferenceSelect } from "@components/common/entity-reference-select";
import { IconFields } from "@components/common/icon-fields";
import { EntityType } from "@models/common.types";
import { ALL_DAMAGE_KINDS } from "@models/effect.types";
import {
  AI_OWNERS,
  AiValue,
  Status,
  invalidEnrageBadge,
  invalidRingFlag,
  invalidVfxRecord,
  patchSummary,
  statusPatchProblem,
  statusValueProblem,
} from "@models/status.types";
import { FlagField, NumberField, SelectField, TextField, withField } from "./fields";

const { Text } = Typography;

/** The sounds of a status: as it takes hold, while it is on, as it lets go. */
const STATUS_SOUNDS = [
  ["apply_sound", "apply sound"],
  ["hold_sound", "hold sound"],
  ["end_sound", "end sound"],
] as const;

interface StatusFormProps {
  entity: Status;
  saved?: Status;
  onChange: (entity: Status) => void;
}

function StatusVfxFields({ entity, saved, onChange }: StatusFormProps) {
  const { vfx, kind } = entity;
  if (invalidVfxRecord(vfx))
    return <Text type="danger">Invalid VFX record. Repair it in the source file.</Text>;

  const setRing = (replaces_borrowed_ring: true | undefined) => {
    const next = withField(vfx ?? { effect: "" }, { replaces_borrowed_ring });
    const empty = next.effect === "" && Object.keys(next).length === 1;
    if (empty && saved && saved.vfx == null) {
      onChange(withField(entity, { kind: saved.kind, vfx: saved.vfx }));
      return;
    }
    onChange(withField(entity, { vfx: next }));
  };
  return (
    <Space wrap>
      {invalidRingFlag(vfx) ? (
        <Button danger onClick={() => setRing(undefined)}>Clear invalid replaces_borrowed_ring</Button>
      ) : (
        <FlagField label="replaces borrowed ring" value={vfx?.replaces_borrowed_ring ?? undefined}
          onChange={setRing} />
      )}
      {vfx && (
        <>
          <TextField label="status effect key" value={typeof vfx.effect === "string" ? vfx.effect : undefined}
            onChange={(effect) => onChange({ ...entity, vfx: { ...vfx, effect: effect ?? "" } })} />
          <SelectField label="status kind" options={ALL_DAMAGE_KINDS}
            value={kind && ALL_DAMAGE_KINDS.includes(kind) ? kind : undefined}
            onChange={(kind) => onChange({ ...entity, kind })} />
        </>
      )}
    </Space>
  );
}

// The areas the status leaves on the ground (#803), to read; they are saved as read
function PatchSummaries({ entity }: { entity: Status }) {
  const problem = statusPatchProblem(entity);
  if (problem) return <Text type="danger">{problem} Repair it in the source file.</Text>;
  return (
    <>
      {entity.patches?.map((patch, index) => (
        <Text type="secondary" key={index}>{`Patch ${index + 1}: ${patchSummary(patch)}`}</Text>
      ))}
    </>
  );
}

const AI_NUMBERS = ["damage", "threat", "control", "min_hostiles", "health_below"] as const;

// What a bot takes the status to be worth, and what a stack of a passive deals; each added and removed whole
function ValueFields({ entity, onChange }: StatusFormProps) {
  const { ai_value, passive_strength } = entity;
  const setAi = (patch: Partial<AiValue>) =>
    ai_value && onChange({ ...entity, ai_value: withField(ai_value, patch) });
  const problem = statusValueProblem(entity);
  return (
    <Space direction="vertical">
      {ai_value ? (
        <Space wrap>
          <SelectField label="AI value owner" options={AI_OWNERS} value={ai_value.owner}
            onChange={(owner) => owner && setAi({ owner })} />
          {AI_NUMBERS.map((key) => (
            <NumberField key={key} label={`AI ${key.replaceAll("_", " ")}`} value={ai_value[key]}
              onChange={(value) => setAi({ [key]: value })} />
          ))}
          <FlagField label="AI requires attacker" value={ai_value.require_attacker}
            onChange={(require_attacker) => setAi({ require_attacker })} />
          <Button size="small" danger onClick={() => onChange(withField(entity, { ai_value: undefined }))}>
            Remove AI value
          </Button>
        </Space>
      ) : (
        <Button size="small" onClick={() => onChange({ ...entity, ai_value: { owner: "Player" } })}>
          Add AI value
        </Button>
      )}
      {passive_strength ? (
        <Space wrap>
          {(["base", "power"] as const).map((key) => (
            <NumberField key={key} label={`passive ${key}`} value={passive_strength[key]} min={0} step={0.1}
              onChange={(value) =>
                onChange({ ...entity, passive_strength: { ...passive_strength, [key]: value ?? 0 } })} />
          ))}
          <Button size="small" danger onClick={() => onChange(withField(entity, { passive_strength: undefined }))}>
            Remove passive strength
          </Button>
        </Space>
      ) : (
        <Button size="small" onClick={() => onChange({ ...entity, passive_strength: { base: 1, power: 0.1 } })}>
          Add passive strength
        </Button>
      )}
      {problem && <Alert type="error" showIcon message={problem} />}
    </Space>
  );
}

// The duration a status owns (#559): every application lasts it, whatever applies it; empty = each application
// carries its own. The apply sound (fey-rs#121) plays when the status takes hold; empty = silent. Fixed strength
// (fey-rs#550): the applying skill's power and level do not scale the status. The mechanic, stack, triggers and
// patches are saved as read.
export const StatusForm: React.FC<StatusFormProps> = ({ entity, saved, onChange }) => (
  <Space wrap>
    <NumberField
      label="duration (s)"
      value={entity.duration}
      min={0.1}
      step={0.5}
      onChange={(duration) => onChange(withField(entity, { duration }))}
    />
    <StatusVfxFields entity={entity} saved={saved} onChange={onChange} />
    <IconFields kind="status" entity={entity} onChange={(patch) => onChange(withField(entity, patch))} />
    {invalidEnrageBadge(entity) ? (
      <Space>
        <Text type="danger">Invalid enrage badge</Text>
        <Button onClick={() => onChange(withField(entity, { enrage_badge: undefined }))}>
          Clear invalid enrage badge
        </Button>
      </Space>
    ) : (
      <FlagField
        label="enrage badge"
        value={entity.enrage_badge ?? undefined}
        onChange={(enrage_badge) => onChange(withField(entity, { enrage_badge }))}
      />
    )}
    <FlagField
      label="fixed strength"
      value={entity.fixed_strength}
      onChange={(fixed_strength) => onChange(withField(entity, { fixed_strength }))}
    />
    {STATUS_SOUNDS.map(([key, label]) => (
      <Space direction="vertical" key={key}>
        <Text strong>{label}</Text>
        <EntityReferenceSelect
          entityType={EntityType.Sound}
          value={entity[key]?.key}
          placeholder={label}
          // Clearing the key leaves that moment silent: the field is removed
          onChange={(sound) => onChange(withField(entity, { [key]: sound.key ? sound : undefined }))}
        />
      </Space>
    ))}
    <TextField label="way out" value={entity.way_out}
      onChange={(way_out) => onChange(withField(entity, { way_out }))} />
    <ValueFields entity={entity} onChange={onChange} />
    <PatchSummaries entity={entity} />
  </Space>
);
