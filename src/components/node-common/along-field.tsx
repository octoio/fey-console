import { InputNumber } from "antd";
import React from "react";
import { NodeField } from "./node-field";
import { NodeInteractive } from "./node-interactive";

/** Where a Hit, Status or Summon node acts along the aim: empty removes the key and the node acts as usual. */
export const AlongField: React.FC<{
  value: number | undefined;
  onChange: (along: number | undefined) => void;
}> = ({ value, onChange }) => (
  <NodeField label="Along the aim (units)">
    <NodeInteractive>
      <InputNumber
        size="small"
        style={{ width: "100%" }}
        aria-label="Along the aim"
        placeholder="As usual"
        min={0}
        step={0.5}
        value={value}
        onChange={(along) => onChange(along ?? undefined)}
      />
    </NodeInteractive>
  </NodeField>
);
