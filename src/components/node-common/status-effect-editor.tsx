import { Button, InputNumber, Select, Typography } from "antd";
import React from "react";
import { DeleteOutlined } from "@ant-design/icons";
import { EntityReference, EntityType } from "@models/common.types";
import {
  EffectScaling,
  EffectTarget,
  EffectTargetMechanicInternal,
  StatusEffect,
} from "@models/effect.types";
import { dropUndefined } from "@models/generator.types";
import {
  ALL_STATUS_DURATION_TYPES,
  StatusDurationType,
  StatusDuration,
} from "@models/status.types";
import { useSkillStore } from "@store/skill.store";
import { createDefaultTargeting } from "@utils/mechanic";
import {
  NodeTable,
  NodeField,
  NodeEntityReference,
  NodeInteractive,
  NodeScalers,
  TargetMechanicEditor,
} from "./";

const { Option } = Select;

interface StatusEffectEditorProps {
  statusEffect: StatusEffect;
  onChange: (statusEffect: StatusEffect) => void;
}

export const StatusEffectEditor: React.FC<StatusEffectEditorProps> = ({
  statusEffect,
  onChange,
}) => {
  // Create a local copy to avoid direct mutation
  const effect = statusEffect || {
    ...createDefaultTargeting(),
    durations: [],
    scalers: [],
    status: null,
  };

  const handleTargetChange = (target: EffectTarget) => {
    onChange({ ...effect, target });
  };

  const handleMechanicChange = (target_mechanic: EffectTargetMechanicInternal) => {
    onChange({ ...effect, target_mechanic });
  };

  const handleScalersChange = (scalers: EffectScaling[]) => {
    onChange({ ...effect, scalers });
  };

  const handleAddDuration = () => {
    const newDuration = {
      type: StatusDurationType.Chrono,
      value: 5.0,
    };

    const durations = [...(effect.durations || []), newDuration];
    onChange({ ...effect, durations });
  };

  const handleRemoveDuration = (index: number) => {
    const durations = [...(effect.durations || [])];
    durations.splice(index, 1);
    onChange({ ...effect, durations });
  };

  const handleStatusChange = (entity: EntityReference) => {
    onChange({ ...effect, status: entity });
  };

  // A status that owns its duration lasts that long whatever applies it (#559): no duration here
  const ownDuration = useSkillStore((state) =>
    effect.status ? state.statusDurations[effect.status.id] : undefined,
  );

  // Only a status that ticks damage drains (#803); a drain already there stays in view to be cleared
  const ticksDamage = useSkillStore((state) =>
    effect.status ? state.damageTicks[effect.status.id] : undefined,
  );
  const offersDrain = effect.drain !== undefined || (ticksDamage === true && !effect.dispel);

  const handleDrainChange = (drain: number | null) => {
    onChange(dropUndefined({ ...effect, drain: drain ?? undefined }));
  };

  // Columns for the durations table
  const durationColumns = [
    {
      title: "Type",
      key: "type",
      render: (_text: string, record: StatusDuration, index: number) => (
        <NodeInteractive>
          <Select
            size="small"
            value={record.type}
            style={{ width: 110 }}
            onChange={(value) => {
              const durations = [...(effect.durations || [])];
              durations[index] = { ...durations[index], type: value };
              onChange({ ...effect, durations });
            }}
          >
            {ALL_STATUS_DURATION_TYPES.map((type) => (
              <Option key={type} value={type}>
                {type}
              </Option>
            ))}
          </Select>
        </NodeInteractive>
      ),
    },
    {
      title: "Value",
      key: "value",
      render: (_text: string, record: StatusDuration, index: number) => (
        <NodeInteractive>
          <InputNumber
            size="small"
            value={record.value}
            onChange={(value) => {
              const durations = [...(effect.durations || [])];
              durations[index] = { ...durations[index], value: value || 0 };
              onChange({ ...effect, durations });
            }}
            style={{ width: 70 }}
            min={0}
            step={0.5}
          />
        </NodeInteractive>
      ),
    },
    {
      title: "",
      key: "action",
      width: 30,
      render: (_text: string, _record: StatusDuration, index: number) => (
        <NodeInteractive>
          <Button
            type="text"
            danger
            size="small"
            icon={<DeleteOutlined />}
            onClick={() => handleRemoveDuration(index)}
          />
        </NodeInteractive>
      ),
    },
  ];

  return (
    <>
      <TargetMechanicEditor
        target={effect.target}
        targetMechanic={effect.target_mechanic}
        onTargetChange={handleTargetChange}
        onMechanicChange={handleMechanicChange}
      />

      <NodeEntityReference
        entityType={EntityType.Status}
        value={effect.status?.key || ""}
        onChange={handleStatusChange}
        label="Status"
        placeholder="Select status"
      />

      {offersDrain && (
        <NodeField label="Drain">
          <NodeInteractive>
            <InputNumber
              size="small"
              style={{ width: "100%" }}
              aria-label="Drain (share healed)"
              placeholder="Share of each tick that heals you"
              value={effect.drain}
              min={0.05}
              max={5}
              step={0.05}
              onChange={handleDrainChange}
            />
          </NodeInteractive>
          {ticksDamage === false && (
            <Typography.Text type="danger" data-testid="dry-drain">
              This status ticks no damage, so there is nothing to drain
            </Typography.Text>
          )}
        </NodeField>
      )}

      {ownDuration === undefined ? (
        <NodeTable<StatusDuration>
          title="Durations"
          columns={durationColumns}
          dataSource={effect.durations || []}
          onAdd={handleAddDuration}
        />
      ) : (
        <Typography.Text type="secondary" data-testid="own-duration">
          Lasts {ownDuration} s, set by the status
        </Typography.Text>
      )}

      <NodeScalers
        scalers={effect.scalers || []}
        onChange={handleScalersChange}
        title="Status Effect Scalers"
      />
    </>
  );
};
