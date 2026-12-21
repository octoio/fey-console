import type { Skill } from "./skill.types";

// fey_core walks the cast gate's child at depth 1. Loops spend a visit per
// iteration as well as one per node. Clip impacts are compared as f32 seconds.
const seconds = (ticks: bigint) => Math.fround(Math.fround(Number(ticks)) / 30);
const maxTick = (1n << 64n) - 1n;

function advance(start: bigint, duration: unknown) {
  if (
    typeof duration !== "number" ||
    !Number.isFinite(duration) ||
    duration < 0
  )
    throw new Error("attack_timing requires finite, non-negative durations.");
  if (!duration) return start;
  const ticks = Math.max(1, Math.ceil(duration * 30 - 1e-9));
  if (!Number.isFinite(ticks) || start + BigInt(ticks) >= maxTick)
    throw new Error("attack_timing exceeds the scheduler tick range.");
  return start + BigInt(ticks);
}

export function timingProblem({
  attack_timing,
  hit_delay,
  execution_root,
}: Skill) {
  if (attack_timing?.type === "Strike") {
    if (
      typeof hit_delay !== "number" ||
      !Number.isFinite(Math.fround(hit_delay)) ||
      hit_delay < 0.05
    )
      return "Strike attack_timing requires hit_delay of at least 0.05 seconds.";
  } else if (hit_delay != null)
    return "hit_delay requires Strike attack_timing.";

  if (!attack_timing) return;

  let budget = 10_000;
  let earliest = Infinity;
  const beats: number[] = [];
  function spend() {
    if (--budget < 0)
      throw new Error("attack_timing exceeds 10,000 scheduler visits.");
  }

  function walk(
    value: unknown,
    at: bigint,
    depth: number,
    repeated: boolean,
  ): bigint {
    if (depth > 32)
      throw new Error("attack_timing exceeds the scheduler depth of 32.");
    spend();
    if (!value || typeof value !== "object" || !("type" in value))
      throw new Error("attack_timing requires an action node.");
    const node = value as Record<string, unknown>;
    switch (node.type) {
      case "Sequence":
      case "Parallel": {
        const { loop, children } = node;
        if (
          typeof loop !== "number" ||
          !Number.isInteger(loop) ||
          loop < 1 ||
          !Array.isArray(children)
        ) {
          throw new Error(
            "attack_timing needs a positive loop count and children.",
          );
        }
        for (let i = 0; i < loop; i++) {
          spend();
          const start = at;
          for (const child of children) {
            const end = walk(
              child,
              node.type === "Parallel" ? start : at,
              depth + 1,
              repeated || i > 0,
            );
            if (end > at) at = end;
          }
        }
        return at;
      }
      case "Requirement":
        throw new Error("attack_timing needs an unconditional schedule.");
      case "Delay":
        return advance(at, node.delay);
      case "Animation":
        return advance(at, node.duration);
      case "Sound":
        return at;
      default:
        earliest = Math.min(earliest, seconds(at));
        if (
          node.type === "Hit" &&
          (node.strike_cue === "Each" ||
            (repeated && node.strike_cue === "RepeatsOnly"))
        )
          beats.push(seconds(at));
        return node.type === "Move" ? advance(at, node.duration) : at;
    }
  }

  const root =
    execution_root?.type === "Requirement" && "child" in execution_root
      ? execution_root.child
      : execution_root;
  try {
    walk(root, 0n, 1, false);
  } catch (error) {
    return error instanceof Error ? error.message : "Invalid attack_timing.";
  }
  let previous = hit_delay == null ? earliest : Math.fround(hit_delay);
  if (!Number.isFinite(previous))
    return "FirstEffectFor attack_timing requires an effect.";
  for (const beat of beats.sort((a, b) => a - b)) {
    if (beat <= previous)
      return "strike_cue impacts must increase strictly after the first impact.";
    previous = beat;
  }
}
