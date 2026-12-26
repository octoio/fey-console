import { Button, Space, Typography } from "antd";
import React from "react";
import { EntityReferenceSelect } from "@components/common/entity-reference-select";
import { IconFields } from "@components/common/icon-fields";
import { EntityType } from "@models/common.types";
import { ALL_DAMAGE_KINDS } from "@models/effect.types";
import {
  CHARGE_USES,
  Status,
  invalidEnrageBadge,
  invalidRingFlag,
  invalidVfxRecord,
  patchSummary,
  statusPatchProblem,
} from "@models/status.types";
import { FlagField, NumberField, SelectField, TextField, withField } from "./fields";

const { Text } = Typography;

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
    {entity.mechanic?.type === "Charge" && (
      <SelectField label="spend charges on" options={[...CHARGE_USES]} value={entity.mechanic.spend_on}
        onChange={(spend_on) => spend_on && onChange({ ...entity, mechanic: { type: "Charge", spend_on } })} />
    )}
    {(entity.mechanic?.type === "Shield" ||
      (entity.mechanic?.type === "HitOverTime" && entity.mechanic.hit === "Heal")) && (
      <NumberField
        label="recipient maximum Health share"
        value={entity.target_health_share}
        min={0}
        max={1}
        step={0.01}
        onChange={(target_health_share) => onChange(withField(entity, { target_health_share }))}
      />
    )}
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
    <Space direction="vertical">
      <Text strong>apply sound</Text>
      <EntityReferenceSelect
        entityType={EntityType.Sound}
        value={entity.apply_sound?.key}
        placeholder="apply sound"
        // Clearing the key leaves the status silent: the field is removed
        onChange={(apply_sound) =>
          onChange(
            withField(entity, {
              apply_sound: apply_sound.key ? apply_sound : undefined,
            }),
          )
        }
      />
    </Space>
    <PatchSummaries entity={entity} />
  </Space>
);
