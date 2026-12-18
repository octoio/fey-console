import { Space, Typography } from "antd";
import React from "react";
import { EntityReferenceSelect } from "@components/common/entity-reference-select";
import { EntityType } from "@models/common.types";
import { Status } from "@models/status.types";
import { NumberField, withField } from "./fields";

const { Text } = Typography;

interface StatusFormProps {
  entity: Status;
  onChange: (entity: Status) => void;
}

// The duration a status owns (#559): every application lasts it, whatever applies it; empty = each application
// carries its own. The apply sound (fey-rs#121) plays when the status takes hold; empty = silent. The mechanic,
// stack and effects are saved as read.
export const StatusForm: React.FC<StatusFormProps> = ({ entity, onChange }) => (
  <Space wrap>
    <NumberField
      label="duration (s)"
      value={entity.duration}
      min={0.1}
      step={0.5}
      onChange={(duration) => onChange(withField(entity, { duration }))}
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
