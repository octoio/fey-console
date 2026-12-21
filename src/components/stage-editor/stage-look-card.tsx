import { Alert, Button, Card, Collapse, Space, Typography } from "antd";
import { useState } from "react";
import { withField } from "@components/properties-editor/fields";
import { backdrops, paints, StageLook } from "@models/stage.types";
import { Choice, LookProps } from "./look-fields";
import { Dressing, GrassWater, LookGround } from "./look-ground";
import { Lighting, newLight } from "./look-lighting";
import { Torches } from "./look-torches";

type Sources = Map<string, StageLook["light"]>;
const manual = "Manual lighting";

function CreateLook({
  create,
  loadSources,
}: {
  create: (look: StageLook) => void;
  loadSources: () => Promise<Sources>;
}) {
  const [loading, setLoading] = useState(false);
  const [sources, setSources] = useState<Sources>();
  const [source, setSource] = useState<string>();
  const [paint, setPaint] = useState<StageLook["paint"]>();
  const [backdrop, setBackdrop] = useState<StageLook["backdrop"]>();
  if (!sources) {
    return (
      <Button
        loading={loading}
        onClick={async () => {
          setLoading(true);
          setSources(await loadSources());
          setLoading(false);
        }}
      >
        Add stage look
      </Button>
    );
  }
  const light = source === manual ? newLight() : source && sources.get(source);
  return (
    <Space wrap>
      <Choice label="Paint" options={paints} value={paint} onChange={setPaint} />
      <Choice label="Backdrop" options={backdrops} value={backdrop} onChange={setBackdrop} />
      <Choice
        label="Lighting source"
        options={[...Array.from(sources.keys()).sort(), manual]}
        value={source}
        onChange={setSource}
      />
      {!sources.size && <Typography.Text>No usable lighting found in this folder.</Typography.Text>}
      {source === manual && (
        <Alert
          type="warning"
          showIcon
          message="Manual lighting starts blank. Set the intensity, colour, sun elevation and fog before saving."
        />
      )}
      <Button
        disabled={!paint || !backdrop || !light}
        onClick={() => {
          if (paint && backdrop && light) create({ paint, backdrop, light, torches: [] });
        }}
      >
        Create look
      </Button>
      <Button
        onClick={() => {
          setSources(undefined);
          setSource(undefined);
          setPaint(undefined);
          setBackdrop(undefined);
        }}
      >
        Cancel
      </Button>
    </Space>
  );
}

export function StageLookCard({
  look,
  loadSources,
  onChange,
}: {
  look?: StageLook | null;
  loadSources: () => Promise<Sources>;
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
        <CreateLook create={onChange} loadSources={loadSources} />
      )}
    </Card>
  );
}
