import { presentationRoles, strikeCues, type SkillEntityDefinition } from "@models/skill.types";

export function rolesFor(type: string): readonly string[] {
  return Object.hasOwn(presentationRoles, type)
    ? presentationRoles[type as keyof typeof presentationRoles]
    : [];
}

function fieldProblem(
  node: Record<string, unknown>,
  type: string,
  sources: Set<string>,
) {
  const label = node.name || type;
  const roles = node.presentation_roles;
  const allowed = rolesFor(type);
  if (
    roles !== undefined &&
    (!allowed.length ||
      !Array.isArray(roles) ||
      roles.some((role) => !allowed.includes(role)))
  )
    return `${label}: presentation_roles must contain unique roles allowed on ${type}.`;

  if (
    node.strike_cue !== undefined &&
    (type !== "Hit" || !strikeCues.some((cue) => cue === node.strike_cue))
  )
    return `${label}: strike_cue must be Each or RepeatsOnly on a Hit.`;

  if (
    node.combo_summary !== undefined &&
    (type !== "Hit" || typeof node.combo_summary !== "boolean")
  )
    return `${label}: combo_summary must be a boolean on a Hit.`;

  const claims = Array.isArray(roles)
    ? roles.map((role) => `presentation_roles entry ${role}`)
    : [];
  if (node.combo_summary === true) claims.push("combo_summary");
  for (const source of claims) {
    if (sources.has(source))
      return `${label}: duplicate ${source}. Only one source per skill is allowed.`;
    sources.add(source);
  }

  if (type === "Bubble") {
    for (const field of ["radius", "duration"]) {
      const number = node[field];
      if (typeof number !== "number" || !Number.isFinite(number) || number < 0)
        return `${label}: ${field} must be a non-negative number.`;
    }
  }
}

export function isActionNode(
  value: unknown,
): value is Record<string, unknown> & { type: string } {
  return (
    !!value &&
    typeof value === "object" &&
    "type" in value &&
    typeof value.type === "string" &&
    value.type.length > 0
  );
}

interface ActionCheck {
  sources: Set<string>;
  timed: boolean;
  missingSwing: boolean;
}

// Validate only action nodes, leaving embedded effects and other payloads alone.
function visit(node: unknown, check: ActionCheck): string | undefined {
  if (!isActionNode(node)) return "Expected a skill action node with a type.";
  const { type } = node;
  const error = fieldProblem(node, type, check.sources);
  if (error) return error;
  if (type === "Hit" && check.missingSwing)
    return "A weapon basic attack with a direct Hit requires Strike timing with hit_delay.";
  if (!check.timed && node.strike_cue !== undefined) return "strike_cue requires attack_timing.";
  if (type === "Requirement") return visit(node.child, check);
  if (type === "Sequence" || type === "Parallel") {
    if (!Array.isArray(node.children))
      return `${type} requires an array of child action nodes.`;
    for (const child of node.children) {
      const problem = visit(child, check);
      if (problem) return problem;
    }
  }
}

// A loop revisits the same source. Count each authored node only once.
export function actionProblem(
  { id, entity }: SkillEntityDefinition,
  weaponAttacks: readonly string[],
): string | undefined {
  return visit(entity.execution_root, {
    sources: new Set(),
    timed: entity.attack_timing != null,
    missingSwing: weaponAttacks.includes(id) &&
      (entity.attack_timing?.type !== "Strike" || entity.hit_delay == null),
  });
}
