import { describe, expect, it } from "vitest";
import { serializeDefinition } from "@components/stage-editor/stage-file-utils";
import {
  AchievementConditionType,
  AchievementOp,
  AchievementScope,
  UnlockKind,
  type Achievement,
} from "@models/achievement.types";
import { AnchorType, createDefaultAnchor } from "@models/anchor.types";
import type { Balance, BalanceCombat } from "@models/balance.types";
import {
  CharacterType,
  Faction,
  type Character,
  type Enrage,
} from "@models/character.types";
import { EntityType, type EntityReference } from "@models/common.types";
import {
  EffectTarget,
  EffectTargetMechanicType,
  type EffectTargetMechanicCircle,
  type EffectTargetMechanicCone,
  type EffectTargetMechanicRectangle,
  type HitEffect,
  type StatusEffect,
} from "@models/effect.types";
import { AnchorSlot, GENERATOR_VERSION, type GeneratorSpec, type ParRule } from "@models/generator.types";
import type { ProjectileArc, ProjectileBeam } from "@models/projectile.types";
import {
  drainProblem,
  questNodeChildren,
  questNodesDepthFirst,
  type Quest,
  type QuestAction,
  type QuestActionStartDrains,
  type QuestNode,
} from "@models/quest.types";
import {
  SkillActionNodeType,
  type Skill,
  type SkillActionCallDrainNode,
  type SkillActionAttackVoiceNode,
  type SkillActionHitEffectNode,
  type SkillActionInterruptNode,
  type SkillActionParallelNode,
  type SkillActionProjectileNode,
  type SkillActionStatusEffectNode,
  type SkillActionSummonNode,
  type SkillChannel,
} from "@models/skill.types";
import { GateOpening, type Stage } from "@models/stage.types";
import {
  ALL_STATUS_EFFECT_MECHANIC_TYPES,
  StatusEffectMechanicType,
  StatusStackScalingStrategy,
  type Patch,
  type Status,
  type StatusEffectMechanicInternal,
} from "@models/status.types";
import { ALL_TRIGGER_ONS, type TriggerEcho, type TriggerSpread } from "@models/trigger.types";
import { VfxElement, type SkillVfx, type StatusVfx } from "@models/vfx.types";

const ref = (type: EntityType, key: string): EntityReference => ({
  owner: "Octoio",
  type,
  key,
  version: 1,
  id: `Octoio:${type}:${key}:1`,
});

describe("entity types", () => {
  it("lists Achievement", () => {
    expect(Object.values(EntityType)).toContain("Achievement");
  });

  it("types an achievement with a nested condition and a reward", () => {
    const achievement: Achievement = {
      metadata: { title: "Hunter", description: "Kill things." },
      hidden: false,
      condition: {
        type: AchievementConditionType.All,
        children: [
          {
            type: AchievementConditionType.Stat,
            key: "kills",
            subject: ref(EntityType.Character, "Slime"),
            op: AchievementOp.Ge,
            value: 10,
            scope: AchievementScope.Lifetime,
          },
        ],
      },
      rewards: [
        {
          kind: UnlockKind.Tier,
          target: ref(EntityType.QuestDifficulty, "Custom"),
        },
      ],
    };
    expect(JSON.parse(JSON.stringify(achievement))).toEqual(achievement);
  });
});

describe("quest additions", () => {
  it("carries ends_run and the new actions", () => {
    const actions: QuestAction[] = [
      {
        type: "StartEscalation",
        roam_radius: 24,
        nest: ref(EntityType.Character, "Nest"),
        spawn: ref(EntityType.Character, "Spider"),
        interval: 10,
        cap: 3,
        rewards: false,
      },
      {
        type: "SpawnAtRemains",
        character: ref(EntityType.Character, "Spider"),
        remains_of: ref(EntityType.Character, "Mother"),
        target_adventurer_on_spawn: true,
      },
      { type: "OpenGate", gate: "north" },
    ];
    const endsRun: Pick<Quest, "ends_run"> = { ends_run: true };
    expect(JSON.parse(serializeDefinition(actions))).toEqual(actions);
    expect(actions.map((a) => a.type)).toEqual([
      "StartEscalation",
      "SpawnAtRemains",
      "OpenGate",
    ]);
    expect(endsRun.ends_run).toBe(true);
  });
});

describe("drains (fey-rs #412)", () => {
  it("has the StartDrains action with its call-only anchor and the CallDrain node", () => {
    const action: QuestAction = {
      type: "StartDrains",
      wake_radius: 12, call_reach: 24, flank_reach: 16, flank_min_gap: 6,
      warning_ticks: 30, quiet_ticks: 300,
      anchor: ref(EntityType.Anchor, "TheWarrensDrainSpawn"),
      call_anchor: ref(EntityType.Anchor, "TheWarrensCallDrain"),
      spawn: ref(EntityType.Character, "PlagueRat"),
      batch: { min: 8, max: 12 },
      batches: { min: 2, max: 3 },
      gap: 45,
      cap: 24,
    };
    const node: SkillActionCallDrainNode = {
      type: SkillActionNodeType.CallDrain,
      name: "CallA",
    };
    expect(action.type).toBe("StartDrains");
    expect(node.type).toBe("CallDrain");
  });

  it("has the StartDrains flanker, a character (fey-rs #421)", () => {
    const action: QuestActionStartDrains = {
      type: "StartDrains",
      wake_radius: 12, call_reach: 24, flank_reach: 16, flank_min_gap: 6,
      warning_ticks: 30, quiet_ticks: 300,
      anchor: ref(EntityType.Anchor, "TheWarrensDrainSpawn"),
      spawn: ref(EntityType.Character, "PlagueRat"),
      flanker: ref(EntityType.Character, "SewerRat"),
      batch: { min: 8, max: 12 },
      batches: { min: 1, max: 2 },
      gap: 60,
      cap: 24,
    };
    const root: QuestNode = { type: "Action", id: 1, name: "Start", action };
    const arrival = { status: ref(EntityType.Status, "Submerged"), durations: [] };
    const withArrival = { ...action, flanker_arrives_under: arrival };
    expect(drainProblem({ ...root, action: withArrival })).toBeUndefined();
    expect(drainProblem({ ...root, action: { ...withArrival, flanker: undefined } })).toContain("flanker");
    expect(drainProblem(root)).toBeUndefined();
    for (const key of ["wake_radius", "call_reach", "flank_reach", "flank_min_gap", "warning_ticks", "quiet_ticks"])
      expect(drainProblem({ ...root, action: { ...action, [key]: 0 } })).toContain(key);

    expect(drainProblem({ ...root, action: { ...action, warning_ticks: 0.5 } })).toContain("warning_ticks");
    expect(drainProblem({
      type: "Sequence", name: "Both", id: 0,
      children: [root, { ...root, id: 2, action: { ...action, quiet_ticks: 301 } }],
    })).toContain("conflicting");
    expect(action.flanker?.type).toBe(EntityType.Character);
    expect(action.flanker?.key).toBe("SewerRat");
  });

  it("has the StopDrains action, which takes no field", () => {
    const action: QuestAction = { type: "StopDrains" };
    expect(action.type).toBe("StopDrains");
  });
});

describe("the farm (fey-rs #408)", () => {
  it("has the Folk faction and the structure flag of a character", () => {
    const doors: Pick<Character, "faction" | "structure"> = {
      faction: Faction.Folk,
      structure: true,
    };
    expect(doors.faction).toBe("Folk");
    expect(doors.structure).toBe(true);
  });

  it("has the assault order of a spawn and the Call action", () => {
    const spawn: QuestAction = {
      type: "Spawn",
      spawn: {
        spawn_count: 4,
        character: ref(EntityType.Character, "WildBoar"),
        anchor: ref(EntityType.Anchor, "TheFarmWayRoad"),
        target_adventurer_on_spawn: false,
        assault: ref(EntityType.Character, "BarnDoors"),
      },
    };
    const call: QuestAction = {
      type: "Call",
      anchors: [ref(EntityType.Anchor, "TheFarmWayRoad")],
      message: "Boars from the road",
    };
    expect(spawn.type === "Spawn" && spawn.spawn.assault?.key).toBe(
      "BarnDoors",
    );
    expect(call.type === "Call" && call.anchors).toHaveLength(1);
  });

  it("has the ambient flag, the skittish record and the Rehome action (fey-rs #438)", () => {
    const sheep: Pick<Character, "faction" | "ambient" | "skittish"> = {
      faction: Faction.Folk,
      ambient: true,
      skittish: { alarm_radius: 8, stroll_pace: 0.4 },
    };
    const bell: QuestAction = {
      type: "Rehome",
      character: ref(EntityType.Character, "Sheep"),
      anchor: ref(EntityType.Anchor, "TheFarmPen"),
    };
    expect(sheep.skittish?.stroll_pace).toBe(0.4);
    expect(bell.type === "Rehome" && bell.anchor.key).toBe("TheFarmPen");
  });

  it("has the Protect and Wait nodes, and walks into the child of a Protect", () => {
    const wait: QuestNode = { type: "Wait", id: 2, name: "calm", duration: 25 };
    const protect: QuestNode = {
      type: "Protect",
      fallen: "Guard fell",
      id: 1,
      name: "hold",
      title: "Hold the barn doors",
      character: ref(EntityType.Character, "BarnDoors"),
      child: wait,
    };
    expect(questNodeChildren(protect)).toEqual([wait]);
    expect(questNodesDepthFirst(protect).map((n) => n.type)).toEqual([
      "Protect",
      "Wait",
    ]);
  });
});

describe("skill and effect additions", () => {
  it("has an Interrupt node and the walk_while_casting flag", () => {
    const node: SkillActionInterruptNode = {
      type: SkillActionNodeType.Interrupt,
      name: "Silence",
      target_mechanic: { type: EffectTargetMechanicType.Selected },
      target: EffectTarget.Enemy,
    };
    const flags: Pick<Skill, "walk_while_casting" | "needs_status" | "vfx"> = {
      walk_while_casting: true,
      needs_status: ref(EntityType.Status, "Dive"),
      vfx: { element: VfxElement.Fire, cast: "fire/gather" },
    };
    expect(node.type).toBe("Interrupt");
    expect(flags.walk_while_casting).toBe(true);
  });

  it("has the Cone mechanic and the hit modifiers", () => {
    const cone: EffectTargetMechanicCone = {
      type: EffectTargetMechanicType.Cone,
      hit_count: 5,
      radius: 6,
      angle: 90,
      behind: true,
    };
    const hit: Pick<
      HitEffect,
      "execute" | "knockback" | "pull" | "mana_on_hit" | "trigger_share"
    > = {
      execute: { below: 0.3, factor: 2 },
      knockback: 3,
      pull: 4,
      mana_on_hit: 5,
      trigger_share: 0.1,
    };
    expect(cone.type).toBe("Cone");
    expect(hit.execute?.factor).toBe(2);
  });
});

describe("character and status additions", () => {
  it("has a creature's attack_sound and the AttackVoice node that plays it (fey-rs #121)", () => {
    const character: Pick<Character, "attack_sound"> = { attack_sound: ref(EntityType.Sound, "VocalRat") };
    const node: SkillActionAttackVoiceNode = { type: SkillActionNodeType.AttackVoice, name: "Vocal" };
    expect(JSON.parse(serializeDefinition(character))).toEqual(character);
    expect(node.type).toBe("AttackVoice");
  });

  it("has a nest, swims, lurks, death_sound and the Beast type", () => {
    const character: Pick<
      Character,
      "type" | "nest" | "goo_splash_at" | "swims" | "lurks" | "death_sound"
    > = {
      type: CharacterType.Beast,
      goo_splash_at: 0.75,
      nest: {
        spawn_radius: 2,
        burst_at: 0.5,
        burst: ref(EntityType.Character, "Spider"),
        burst_count: 4,
      },
      swims: true,
      lurks: true,
      death_sound: ref(EntityType.Sound, "Splat"),
    };
    expect(JSON.parse(serializeDefinition(character))).toEqual(character);
    expect(character.nest?.burst_count).toBe(4);
  });

  it("has stack accumulation, decay, break_burst and the Submerge mechanic", () => {
    const status: Pick<Status, "break_burst" | "stack" | "mechanic"> = {
      break_burst: 0.2,
      stack: {
        size: 1,
        scaling_strategy: StatusStackScalingStrategy.Additive,
        accumulate: true,
        magnitudes: [0.2, 0.1],
        decay: true,
      },
      mechanic: { type: StatusEffectMechanicType.Submerge },
    };
    expect(status.stack.magnitudes).toEqual([0.2, 0.1]);
  });
});

describe("stage, anchor and animation additions", () => {
  it("has ground zones, gates and the Lever anchor", () => {
    const stage: Pick<Stage, "ground" | "gates"> = {
      ground: [
        {
          kind: "Water" as never,
          shape: "Circle" as never,
          x: 0,
          z: 0,
          radius: 4,
        },
      ],
      gates: [
        {
          id: "north",
          obstacle: {
            kind: "Wall" as never,
            shape: "Box" as never,
            x: 0,
            z: 0,
          },
          opening: GateOpening.Quest,
        },
      ],
    };
    expect(stage.gates?.[0].id).toBe("north");
    expect(createDefaultAnchor(AnchorType.SacrificeShrine)).toEqual(
      expect.objectContaining({ type: "SacrificeShrine", model: "" }),
    );
    expect(createDefaultAnchor(AnchorType.Lever)).toMatchObject({
      type: "Lever",
      model: "",
    });
  });

  it("tracks the generator version of the data", () => {
    expect(GENERATOR_VERSION).toBe(38);
  });
});

it("preserves zero breeding speed growth", () => {
  const balance: Pick<Balance, "nest_speed_per_level"> = { nest_speed_per_level: 0 };
  expect(JSON.parse(serializeDefinition(balance))).toEqual(balance);
});

it("keeps the sounds of a held channel and of a landing (fey-rs#944)", () => {
  const sound = ref(EntityType.Sound, "Land");
  const channel: SkillChannel = { pulse_interval: 0.5, pulse_cost: 1, turn_rate: 0, hold_sound: sound };
  const shot: Pick<ProjectileArc, "land_sound"> = { land_sound: sound };
  expect(JSON.parse(serializeDefinition(channel))).toEqual(channel);
  expect(JSON.parse(serializeDefinition(shot))).toEqual(shot);
});

it("keeps what a sentry or a called creature says of itself (fey-rs#902)", () => {
  const echo: TriggerEcho = { delay: 0.3, share: 0.25, amounts_only: true };
  const softer: StatusEffectMechanicInternal = { type: "DamageDealt", factor: 0.8 };
  const drain: Pick<HitEffect, "drain" | "drain_to_summoner"> = { drain: 1, drain_to_summoner: true };
  const keeper: Pick<Character, "at_casters" | "leave_sound"> = {
    at_casters: ref(EntityType.Skill, "RuneBlow"),
    leave_sound: ref(EntityType.Sound, "BearerLeaves"),
  };
  const spread: TriggerSpread = { scalers: [], sound: ref(EntityType.Sound, "WoundCarried") };
  const vfx: SkillVfx = {
    held: "nature/bark",
    called: { arrives: "stone/arrives", leaves: "stone/leaves", breaks: "stone/breaks" },
  };
  const held: Pick<Status, "way_out"> = { way_out: "Walk out of the light." };
  const hurt: EffectTargetMechanicCircle = {
    type: EffectTargetMechanicType.Circle,
    hit_count: 1,
    radius: 6,
    most_hurt: true,
  };
  for (const written of [echo, softer, drain, keeper, spread, vfx, held, hurt])
    expect(JSON.parse(serializeDefinition(written))).toEqual(written);
  expect(ALL_TRIGGER_ONS).toContain("SummonerCastFinish");
  expect(ALL_STATUS_EFFECT_MECHANIC_TYPES).toContain("DamageDealt");
});

it("keeps what the wax boss and the poured maze say (fey-rs#777)", () => {
  const skill = ref(EntityType.Skill, "WaxSpikes");
  const boss: Pick<Character, "closed" | "rooted" | "own_room_only" | "rota" | "kill_xp_share"> = {
    closed: true,
    rooted: true,
    own_room_only: true,
    kill_xp_share: 0.5,
    rota: [
      { opening: [{ skill, pause: 5 }], cycle: [{ skill, pause: 9 }] },
      { below: 0.5, opening: [], cycle: [{ skill, pause: 1 }] },
    ],
  };
  const enrage: Pick<Enrage, "closing_in"> = {
    closing_in: { from: 17.7, until: 4.5, over: 60, every: 1, effects: [], vfx: "wax/creep" },
  };
  const circle: Pick<EffectTargetMechanicCircle, "inner" | "floor"> = { inner: 2, floor: true };
  const row: Pick<EffectTargetMechanicRectangle, "row" | "floor"> = { row: -3, floor: true };
  const hit: Pick<HitEffect, "gather"> = { gather: 1.5 };
  const pulsed: Pick<StatusEffect, "pulsed"> = { pulsed: true };
  const combat: Pick<BalanceCombat, "traps_out"> = { traps_out: 3 };
  const spec: Pick<GeneratorSpec, "nests_apart"> = { nests_apart: 2 };
  const par: Pick<ParRule, "tour"> = { tour: { min: 40, max: 80 } };
  const beam: Pick<ProjectileBeam, "melts"> = { melts: true };
  const pick: Pick<SkillActionParallelNode, "pick"> = { pick: "InTurn" };
  const once: Pick<SkillActionHitEffectNode, "once"> = { once: true };
  const zone: Pick<SkillActionStatusEffectNode, "zone"> = { zone: "wax" };
  const statues: Pick<SkillActionSummonNode, "doorways" | "under"> = { doorways: true, under: [] };
  const scattered: Pick<SkillActionProjectileNode, "scatter"> = { scatter: { count: 4, interval: 0.2, spread: 6 } };
  const channel: Pick<SkillChannel, "turns" | "hold_animation" | "end_animation"> = {
    turns: true,
    hold_animation: "hold",
    end_animation: "end",
  };
  const status: Pick<Status, "death_casts"> = { death_casts: skill };
  const shelter: Pick<Patch, "shelter"> = { shelter: true };
  const vfx: Omit<StatusVfx, "effect"> = {
    body: { tint: 0.5, element: VfxElement.Fire, pattern: "Ember", light: 3 },
    struck: "fire/struck",
    ended: "fire/ended",
  };
  const written = [boss, enrage, circle, row, hit, pulsed, combat, spec, par, beam, pick, once, zone, statues,
    scattered, channel, status, shelter, vfx];
  for (const value of written) expect(JSON.parse(serializeDefinition(value))).toEqual(value);
  expect(AnchorSlot.NestGuard).toBe("NestGuard");
});
