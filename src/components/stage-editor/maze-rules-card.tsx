import { Button, Card, InputNumber, Space, Typography } from "antd";
import React from "react";
import { createDefaultMazeRules, MazeRules } from "@models/generator.types";

const { Text } = Typography;

interface MazeRulesCardProps {
  rules?: MazeRules;
  onChange: (rules: MazeRules | undefined) => void; // undefined: the record is gone
}

type MazeNumberKey = Exclude<keyof MazeRules, "dead_ends">;

const FIELDS: { key: MazeNumberKey; label: string; min: number; max?: number; step: number }[] = [
  { key: "cells", label: "Maze cells", min: 11, step: 2 },
  { key: "chamber", label: "Maze chamber", min: 3, step: 2 },
  { key: "loops", label: "Maze loops", min: 0, max: 0.5, step: 0.05 },
  { key: "loop_span", label: "Maze loop span", min: 2, step: 1 },
  { key: "patrol_circuits", label: "Maze patrol circuits", min: 0, step: 1 },
];

// The optional maze record of a Crypt generator: added with TheMaze's rules, removed whole (the key leaves the JSON)
export const MazeRulesCard: React.FC<MazeRulesCardProps> = ({ rules, onChange }) => (
  <Card
    size="small"
    title="maze rules"
    extra={
      rules ? (
        <Button danger size="small" onClick={() => onChange(undefined)}>
          Remove maze
        </Button>
      ) : (
        <Button size="small" onClick={() => onChange(createDefaultMazeRules())}>
          Add maze
        </Button>
      )
    }
  >
    {rules && (
      <Space wrap>
        {FIELDS.map((f) => (
          <InputNumber
            key={f.key}
            size="small"
            style={{ width: 150 }}
            min={f.min}
            max={f.max}
            step={f.step}
            prefix={<Text type="secondary">{f.label.replace(/^Maze /, "")}</Text>}
            aria-label={f.label}
            value={rules[f.key]}
            onChange={(v) => onChange({ ...rules, [f.key]: v ?? f.min })}
          />
        ))}
        {(["min", "max"] as const).map((end) => (
          <InputNumber
            key={`dead_ends.${end}`}
            size="small"
            style={{ width: 150 }}
            min={0}
            step={1}
            prefix={<Text type="secondary">{`dead ends ${end}`}</Text>}
            aria-label={`Maze dead ends ${end}`}
            value={rules.dead_ends[end]}
            onChange={(v) => onChange({ ...rules, dead_ends: { ...rules.dead_ends, [end]: v ?? 0 } })}
          />
        ))}
      </Space>
    )}
  </Card>
);
