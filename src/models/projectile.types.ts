import { EntityReference, Metadata, Vector3 } from "./common.types";
import { HitEffect, StatusEffect } from "./effect.types";
import { ProjectileVfx } from "./vfx.types";

export type ProjectileType = "Homing" | "Straight" | "Arc" | "Beam" | "Closing";

export const ALL_PROJECTILE_TYPES: ProjectileType[] = [
  "Homing",
  "Straight",
  "Arc",
  "Beam",
  "Closing",
];

export type ProjectileModelType = "Pebble" | "Fireball";

export interface ProjectileModel {
  // Using Unity prefabs for now; will switch to Sandbox .glb models in the future
  type: ProjectileModelType;
}

export type ProjectileImpactType = "Hit" | "Status";

export interface ProjectileImpactHit {
  type: "Hit";
  hit_effect: HitEffect;
}

export interface ProjectileImpactStatus {
  type: "Status";
  status_effect: StatusEffect;
}

/** What every kind has; the kinds that fly (all but the beam and the closing walls) add a `lifetime`. */
export interface ProjectileBase {
  metadata: Metadata;
  type: ProjectileType;
  model: ProjectileModel;
  spawn_offset: Vector3;
  max_hit_count: number;
  on_impact: (ProjectileImpactHit | ProjectileImpactStatus)[];
  on_end: (ProjectileImpactHit | ProjectileImpactStatus)[];
  /** body rides the projectile, trail streams behind it, impact plays where it lands; presentation only. */
  vfx?: ProjectileVfx;
}

export interface Projectile extends ProjectileBase {
  lifetime: number;
}

export interface ProjectileHoming extends Projectile {
  type: "Homing";
  speed: number;
  rotation_speed: number;
  /** The size of the shot for collisions, in metres (fey-rs H204 of #565). */
  radius: number;
}

/** A skillshot: flies the aimed line, hits the first `max_hit_count` bodies, ends at `max_range`. */
export interface ProjectileStraight extends Projectile {
  type: "Straight";
  speed: number;
  max_range: number;
  radius: number;
  /** Each threshold reached at launch adds one distinct target; rising levels. */
  extra_hits_from_levels?: number[];
  pair_shock?: { radius: number; impact: (ProjectileImpactHit | ProjectileImpactStatus)[] };
}

/** A lob: lands on the aimed ground point after `flight_time`, hitting everyone within `radius`. */
export interface ProjectileArc extends Projectile {
  type: "Arc";
  flight_time: number;
  max_range: number;
  radius: number;
  arc_height: number;
  /** Played where the shot lands, in place of the general impact. */
  land_sound?: EntityReference;
}

/** The line of a channelled skill: the skill's `channel` pulses, steers, pays for and ends it, so it has no lifetime. */
export interface ProjectileBeam extends ProjectileBase {
  type: "Beam";
  range: number;
  width: number;
  /** A cone instead of a line: this many degrees wide from the caster, `range` metres deep; `width` is not used. */
  angle?: number;
  /** true: what its caster called to its side and touches it is gone, and so is a shelter it touches. */
  melts?: boolean;
}

/** A ring round the caster that draws in from `from` to `until` metres over its channel; it ends with it, so no `on_end`. */
export interface ProjectileClosing extends Omit<ProjectileBase, "on_end"> {
  type: "Closing";
  from: number;
  until: number; // below `from`
  width: number;
  /** Degrees of the ring left open around the way the cast was aimed (1..359). */
  gap: number;
  /** true: what its caster called to its side and touches it is gone, and so is a shelter it touches. */
  melts?: boolean;
}

export type ProjectileEntity =
  | ProjectileHoming
  | ProjectileStraight
  | ProjectileArc
  | ProjectileBeam
  | ProjectileClosing;

const baseProjectile = (): Omit<ProjectileBase, "type"> => ({
  metadata: { title: "", description: "" },
  model: { type: "Fireball" },
  spawn_offset: { x: 0, y: 0, z: 0 },
  max_hit_count: 1,
  on_impact: [],
  on_end: [],
});

/** A valid starting point for each projectile kind (the validators of fey-data hold). */
export function createDefaultProjectile(
  type: ProjectileType,
): ProjectileEntity {
  const base = baseProjectile();
  switch (type) {
    case "Homing":
      return { ...base, type, lifetime: 5, speed: 10, rotation_speed: 180, radius: 0.25 };
    case "Straight":
      return {
        ...base,
        type,
        lifetime: 5,
        speed: 20,
        max_range: 15,
        radius: 0.3,
      };
    case "Arc":
      return {
        ...base,
        type,
        lifetime: 5,
        flight_time: 1,
        max_range: 12,
        radius: 2,
        arc_height: 3,
      };
    case "Beam":
      return {
        ...base,
        type,
        range: 10,
        width: 0.8,
      };
    case "Closing": {
      const { metadata, model, spawn_offset, max_hit_count, on_impact } = base;
      return { metadata, model, spawn_offset, max_hit_count, on_impact, type, from: 8, until: 2, width: 1, gap: 60 };
    }
  }
}
