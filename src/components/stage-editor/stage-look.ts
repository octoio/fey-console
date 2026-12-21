import { StageLook } from "@models/stage.types";

const requiredLookProblems = (look: StageLook): string[] => {
  const problems: string[] = [];
  const { light, brazier, water, dress, torches } = look;

  // ATD reads null as absent only for optional fields. Check required members
  // of each present record, leaving fields with range checks to those checks.
  const requireFields = <T extends object>(
    path: string,
    record: T,
    fields: (keyof T & string)[],
  ) => {
    for (const field of fields)
      if (record?.[field] == null) problems.push(`Provide ${path}.${field}.`);
  };
  requireFields("look", look, ["paint", "backdrop", "light"]);
  if (!Array.isArray(torches)) problems.push("Provide a list in look.torches.");
  else {
    torches.forEach((group, i) =>
      requireFields(`look.torches[${i}]`, group, ["anchor", "offsets"]),
    );
  }
  if (light != null) {
    requireFields("look.light", light, [
      "moon", "ambient", "lamps", "moon_colour", "ambient_colour", "sky",
      "sun", "dark", "lantern", "outside", "indoor",
    ]);
  }
  if (light?.vault != null) {
    requireFields("look.light.vault", light.vault, [
      "fill_intensity", "fill_height", "fill_reach", "rock_self_lit", "stone",
    ]);
  }
  if (water != null) {
    requireFields("look.water", water, [
      "deep_a", "deep_b", "sheen", "sheen_strength", "shallows", "flow",
      "ripple_mix", "crest", "trough", "shore_strength",
    ]);
  }
  if (dress != null) {
    requireFields("look.dress", dress, [
      "rock_shell", "slab_floor", "door_frames", "channel_dress", "growth",
    ]);
  }
  if (brazier != null) requireFields("look.brazier", brazier, ["offset"]);

  return problems;
};

// Mirror stage.atd and validate_stage_look without rewriting the loaded JSON.
export const stageLookProblems = (look?: StageLook | null): string[] => {
  if (look == null) return [];
  if (typeof look !== "object" || Array.isArray(look))
    return ["Provide a stage look object or remove look."];

  const problems = requiredLookProblems(look);
  const { grass, light, brazier, water, wade_depth } = look;
  if (grass != null && (!Array.isArray(grass) || grass.length !== 3))
    problems.push("Provide exactly three colours in look.grass.");
  const fog = light?.fog;
  if (!Array.isArray(fog) || fog.length !== 2 || !fog.every(Number.isFinite) || fog[0] >= fog[1])
    problems.push("Set look.light.fog to two distances with the first below the second.");
  if (brazier != null && (!Array.isArray(brazier.anchors) || !brazier.anchors.length))
    problems.push("Add at least one entry to look.brazier.anchors.");
  if (water != null && (!Number.isFinite(water.stretch) || water.stretch <= 0))
    problems.push("Set look.water.stretch above zero.");
  if (wade_depth != null && (!Number.isFinite(wade_depth) || wade_depth < 0))
    problems.push("Set look.wade_depth to zero or greater.");
  if (light?.tone_reference != null && typeof light.tone_reference !== "boolean")
    problems.push("Set look.light.tone_reference to true or false.");
  return problems;
};
