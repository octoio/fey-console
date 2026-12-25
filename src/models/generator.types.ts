import { EntityReference, EntityType, FloatRange, IntRange } from "./common.types";
import { Spawn } from "./spawn.types";
import { StatusDuration } from "./status.types";

// Map generation data contract (generator.atd). The generator itself is Rust-only; these types
// are the spec it reads. Optional fields are absent in the JSON, never null.

export enum RoomRole {
  Entrance = "Entrance",
  Combat = "Combat",
  Ambush = "Ambush",
  Rest = "Rest",
  Treasure = "Treasure",
  Objective = "Objective",
  Boss = "Boss",
  Filler = "Filler",
}

export enum AnchorSlot {
  PlayerSpawn = "PlayerSpawn",
  EntryPortal = "EntryPortal",
  PackSpawn = "PackSpawn",
  BossSpawn = "BossSpawn",
  ExitPortal = "ExitPortal",
  Shrine = "Shrine",
  Chest = "Chest",
  ObjectiveZone = "ObjectiveZone",
  TrailSpawn = "TrailSpawn",
  WaterSpawn = "WaterSpawn",
  Cocoon = "Cocoon",
  Marker = "Marker",
  EntranceLamp = "EntranceLamp",
  Brazier = "Brazier",
  Healing = "Healing",
  Lever = "Lever",
  GatePack = "GatePack",
  ChestGuard = "ChestGuard",
  CallSpawn = "CallSpawn",
  ForestThicket = "ForestThicket",
  ForestDeepThicket = "ForestDeepThicket",
  Sacrifice = "Sacrifice", // the sacrifice shrine (#541): at most one, beside the healing shrines
  PatrolLoop = "PatrolLoop", // a maze only (#541): the first waypoint of the maze's Nth patrol circuit
  NestGuard = "NestGuard", // a Crypt with several Boss rooms (#859): the middle of the last room before each of them
}

export enum RoomSize {
  Small = "Small",
  Medium = "Medium",
  Large = "Large",
  Huge = "Huge",
}

export enum PathRule {
  MainPath = "MainPath",
  Branch = "Branch",
  Any = "Any",
}

export enum GeneratorKind {
  Crypt = "Crypt",
  Forest = "Forest",
  Swamp = "Swamp",
}

export const ALL_ROOM_ROLES: RoomRole[] = Object.values(RoomRole);
export const ALL_ANCHOR_SLOTS: AnchorSlot[] = Object.values(AnchorSlot);
export const ALL_ROOM_SIZES: RoomSize[] = Object.values(RoomSize);
export const ALL_PATH_RULES: PathRule[] = Object.values(PathRule);
export const ALL_GENERATOR_KINDS: GeneratorKind[] = Object.values(GeneratorKind);

export interface PlanePoint {
  x: number;
  z: number;
}

export interface RoomPlacement {
  farthest?: boolean;
  min_depth?: number;
  chokepoint?: boolean;
}

export interface RoomTags {
  max_enemies?: number;
  torches?: boolean;
  guard?: boolean;
  min_exits?: number;
}

export interface RoomRequirement {
  role: RoomRole;
  min: number;
  max: number;
  hard?: boolean; // default true
  size: RoomSize;
  placement?: RoomPlacement;
  path?: PathRule; // absent = Any
  min_spacing?: number;
  prefab?: EntityReference; // RoomPrefab
  tags?: RoomTags;
  weight?: number;
}

export interface ConnectionRules {
  main_path: IntRange;
  loops: IntRange;
  maze?: boolean; // loops may end in the entrance and the boss arena and join main-path rooms only
  dead_ends: boolean;
  branch_len: IntRange;
  branch_slack?: number; // absent = 1, zero allows branches as deep as the boss
}

export interface RolePair {
  a: RoomRole;
  b: RoomRole;
}

export interface PinnedPrefab {
  prefab: EntityReference; // RoomPrefab
  role: RoomRole;
}

export interface ParRule {
  boss_path: FloatRange;
  /** The shortest walk from the player spawn past every boss; absent: not bounded. */
  tour?: FloatRange;
}

// The pack that appears when the locked gate opens, at the anchor bound to the GatePack slot.
export interface LockedGate {
  wake: Spawn[]; // min 1
}

// Gates of a generated crypt: shortcuts closes every loop with a far-side gate and a lever; locked
// puts one gate before the boss.
export interface GateRules {
  shortcuts: boolean;
  locked?: LockedGate;
}

// Who a ground effect lands on: Walkers (characters that do not swim) or Swimmers.
export enum GroundEffectWho {
  Walkers = "Walkers",
  Swimmers = "Swimmers",
}

export const ALL_GROUND_EFFECT_WHOS: GroundEffectWho[] =
  Object.values(GroundEffectWho);

// A status a ground zone gives to the characters inside it: on entering, then every `period` seconds.
export interface GroundEffect {
  status: EntityReference; // Status
  who: GroundEffectWho;
  period: number; // min 0.1
  durations: StatusDuration[];
  magnitude: number;
  path_cost?: number; // added to the path cost of a unit of walking in the zone; absent = nothing
}

// What the water of a generated layout does to the characters in it.
export interface WaterRules {
  effects: GroundEffect[]; // min 1
}

// Where a Forest keeps its wild animals: the open ground a wild animal's home keeps toward the camera (the length of its camera strip).
export interface WildlifeRules {
  open_clearance: number; // > 0
}

// A Crypt laid out as a maze (#541): a square grid of corridor-wide passages, chambers of chamber x chamber cells.
export interface MazeRules {
  cells: number; // odd, at least 2 x chamber + 5: the grid is cells x cells
  chamber: number; // odd, at least 3: a chamber's side in cells
  centre: number; // odd: the side in cells of the boss's chamber at the middle (#896)
  loops: number; // 0..0.5: the share of the closed walls between nearby rooms that open again
  loop_span: number; // at least 2: a loop opens only between rooms at most this many tree steps apart
  dead_ends: IntRange; // min <= max: passage cells with one opening the finished maze holds
  patrol_circuits: number; // at least 0: the most patrol circuits the maze lays (its PatrolLoop anchors ask for no more)
  traps?: MazeTrap[]; // traps across some straight passages, a row a kind; absent = none
}

export enum MazeTrapKind {
  Glyph = "Glyph",
  SoftWax = "SoftWax",
  Spikes = "Spikes",
}

export const ALL_MAZE_TRAP_KINDS: MazeTrapKind[] = Object.values(MazeTrapKind);

// The clock of a trap that goes off by itself, in seconds: rest, a warning, up (it hurts), sinking, and again.
export interface TrapCycle {
  rest: number; // each min 0.1
  warning: number;
  up: number;
  sink: number;
}

// One kind of trap of a maze (#541, fey-rs#898): count ground zones of kind, wall to wall across straight passages,
// each carrying effects. A maze has one row a kind.
export interface MazeTrap {
  kind: MazeTrapKind;
  count: IntRange; // 1..100, min <= max
  length: number; // 0.5..4: how far along its passage it runs
  inwards?: number; // 0..1: how much the draw leans to the middle of the maze; absent = 0
  cycle?: TrapCycle; // Spikes, and only they
  effects: GroundEffect[]; // min 1
}

// TheMaze's rules without its traps: the default when a maze is added (traps are added on their own, "Add traps")
export const createDefaultMazeRules = (): MazeRules => ({
  cells: 17,
  chamber: 3,
  centre: 5,
  loops: 0.15,
  loop_span: 10,
  dead_ends: { min: 15, max: 25 },
  patrol_circuits: 2,
});

export const createDefaultGroundEffect = (): GroundEffect => ({
  status: { id: "", key: "", owner: "Octoio", type: EntityType.Status, version: 1 },
  who: GroundEffectWho.Walkers,
  period: 1,
  durations: [],
  magnitude: 0,
});

export const createDefaultTrapCycle = (): TrapCycle => ({ rest: 3, warning: 1, up: 1, sink: 0.5 });

// `trap` as one of `kind`: spikes get a clock, the others lose theirs
export const withTrapKind = (trap: MazeTrap, kind: MazeTrapKind): MazeTrap =>
  dropUndefined({
    ...trap,
    kind,
    cycle: kind === MazeTrapKind.Spikes ? (trap.cycle ?? createDefaultTrapCycle()) : undefined,
  });

export const createDefaultMazeTrap = (kind: MazeTrapKind = MazeTrapKind.Glyph): MazeTrap =>
  withTrapKind({ kind, count: { min: 4, max: 6 }, length: 1.6, effects: [createDefaultGroundEffect()] }, kind);

export const createDefaultWaterRules = (): WaterRules => ({
  effects: [createDefaultGroundEffect()],
});

export interface SlotRoom {
  slot: AnchorSlot;
  role?: RoomRole; // absent when the builder places the slot itself
}

export interface GeneratorSpec {
  generator: GeneratorKind;
  version: number;
  requirements: RoomRequirement[];
  connections: ConnectionRules;
  forbidden_adjacent?: RolePair[];
  nests_apart?: number; // at least 1: the fewest rooms on the shortest way between two Boss rooms
  pinned?: PinnedPrefab[];
  party_size?: number;
  corridor_width?: number;
  corridor_body_class?: number;
  fill: RoomRole;
  healing_shrines: number;
  slot_rooms?: SlotRoom[];
  max_attempts?: number;
  candidates?: number;
  par?: ParRule;
  gates?: GateRules;
  sewer?: WaterRules; // turns a Crypt into a sewer
  water?: WaterRules; // the water of a Forest or a Swamp
  wildlife?: WildlifeRules; // a Forest only
  maze?: MazeRules; // turns a Crypt into a maze (no sewer, no gates)
}

export interface AnchorBinding {
  slot: AnchorSlot;
  ordinal?: number; // default 0
  every?: boolean; // template: one anchor per slot in the layout (ordinal must be absent)
  min_count?: number; // only with every: a layout with fewer anchors of the slot is rejected
}

// The generator version the data is tuned for (fey_core::mapgen::GENERATOR_VERSION)
export const GENERATOR_VERSION = 38;

export const createDefaultRequirement = (
  role: RoomRole = RoomRole.Combat,
): RoomRequirement => ({ role, min: 1, max: 1, size: RoomSize.Medium });

export const createDefaultGeneratorSpec = (
  kind: GeneratorKind = GeneratorKind.Crypt,
): GeneratorSpec => ({
  generator: kind,
  version: GENERATOR_VERSION,
  requirements: [
    { role: RoomRole.Entrance, min: 1, max: 1, size: RoomSize.Medium },
    {
      role: RoomRole.Boss,
      min: 1,
      max: 1,
      size: RoomSize.Huge,
      path: PathRule.MainPath,
      placement: { farthest: true },
    },
  ],
  connections: {
    main_path: { min: 7, max: 9 },
    loops: { min: 0, max: 1 },
    dead_ends: true,
    branch_len: { min: 1, max: 2 },
  },
  fill: RoomRole.Combat,
  healing_shrines: 2,
  ...(kind === GeneratorKind.Swamp && { slot_rooms: [{ slot: AnchorSlot.Shrine }] }),
});

// Optional fields are dropped when empty so the JSON matches what fey-data expects
export const dropUndefined = <T extends object>(value: T): T =>
  Object.fromEntries(
    Object.entries(value).filter(([, v]) => v !== undefined),
  ) as T;
