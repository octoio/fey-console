import { EntityReference } from "./common.types";
import type { DamageKind } from "./effect.types";

export type AudioClip = {
  path: string; // audio/*.mp3
  /** Multiplied into the volume of the sound that plays it. */
  relative_volume: number;
};

/** What a sound adds when the skill that plays it is of this damage kind. */
export type KindSound = {
  kind: DamageKind;
  sound: EntityReference; // Sound
};

export type Sound = {
  family?: AudioChoice<"family"> | null;
  /** true: skip only the generic fallback when another event plays the sound. Absent = false. */
  suppress_generic?: boolean;
  audio_references: EntityReference[]; // AudioClip, min 1
  /** 0 for 2D, 1 for full 3D spatial. */
  spatial_blend: number;
  volume: number;
  /** The pack sample base the client plays for this sound; absent = the client's own sound for the key. */
  pack_sample?: string;
  /** Layers heard with this sound, at most one per damage kind; absent: the sound alone (never an empty list). */
  kind_sounds?: KindSound[];
};

/** As fey-data's distinct_kind_sounds, and each layer names its sound. */
export function kindSoundsProblem({ kind_sounds }: Sound) {
  if (kind_sounds == null) return;
  const kinds = new Set(kind_sounds.map((layer) => layer.kind));
  if (!kind_sounds.length || kinds.size !== kind_sounds.length) return "kind_sounds takes one layer for a damage kind, at least one.";
  if (kind_sounds.some((layer) => !layer.sound?.key)) return "Every layer of kind_sounds names a sound.";
}

export type SoundEntityDefinition = EntityReference & { entity: Sound };

export const audioChoices = {
  family: ["Hit", "Vocal", "Event"],
  step_body: ["Light", "Heavy", "Slime", "Skeleton"],
  music_scene: ["Explore", "Village"],
} as const;

export type AudioChoice<K extends keyof typeof audioChoices> = typeof audioChoices[K][number];

export function audioProblem(key: keyof typeof audioChoices, value: unknown) {
  const choices = audioChoices[key];
  if (value != null && !choices.some((choice) => choice === value))
    return `${key} must be one of ${choices.join(", ")} or null.`;
}
