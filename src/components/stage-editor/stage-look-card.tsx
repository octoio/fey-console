import { Button, Card, Collapse, Space } from "antd";
import { useState } from "react";
import { withField } from "@components/properties-editor/fields";
import { StageLook } from "@models/stage.types";
import { Choice, LookProps } from "./look-fields";
import { backdrops, Dressing, GrassWater, LookGround, paints } from "./look-ground";
import { Lighting, newLight } from "./look-lighting";
import { Torches } from "./look-torches";

function CreateLook({ create }: { create: (look: StageLook) => void }) {
  const [adding, setAdding] = useState(false);
  const [paint, setPaint] = useState<StageLook["paint"]>();
  const [backdrop, setBackdrop] = useState<StageLook["backdrop"]>();
  if (!adding) return <Button onClick={() => setAdding(true)}>Add stage look</Button>;
  return (
    <Space wrap>
      <Choice label="Paint" options={paints} value={paint} onChange={setPaint} />
      <Choice label="Backdrop" options={backdrops} value={backdrop} onChange={setBackdrop} />
      <Button
        disabled={!paint || !backdrop}
        onClick={() => {
          if (paint && backdrop) create({ paint, backdrop, light: newLight(), torches: [] });
        }}
      >
        Create look
      </Button>
      <Button onClick={() => setAdding(false)}>Cancel</Button>
    </Space>
  );
}

export function StageLookCard({
  look,
  onChange,
}: {
  look?: StageLook | null;
  onChange: (look?: StageLook) => void;
}) {
  const props: LookProps | undefined =
    look == null
      ? undefined
      : {
          look,
          set: (patch) => onChange(withField(look, patch)),
        };
  return (
    <Card
      size="small"
      title="Stage look"
      extra={
        props && (
          <Button size="small" danger onClick={() => onChange()}>
            Remove stage look
          </Button>
        )
      }
    >
      {props ? (
        <Collapse
          size="small"
          items={[
            { key: "ground", label: "Ground and steps", children: <LookGround {...props} /> },
            { key: "light", label: "Lighting", children: <Lighting {...props} /> },
            { key: "water", label: "Grass and water", children: <GrassWater {...props} /> },
            { key: "dress", label: "Dressing", children: <Dressing {...props} /> },
            { key: "torches", label: "Torches and brazier", children: <Torches {...props} /> },
          ]}
        />
      ) : (
        <CreateLook create={onChange} />
      )}
    </Card>
  );
}
