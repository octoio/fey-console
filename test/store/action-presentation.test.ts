import { expect, it, vi } from "vitest";
import {
  createDefaultProjectile,
  type ProjectileType,
} from "@models/projectile.types";
import { useSkillStore } from "@store/skill.store";
import { fileUtils } from "@utils/file-utils";
import { skillSaveProblem } from "@utils/release-status";

const circle = { type: "Circle", radius: 3 };
const store = useSkillStore.getState;
const skill = (...children: object[]) =>
  JSON.stringify({
    type: "Skill",
    entity: {
      target_type: "Position",
      attack_timing: { type: "Strike" },
      hit_delay: 0.05,
      execution_root: {
        type: "Requirement",
        name: "gate",
        child: {
          type: "Sequence",
          name: "loop",
          loop: 3,
          children: [
            { type: "Delay", delay: 0.1 },
            { type: "Parallel", name: "wave", loop: 2, children },
          ],
        },
      },
    },
  });

it("keeps action fields attached through nested loop edits, reorder and reimport", () => {
  const hit = {
    type: "Hit",
    name: "one",
    hit_effect: { future: 1, target_mechanic: circle },
    combo_summary: false,
  };
  const other = {
    type: "Sequence",
    name: "second wave",
    loop: 1,
    children: [
      { type: "Delay", delay: 0.1 },
      { type: "Hit", name: "two", strike_cue: "Each", combo_summary: true },
      { type: "Delay", delay: 0.1 },
    ],
  };
  const bubble = {
    type: "Bubble",
    name: "ward",
    radius: 3,
    duration: 2,
    future: "keep",
  };
  const rest = [
    { type: "Hit", name: "disabled", combo_summary: false },
    { type: "Hit", name: "untouched" },
  ];
  store().importFromJson(skill(hit, other, bubble, ...rest));
  const id = (name: string) =>
    store().nodes.find((n) => n.data.name === name)!.id;
  const fields = {
    presentation_roles: ["Preview", "ReleaseReach"],
    strike_cue: "RepeatsOnly",
  } as const;
  store().updateNode(id("one"), {
    ...fields,
    presentation_roles: [...fields.presentation_roles],
  });
  store().reorderNode(id("one"), "right");
  store().importFromJson(store().exportToJson());
  expect(JSON.parse(store().exportToJson())).toEqual(
    JSON.parse(skill(other, { ...hit, ...fields }, bubble, ...rest)),
  );
  store().updateNode(id("one"), {
    presentation_roles: undefined,
    strike_cue: undefined,
  });
  store().updateNode(id("ward"), { presentation_roles: ["Preview"] });
  expect(JSON.parse(store().exportToJson())).toEqual(
    JSON.parse(
      skill(
        other,
        hit,
        { ...bubble, presentation_roles: ["Preview"] },
        ...rest,
      ),
    ),
  );
});

it.each([
  { type: "Hit", presentation_roles: ["Preview", "Preview"] },
  { type: "Hit", presentation_roles: "Preview" },
  { type: "Hit", presentation_roles: null },
  { type: "Hit", presentation_roles: ["Unknown"] },
  { type: "Status", presentation_roles: ["FlightLine"] },
  { type: "Projectile", presentation_roles: ["FlightLine"] },
  { type: "Interrupt", presentation_roles: ["ReleaseReach"] },
  { type: "Delay", presentation_roles: ["Preview"] },
  {
    type: "Bubble",
    radius: 1,
    duration: 2,
    presentation_roles: ["FlightLine"],
  },
  { type: "Bubble", duration: 2 },
  { type: "Hit", strike_cue: "Once" },
  { type: "Status", strike_cue: "Each" },
  { type: "Hit", combo_summary: "false" },
  { type: "Interrupt", combo_summary: false },
])("blocks malformed graph export and JSON save for %j", async (action) => {
  const json = skill(action);
  store().importFromJson(json);
  expect(() => store().exportToJson()).toThrow(
    /presentation_roles|strike_cue|combo_summary|radius/,
  );
  expect(
    await skillSaveProblem(
      {} as FileSystemDirectoryHandle,
      "a.skill.json",
      json,
      [],
    ),
  ).toMatch(/presentation_roles|strike_cue|combo_summary|radius/);
});

it("round trips Interrupt Preview alongside Status ReleaseReach", () => {
  const json = skill(
    {
      type: "Interrupt",
      target_mechanic: circle,
      presentation_roles: ["Preview"],
    },
    {
      type: "Status",
      status_effect: { target_mechanic: circle },
      presentation_roles: ["ReleaseReach"],
    },
  );
  store().importFromJson(json);
  expect(JSON.parse(store().exportToJson())).toEqual(JSON.parse(json));
});

it.each([
  ["Preview", "Interrupt"],
  ["ReleaseReach", "Status"],
  ["FlightLine", "Hit"],
  ["combo_summary", "Hit"],
])(
  "rejects a second %s source across nested sibling branches",
  async (source, type) => {
    const fields =
      source === "combo_summary"
        ? { combo_summary: true }
        : { presentation_roles: [source] };
    const json = skill(
      { type: "Sequence", loop: 2, children: [{ type: "Hit", ...fields }] },
      { type: "Requirement", child: { type, ...fields } },
    );
    store().importFromJson(json);
    expect(
      await skillSaveProblem(
        {} as FileSystemDirectoryHandle,
        "a.skill.json",
        json,
        [],
      ),
    ).toContain(source);
    expect(() => store().exportToJson()).toThrow(source);
  },
);

const cone = { type: "Cone", radius: 3, angle: 90 };
const line = { type: "Rectangle", width: 1, height: 3 };
const hit = (target_mechanic: object, role = "Preview") => ({
  type: "Hit",
  hit_effect: { target_mechanic },
  presentation_roles: [role],
});
const cleanse = { type: "Cleanse", target_mechanic: circle };
function cast(patch: object, ...actions: object[]) {
  const definition = JSON.parse(skill(...actions));
  Object.assign(definition.entity, patch);
  return JSON.stringify(definition);
}

async function rejected(json: string, reason: string) {
  expect(store().importFromJson(json)).toBe(true);
  expect(() => store().nodesToSkill()).toThrow(reason);
  expect(() => store().exportToJson()).toThrow(reason);
  expect(
    await skillSaveProblem(
      {} as FileSystemDirectoryHandle,
      "a.skill.json",
      json,
      [],
    ),
  ).toContain(reason);
}

it("uses the first largest Hit, Cleanse or Interrupt for directional aim", async () => {
  const none = { target_type: "None" };
  await rejected(
    cast(none, hit(cone), {
      ...cleanse,
      target_mechanic: { ...circle, radius: 4 },
    }),
    "Preview",
  );
  await rejected(cast(none, cleanse, hit(cone)), "Preview");
  await rejected(
    cast(none, { ...cleanse, type: "Interrupt" }, hit(line)),
    "Preview",
  );
  const json = cast(none, hit(cone), cleanse);
  store().importFromJson(json);
  expect(JSON.parse(store().exportToJson())).toEqual(JSON.parse(json));
});

it.each([
  [hit({ ...cone, angle: 361 }), "Preview"],
  [hit({ ...cone, angle: 0 }, "ReleaseReach"), "ReleaseReach"],
  [hit(line, "ReleaseReach"), "ReleaseReach"],
  [hit({ ...line, from_target: true }, "FlightLine"), "FlightLine"],
  [hit({ ...line, width: 0 }, "FlightLine"), "FlightLine"],
  [
    {
      type: "Status",
      status_effect: { target_mechanic: line },
      presentation_roles: ["ReleaseReach"],
    },
    "ReleaseReach",
  ],
  [
    { type: "Bubble", radius: 0, duration: 1, presentation_roles: ["Preview"] },
    "Preview",
  ],
] as const)("rejects incompatible geometry %j", (node, role) =>
  rejected(skill(node), role),
);

it("requires ground aim for clamp and excludes channels from area previews", async () => {
  await rejected(
    cast({ target_type: "None", clamp_cursor: true }),
    "clamp_cursor",
  );
  await rejected(cast({ channel: {}, clamp_cursor: true }), "clamp_cursor");
  await rejected(cast({ channel: {} }, hit(circle)), "Preview");
  await rejected(cast({ target_type: "None" }, hit(circle)), "Preview");
  store().importFromJson(cast({ clamp_cursor: true }, hit(circle)));
  expect(() => store().exportToJson()).not.toThrow();
});

it.each([undefined, "Bad", "/fire", "fire//burst", "fire/"])(
  "requires a valid triggered release key %j",
  (release) =>
    rejected(cast({ vfx: { release, triggered_release: {} } }), "vfx.release"),
);

it.each([1e39, 1e-50, 1e-39])(
  "rejects invalid f32 duration or reciprocal %j",
  (duration_scale) =>
    rejected(
      cast({
        vfx: { release: "fire/burst-2", triggered_release: { duration_scale } },
      }),
      "duration_scale",
    ),
);

it.each([3e-39, 3e38])(
  "accepts a positive subnormal duration or reciprocal %j",
  (duration_scale) => {
    const json = cast({
      vfx: { release: "fire/burst-2", triggered_release: { duration_scale } },
    });
    store().importFromJson(json);
    expect(JSON.parse(store().exportToJson())).toEqual(JSON.parse(json));
  },
);

const projectile = {
  type: "Projectile",
  owner: "Test",
  key: "Bolt",
  version: 1,
  id: "Test:Projectile:Bolt:1",
};
const shot = {
  type: "Projectile",
  projectile,
  presentation_roles: ["Preview"],
};
it("requires a resolved Preview projectile", () =>
  rejected(skill(shot), "Preview"));

it("keeps compatible FlightLine and ReleaseReach on distinct hits", () => {
  const json = skill(hit(line, "FlightLine"), hit(circle, "ReleaseReach"));
  store().importFromJson(json);
  expect(JSON.parse(store().exportToJson())).toEqual(JSON.parse(json));
});
it.each(["Straight", "Arc", "Beam", "Homing"] as ProjectileType[])(
  "checks %s against target and channel and rereads on save",
  async (kind) => {
    const entity = createDefaultProjectile(kind);
    const projectiles = [
      { id: projectile.id, path: "bolt.projectile.json", entity },
    ];
    useSkillStore.setState({ projectiles });
    const beam = { channel: {}, target_type: "None" };
    const ground = { target_type: "Position" };
    const json = cast(kind === "Beam" ? beam : ground, shot);
    store().importFromJson(json);
    if (kind === "Homing") {
      expect(() => store().exportToJson()).toThrow("Preview");
      return;
    }
    expect(JSON.parse(store().exportToJson())).toEqual(JSON.parse(json));
    store().importFromJson(cast(kind === "Beam" ? ground : beam, shot));
    expect(() => store().exportToJson()).toThrow("Preview");
    const read = vi.spyOn(fileUtils, "readFile").mockResolvedValue(
      JSON.stringify({
        ...projectile,
        entity: { ...entity, width: 0, radius: 0 },
      }),
    );
    try {
      expect(
        await skillSaveProblem(
          {} as FileSystemDirectoryHandle,
          "a.skill.json",
          json,
          [],
          [],
          projectiles,
        ),
      ).toContain("Preview");
      expect(read).toHaveBeenCalledWith({}, projectiles[0].path);
    } finally {
      read.mockRestore();
    }
  },
);
