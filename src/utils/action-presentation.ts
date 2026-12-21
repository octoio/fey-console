import { presentationRoles, strikeCues } from "@models/skill.types";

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

// Validate only action nodes, leaving embedded effects and other payloads alone.
function visit(value: unknown, sources: Set<string>): string | undefined {
  if (!value || typeof value !== "object") return;
  const node = value as Record<string, unknown>;
  const type = typeof node.type === "string" ? node.type : "Unknown";
  const error = fieldProblem(node, type, sources);
  if (error) return error;
  if (type === "Requirement") return visit(node.child, sources);
  if (
    (type === "Sequence" || type === "Parallel") &&
    Array.isArray(node.children)
  ) {
    for (const child of node.children) {
      const problem = visit(child, sources);
      if (problem) return problem;
    }
  }
}

// A loop revisits the same source. Count each authored node only once.
export function actionProblem(value: unknown): string | undefined {
  return visit(value, new Set());
}
