import { presentationRoles, strikeCues } from "@models/skill.types";

export function rolesFor(type: string): readonly string[] {
  return Object.hasOwn(presentationRoles, type)
    ? presentationRoles[type as keyof typeof presentationRoles]
    : [];
}

function fieldProblem(node: Record<string, unknown>, type: string) {
  const label = node.name || type;
  const roles = node.presentation_roles;
  const allowed = rolesFor(type);
  if (
    roles !== undefined &&
    (!allowed.length ||
      !Array.isArray(roles) ||
      new Set(roles).size !== roles.length ||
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

  if (type === "Bubble") {
    for (const field of ["radius", "duration"]) {
      const number = node[field];
      if (typeof number !== "number" || !Number.isFinite(number) || number < 0)
        return `${label}: ${field} must be a non-negative number.`;
    }
  }
}

// Validate only action nodes, leaving embedded effects and other payloads alone.
export function actionProblem(value: unknown): string | undefined {
  if (!value || typeof value !== "object") return;
  const node = value as Record<string, unknown>;
  const type = typeof node.type === "string" ? node.type : "Unknown";
  const error = fieldProblem(node, type);
  if (error) return error;
  if (type === "Requirement") return actionProblem(node.child);
  if (
    (type === "Sequence" || type === "Parallel") &&
    Array.isArray(node.children)
  ) {
    for (const child of node.children) {
      const problem = actionProblem(child);
      if (problem) return problem;
    }
  }
}
