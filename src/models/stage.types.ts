import { EntityReference, Metadata } from "./common.types";
import { GeneratorSpec, GroundEffect } from "./generator.types";
import type { AudioChoice } from "./audio.types";

// Obstacle (stage.atd): solid level geometry. The kind is presentation only; the shape decides
// the collision. A circle uses radius; a box uses half_x / half_z (and yaw in degrees).
export enum ObstacleKind {
  Rock = "Rock",
  Tree = "Tree",
  Wall = "Wall",
  Pillar = "Pillar",
  Water = "Water",
  Ruin = "Ruin",
  Crate = "Crate",
  Bush = "Bush",
}

export enum ObstacleShape {
  Circle = "Circle",
  Box = "Box",
}

// The look a stage is drawn with (stage.atd `stage_theme`): ground, light, props and sounds. Every
// stage names one.
export enum StageTheme {
  Forest = "Forest",
  Village = "Village",
  Farm = "Farm",
  Crypt = "Crypt",
  Swamp = "Swamp",
  Sewer = "Sewer",
  Maze = "Maze",
}

type Colour = [number, number, number];
type Pair = [number, number];
export const paints = ["Grass", "Mire", "Channel", "Slab"] as const;
export const backdrops = ["Grass", "Stone", "Mire"] as const;
export const steps = ["Grass", "Stone", "SewerStone", "Water", "SewerWater"] as const;
export const lightAnchors = ["Portal", "Board", "Zone"] as const;
type LightAnchor = typeof lightAnchors[number];
type StepSurface = typeof steps[number];

export interface DrainWarning {
  sounds: {
    sound: EntityReference;
    offset_ticks: number[];
    gain: number;
    pitched?: boolean;
  }[];
  eye_rows: number;
  eye_columns: number;
  notice: string;
  notice_gap_ticks: number;
}

/** A ring of the pour: how far out it reaches (a share of the way from the centre to the edge), then
 * the shares of the walls and corners that take each thing, and the weights of the floor slabs. */
export interface PourRing {
  within: number;
  cover: number;
  sheet: number;
  drip: number;
  torch: number;
  pool: number;
  candles: number;
  floors: number[];
}

export const pourShares = ["within", "cover", "sheet", "drip", "torch", "pool", "candles"] as const;

/** Colours a stage brings of its own. */
export interface StageTint {
  swatches: Colour[];
  /** The light of its rooms in place of a torch's ember. */
  fill?: Colour | null;
  /** The light the party carries. */
  lantern?: Colour | null;
  /** What burns on the torches at its portals and boards in place of ember. */
  fire?: { edge: Colour; heart: Colour; light: Colour } | null;
}

// The gloom of a dark place: outside every lit post's light the hero sees less, level by level.
export interface Gloom {
  levels: number;
  gain_seconds: number;
  clear_seconds: number;
  sight_far: number;
  sight_near: number;
  sight_soft: number;
  shade_max: number;
  hide_shade: number;
}

export interface StageLook {
  drain_warning?: DrainWarning | null;
  music_scene?: AudioChoice<"music_scene"> | null;
  paint: typeof paints[number];
  backdrop: typeof backdrops[number];
  light: {
    tone_reference?: boolean | null;
    moon: number;
    ambient: number;
    lamps: number;
    moon_colour: Colour;
    ambient_colour: Colour;
    sky: Colour;
    fog: Pair;
    sun: Pair;
    dark: boolean;
    lantern: boolean;
    outside: boolean;
    indoor: boolean;
    vault?: {
      fill_intensity: number;
      fill_height: number;
      fill_reach: number;
      rock_self_lit: number;
      stone: Colour;
    } | null;
    gloom?: Gloom | null;
  };
  grass?: Colour[] | null;
  water?: {
    deep_a: Colour;
    deep_b: Colour;
    sheen: Colour;
    sheen_strength: number;
    shallows: Colour;
    flow: Pair;
    stretch: number;
    ripple_mix: number;
    crest: number;
    trough: number;
    shore_strength: number;
  } | null;
  dress?: {
    rock_shell: boolean;
    slab_floor: boolean;
    door_frames: boolean;
    channel_dress: boolean;
    growth?: boolean;
    /** Wax poured over the stage, more toward its centre: rings from the inner one out. */
    pour?: PourRing[] | null;
  } | null;
  tint?: StageTint | null;
  pack_parent?: StageTheme | null;
  dry_step?: StepSurface | null;
  water_step?: StepSurface | null;
  wade_depth?: number | null;
  torches: { anchor: LightAnchor; offsets: Pair[] }[];
  brazier?: { anchors: LightAnchor[]; offset: Pair } | null;
}

export const ALL_STAGE_THEMES: StageTheme[] = Object.values(StageTheme);

export const ALL_OBSTACLE_KINDS: ObstacleKind[] = Object.values(ObstacleKind);
export const ALL_OBSTACLE_SHAPES: ObstacleShape[] = Object.values(ObstacleShape);

export interface Obstacle {
  kind: ObstacleKind;
  shape: ObstacleShape;
  x: number;
  z: number;
  radius?: number; // Circle
  half_x?: number; // Box
  half_z?: number; // Box
  yaw?: number; // Box, degrees
  blocks_sight?: boolean; // default true
  prop?: string; // prop kind, model key or model id, resolved by the client catalog
}

// Non-colliding scenery named by prop kind, model key or model id.
export interface StageProp {
  prop: string;
  x: number;
  z: number;
  yaw?: number;
  scale?: number;
}

// Which ground a ground zone is. Water slows everyone inside it (unless the character swims);
// Boardwalk is walked like Dry with its own look and footstep sound; Road (a packed dirt road or yard),
// Tilled (a ploughed field) and Mud (trampled mud) are walked like Dry too and only change the painting and the sound.
// Paved (the stone flags of a bridge, a square or a yard) is walked exactly like Dry: it changes only how the ground
// is painted and how it sounds. Glyph (a glyph drawn across a maze's floor, fey-rs #541) is walked exactly like Dry
// and sounds like Paved: it changes only how the ground is painted; what it does is its zone's effects.
export enum GroundKind {
  Water = "Water",
  Dry = "Dry",
  Boardwalk = "Boardwalk",
  Road = "Road",
  Tilled = "Tilled",
  Mud = "Mud",
  Paved = "Paved",
  Glyph = "Glyph",
}

export const ALL_GROUND_KINDS: GroundKind[] = Object.values(GroundKind);

interface DeckRef {
  group: string;
  deck_id: string;
}

export type GroundSpan =
  | ["River", string]
  | ["Deck", DeckRef]
  | ["Bay", DeckRef & { positive: boolean; negative: boolean }];

// A patch of ground: a circle (radius) or an oriented box (half_x, half_z, yaw), like an obstacle.
// Where zones overlap the last one in the list wins; a point no zone covers is dry.
export interface GroundZone {
  span?: GroundSpan;
  kind: GroundKind;
  shape: ObstacleShape;
  x: number;
  z: number;
  radius?: number; // Circle
  half_x?: number; // Box
  half_z?: number; // Box
  yaw?: number; // Box, degrees
  effects?: GroundEffect[]; // what the zone does to the characters in it
}

// How a data-defined gate opens.
export enum GateOpening {
  Quest = "Quest",
}

export const ALL_GATE_OPENINGS: GateOpening[] = Object.values(GateOpening);

// An obstacle that can leave the level during a stage when a quest opens it.
export interface Gate {
  id: string; // unique on the stage; what a quest names
  obstacle: Obstacle;
  opening: GateOpening;
  opening_cue?: "FenceBreak" | null;
  open_prop?: string; // a pack prop that stands where the obstacle stood once the gate is open
}

export const createDefaultObstacle = (
  shape: ObstacleShape = ObstacleShape.Circle,
): Obstacle =>
  shape === ObstacleShape.Circle
    ? { kind: ObstacleKind.Rock, shape, x: 0, z: 0, radius: 1 }
    : { kind: ObstacleKind.Wall, shape, x: 0, z: 0, half_x: 1, half_z: 1, yaw: 0 };

export const createDefaultGroundZone = (): GroundZone => ({
  kind: GroundKind.Water,
  shape: ObstacleShape.Circle,
  x: 0,
  z: 0,
  radius: 1,
});

export const createDefaultGate = (): Gate => ({
  id: "",
  obstacle: createDefaultObstacle(ObstacleShape.Box),
  opening: GateOpening.Quest,
});

// Stage entity (stage.atd): an art scene plus the anchors (gameplay markers) it owns.
export interface Stage {
  metadata: Metadata;
  scene_name: string;
  theme: StageTheme;
  look?: StageLook | null;
  thumbnail_reference?: EntityReference; // Image
  anchors: EntityReference[]; // Anchor
  quest?: EntityReference; // Quest
  obstacles?: Obstacle[]; // solid level geometry (optional)
  decor?: StageProp[]; // non-colliding scenery (optional)
  ground?: GroundZone[]; // ground that is not plain dry floor (optional)
  gates?: Gate[]; // obstacles that can open during the stage (optional)
  generator?: GeneratorSpec; // map generator spec (generator.atd); every anchor then needs a binding
  /** Open the lobby when launching here, independent of the default starting stage. */
  opens_lobby?: boolean | null;
  walls_block_sight?: boolean; // the walls block what the party sees (the maze); absent = distance only
  ambience?: EntityReference; // Sound: the bed the client loops on the stage; absent = the bed of its theme
}

export type StageEntityDefinition = {
  id: string;
  owner: string;
  type: string;
  key: string;
  version: number;
  entity: Stage;
};

export const createDefaultStage = (): Stage => ({
  metadata: { title: "", description: "" },
  scene_name: "",
  theme: StageTheme.Forest,
  anchors: [],
});
