import { Button, Card, InputNumber, Select, Space, Typography } from "antd";
import React from "react";
import {
  ALL_MAZE_TRAP_KINDS,
  createDefaultMazeRules,
  createDefaultMazeTrap,
  dropUndefined,
  MazeRules,
  MazeTrap,
  withTrapKind,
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
  { key: "centre", label: "Maze centre", min: 3, step: 2 },
  { key: "loops", label: "Maze loops", min: 0, max: 0.5, step: 0.05 },
  { key: "loop_span", label: "Maze loop span", min: 2, step: 1 },
  { key: "patrol_circuits", label: "Maze patrol circuits", min: 0, step: 1 },
];

const CYCLE = ["rest", "warning", "up", "sink"] as const;

// One kind of trap: its numbers, the seconds of its clock when it has one, and what it does
const MazeTrapRow: React.FC<{
  trap: MazeTrap;
  free: MazeTrap["kind"][]; // the kinds no other row has
  onChange: (trap: MazeTrap) => void;
  onRemove: () => void;
}> = ({ trap, free, onChange, onRemove }) => {
  const label = `${trap.kind} traps`;
  const number = (
    name: string,
    value: number | undefined,
    [min, max, step]: [number, number | undefined, number],
    set: (v: number | null) => void,
  ) => (
    <InputNumber
      key={name}
      size="small"
      style={{ width: 150 }}
      min={min}
      max={max}
      step={step}
      prefix={<Text type="secondary">{name}</Text>}
      aria-label={`${label} ${name}`}
      value={value}
      onChange={set}
    />
  );
  const { cycle } = trap;
  return (
    <Space direction="vertical" style={{ width: "100%" }}>
      <Space wrap>
        <Select
          size="small"
          style={{ width: 110 }}
          value={trap.kind}
          aria-label={`${label} kind`}
          onChange={(kind) => onChange(withTrapKind(trap, kind))}
          options={ALL_MAZE_TRAP_KINDS.map((k) => ({
            value: k,
            label: k,
            disabled: k !== trap.kind && !free.includes(k),
          }))}
        />
        {(["min", "max"] as const).map((end) =>
          number(end, trap.count[end], [1, 100, 1], (v) =>
            onChange({ ...trap, count: { ...trap.count, [end]: v ?? 1 } }),
          ),
        )}
        {number("length", trap.length, [0.5, 4, 0.1], (v) => onChange({ ...trap, length: v ?? 1.6 }))}
        {number("inwards", trap.inwards, [0, 1, 0.1], (v) =>
          onChange(dropUndefined({ ...trap, inwards: v ?? undefined })),
        )}
        {cycle &&
          CYCLE.map((phase) =>
            number(phase, cycle[phase], [0.1, undefined, 0.1], (v) =>
              onChange({ ...trap, cycle: { ...cycle, [phase]: v ?? 0.1 } }),
            ),
          )}
        <Button danger size="small" onClick={onRemove}>
          {`Remove ${label}`}
        </Button>
      </Space>
      <GroundEffectsEditor
        label={label}
        effects={trap.effects}
        minCount={1}
        onChange={(effects) => onChange({ ...trap, effects })}
      />
    </Space>
  );
};

// The optional traps of a maze (#541, fey-rs#898), a row a kind: the last one removed, the key leaves the JSON
const MazeTrapsFields: React.FC<{ traps?: MazeTrap[]; onChange: (traps: MazeTrap[] | undefined) => void }> = ({
  traps = [],
  onChange,
}) => {
  const free = ALL_MAZE_TRAP_KINDS.filter((k) => !traps.some((t) => t.kind === k));
  const set = (rows: MazeTrap[]) => onChange(rows.length ? rows : undefined);
  return (
    <Space direction="vertical" style={{ width: "100%" }}>
      {traps.map((trap, i) => (
        <MazeTrapRow
          key={trap.kind}
          trap={trap}
          free={free}
          onChange={(row) => set(traps.map((t, k) => (k === i ? row : t)))}
          onRemove={() => set(traps.filter((_, k) => k !== i))}
        />
      ))}
      {free.length > 0 && (
        <Button size="small" onClick={() => set([...traps, createDefaultMazeTrap(free[0])])}>
          Add traps
        </Button>
      )}
    </Space>
  );
};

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
