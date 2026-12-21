import { expect, it } from "vitest";
import { useSkillStore } from "@store/skill.store";
import { skillSaveProblem } from "@utils/release-status";

const store = useSkillStore.getState;
const skill = (...children: object[]) =>
  JSON.stringify({
    type: "Skill",
    entity: {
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
    hit_effect: { future: 1 },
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
    presentation_roles: ["Preview", "ReleaseReach", "FlightLine"],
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
  { type: "Status", presentation_roles: ["Preview"] },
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

it.each(["Projectile", "Interrupt"])(
  "round trips %s Preview alongside Status ReleaseReach",
  (type) => {
    const json = skill(
      { type, presentation_roles: ["Preview"] },
      { type: "Status", presentation_roles: ["ReleaseReach"] },
    );
    store().importFromJson(json);
    expect(JSON.parse(store().exportToJson())).toEqual(JSON.parse(json));
  },
);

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
