import { Button, Checkbox, Space } from "antd";
import { ALL_STAGE_THEMES, backdrops, paints, PourRing, pourShares, StageLook, steps } from "@models/stage.types";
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

type Dress = NonNullable<StageLook["dress"]>;
type Tint = NonNullable<StageLook["tint"]>;
const newRing = (): PourRing => ({
  within: 1,
  cover: 0,
  sheet: 0,
  drip: 0,
  torch: 0,
  pool: 0,
  candles: 0,
  floors: [1, 0, 0, 0],
});
const replaced = <T,>(items: T[], i: number, next: T) => items.map((old, j) => (i === j ? next : old));

function Pour({ dress, change }: { dress: Dress; change: (dress: Dress) => void }) {
  return (
    <OptionalBlock<PourRing[]>
      name="pour"
      value={dress.pour}
      create={() => [newRing()]}
      onChange={(pour) => change({ ...dress, pour })}
    >
      {(pour, set) => (
        <Space direction="vertical">
          {list(pour).map((ring, i) => (
            <Space key={i} wrap>
              {pourShares.map((key) => (
                <Scalar
                  key={key}
                  label={`Ring ${i + 1} ${key}`}
                  value={ring[key]}
                  onChange={(n) => set(replaced(pour, i, { ...ring, [key]: n ?? 0 }))}
                />
              ))}
              {list(ring.floors).map((weight, k) => (
                <Scalar
                  key={k}
                  label={`Ring ${i + 1} floor ${k + 1}`}
                  value={weight}
                  onChange={(n) => set(replaced(pour, i, { ...ring, floors: replaced(ring.floors, k, n ?? 0) }))}
                />
              ))}
              <Button size="small" onClick={() => set(pour.filter((_, j) => i !== j))}>
                Remove ring {i + 1}
              </Button>
            </Space>
          ))}
          <Button size="small" onClick={() => set([...list(pour), newRing()])}>
            Add ring
          </Button>
        </Space>
      )}
    </OptionalBlock>
  );
}

function TintBlock({ look, set }: LookProps) {
  return (
    <OptionalBlock<Tint>
      name="tint"
      value={look.tint}
      create={() => ({ swatches: [] })}
      onChange={(tint) => set({ tint })}
    >
      {(tint, change) => (
        <Space direction="vertical">
          {list(tint.swatches).map((colour, i) => (
            <Space key={i}>
              <Tuple
                label={`Swatch ${i + 1}`}
                value={colour}
                onChange={(next) => change({ ...tint, swatches: replaced(tint.swatches, i, next) })}
              />
              <Button
                size="small"
                onClick={() => change({ ...tint, swatches: tint.swatches.filter((_, j) => i !== j) })}
              >
                Remove swatch {i + 1}
              </Button>
            </Space>
          ))}
          <Button size="small" onClick={() => change({ ...tint, swatches: [...list(tint.swatches), [0, 0, 0]] })}>
            Add swatch
          </Button>
          {(["fill", "lantern"] as const).map((key) => (
            <OptionalBlock<Colour>
              key={key}
              name={`${key} light`}
              value={tint[key]}
              create={() => [1, 1, 1]}
              onChange={(next) => change({ ...tint, [key]: next })}
            >
              {(colour, edit) => <Tuple label={`${fieldLabel(key)} light`} value={colour} onChange={edit} />}
            </OptionalBlock>
          ))}
          <OptionalBlock<NonNullable<Tint["fire"]>>
            name="fire"
            value={tint.fire}
            create={() => ({ edge: [1, 1, 1], heart: [1, 1, 1], light: [1, 1, 1] })}
            onChange={(fire) => change({ ...tint, fire })}
          >
            {(fire, edit) => (
              <Space direction="vertical">
                {(["edge", "heart", "light"] as const).map((key) => (
                  <Tuple
                    key={key}
                    label={`Fire ${key}`}
                    value={fire[key]}
                    onChange={(next) => edit({ ...fire, [key]: next })}
                  />
                ))}
              </Space>
            )}
          </OptionalBlock>
        </Space>
      )}
    </OptionalBlock>
  );
}

export function Dressing({ look, set }: LookProps) {
  return (
    <Space direction="vertical">
      <OptionalBlock
        name="dress"
        value={look.dress}
        create={(): Dress => ({
          rock_shell: false,
          slab_floor: false,
          door_frames: false,
          channel_dress: false,
        })}
        onChange={(dress) => set({ dress })}
      >
        {(dress, change) => (
          <Space direction="vertical">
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
            <Pour dress={dress} change={change} />
          </Space>
        )}
      </OptionalBlock>
      <TintBlock look={look} set={set} />
    </Space>
  );
}
