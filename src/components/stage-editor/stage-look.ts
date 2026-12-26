import { audioProblem } from "@models/audio.types";
import { EntityType, validReference } from "@models/common.types";
import { ALL_STAGE_THEMES, backdrops, Gloom, lightAnchors, paints, pourShares, StageLook, steps } from "@models/stage.types";

const tuple = (value: unknown, length: number) =>
  Array.isArray(value) && value.length === length && value.every(Number.isFinite);

function fields<T extends object>(
  problems: string[],
  path: string,
  record: T,
  keys: (keyof T & string)[],
  kind: "number" | "boolean" | "colour",
) {
  for (const key of keys) {
    const value = record[key];
    const valid =
      kind === "colour"
        ? tuple(value, 3)
        : kind === "number"
          ? Number.isFinite(value)
          : typeof value === "boolean";
    if (!valid)
      problems.push(`Provide a ${kind === "colour" ? "numeric RGB triple" : kind} for ${path}.${key}.`);
  }
}

// The rules of fey-data's gloom type.
function checkGloom(problems: string[], gloom: Gloom) {
  const path = "look.light.gloom";
  const above = (key: keyof Gloom, low: number) => {
    if (!(gloom[key] > low)) problems.push(`Set ${path}.${key} above ${low}.`);
  };
  const share = (key: keyof Gloom) => {
    if (!(gloom[key] >= 0 && gloom[key] <= 1)) problems.push(`Set ${path}.${key} between 0 and 1.`);
  };
  if (!(gloom.levels >= 1)) problems.push(`Set ${path}.levels to 1 or more.`);
  above("gain_seconds", 0);
  above("clear_seconds", 0);
  above("sight_far", 0);
  above("sight_near", 0);
  if (!(gloom.sight_soft >= 0)) problems.push(`Set ${path}.sight_soft to 0 or more.`);
  share("shade_max");
  share("hide_shade");
  if (gloom.sight_near > gloom.sight_far)
    problems.push(`Set ${path}.sight_near no further than sight_far.`);
}

function checkLight(problems: string[], light: StageLook["light"]) {
  if (light == null) {
    problems.push("Add lighting to look.light.");
    return;
  }
  fields(problems, "look.light", light, ["moon", "ambient", "lamps"], "number");
  fields(problems, "look.light", light, ["moon_colour", "ambient_colour", "sky"], "colour");
  fields(problems, "look.light", light, ["dark", "lantern", "outside", "indoor"], "boolean");
  const { fog, sun, vault, gloom, tone_reference } = light;
  if (!tuple(fog, 2) || fog[0] >= fog[1])
    problems.push("Set look.light.fog to two distances with the first below the second.");
  // A transition to sunset from a negative elevation crosses zero, where
  // the client divides by tan(0) to place the light.
  if (!tuple(sun, 2) || sun[0] <= 0)
    problems.push("Set look.light.sun to a positive elevation and a numeric rotation.");
  if (tone_reference != null && typeof tone_reference !== "boolean")
    problems.push("Set look.light.tone_reference to true or false.");
  if (tone_reference === true && Number.isFinite(light.moon) && light.moon <= 0)
    problems.push("A daylight reference requires a positive look.light.moon.");
  const lit = (intensity: number, colour: StageLook["light"]["sky"]) =>
    Number.isFinite(intensity) && intensity > 0 && tuple(colour, 3) && colour.some((channel) => channel > 0);
  if (!lit(light.moon, light.moon_colour) && !lit(light.ambient, light.ambient_colour)) {
    problems.push(
      "Lighting is blank. Set a positive Moon or Ambient intensity and a nonblack matching colour.",
    );
  }
  if (vault != null) {
    fields(
      problems,
      "look.light.vault",
      vault,
      ["fill_intensity", "fill_height", "fill_reach", "rock_self_lit"],
      "number",
    );
    fields(problems, "look.light.vault", vault, ["stone"], "colour");
  }
  if (gloom != null) checkGloom(problems, gloom);
}

function checkAnchors(problems: string[], { torches, brazier }: StageLook) {
  if (!Array.isArray(torches)) problems.push("Provide a list in look.torches.");
  else {
    torches.forEach((group, i) => {
      if (!lightAnchors.includes(group?.anchor)) problems.push(`Choose a valid look.torches[${i}].anchor.`);
      if (!Array.isArray(group?.offsets) || !group.offsets.every((offset) => tuple(offset, 2)))
        problems.push(`Provide numeric pairs in look.torches[${i}].offsets.`);
    });
  }
  if (brazier != null) {
    if (
      !Array.isArray(brazier.anchors) ||
      !brazier.anchors.length ||
      !brazier.anchors.every((anchor) => lightAnchors.includes(anchor))
    )
      problems.push("Choose at least one valid anchor in look.brazier.anchors.");
    if (!tuple(brazier.offset, 2)) problems.push("Provide a numeric pair for look.brazier.offset.");
  }
}

const share = (value: unknown) => Number.isFinite(value) && (value as number) >= 0 && (value as number) <= 1;

function checkPour(problems: string[], pour: NonNullable<StageLook["dress"]>["pour"]) {
  if (pour == null) return;
  if (!Array.isArray(pour)) {
    problems.push("Provide a list in look.dress.pour.");
    return;
  }
  pour.forEach((ring, i) => {
    const at = `look.dress.pour[${i}]`;
    for (const key of pourShares)
      if (!share(ring?.[key])) problems.push(`Set ${at}.${key} to a number from 0 to 1.`);
    if (i && !(ring?.within > pour[i - 1]?.within))
      problems.push(`Set ${at}.within above that of the ring inside it.`);
    if (!Array.isArray(ring?.floors) || !ring.floors.every((weight) => Number.isFinite(weight) && weight >= 0))
      problems.push(`Provide nonnegative weights in ${at}.floors.`);
  });
}

function checkTint(problems: string[], tint: StageLook["tint"]) {
  if (tint == null) return;
  if (!Array.isArray(tint.swatches) || !tint.swatches.every((c) => tuple(c, 3)))
    problems.push("Provide numeric RGB triples in look.tint.swatches.");
  for (const key of ["fill", "lantern"] as const)
    if (tint[key] != null) fields(problems, "look.tint", tint, [key], "colour");
  if (tint.fire != null) fields(problems, "look.tint.fire", tint.fire, ["edge", "heart", "light"], "colour");
}

function checkGround(problems: string[], look: StageLook) {
  const { grass, water, dress, wade_depth } = look;
  if (!paints.includes(look.paint)) problems.push("Choose a valid look.paint.");
  if (!backdrops.includes(look.backdrop)) problems.push("Choose a valid look.backdrop.");
  if (look.pack_parent != null && !ALL_STAGE_THEMES.includes(look.pack_parent))
    problems.push("Choose a stage theme for look.pack_parent.");
  for (const key of ["dry_step", "water_step"] as const)
    if (look[key] != null && !steps.includes(look[key])) problems.push(`Choose a valid look.${key}.`);

  if (wade_depth != null && (!Number.isFinite(wade_depth) || wade_depth < 0))
    problems.push("Set look.wade_depth to zero or greater.");
  if (grass != null && (!Array.isArray(grass) || grass.length !== 3 || !grass.every((c) => tuple(c, 3))))
    problems.push("Provide exactly three numeric RGB triples in look.grass.");
  if (dress != null) {
    fields(
      problems,
      "look.dress",
      dress,
      ["rock_shell", "slab_floor", "door_frames", "channel_dress"],
      "boolean",
    );
    if (dress.growth != null && typeof dress.growth !== "boolean")
      problems.push("Set look.dress.growth to true or false.");
    checkPour(problems, dress.pour);
  }
  checkTint(problems, look.tint);
  if (water != null) {
    fields(problems, "look.water", water, ["deep_a", "deep_b", "sheen", "shallows"], "colour");
    fields(
      problems,
      "look.water",
      water,
      ["sheen_strength", "ripple_mix", "crest", "trough", "shore_strength"],
      "number",
    );
    if (!tuple(water.flow, 2)) problems.push("Provide a numeric pair for look.water.flow.");
    if (!Number.isFinite(water.stretch) || water.stretch <= 0)
      problems.push("Set look.water.stretch above zero.");
  }
}

function checkDrainWarning(problems: string[], warning: StageLook["drain_warning"]) {
  if (warning == null) return;
  const path = "look.drain_warning";
  for (const key of ["eye_rows", "eye_columns"] as const) {
    if (!Number.isInteger(warning[key]) || warning[key] < 1 || warning[key] > 16)
      problems.push(`Set ${path}.${key} to an integer from 1 to 16.`);
  }
  if (typeof warning.notice !== "string") problems.push(`Provide text for ${path}.notice.`);
  if (!Number.isInteger(warning.notice_gap_ticks) || warning.notice_gap_ticks < 0)
    problems.push(`Provide a nonnegative integer for ${path}.notice_gap_ticks.`);
  if (!Array.isArray(warning.sounds)) {
    problems.push(`Provide a list in ${path}.sounds.`);
    return;
  }
  warning.sounds.forEach((sound, i) => {
    const at = `${path}.sounds[${i}]`;
    if (!validReference(sound?.sound, EntityType.Sound)) problems.push(`Invalid Sound reference in ${at}.sound.`);
    if (!Number.isFinite(sound?.gain) || sound.gain < 0) problems.push(`Set ${at}.gain to zero or greater.`);
    if (sound?.pitched != null && typeof sound.pitched !== "boolean")
      problems.push(`Set ${at}.pitched to true or false.`);
    const ticks = sound?.offset_ticks;
    if (!Array.isArray(ticks) || !ticks.length ||
        !ticks.every((tick, j) => Number.isInteger(tick) && tick >= 0 && (!j || tick > ticks[j - 1])))
      problems.push(`Provide strictly increasing nonnegative integers in ${at}.offset_ticks.`);
  });
}

// ATD treats null as absent for optional fields. Never normalize the loaded JSON.
export const stageLookProblems = (look?: StageLook | null): string[] => {
  if (look == null) return [];
  if (typeof look !== "object" || Array.isArray(look)) return ["Provide a stage look object or remove look."];
  const problems: string[] = [];
  const music = audioProblem("music_scene", look.music_scene);
  if (music) problems.push("look." + music);
  checkDrainWarning(problems, look.drain_warning);
  checkLight(problems, look.light);
  checkGround(problems, look);
  checkAnchors(problems, look);
  return problems;
};
