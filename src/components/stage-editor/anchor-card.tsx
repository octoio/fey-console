import { Button, Card, Checkbox, Input, InputNumber, Select, Space, Tag, Typography } from "antd";
import React from "react";
import {
  ALL_ANCHOR_TYPES,
  Anchor,
  AnchorEntityDefinition,
  AnchorType,
  canBind,
  createDefaultAnchor,
} from "@models/anchor.types";
import { ALL_ANCHOR_SLOTS, AnchorSlot, dropUndefined } from "@models/generator.types";
import { ChestFields } from "./chest-fields";
import { ColorInput, MetadataInput, Vector3Input } from "./field-inputs";
import { MerchantFields } from "./merchant-fields";

const { Text } = Typography;

const BODY_LABELS: Record<Exclude<AnchorType, AnchorType.SpawnPoint | AnchorType.Portal>, string> = {
  [AnchorType.Zone]: "zone",
  [AnchorType.QuestBoard]: "quest board",
  [AnchorType.LampPost]: "lamp post",
  [AnchorType.HealingShrine]: "shrine",
  [AnchorType.SacrificeShrine]: "sacrifice shrine",
  [AnchorType.Lever]: "lever",
  [AnchorType.Merchant]: "merchant",
  [AnchorType.Chest]: "chest",
};

interface AnchorCardProps {
  definition: AnchorEntityDefinition;
  isNew: boolean;
  onChange: (definition: AnchorEntityDefinition) => void;
  onRemove: () => void;
}

export const AnchorCard: React.FC<AnchorCardProps> = ({
  definition,
  isNew,
  onChange,
  onRemove,
}) => {
  const anchor = definition.entity;

  const updateAnchor = (entity: Anchor) => onChange({ ...definition, entity });

  const handleTypeChange = (type: AnchorType) => {
    // Changing type swaps the variant but keeps the shared fields
    const next = {
      ...createDefaultAnchor(type),
      metadata: anchor.metadata,
      transform: anchor.transform,
    };
    updateAnchor(
      canBind(next) && canBind(anchor)
        ? { ...next, binding: anchor.binding }
        : next,
    );
  };

  return (
    <Card
      size="small"
      title={
        <Space>
          <Text strong>{definition.key}</Text>
          <Tag color="blue">{anchor.type}</Tag>
          {isNew && <Tag color="orange">not saved yet</Tag>}
        </Space>
      }
      extra={
        <Button danger size="small" onClick={onRemove}>
          Remove
        </Button>
      }
    >
      <Space direction="vertical" style={{ width: "100%" }}>
        <Space>
          <Text strong>type</Text>
          <Select
            size="small"
            style={{ width: 140 }}
            value={anchor.type}
            aria-label={`${definition.key} anchor type`}
            onChange={handleTypeChange}
            options={ALL_ANCHOR_TYPES.map((type) => ({
              value: type,
              label: type,
            }))}
          />
        </Space>

        <MetadataInput
          value={anchor.metadata}
          onChange={(metadata) => updateAnchor({ ...anchor, metadata })}
        />

        <Vector3Input
          label="position"
          value={anchor.transform.position}
          onChange={(position) =>
            updateAnchor({
              ...anchor,
              transform: { ...anchor.transform, position },
            })
          }
        />
        <Vector3Input
          label="rotation"
          value={anchor.transform.rotation}
          onChange={(rotation) =>
            updateAnchor({
              ...anchor,
              transform: { ...anchor.transform, rotation },
            })
          }
        />
        <Vector3Input
          label="scale"
          value={anchor.transform.scale}
          onChange={(scale) =>
            updateAnchor({
              ...anchor,
              transform: { ...anchor.transform, scale },
            })
          }
        />

        {canBind(anchor) && (
          <Space wrap>
            <Text strong>binding</Text>
            <Select
              size="small"
              style={{ width: 150 }}
              allowClear
              placeholder="none"
              value={anchor.binding?.slot}
              aria-label={`${definition.key} binding slot`}
              onChange={(slot: AnchorSlot | undefined) =>
                updateAnchor({
                  ...anchor,
                  binding: slot
                    ? { ...(anchor.binding ?? {}), slot }
                    : undefined,
                })
              }
              options={ALL_ANCHOR_SLOTS.map((slot) => ({
                value: slot,
                label: slot,
              }))}
            />
            {anchor.binding && !anchor.binding.every && (
              <InputNumber
                size="small"
                min={0}
                prefix={<Text type="secondary">ordinal</Text>}
                value={anchor.binding.ordinal}
                placeholder="0"
                aria-label={`${definition.key} binding ordinal`}
                onChange={(ordinal) =>
                  updateAnchor({
                    ...anchor,
                    binding: {
                      ...anchor.binding!,
                      ordinal: ordinal ?? undefined,
                    },
                  })
                }
              />
            )}
            {anchor.binding?.every && (
              <InputNumber
                size="small"
                min={1}
                precision={0}
                prefix={<Text type="secondary">min count</Text>}
                value={anchor.binding.min_count}
                aria-label={`${definition.key} binding min count`}
                onChange={(min_count) =>
                  updateAnchor({
                    ...anchor,
                    binding: dropUndefined({
                      ...anchor.binding!,
                      min_count: min_count ?? undefined,
                    }),
                  })
                }
              />
            )}
            {anchor.binding && (
              <Checkbox
                checked={anchor.binding.every ?? false}
                aria-label={`${definition.key} binding every`}
                onChange={(event) =>
                  updateAnchor({
                    ...anchor,
                    binding: {
                      slot: anchor.binding!.slot,
                      ...(event.target.checked ? { every: true } : {}),
                    },
                  })
                }
              >
                every
              </Checkbox>
            )}
          </Space>
        )}

        {(anchor.type === AnchorType.QuestBoard ||
          anchor.type === AnchorType.LampPost ||
          anchor.type === AnchorType.HealingShrine ||
          anchor.type === AnchorType.Lever ||
          anchor.type === AnchorType.SacrificeShrine) && (
          <Space wrap>
            <Text strong>model</Text>
            <Input
              size="small"
              style={{ width: 200 }}
              value={anchor.model}
              aria-label={`${definition.key} ${
                anchor.type === AnchorType.QuestBoard
                  ? "quest board"
                  : anchor.type === AnchorType.LampPost
                    ? "lamp post"
                    : anchor.type === AnchorType.SacrificeShrine
                      ? "sacrifice shrine"
                      : anchor.type === AnchorType.Lever
                        ? "lever"
                        : "shrine"
              } model`}
              onChange={(event) =>
                updateAnchor({ ...anchor, model: event.target.value })
              }
            />
            {anchor.type === AnchorType.HealingShrine && (
              <>
                <Text strong>price</Text>
                <InputNumber
                  size="small"
                  min={1}
                  precision={0}
                  value={anchor.price}
                  aria-label={`${definition.key} shrine price`}
                  onChange={(price) =>
                    updateAnchor({ ...anchor, price: price ?? 1 })
                  }
                />
              </>
            )}
          </Space>
        )}

        {/* Every anchor that is a thing on the ground can have a solid foot */}
        {anchor.type !== AnchorType.SpawnPoint && anchor.type !== AnchorType.Portal && (
          <Space wrap>
            <Text strong>body</Text>
            <InputNumber
              size="small"
              min={0.1}
              step={0.1}
              placeholder="not solid"
              value={anchor.body}
              aria-label={`${definition.key} ${BODY_LABELS[anchor.type]} body`}
              onChange={(body) => updateAnchor(dropUndefined({ ...anchor, body: body ?? undefined }))}
            />
          </Space>
        )}

        {anchor.type === AnchorType.Chest && (
          <ChestFields anchor={anchor} onChange={updateAnchor} />
        )}

        {anchor.type === AnchorType.Merchant && (
          <MerchantFields anchor={anchor} onChange={updateAnchor} />
        )}

        {anchor.type === AnchorType.Zone && (
          <Space direction="vertical" style={{ width: "100%" }}>
            <Space wrap>
              <Text strong>radius</Text>
              <InputNumber
                size="small"
                min={0.1}
                step={0.1}
                value={anchor.radius}
                aria-label={`${definition.key} zone radius`}
                onChange={(radius) =>
                  updateAnchor({ ...anchor, radius: radius ?? 0.1 })
                }
              />
            </Space>
            <ColorInput
              label="color"
              value={anchor.color}
              onChange={(color) => updateAnchor({ ...anchor, color })}
            />
          </Space>
        )}
      </Space>
    </Card>
  );
};
