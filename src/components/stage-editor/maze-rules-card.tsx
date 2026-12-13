import { Button, Card, InputNumber, Space, Typography } from "antd";
import React from "react";
import {
  createDefaultMazeRules,
  createDefaultMazeTraps,
  dropUndefined,
  MazeRules,
  MazeTraps,
} from "@models/generator.types";
import { GroundEffectsEditor } from "./ground-effects-editor";

const { Text } = Typography;

interface MazeRulesCardProps {
  rules?: MazeRules;
  onChange: (rules: MazeRules | undefined) => void; // undefined: the record is gone
}

type MazeNumberKey = Exclude<keyof MazeRules, "dead_ends" | "traps">;

const FIELDS: { key: MazeNumberKey; label: string; min: number; max?: number; step: number }[] = [
  { key: "cells", label: "Maze cells", min: 11, step: 2 },
  { key: "chamber", label: "Maze chamber", min: 3, step: 2 },
  { key: "loops", label: "Maze loops", min: 0, max: 0.5, step: 0.05 },
  { key: "loop_span", label: "Maze loop span", min: 2, step: 1 },
  { key: "patrol_circuits", label: "Maze patrol circuits", min: 0, step: 1 },
];

// The optional glyph traps of a maze (#541): added with one effect, removed whole (the key leaves the JSON)
const MazeTrapsFields: React.FC<{ traps?: MazeTraps; onChange: (traps: MazeTraps | undefined) => void }> = ({
  traps,
  onChange,
}) =>
  traps ? (
    <Space direction="vertical" style={{ width: "100%" }}>
      <Space wrap>
        {(["min", "max"] as const).map((end) => (
          <InputNumber
            key={`traps.${end}`}
            size="small"
            style={{ width: 150 }}
            min={1}
            max={100}
            step={1}
            prefix={<Text type="secondary">{`traps ${end}`}</Text>}
            aria-label={`Maze traps ${end}`}
            value={traps.count[end]}
            onChange={(v) => onChange({ ...traps, count: { ...traps.count, [end]: v ?? 1 } })}
          />
        ))}
        <Button danger size="small" onClick={() => onChange(undefined)}>
          Remove traps
        </Button>
      </Space>
      <GroundEffectsEditor
        label="traps"
        effects={traps.effects}
        minCount={1}
        onChange={(effects) => onChange({ ...traps, effects })}
      />
    </Space>
  ) : (
    <Button size="small" onClick={() => onChange(createDefaultMazeTraps())}>
      Add traps
    </Button>
  );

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
        <MazeTrapsFields
          traps={rules.traps}
          onChange={(traps) => onChange(dropUndefined({ ...rules, traps }))}
        />
      </Space>
    )}
  </Card>
);
