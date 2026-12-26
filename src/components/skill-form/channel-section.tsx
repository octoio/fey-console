import { Form, Switch } from "antd";
import React from "react";
import {
  StyledCard,
  FullWidthInputNumber,
} from "@components/common/styled-components";
import { SkillChannel } from "@models/skill.types";
import { useSkillStore } from "@store/skill.store";

/** What a skill gets when it becomes a channel: the siphon's numbers. */
const DEFAULT_CHANNEL: SkillChannel = {
  pulse_interval: 0.5,
  pulse_cost: 1,
  turn_rate: 120,
};

const asNumber = (value: number | string | null): number =>
  typeof value === "string" ? parseFloat(value) || 0 : value || 0;

export const ChannelSection: React.FC = () => {
  const { skillData, updateChannel } = useSkillStore();

  if (!skillData) return null;
  const { channel } = skillData.entity;

  const handleChange =
    (field: keyof SkillChannel) => (value: number | string | null) => {
      if (!channel) return;
      try {
        updateChannel({ ...channel, [field]: asNumber(value) });
      } catch (error) {
        console.error("Failed to update channel:", error);
      }
    };

  /** Sets a field the channel may leave out; an empty box or a switch turned off takes it away. */
  const setOptional = <K extends "duration" | "walk_speed" | "held" | "track_target">(
    field: K,
    value: SkillChannel[K] | null,
  ) => {
    if (!channel) return;
    const next = { ...channel };
    delete next[field];
    updateChannel(value === null ? next : { ...next, [field]: value });
  };

  return (
    <StyledCard title="Channel">
      <Form.Item label="Channelled">
        <Switch
          checked={channel !== undefined}
          onChange={(on) => updateChannel(on ? DEFAULT_CHANNEL : undefined)}
          aria-label="Channelled"
        />
      </Form.Item>
      {channel && (
        <>
          <Form.Item label="Pulse Interval (seconds)">
            <FullWidthInputNumber
              min={0.1}
              step={0.1}
              value={channel.pulse_interval}
              onChange={handleChange("pulse_interval")}
              aria-label="Pulse Interval"
            />
          </Form.Item>
          <Form.Item label="Pulse Cost (mana)">
            <FullWidthInputNumber
              min={1}
              step={1}
              value={channel.pulse_cost}
              onChange={handleChange("pulse_cost")}
              aria-label="Pulse Cost"
            />
          </Form.Item>
          <Form.Item label="Turn Rate (degrees per second)">
            <FullWidthInputNumber
              min={0}
              step={10}
              value={channel.turn_rate}
              onChange={handleChange("turn_rate")}
              aria-label="Turn Rate"
            />
          </Form.Item>
          <Form.Item label="Duration (seconds, empty: as long as the mana pays)">
            <FullWidthInputNumber
              min={0.1}
              step={0.5}
              value={channel.duration}
              onChange={(v) =>
                setOptional("duration", v == null ? null : asNumber(v))
              }
              aria-label="Duration"
            />
          </Form.Item>
          <Form.Item label="Walk Speed (share, empty: a step ends the channel)">
            <FullWidthInputNumber
              min={0.01}
              max={1}
              step={0.1}
              value={channel.walk_speed}
              onChange={(v) =>
                setOptional("walk_speed", v == null ? null : asNumber(v))
              }
              aria-label="Walk Speed"
            />
          </Form.Item>
          <Form.Item label="A bot keeps its aim on the target">
            <Switch
              checked={channel.track_target === true}
              onChange={(on) => setOptional("track_target", on || null)}
              aria-label="Track target"
            />
          </Form.Item>
          <Form.Item label="Lasts while the key is held">
            <Switch
              checked={channel.held === true}
              onChange={(on) => setOptional("held", on || null)}
              aria-label="Held"
            />
          </Form.Item>
        </>
      )}
    </StyledCard>
  );
};
