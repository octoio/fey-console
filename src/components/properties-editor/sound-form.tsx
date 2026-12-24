import { Space, Typography } from "antd";
import { AudioField } from "@components/common/audio-field";
import { Sound } from "@models/audio.types";
import { withField } from "./fields";

export function SoundForm({ entity, onChange }: { entity: Sound; onChange: (sound: Sound) => void }) {
  return (
    <Space direction="vertical">
      <AudioField field="family" label="Sound family" value={entity.family}
        onChange={(family) => onChange(withField(entity, { family }))} />
      <Typography.Text type="secondary">
        Family defaults to Event.
      </Typography.Text>
    </Space>
  );
}
