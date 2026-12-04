import { Button, Card, Input, Select, Space, Tag, Typography } from "antd";
import React from "react";
import { dropUndefined } from "@models/generator.types";
import { ALL_GATE_OPENINGS, Gate } from "@models/stage.types";
import { ObstacleCard } from "./obstacle-card";

const { Text } = Typography;

interface GateCardProps {
  index: number;
  gate: Gate;
  onChange: (gate: Gate) => void;
  onRemove: () => void;
}

export const GateCard: React.FC<GateCardProps> = ({
  index,
  gate,
  onChange,
  onRemove,
}) => {
  const label = `gate ${index}`;
  // An optional field is absent from the JSON when cleared
  const set = (patch: Partial<Gate>) => onChange(dropUndefined({ ...gate, ...patch }));

  return (
    <Card
      size="small"
      title={
        <Space>
          <Text strong>{label}</Text>
          <Tag color="purple">{gate.opening}</Tag>
        </Space>
      }
      extra={
        <Button danger size="small" onClick={onRemove}>
          Remove
        </Button>
      }
    >
      <Space direction="vertical" style={{ width: "100%" }}>
        <Space wrap>
          <Input
            size="small"
            style={{ width: 180 }}
            prefix={<Text type="secondary">id</Text>}
            value={gate.id}
            aria-label={`${label} id`}
            onChange={(event) => set({ id: event.target.value })}
          />
          <Select
            size="small"
            style={{ width: 120 }}
            value={gate.opening}
            aria-label={`${label} opening`}
            onChange={(opening) => set({ opening })}
            options={ALL_GATE_OPENINGS.map((o) => ({ value: o, label: o }))}
          />
        </Space>
        <Input
          size="small"
          style={{ width: 280 }}
          prefix={<Text type="secondary">open prop</Text>}
          placeholder="what stands there once open"
          value={gate.open_prop ?? ""}
          aria-label={`${label} open prop`}
          onChange={(event) => set({ open_prop: event.target.value || undefined })}
        />
        <ObstacleCard
          index={0}
          label={`${label} obstacle`}
          obstacle={gate.obstacle}
          onChange={(obstacle) => set({ obstacle })}
        />
      </Space>
    </Card>
  );
};
