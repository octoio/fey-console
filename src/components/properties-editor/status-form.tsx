import { Button, Space, Typography } from "antd";
import React from "react";
import { EntityReferenceSelect } from "@components/common/entity-reference-select";
import { IconFields } from "@components/common/icon-fields";
import { EntityType } from "@models/common.types";
import { Status, invalidEnrageBadge } from "@models/status.types";
import { FlagField, NumberField, withField } from "./fields";

const { Text } = Typography;

interface StatusFormProps {
  entity: Status;
  onChange: (entity: Status) => void;
}

// The duration a status owns (#559): every application lasts it, whatever applies it; empty = each application
// carries its own. The apply sound (fey-rs#121) plays when the status takes hold; empty = silent. Fixed strength
// (fey-rs#550): the applying skill's power and level do not scale the status. The mechanic, stack and effects are
// saved as read.
export const StatusForm: React.FC<StatusFormProps> = ({ entity, onChange }) => (
  <Space wrap>
    <NumberField
      label="duration (s)"
      value={entity.duration}
      min={0.1}
      step={0.5}
      onChange={(duration) => onChange(withField(entity, { duration }))}
    />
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
  </Space>
);
