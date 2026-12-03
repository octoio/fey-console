import { EntityReference } from "./common.types";

// Spawn types (spawn.atd)
export interface Spawn {
  spawn_count: number; // min 1
  character: EntityReference; // Character
  anchor: EntityReference; // Anchor
  target_adventurer_on_spawn: boolean;
  /** Tier adds join this spawn and spend the quest's carry. */
  tier_adds?: boolean;
  tier_companions?: TierCompanion[];
  /** The spawned monsters go for the nearest living character of this definition (not with target_adventurer_on_spawn). */
  assault?: EntityReference; // Character
}

export interface TierCompanion {
  tier: EntityReference;
  character: EntityReference;
  count: number;
  health_factor?: number;
}
