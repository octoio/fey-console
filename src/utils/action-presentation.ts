import {
  EntityType,
  validReference,
  type EntityReference,
} from "@models/common.types";
import type { EffectTargetMechanicInternal as Mechanic } from "@models/effect.types";
import type { ProjectileEntity } from "@models/projectile.types";
import {
  presentationRoles,
  strikeCues,
  skillPresentationProblem,
  chargeProblem,
  SINGLE_CHILD_NODE_TYPES,
  type Skill,
} from "@models/skill.types";
import type { ManaFacts } from "./free-skill-check";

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

type Action = {
  type: string;
  presentation_roles?: string[];
  strike_cue?: unknown;
  hit_effect?: { target_mechanic?: Mechanic };
  status_effect?: { target_mechanic?: Mechanic };
  target_mechanic?: Mechanic;
  projectile?: EntityReference;
  radius?: number;
};

// As fey-data's validate_trap_node: what runs where a trap is set off has no caster to start from
function atAPlace(node: unknown): boolean {
  if (!isActionNode(node)) return false;
  if (node.type === "Sequence" || node.type === "Parallel")
    return Array.isArray(node.children) && node.children.every(atAPlace);
  if (node.type === "Delay" || node.type === "Sound" || node.type === "Bubble") return true;
  if (!["Hit", "Status", "Interrupt", "Cleanse"].includes(node.type)) return false;
  const at = mechanic(node as Action)?.type;
  return node.along === undefined && (at === "Circle" || at === "Self" || at === "Team");
}

function throwsTrap(node: unknown): boolean {
  if (!isActionNode(node)) return false;
  return node.type === "Trap" || throwsTrap(node.child) ||
    (Array.isArray(node.children) && node.children.some(throwsTrap));
}

// Validate only action nodes, leaving embedded effects and other payloads alone.
function visit(
  node: unknown,
  sources: Set<string> | undefined,
  leaves: Action[],
): string | undefined {
  if (!isActionNode(node)) return "Expected a skill action node with a type.";
  const { type } = node;
  const error = sources && fieldProblem(node, type, sources);
  if (error) return error;
  if (type === "Trap" && node.child !== undefined && !atAPlace(node.child))
    return `${node.name || type}: a trap holds only what happens at a place: no shot, move, summon, cast time, line, cone or other trap.`;
  if (SINGLE_CHILD_NODE_TYPES.includes(type)) return visit(node.child, sources, leaves);
  if (type === "Sequence" || type === "Parallel") {
    if (!Array.isArray(node.children))
      return `${type} requires an array of child action nodes.`;
    for (const child of node.children) {
      const problem = visit(child, sources, leaves);
      if (problem) return problem;
    }
  } else leaves.push(node);
}

function mechanic(node: Action) {
  if (node.type === "Hit") return node.hit_effect?.target_mechanic;
  if (node.type === "Status") return node.status_effect?.target_mechanic;
  if (node.type === "Cleanse" || node.type === "Interrupt")
    return node.target_mechanic;
}

function positive(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n) && n > 0;
}

// Only strictly larger extents replace the first winner, including unmarked areas.
function acceptsDirection(leaves: Action[]) {
  let largest = 0;
  let directional = false;
  for (const node of leaves) {
    if (node.type === "Status") continue;
    const m = mechanic(node);
    const extent =
      m?.type === "Rectangle"
        ? m.height
        : m?.type === "Cone" || m?.type === "Circle"
          ? m.radius
          : 0;
    if (positive(extent) && extent > largest) {
      largest = extent;
      directional = m?.type !== "Circle";
    }
  }
  return directional;
}

function radial(m?: Mechanic) {
  return (
    (m?.type === "Circle" ||
      (m?.type === "Cone" &&
        positive(m.angle) &&
        m.angle >= 1 &&
        m.angle <= 360)) &&
    positive(m.radius)
  );
}

function line(m?: Mechanic) {
  return (
    m?.type === "Rectangle" &&
    positive(m.width) &&
    positive(m.height) &&
    (m.from_target == null || m.from_target === false)
  );
}

export type PreviewProjectile = {
  id: string;
  path: string;
  entity: ProjectileEntity;
};

export function projectileProblem(skill: Skill, p?: ProjectileEntity) {
  if (skill.channel != null) {
    if (
      skill.target_type === "None" &&
      p?.type === "Beam" &&
      positive(p.range) &&
      positive(p.width)
    )
      return;
  } else if (
    skill.target_type === "Position" &&
    (p?.type === "Arc" || (p?.type === "Straight" && positive(p.max_range))) &&
    positive(p.radius)
  )
    return;
  return "Preview requires a ground Arc or Straight projectile, or a channelled Beam with a None target.";
}

export const weaponWarning =
  "Weapon validation is unavailable. Open the full data folder in Load Files to validate basic attacks.";

export function hasDirectHit(skill: Skill) {
  const leaves: Action[] = [];
  visit(skill.execution_root, undefined, leaves);
  return leaves.some((node) => node.type === "Hit");
}

export function authoredStrike(skill?: Skill) {
  return skill?.attack_timing?.type === "Strike" && hasDirectHit(skill);
}

export const preserveStrike = `Keep Strike timing with hit_delay. ${weaponWarning}`;

export function strikeRequirement(id: string, facts: ManaFacts, loadedStrikeId?: string) {
  if (facts.weaponAttacks.includes(id))
    return "A weapon basic attack with a direct Hit requires Strike timing with hit_delay.";
  const loadedStrike = loadedStrikeId !== undefined && loadedStrikeId === id;
  if (!facts.weaponScanComplete && (loadedStrike || facts.strikeSkills.includes(id)))
    return preserveStrike;
}

function actionTimingProblem(node: Action, skill: Skill, requirement?: string) {
  if (node.strike_cue !== undefined && skill.attack_timing == null)
    return "strike_cue requires attack_timing.";
  if (node.type === "Hit" &&
      (skill.attack_timing?.type !== "Strike" || skill.hit_delay == null))
    return requirement;
}

// What the whole skill is held to, before its nodes' roles; fills `leaves` with its action nodes
function skillProblem(skill: Skill, leaves: Action[]) {
  const problem =
    visit(skill.execution_root, new Set(), leaves) ??
    skillPresentationProblem(skill) ??
    chargeProblem(skill);
  if (problem) return problem;
  if (skill.target_type !== "Position" && throwsTrap(skill.execution_root))
    return "A trap is thrown at the ground: the skill needs a Position target.";
}

// Graph export uses the folder scan. JSON save resolves the same source from disk.
export function actionProblem<
  T extends string | undefined | Promise<string | undefined>,
>(skill: Skill, checkProjectile: (id: string) => T, requirement?: string): string | T | undefined {
  const leaves: Action[] = [];
  const problem = skillProblem(skill, leaves);
  if (problem) return problem;
  const ground = skill.target_type === "Position" && skill.channel == null;
  let projectileId: string | undefined;
  for (const node of leaves) {
    const timingError = actionTimingProblem(node, skill, requirement);
    if (timingError) return timingError;
    const m = mechanic(node);
    for (const role of node.presentation_roles ?? []) {
      if (role === "ReleaseReach") {
        if (!radial(m))
          return "ReleaseReach requires a positive Circle or Cone with angle 1–360.";
      } else if (role === "FlightLine") {
        if (!line(m))
          return "FlightLine requires a positive Rectangle starting at the caster.";
      } else if (node.type === "Projectile") {
        if (!validReference(node.projectile, EntityType.Projectile))
          return "Preview requires a projectile reference.";
        projectileId = node.projectile.id;
      } else if (node.type === "Bubble") {
        if (!ground || !positive(node.radius))
          return "Bubble Preview requires ground aim and a positive radius.";
      } else {
        const direction =
          skill.target_type === "None" &&
          skill.channel == null &&
          m?.type !== "Circle" &&
          acceptsDirection(leaves);
        if (!(ground || direction) || !(radial(m) || line(m)))
          return "Preview requires compatible ground or directional aim and valid area geometry.";
      }
    }
  }
  if (projectileId) return checkProjectile(projectileId);
}
