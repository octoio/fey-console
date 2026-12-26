import { AchievementType } from "./achievement.types";
import { CharacterType, MonsterRank } from "./character.types";
import { Color, EntityReference, EntityType, IntRange, Metadata, validReference } from "./common.types";
import { Spawn } from "./spawn.types";
import { StatType } from "./stat.types";
import { ALL_STATUS_DURATION_TYPES, StatusDuration } from "./status.types";
import type { StatusEffect } from "./effect.types";

// Quest difficulty entity
// Normal is the one base tier of a run; Custom is the lobby's own, whose tier record is where the
// knobs start. The challenge above the base is the curses (curse.types.ts).
export type QuestDifficultyType = "Normal" | "Custom";

export const ALL_QUEST_DIFFICULTY_TYPES: QuestDifficultyType[] = ["Normal", "Custom"];

// A monster modifier of a tier: the final stat value is multiplied (1.3 = +30%).
export interface TierAffix {
  name: string;
  stat: StatType;
  multiplier: number; // >= 0.05
  min_rank?: MonsterRank; // only monsters of this rank or above
}

// What a difficulty changes when the party picks it as the tier of a run. The lowest order is the
// base tier and must change nothing. Semantics: fey-rs docs/systems/tiers.md.
export interface QuestTier {
  order: number; // unique among tiers, >= 0
  /** How fast the run's clock raises the monsters' levels and the director's credits (default 1, the base tier's; >= 0.1). */
  rate?: number;
  extra_adds?: number; // extra Normal-rank adds, 0.34 = a third more
  affixes?: TierAffix[];
  rarity_tilt?: number;
  gold_multiplier?: number; // >= 0.1
}

export interface QuestDifficulty {
  metadata: Metadata;
  type: QuestDifficultyType;
  color: Color;
  // absent: the lobby never offers this difficulty
  tier?: QuestTier;
}

export type QuestDifficultyEntityDefinition = {
  id: string;
  owner: string;
  type: string;
  key: string;
  version: number;
  entity: QuestDifficulty;
};

export type QuestOrigin =
  | "QuestBoard"
  | "Stage"
  | "Parked"
;

export const ALL_QUEST_ORIGINS: QuestOrigin[] = [
  "QuestBoard",
  "Stage",
  "Parked",
];

// Conditions: single event-driven checks tracked by the server.
// Conditions are leaves; the node tree combines them.
export type QuestConditionType =
  | "KillSpecific"
  | "RemainingAtMost"
  | "LitAtLeast"
  | "PickQuest"
  | "Teleport"
  | "Channel"
  | "Escort";

export interface QuestConditionKillSpecific {
  type: "KillSpecific";
  character_types: CharacterType[]; // min 1
  characters?: EntityReference[]; // Character: only deaths of these definitions count
  amount: number; // min 1
}

export interface QuestConditionRemainingAtMost {
  type: "RemainingAtMost";
  characters: EntityReference[];
  at_most: number;
}

export interface QuestConditionLitAtLeast {
  type: "LitAtLeast";
  anchors: EntityReference[];
  amount: number;
}
export interface QuestConditionPickQuest {
  type: "PickQuest";
}

export interface QuestConditionTeleport {
  type: "Teleport";
}

// A player stands in the zone of one of the anchors and channels `seconds` (0: a plain use, a lever
// or a chest); an anchor is freed once, done when `amount` are. `spawns` appear when a channel
// starts; `raises_book` makes each freed anchor raise one skill of the completion book.
export interface QuestConditionChannel {
  type: "Channel";
  anchors: EntityReference[]; // Anchor (zones), min 1
  amount: number; // min 1
  seconds: number; // min 0
  spawns: Spawn[];
  raises_book: boolean;
}

// The party escorts the living character of `character` (the first by id when several live). While
// the objective is active it walks `route` anchor by anchor, only while a living party member stands
// within `near` units of it and a walkable way to the next anchor exists for its body (a standing
// barricade or a shut gate holds it). Done when it stands in the zone of the last anchor. It does not
// fail by itself: wrap it in a Protect of the same character.
export interface QuestConditionEscort {
  type: "Escort";
  character: EntityReference; // Character, not a structure, a nest or ambient
  route: EntityReference[]; // Anchor, min 1
  near: number; // min 1
}

export type QuestCondition =
  | QuestConditionKillSpecific
  | QuestConditionRemainingAtMost
  | QuestConditionLitAtLeast
  | QuestConditionPickQuest
  | QuestConditionTeleport
  | QuestConditionChannel
  | QuestConditionEscort;

// Actions: fire-and-forget world mutations (no rollback)
export const ALL_QUEST_ACTION_TYPES = [
  "Spawn",
  "ActivateAnchor",
  "DeactivateAnchor",
  "ActivatePortalToStage",
  "ActivatePortalToQuestStage",
  "OpenGate",
  "Message",
  "EnableQuestBoardQuest",
  "StartEscalation",
  "StartReinforcements",
  "StartDrains",
  "StopDrains",
  "SpawnAtRemains",
  "Call",
  "Rehome",
  "SetLight",
  "ApplyEffects",
  "QuietArea",
  "OfferItems",
] as const;
export type QuestActionType = typeof ALL_QUEST_ACTION_TYPES[number];

export interface QuestActionSpawn {
  type: "Spawn";
  spawn: Spawn;
}

export interface QuestActionActivateAnchor {
  type: "ActivateAnchor";
  anchor: EntityReference; // Anchor
}

export interface QuestActionDeactivateAnchor {
  type: "DeactivateAnchor";
  anchor: EntityReference; // Anchor
}

export interface QuestActionActivatePortalToStage {
  type: "ActivatePortalToStage";
  anchor: EntityReference; // Anchor
  /** Set: the portal opens where the latest dead of these characters fell. */
  remains_of?: EntityReference[]; // Character
  destination: EntityReference; // Stage
}

// Destination resolved at runtime: the stage of the pending quest board quest
export interface QuestActionActivatePortalToQuestStage {
  type: "ActivatePortalToQuestStage";
  anchor: EntityReference; // Anchor
}

// Opens the gate with this id on the stage the quest is played on (see stage.types)
export interface QuestActionOpenGate {
  type: "OpenGate";
  gate: string; // min length 1
}

export interface QuestActionMessage {
  type: "Message";
  message: string; // min length 1
}

export interface QuestActionEnableQuestBoardQuest {
  type: "EnableQuestBoardQuest";
}

// The nests breed: one `spawn` per `interval` seconds between the living nests, at most `cap` alive
// per nest. The bred monsters give XP and loot only when `rewards`.
export interface QuestActionStartEscalation {
  type: "StartEscalation";
  /** Positive radius within which offspring roam around their own nest. */
  roam_radius: number;
  nest: EntityReference; // Character
  spawn: EntityReference; // Character
  interval: number; // min 1
  cap: number; // min 1
  rewards: boolean;
}

// From now on a group `spawn` arrives at the spawn's anchor every `interval` seconds, placed and
// ordered as a Spawn action places it. A due group waits while a living party member stands within
// the Director's wave distance of the anchor, or while `cap` characters the reinforcements brought
// live; the next interval counts from the group's arrival. Without `rewards` its monsters give no XP
// and no loot. It ends with the stage.
export interface QuestActionStartReinforcements {
  type: "StartReinforcements";
  spawn: Spawn;
  interval: number; // min 10
  cap: number; // min 1
  rewards: boolean;
}

// Starts on one stage share timing (ticks) and distances. A call uses the call-only
// drains first and respects the living spawn cap. Only a player-woken pour brings a flanker.
export interface QuestActionStartDrains {
  type: "StartDrains";
  anchor: EntityReference; // Anchor
  call_anchor?: EntityReference; // Anchor
  spawn: EntityReference; // Character
  flanker?: EntityReference; // Character
  flanker_arrives_under?: { status: EntityReference; durations: StatusDuration[] } | null;
  wake_radius: number;
  call_reach: number;
  flank_reach: number;
  flank_min_gap: number;
  warning_ticks: number;
  quiet_ticks: number;
  batch: IntRange; // 1..100
  batches: IntRange; // 1..100
  gap: number; // min 1
  cap: number; // min 1
}

// Spends the drains a player wakes: one already rumbling pours its one batch, the call-only drains
// (`call_anchor`) keep theirs. No field.
export interface QuestActionStopDrains {
  type: "StopDrains";
}

// `character` rises where the latest dead `remains_of` character fell
export interface QuestActionSpawnAtRemains {
  type: "SpawnAtRemains";
  character: EntityReference; // Character
  remains_of: EntityReference; // Character
  target_adventurer_on_spawn: boolean;
}

// Text on screen and a pulsing marker on each anchor (where something comes from), for a few seconds
export interface QuestActionCall {
  type: "Call";
  anchors: EntityReference[]; // Anchor, min 1
  message: string;
}

// Every living character of `character` (an animal) now belongs to the area of `anchor` (a spawn
// point with a radius): it goes there, hurrying while outside, and keeps to it
export interface QuestActionRehome {
  type: "Rehome";
  character: EntityReference; // Character with skittish
  anchor: EntityReference; // Anchor, a SpawnPoint with a radius
}

// The looks of the light the client knows; its look table says what each one is
export type LightLook = "Sunset" | "Dusk" | "Lamplit" | "Night";

// The light of the stage goes to `look` over `seconds` (0 = at once), from the look it is at now. A
// player who joins later sees the light the stage is at.
export interface QuestActionSetLight {
  type: "SetLight";
  look: LightLook;
  seconds: number; // 0..600
}

// Every living character of `characters` gets the `effects` (each on itself) once
export interface QuestActionApplyEffects {
  type: "ApplyEffects";
  characters: EntityReference[]; // Character, min 1
  effects: StatusEffect[]; // min 1, Self, no dispel
}

// Nothing arrives within `radius` of `anchor` any more, and the living `fells` standing there go with it
export interface QuestActionQuietArea {
  type: "QuietArea";
  anchor: EntityReference; // Anchor
  radius: number; // min 1
  fells: EntityReference[]; // Character
}

// Every run member picks one of `items`
export interface QuestActionOfferItems {
  type: "OfferItems";
  items: EntityReference[]; // Equipment or Weapon, 1 to 3, no two the same
}

export type QuestAction =
  | QuestActionSpawn
  | QuestActionActivateAnchor
  | QuestActionDeactivateAnchor
  | QuestActionActivatePortalToStage
  | QuestActionActivatePortalToQuestStage
  | QuestActionOpenGate
  | QuestActionMessage
  | QuestActionEnableQuestBoardQuest
  | QuestActionStartEscalation
  | QuestActionStartReinforcements
  | QuestActionStartDrains
  | QuestActionStopDrains
  | QuestActionSpawnAtRemains
  | QuestActionCall
  | QuestActionRehome
  | QuestActionSetLight
  | QuestActionApplyEffects
  | QuestActionQuietArea
  | QuestActionOfferItems;

// Execution tree — mirrors the skill action node pattern.
// Node ids are explicit, unique within a quest, and name nodes in network
// records; they survive data edits (future hot reload).
export type QuestNodeType =
  | "Sequence"
  | "Parallel"
  | "Objective"
  | "Action"
  | "Protect"
  | "Wait";

export interface QuestNodeBase {
  type: QuestNodeType;
  id: number; // 0..65535, unique within a quest
  name: string;
}

export interface QuestSequenceNode extends QuestNodeBase {
  type: "Sequence";
  children: QuestNode[]; // min 1
}

export interface QuestParallelNode extends QuestNodeBase {
  type: "Parallel";
  children: QuestNode[]; // min 1
}

// What losing a Protect node costs: the run (the default, the farm's doors) or only the quest (the
// Long Span's merchant: the party goes home alive and the run goes on, fey-rs#675).
export type ProtectCost = "Run" | "Quest";
export const ALL_PROTECT_COSTS: ProtectCost[] = ["Run", "Quest"];

// The party protects `character`: while `child` runs, if no character of that definition lives the
// quest is lost (the doors fell). Completes with the child. A line of the tracker named `title`,
// its bar the protected one's health.
export interface QuestProtectNode extends QuestNodeBase {
  type: "Protect";
  title: string; // min 1
  character: EntityReference; // Character
  fallen: string; // min 1
  at_least?: number;
  gold_each?: number;
  costs?: ProtectCost; // absent: the run
  child: QuestNode;
  optional?: boolean;
  bonus_achievement?: AchievementType;
}

// A leaf that completes after `duration` seconds. Not tracked.
export interface QuestWaitNode extends QuestNodeBase {
  type: "Wait";
  duration: number; // min 0
  optional?: boolean;
  bonus_achievement?: AchievementType;
}

export interface QuestObjectiveNode extends QuestNodeBase {
  type: "Objective";
  metadata: Metadata;
  is_optional: boolean;
  condition: QuestCondition;
}

export interface QuestActionNode extends QuestNodeBase {
  type: "Action";
  action: QuestAction;
}

export type QuestNode =
  | QuestSequenceNode
  | QuestParallelNode
  | QuestProtectNode
  | QuestWaitNode
  | QuestObjectiveNode
  | QuestActionNode;

export interface Quest {
  metadata: Metadata;
  origin: QuestOrigin;
  difficulty: EntityReference; // QuestDifficulty
  stage: EntityReference; // Stage
  root: QuestNode;
  achievement_on_complete: AchievementType;
  required_achievements: AchievementType[]; // min 1
  /** true: clearing this quest ends the run as a win (absent = false). */
  ends_run?: boolean;
  /** Gold every player of the party gets when the quest is won, times the tier's gold multiplier (min 1; absent = none). */
  reward_gold?: number;
}

export type QuestEntityDefinition = {
  id: string;
  owner: string;
  type: string;
  key: string;
  version: number;
  entity: Quest;
};

// Traversal helpers, mirror of QuestNodeWalker in the Unity codebase
export const questNodeChildren = (node: QuestNode): QuestNode[] => {
  switch (node.type) {
    case "Sequence":
    case "Parallel":
      return node.children;
    case "Protect":
      return [node.child];
    default:
      return [];
  }
};

export const questNodesDepthFirst = (root: QuestNode): QuestNode[] => [
  root,
  ...questNodeChildren(root).flatMap(questNodesDepthFirst),
];

export const drainTuningFields = [
  "wake_radius", "call_reach", "flank_reach", "flank_min_gap", "warning_ticks", "quiet_ticks",
] as const;

export function drainTuningProblem(key: typeof drainTuningFields[number], value: number) {
  if (key === "warning_ticks" || key === "quiet_ticks") {
    if (!Number.isInteger(value) || value <= 0) return `StartDrains.${key} must be a positive integer.`;
  } else if (!Number.isFinite(value) || value <= 0) return `StartDrains.${key} must be positive.`;
}

export function drainProblem(root: QuestNode): string | undefined {
  let first: QuestActionStartDrains | undefined;
  for (const node of questNodesDepthFirst(root)) {
    if (node.type !== "Action" || node.action.type !== "StartDrains") continue;
    const action = node.action;
    for (const key of drainTuningFields) {
      const problem = drainTuningProblem(key, action[key]);
      if (problem) return problem;
    }
    first ??= action;
    for (const key of drainTuningFields)
      if (action[key] !== first[key]) return `StartDrains has conflicting ${key} values.`;
    const arrival = action.flanker_arrives_under;
    if (arrival != null && (!validReference(action.flanker, EntityType.Character) ||
        !validReference(arrival.status, EntityType.Status) || !Array.isArray(arrival.durations) ||
        !arrival.durations.every((d) => ALL_STATUS_DURATION_TYPES.includes(d?.type) && Number.isFinite(d.value) && d.value >= 0)))
      return "StartDrains.flanker_arrives_under requires a flanker, a status and valid durations.";
  }
}

// As fey-data validates these actions
function actionValueProblem(action: QuestAction): string | undefined {
  const named = (refs: EntityReference[] | undefined, type: EntityType) =>
    !!refs?.length && refs.every((ref) => validReference(ref, type));
  if (action.type === "ApplyEffects") {
    if (!named(action.characters, EntityType.Character)) return "ApplyEffects needs a character.";
    if (!action.effects?.length || action.effects.some((effect) =>
        effect.dispel === true || effect.target_mechanic?.type !== "Self" || !validReference(effect.status, EntityType.Status)))
      return "ApplyEffects needs effects that apply a status to Self.";
  }
  if (action.type === "QuietArea" && !(validReference(action.anchor, EntityType.Anchor) && action.radius >= 1))
    return "QuietArea needs an anchor and a radius of at least 1.";
  if (action.type === "OfferItems") {
    const items = action.items ?? [];
    if (!items.length || items.length > 3 || new Set(items.map((item) => item.id)).size !== items.length ||
        !items.every((item) => validReference(item, EntityType.Equipment) || validReference(item, EntityType.Weapon)))
      return "OfferItems takes 1 to 3 different weapons or equipment pieces.";
  }
}

export function questActionProblem(root: QuestNode): string | undefined {
  for (const node of questNodesDepthFirst(root)) {
    const problem = node.type === "Action" ? actionValueProblem(node.action) : undefined;
    if (problem) return `${node.name}: ${problem}`;
  }
}

export const collectDuplicateQuestNodeIds = (root: QuestNode): number[] => {
  const seen = new Set<number>();
  const duplicates = new Set<number>();
  for (const node of questNodesDepthFirst(root)) {
    if (seen.has(node.id)) duplicates.add(node.id);
    seen.add(node.id);
  }
  return [...duplicates];
};

export const nextQuestNodeId = (root: QuestNode): number => {
  const used = new Set(questNodesDepthFirst(root).map((node) => node.id));
  let id = 0;
  while (used.has(id)) id++;
  return id;
};
