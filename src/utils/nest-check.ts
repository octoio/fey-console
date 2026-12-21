import type { Balance } from "@models/balance.types";
import type { Character } from "@models/character.types";
import { type Quest, questNodesDepthFirst } from "@models/quest.types";

const positive = (value: number) => Number.isFinite(value) && value > 0;

/** Check breeding and goo settings while scanning each entity, before editing. */
export function nestProblems({
  type,
  key,
  entity,
}: { key: string } & (
  | { type: "Balance"; entity?: Partial<Balance> }
  | { type: "Character"; entity?: Partial<Character> }
  | { type: "Quest"; entity?: Partial<Quest> }
)): string[] {
  const problems: string[] = [];
  if (type === "Balance") {
    const speed = entity?.nest_speed_per_level;
    if (speed === undefined || !Number.isFinite(speed) || speed < 0)
      problems.push(`Balance ${key}: nest_speed_per_level must be finite and nonnegative`);
  }
  if (type === "Character" && entity) {
    const { nest, goo_splash_at: splash } = entity;
    if (nest && !positive(nest.spawn_radius))
      problems.push(`Character ${key}: nest.spawn_radius must be finite and positive`);
    if (splash !== undefined && !(positive(splash) && splash < 1))
      problems.push(`Character ${key}: goo_splash_at must be strictly between 0 and 1`);
  }
  if (type === "Quest" && entity?.root) {
    for (const node of questNodesDepthFirst(entity.root)) {
      if (node.type === "Action" && node.action?.type === "StartEscalation" && !positive(node.action.roam_radius))
        problems.push(`Quest ${key} node ${node.id}: roam_radius must be finite and positive`);
    }
  }
  return problems;
}
