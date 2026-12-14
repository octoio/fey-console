import { Space } from "antd";
import React from "react";
import { Status } from "@models/status.types";
import { NumberField, withField } from "./fields";

interface StatusFormProps {
  entity: Status;
  onChange: (entity: Status) => void;
}

// The duration a status owns (#559): every application lasts it, whatever applies it; empty = each application
// carries its own. The mechanic, stack and effects are saved as read.
export const StatusForm: React.FC<StatusFormProps> = ({ entity, onChange }) => (
  <Space wrap>
    <NumberField
      label="duration (s)"
      value={entity.duration}
      min={0.1}
      step={0.5}
      onChange={(duration) => onChange(withField(entity, { duration }))}
    />
  </Space>
);
