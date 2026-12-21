import { StageLook } from "@models/stage.types";

// Mirror stage.atd and validate_stage_look without rewriting the loaded JSON.
export const stageLookProblems = (look?: StageLook): string[] => {
  if (look === undefined) return [];
  if (!look || typeof look !== "object" || Array.isArray(look))
    return ["Provide a stage look object or remove look."];

  const problems: string[] = [];
  const { grass, light, brazier, water, wade_depth } = look;
  if (grass !== undefined && (!Array.isArray(grass) || grass.length !== 3))
    problems.push("Provide exactly three colours in look.grass.");
  const fog = light?.fog;
  if (!Array.isArray(fog) || fog.length !== 2 || !fog.every(Number.isFinite) || fog[0] >= fog[1])
    problems.push("Set look.light.fog to two distances with the first below the second.");
  if (brazier !== undefined && (!Array.isArray(brazier?.anchors) || !brazier.anchors.length))
    problems.push("Add at least one entry to look.brazier.anchors.");
  if (water !== undefined && (!Number.isFinite(water?.stretch) || water.stretch <= 0))
    problems.push("Set look.water.stretch above zero.");
  if (wade_depth !== undefined && (!Number.isFinite(wade_depth) || wade_depth < 0))
    problems.push("Set look.wade_depth to zero or greater.");
  if (light?.tone_reference !== undefined && typeof light.tone_reference !== "boolean")
    problems.push("Set look.light.tone_reference to true or false.");
  return problems;
};
