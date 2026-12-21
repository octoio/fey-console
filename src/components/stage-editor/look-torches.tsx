import { Button, Space } from "antd";
import { StageLook } from "@models/stage.types";
import { Choice, list, LookProps, Pair, Tuple } from "./look-fields";

type Torch = StageLook["torches"][number];
type Anchor = Torch["anchor"];
const anchors: Anchor[] = ["Portal", "Board", "Zone"];

function AddAnchor({ kind, add }: { kind: string; add: (anchor: Anchor) => void }) {
  return (
    <Space wrap>
      {anchors.map((anchor) => (
        <Button key={anchor} size="small" onClick={() => add(anchor)}>
          Add {anchor} {kind}
        </Button>
      ))}
    </Space>
  );
}

function TorchGroup({
  group,
  index,
  update,
  remove,
}: {
  group: Torch;
  index: number;
  update: (next: Torch) => void;
  remove: () => void;
}) {
  const offsets = list(group?.offsets);
  const number = index + 1;
  return (
    <Space direction="vertical">
      <Space wrap>
        <Choice
          label={`Torch ${number} anchor`}
          options={anchors}
          value={group?.anchor}
          onChange={(anchor) => anchor && update({ ...group, anchor })}
        />
        <Button size="small" danger onClick={remove}>
          Remove torch {number}
        </Button>
      </Space>
      {offsets.map((offset, i) => (
        <Space key={i} wrap>
          <Tuple
            label={`Torch ${number} offset ${i + 1}`}
            value={offset}
            axes={["X", "Z"]}
            onChange={(next: Pair) =>
              update({ ...group, offsets: offsets.map((old, j) => (i === j ? next : old)) })
            }
          />
          <Button
            size="small"
            onClick={() => update({ ...group, offsets: offsets.filter((_, j) => i !== j) })}
          >
            Remove torch {number} offset {i + 1}
          </Button>
        </Space>
      ))}
      <Button size="small" onClick={() => update({ ...group, offsets: [...offsets, [0, 0]] })}>
        Add offset to torch {number}
      </Button>
    </Space>
  );
}

function Brazier({ look: { brazier }, set }: LookProps) {
  if (brazier == null) {
    return (
      <AddAnchor kind="brazier" add={(anchor) => set({ brazier: { anchors: [anchor], offset: [0, 0] } })} />
    );
  }
  const current = list(brazier.anchors);
  const change = (next: Anchor[]) => set({ brazier: { ...brazier, anchors: next } });
  return (
    <Space direction="vertical">
      <Tuple
        label="Brazier offset"
        axes={["X", "Z"]}
        value={brazier.offset}
        onChange={(offset: Pair) => set({ brazier: { ...brazier, offset } })}
      />
      {current.map((value, i) => (
        <Space key={i} wrap>
          <Choice
            label={`Brazier anchor ${i + 1}`}
            options={anchors}
            value={value}
            onChange={(anchor) => anchor && change(current.map((old, j) => (i === j ? anchor : old)))}
          />
          <Button size="small" onClick={() => change(current.filter((_, j) => i !== j))}>
            Remove brazier anchor {i + 1}
          </Button>
        </Space>
      ))}
      <AddAnchor kind="anchor" add={(anchor) => change([...current, anchor])} />
      <Button size="small" danger onClick={() => set({ brazier: undefined })}>
        Remove brazier
      </Button>
    </Space>
  );
}

export function Torches({ look, set }: LookProps) {
  const torches = list(look.torches);
  return (
    <Space direction="vertical" size="middle">
      {torches.map((group, i) => (
        <TorchGroup
          key={i}
          group={group}
          index={i}
          update={(next) => set({ torches: torches.map((old, j) => (i === j ? next : old)) })}
          remove={() => set({ torches: torches.filter((_, j) => i !== j) })}
        />
      ))}
      <AddAnchor kind="torch" add={(anchor) => set({ torches: [...torches, { anchor, offsets: [] }] })} />
      <Brazier look={look} set={set} />
    </Space>
  );
}
