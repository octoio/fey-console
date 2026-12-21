import {
  GroundKind,
  GroundSpan,
  GroundZone,
  ObstacleShape,
} from "@models/stage.types";

function zoneProblem(span: GroundSpan, { kind, shape }: GroundZone, i: number) {
  if (!Array.isArray(span) || span.length !== 2)
    return `ground ${i} needs a River, Deck or Bay span pair.`;
  const [role, ref] = span;
  const label = `ground ${i} ${role}`;
  if (role === "River") {
    if (typeof ref !== "string" || !ref) return `${label} needs a group name.`;
    if (kind !== GroundKind.Water) return `${label} must be Water.`;
    return;
  }
  if (role !== "Deck" && role !== "Bay")
    return `ground ${i} needs a River, Deck or Bay span.`;
  if (kind !== GroundKind.Paved || shape !== ObstacleShape.Box)
    return `${label} must be a Paved Box.`;
  if (
    typeof ref?.group !== "string" ||
    !ref.group ||
    typeof ref.deck_id !== "string" ||
    !ref.deck_id
  )
    return `${label} needs a group and deck_id.`;
  if (role === "Bay") {
    if (
      typeof ref.positive !== "boolean" ||
      typeof ref.negative !== "boolean" ||
      !(ref.positive || ref.negative)
    )
      return `${label} needs both side flags with positive or negative enabled.`;
  }
}

// Mirror stage.atd and validate_ground_zones. References may point forward.
export function groundSpanProblem(
  ground: GroundZone[] = [],
): string | undefined {
  const rivers = new Set<string>();
  const decks = new Map<string, Map<string, number>>();

  for (const [i, zone] of ground.entries()) {
    const { span } = zone;
    if (span === undefined) continue;
    const problem = zoneProblem(span, zone, i);
    if (problem) return problem;
    const [role, ref] = span;
    const label = `ground ${i} ${role}`;
    if (role === "River") {
      if (rivers.has(ref))
        return `${label} duplicates River group ${ref}. Keep only one.`;
      rivers.add(ref);
    } else if (role === "Deck") {
      const group = decks.get(ref.group) ?? new Map<string, number>();
      if (group.has(ref.deck_id))
        return `${label} duplicates Deck ${ref.deck_id} in group ${ref.group}. Keep only one.`;
      group.set(ref.deck_id, i);
      decks.set(ref.group, group);
    }
  }

  for (const [i, { span, yaw }] of ground.entries()) {
    if (!span || span[0] === "River") continue;
    const [role, { group, deck_id }] = span;
    if (role === "Deck") {
      if (!rivers.has(group))
        return `ground ${i} Deck needs a River in group ${group}.`;
    } else {
      const index = decks.get(group)?.get(deck_id);
      if (index === undefined)
        return `ground ${i} Bay needs Deck ${deck_id} in group ${group}.`;
      const expected = ground[index].yaw ?? 0;
      if ((yaw ?? 0) !== expected)
        return `ground ${i} Bay must match ground ${index} Deck yaw (${expected}°).`;
    }
  }
}
