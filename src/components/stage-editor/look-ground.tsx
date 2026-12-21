import { Button, Checkbox, Space } from "antd";
import { ALL_STAGE_THEMES, StageLook } from "@models/stage.types";
import {
  Choice,
  Colour,
  fieldLabel,
  list,
  LookProps,
  OptionalBlock,
  Pair,
  Scalar,
  Tuple,
} from "./look-fields";

export const paints = ["Grass", "Mire", "Channel", "Slab"] as const;
export const backdrops = ["Grass", "Stone", "Mire"] as const;
const steps = ["Grass", "Stone", "SewerStone", "Water", "SewerWater"] as const;

export function LookGround({ look, set }: LookProps) {
  return (
    <Space wrap>
      <Choice label="Paint" value={look.paint} options={paints} onChange={(paint) => set({ paint })} />
      <Choice
        label="Backdrop"
        value={look.backdrop}
        options={backdrops}
        onChange={(backdrop) => set({ backdrop })}
      />
      <Choice
        label="Pack parent"
        value={look.pack_parent}
        options={ALL_STAGE_THEMES}
        allowClear
        onChange={(pack_parent) => set({ pack_parent })}
      />
      <Choice
        label="Dry step"
        value={look.dry_step}
        options={steps}
        allowClear
        onChange={(dry_step) => set({ dry_step })}
      />
      <Choice
        label="Water step"
        value={look.water_step}
        options={steps}
        allowClear
        onChange={(water_step) => set({ water_step })}
      />
      <Scalar label="Wade depth" value={look.wade_depth} onChange={(wade_depth) => set({ wade_depth })} />
    </Space>
  );
}

type Water = NonNullable<StageLook["water"]>;
const newWater = (): Water => ({
  deep_a: [0, 0, 0],
  deep_b: [0, 0, 0],
  sheen: [0, 0, 0],
  sheen_strength: 0,
  shallows: [0, 0, 0],
  flow: [0, 0],
  stretch: 1,
  ripple_mix: 0,
  crest: 0,
  trough: 0,
  shore_strength: 0,
});

export function GrassWater({ look, set }: LookProps) {
  return (
    <Space direction="vertical">
      <OptionalBlock<Colour[]>
        name="grass"
        value={look.grass}
        create={() => [
          [0, 0, 0],
          [0, 0, 0],
          [0, 0, 0],
        ]}
        onChange={(grass) => set({ grass })}
      >
        {(grass, change) => (
          <Space direction="vertical">
            {list(grass).map((colour, i) => (
              <Space key={i}>
                <Tuple
                  label={`Grass ${i + 1}`}
                  value={colour}
                  onChange={(next) => change(grass.map((old, j) => (i === j ? next : old)))}
                />
                {grass.length > 3 && (
                  <Button size="small" onClick={() => change(grass.filter((_, j) => i !== j))}>
                    Remove colour {i + 1}
                  </Button>
                )}
              </Space>
            ))}
            {list(grass).length < 3 && (
              <Button size="small" onClick={() => change([...list(grass), [0, 0, 0]])}>
                Add grass colour
              </Button>
            )}
          </Space>
        )}
      </OptionalBlock>
      <OptionalBlock name="water" value={look.water} create={newWater} onChange={(water) => set({ water })}>
        {(water, change) => (
          <Space direction="vertical">
            {(["deep_a", "deep_b", "sheen", "shallows"] as const).map((key) => (
              <Tuple
                key={key}
                label={{ deep_a: "Deep A", deep_b: "Deep B", sheen: "Sheen", shallows: "Shallows" }[key]}
                value={water[key]}
                onChange={(next) => change({ ...water, [key]: next })}
              />
            ))}
            <Tuple
              label="Flow"
              axes={["X", "Z"]}
              value={water.flow}
              onChange={(flow: Pair) => change({ ...water, flow })}
            />
            <Space wrap>
              {(
                ["sheen_strength", "stretch", "ripple_mix", "crest", "trough", "shore_strength"] as const
              ).map((key) => (
                <Scalar
                  key={key}
                  label={fieldLabel(key)}
                  value={water[key]}
                  onChange={(n) => change({ ...water, [key]: n ?? 0 })}
                />
              ))}
            </Space>
          </Space>
        )}
      </OptionalBlock>
    </Space>
  );
}

export function Dressing({ look, set }: LookProps) {
  return (
    <OptionalBlock
      name="dress"
      value={look.dress}
      create={() => ({
        rock_shell: false,
        slab_floor: false,
        door_frames: false,
        channel_dress: false,
        growth: false,
      })}
      onChange={(dress) => set({ dress })}
    >
      {(dress, change) => (
        <Space wrap>
          {(["rock_shell", "slab_floor", "door_frames", "channel_dress", "growth"] as const).map((key) => (
            <Checkbox
              key={key}
              checked={dress[key] === true}
              onChange={(e) => change({ ...dress, [key]: e.target.checked })}
            >
              {fieldLabel(key)}
            </Checkbox>
          ))}
        </Space>
      )}
    </OptionalBlock>
  );
}
