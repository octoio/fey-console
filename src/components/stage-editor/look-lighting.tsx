import { Button, Checkbox, Space } from "antd";
import { FlagField, withField } from "@components/properties-editor/fields";
import { StageLook } from "@models/stage.types";
import { fieldLabel, LookProps, OptionalBlock, Pair, Scalar, Tuple } from "./look-fields";

type Light = StageLook["light"];

export const newLight = (): Light => ({
  moon: 0,
  ambient: 0,
  lamps: 0,
  moon_colour: [0, 0, 0],
  ambient_colour: [0, 0, 0],
  sky: [0, 0, 0],
  fog: [0, 0],
  sun: [0, 0],
  dark: false,
  lantern: false,
  outside: false,
  indoor: false,
});

export function Lighting({ look, set }: LookProps) {
  const light = look.light;
  const edit = (patch: Partial<Light>) => set({ light: withField(light, patch) });
  if (light == null) {
    return (
      <Button size="small" onClick={() => set({ light: newLight() })}>
        Add lighting
      </Button>
    );
  }
  return (
    <Space direction="vertical">
      <Space wrap>
        {(["moon", "ambient", "lamps"] as const).map((key) => (
          <Scalar
            key={key}
            label={fieldLabel(key)}
            value={light[key]}
            onChange={(n) => edit({ [key]: n ?? 0 })}
          />
        ))}
      </Space>
      <Tuple
        label="Moon colour"
        value={light.moon_colour}
        onChange={(moon_colour) => edit({ moon_colour })}
      />
      <Tuple
        label="Ambient colour"
        value={light.ambient_colour}
        onChange={(ambient_colour) => edit({ ambient_colour })}
      />
      <Tuple label="Sky" value={light.sky} onChange={(sky) => edit({ sky })} />
      <Tuple label="Fog" axes={["Near", "Far"]} value={light.fog} onChange={(fog: Pair) => edit({ fog })} />
      <Tuple
        label="Sun"
        axes={["Elevation", "Rotation"]}
        value={light.sun}
        onChange={(sun: Pair) => edit({ sun })}
      />
      <Space wrap>
        {(["dark", "lantern", "outside", "indoor"] as const).map((key) => (
          <Checkbox
            key={key}
            checked={light[key] === true}
            onChange={(e) => edit({ [key]: e.target.checked })}
          >
            {fieldLabel(key)}
          </Checkbox>
        ))}
        <FlagField
          label="Daylight reference"
          value={light.tone_reference === true}
          onChange={(tone_reference) => edit({ tone_reference })}
        />
      </Space>
      <OptionalBlock<NonNullable<Light["vault"]>>
        name="vault"
        value={light.vault}
        create={() => ({
          fill_intensity: 0,
          fill_height: 0,
          fill_reach: 0,
          rock_self_lit: 0,
          stone: [0, 0, 0],
        })}
        onChange={(vault) => edit({ vault })}
      >
        {(vault, change) => (
          <Space wrap>
            {(["fill_intensity", "fill_height", "fill_reach", "rock_self_lit"] as const).map((key) => (
              <Scalar
                key={key}
                label={fieldLabel(key)}
                value={vault[key]}
                onChange={(n) => change({ ...vault, [key]: n ?? 0 })}
              />
            ))}
            <Tuple label="Stone" value={vault.stone} onChange={(stone) => change({ ...vault, stone })} />
          </Space>
        )}
      </OptionalBlock>
    </Space>
  );
}
