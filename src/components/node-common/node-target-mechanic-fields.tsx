import { Checkbox, Select } from "antd";
import React from "react";
import {
  FullWidthSelect,
  FullWidthInputNumber,
} from "@components/common/styled-components";
import {
  ALL_CHARACTER_TEAMS,
  CharacterTeam,
  EffectTargetMechanicInternal,
  EffectTargetMechanicCircle,
  EffectTargetMechanicCone,
  EffectTargetMechanicRectangle,
  EffectTargetMechanicTeam,
  EffectTargetMechanicType,
} from "@models/effect.types";
import { dropUndefined } from "@models/generator.types";
import { NodeField } from "./node-field";
import { NodeInteractive } from "./node-interactive";

const { Option } = Select;

interface NodeTargetMechanicFieldsProps {
  mechanic: EffectTargetMechanicInternal;
  onUpdate: (updatedMechanic: EffectTargetMechanicInternal) => void;
}

export const NodeTargetMechanicFields: React.FC<
  NodeTargetMechanicFieldsProps
> = ({ mechanic, onUpdate }) => {
  if (!mechanic) return null;

  const optionalNumber = (key: "inner" | "row" | "turned", label: string, min?: number, max?: number) => (
    <NodeField label={label}>
      <NodeInteractive>
        <FullWidthInputNumber
          aria-label={label}
          min={min}
          max={max}
          step={0.5}
          value={(mechanic as { inner?: number; row?: number; turned?: number })[key]}
          onChange={(value) =>
            onUpdate(dropUndefined({ ...mechanic, [key]: value == null ? undefined : Number(value) }))
          }
          size="small"
        />
      </NodeInteractive>
    </NodeField>
  );
  const flag = (key: "floor" | "from_target" | "most_hurt", label: string) => (
    <NodeInteractive>
      <Checkbox
        checked={(mechanic as { floor?: boolean; from_target?: boolean; most_hurt?: boolean })[key] === true}
        onChange={(e) => onUpdate(dropUndefined({ ...mechanic, [key]: e.target.checked || undefined }))}
      >
        {label}
      </Checkbox>
    </NodeInteractive>
  );

  switch (mechanic.type) {
    case EffectTargetMechanicType.Team:
      return (
        <NodeField label="Team">
          <NodeInteractive>
            <FullWidthSelect
              value={(mechanic as EffectTargetMechanicTeam).team}
              onChange={(value) => {
                const updatedMechanic = { ...mechanic, team: value as CharacterTeam };
                onUpdate(updatedMechanic);
              }}
              size="small"
            >
              {ALL_CHARACTER_TEAMS.map((team) => (
                <Option key={team} value={team}>
                  {team}
                </Option>
              ))}
            </FullWidthSelect>
          </NodeInteractive>
        </NodeField>
      );

    case EffectTargetMechanicType.Circle:
      return (
        <>
          <NodeField label="Hit Count">
            <NodeInteractive>
              <FullWidthInputNumber
                min={1}
                value={(mechanic as EffectTargetMechanicCircle).hit_count}
                onChange={(value) => {
                  const updatedMechanic = {
                    ...mechanic,
                    hit_count: Number(value) || 1,
                  };
                  onUpdate(updatedMechanic);
                }}
                size="small"
              />
            </NodeInteractive>
          </NodeField>
          <NodeField label="Radius">
            <NodeInteractive>
              <FullWidthInputNumber
                min={0}
                step={0.5}
                value={(mechanic as EffectTargetMechanicCircle).radius}
                onChange={(value) => {
                  const updatedMechanic = { ...mechanic, radius: Number(value) || 0 };
                  onUpdate(updatedMechanic);
                }}
                size="small"
              />
            </NodeInteractive>
          </NodeField>
          {optionalNumber("inner", "Inner radius (a ring)", 0.1)}
          {flag("most_hurt", "Only the hurt, most hurt first")}
          {flag("floor", "Out of the floor")}
        </>
      );

    case EffectTargetMechanicType.Rectangle:
      return (
        <>
          <NodeField label="Hit Count">
            <NodeInteractive>
              <FullWidthInputNumber
                min={1}
                value={(mechanic as EffectTargetMechanicRectangle).hit_count}
                onChange={(value) => {
                  const updatedMechanic = {
                    ...mechanic,
                    hit_count: Number(value) || 1,
                  };
                  onUpdate(updatedMechanic);
                }}
                size="small"
              />
            </NodeInteractive>
          </NodeField>
          <NodeField label="Width">
            <NodeInteractive>
              <FullWidthInputNumber
                min={0}
                step={0.5}
                value={(mechanic as EffectTargetMechanicRectangle).width}
                onChange={(value) => {
                  const updatedMechanic = { ...mechanic, width: Number(value) || 0 };
                  onUpdate(updatedMechanic);
                }}
                size="small"
              />
            </NodeInteractive>
          </NodeField>
          <NodeField label="Height">
            <NodeInteractive>
              <FullWidthInputNumber
                min={0}
                step={0.5}
                value={(mechanic as EffectTargetMechanicRectangle).height}
                onChange={(value) => {
                  const updatedMechanic = { ...mechanic, height: Number(value) || 0 };
                  onUpdate(updatedMechanic);
                }}
                size="small"
              />
            </NodeInteractive>
          </NodeField>
          {optionalNumber("row", "Row (metres to the +x side)")}
          {flag("from_target", "From the target on")}
          {flag("floor", "Out of the floor")}
        </>
      );

    case EffectTargetMechanicType.Cone: {
      const cone = mechanic as EffectTargetMechanicCone;
      const update = (patch: Partial<EffectTargetMechanicCone>) =>
        onUpdate({ ...cone, ...patch });
      return (
        <>
          <NodeField label="Hit Count">
            <NodeInteractive>
              <FullWidthInputNumber
                min={1}
                value={cone.hit_count}
                onChange={(value) => update({ hit_count: Number(value) || 1 })}
                size="small"
              />
            </NodeInteractive>
          </NodeField>
          <NodeField label="Radius">
            <NodeInteractive>
              <FullWidthInputNumber
                min={0}
                step={0.5}
                value={cone.radius}
                onChange={(value) => update({ radius: Number(value) || 0 })}
                size="small"
              />
            </NodeInteractive>
          </NodeField>
          <NodeField label="Angle (degrees)">
            <NodeInteractive>
              <FullWidthInputNumber
                min={1}
                max={360}
                value={cone.angle}
                onChange={(value) => update({ angle: Number(value) || 1 })}
                size="small"
              />
            </NodeInteractive>
          </NodeField>
          {optionalNumber("turned", "Turned (degrees right; 180: behind)", -180, 180)}
        </>
      );
    }

    default:
      return null;
  }
};
