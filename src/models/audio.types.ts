import { EntityReference } from "./common.types";

export type AudioClip = {
  path: string; // audio/*.mp3
  /** Multiplied into the volume of the sound that plays it. */
  relative_volume: number;
};

export type Sound = {
  family?: AudioChoice<"family"> | null;
  suppress_generic?: AudioChoice<"suppress_generic"> | null;
  audio_references: EntityReference[]; // AudioClip, min 1
  /** 0 for 2D, 1 for full 3D spatial. */
  spatial_blend: number;
  volume: number;
  /** The pack sample base the client plays for this sound; absent = the client's own sound for the key. */
  pack_sample?: string;
};

export type SoundEntityDefinition = EntityReference & { entity: Sound };

export const audioChoices = {
  family: ["Hit", "Vocal", "Event"],
  suppress_generic: [true, false],
  step_body: ["Light", "Heavy", "Slime", "Skeleton"],
  music_scene: ["Explore", "Village"],
} as const;

export type AudioChoice<K extends keyof typeof audioChoices> = typeof audioChoices[K][number];

export function audioProblem(key: keyof typeof audioChoices, value: unknown) {
  const choices = audioChoices[key];
  if (value != null && !choices.some((choice) => choice === value))
    return `${key} must be one of ${choices.join(", ")} or null.`;
}
