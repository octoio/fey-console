import { Alert, Button, Space, Typography } from "antd";
import { AudioField } from "@components/common/audio-field";
import { EntityReferenceSelect } from "@components/common/entity-reference-select";
import { KindSound, Sound, kindSoundsProblem } from "@models/audio.types";
import { EntityType } from "@models/common.types";
import { ALL_DAMAGE_KINDS } from "@models/effect.types";
import { FlagField, SelectField, withField } from "./fields";

// The layers by damage kind; the last one removed, the key leaves the JSON
function KindSounds({ layers = [], onChange }: {
  layers?: KindSound[];
  onChange: (layers: KindSound[] | undefined) => void;
}) {
  const set = (next: KindSound[]) => onChange(next.length ? next : undefined);
  const free = ALL_DAMAGE_KINDS.filter((kind) => !layers.some((layer) => layer.kind === kind));
  return (
    <Space direction="vertical">
      {layers.map((layer, index) => {
        const change = (patch: Partial<KindSound>) =>
          set(layers.map((l, i) => (i === index ? { ...l, ...patch } : l)));
        return (
          <Space wrap key={index}>
            <SelectField label={`layer ${index + 1} kind`} value={layer.kind} options={ALL_DAMAGE_KINDS}
              onChange={(kind) => kind && change({ kind })} />
            <EntityReferenceSelect entityType={EntityType.Sound} value={layer.sound?.key}
              placeholder={`layer ${index + 1} sound`} onChange={(sound) => change({ sound })} />
            <Button size="small" danger onClick={() => set(layers.filter((_, i) => i !== index))}>
              {`Remove layer ${index + 1}`}
            </Button>
          </Space>
        );
      })}
      {free.length > 0 && (
        <Button size="small" onClick={() => set([...layers, {
          kind: free[0],
          sound: { id: "", key: "", owner: "Octoio", type: EntityType.Sound, version: 1 },
        }])}>
          Add kind layer
        </Button>
      )}
    </Space>
  );
}

export function SoundForm({ entity, onChange }: { entity: Sound; onChange: (sound: Sound) => void }) {
  const problem = kindSoundsProblem(entity);
  return (
    <Space direction="vertical">
      <AudioField field="family" label="Sound family" value={entity.family}
        onChange={(family) => onChange(withField(entity, { family }))} />
      <Typography.Text type="secondary">
        Family defaults to Event.
      </Typography.Text>
      <FlagField label="suppress generic" value={entity.suppress_generic}
        onChange={(suppress_generic) => onChange(withField(entity, { suppress_generic }))} />
      <KindSounds layers={entity.kind_sounds}
        onChange={(kind_sounds) => onChange(withField(entity, { kind_sounds }))} />
      {problem && <Alert type="error" showIcon message={problem} />}
    </Space>
  );
}
