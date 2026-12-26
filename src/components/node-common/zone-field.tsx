import { Input } from "antd";
import React from "react";
import { NodeField } from "./node-field";
import { NodeInteractive } from "./node-interactive";

/** Pulses in the same zone share one visual for the life of the cast. */
export const ZoneField: React.FC<{
  value: string | undefined;
  onChange: (zone: string | undefined) => void;
}> = ({ value, onChange }) => (
  <NodeField label="Zone">
    <NodeInteractive>
      <Input
        size="small"
        aria-label="Zone"
        placeholder="Its own visual"
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value || undefined)}
      />
    </NodeInteractive>
  </NodeField>
);
