import { expect, it } from "vitest";
import { useSkillStore } from "@store/skill.store";
import { skillSaveProblem } from "@utils/release-status";

const strike = { attack_timing: { type: "Strike" }, hit_delay: 0.1 };
const first = { attack_timing: { type: "FirstEffectFor", weapon: "Bow" } };
const hit = { type: "Hit" };
const cue = { ...hit, strike_cue: "Each" };
const delay = (seconds: number) => ({ type: "Delay", delay: seconds });
const sequence = (...children: object[]) => ({
  type: "Sequence",
  loop: 1,
  children,
});
const nested = (depth: number): object =>
  depth === 1 ? hit : sequence(nested(depth - 1));

const cases: [string, object, object, boolean][] = [
  ["implicit Cast", {}, hit, true],
  ["explicit Cast", { attack_timing: { type: "Cast" } }, hit, false],
  ["delay without Strike", { hit_delay: 0.1 }, hit, false],
  ["Strike without delay", { attack_timing: strike.attack_timing }, hit, false],
  ["short delay", { ...strike, hit_delay: 0.049 }, hit, false],
  ["minimum delay", { ...strike, hit_delay: 0.05 }, hit, true],
  ["FirstEffectFor with delay", { ...first, hit_delay: 0.1 }, hit, false],
  ["FirstEffectFor without an effect", first, delay(1), false],
  ["cue on a cast", {}, sequence(cue), false],
  ["duplicate initial beat", strike, sequence(delay(0.1), cue), false],
  [
    "positive sub-tick delays",
    strike,
    sequence(delay(0.1), delay(1e-12), cue),
    true,
  ],
  [
    "adjacent beats",
    first,
    sequence(hit, delay(1e-12), cue, delay(1e-12), cue),
    true,
  ],
  [
    "repeated visit",
    first,
    { ...sequence({ ...hit, strike_cue: "RepeatsOnly" }, delay(0.1)), loop: 2 },
    true,
  ],
  [
    "duplicate parallel beats",
    first,
    sequence(hit, delay(0.1), { ...sequence(cue, cue), type: "Parallel" }),
    false,
  ],
  [
    "parallel time order",
    strike,
    {
      ...sequence(sequence(delay(0.3), cue), sequence(delay(0.2), cue)),
      type: "Parallel",
    },
    true,
  ],
  [
    "animation and sound are not effects",
    first,
    sequence({ type: "Animation", duration: 0.2 }, { type: "Sound" }),
    false,
  ],
  [
    "move starts an effect and consumes time",
    first,
    sequence({ type: "Move", duration: 0.1 }, cue),
    true,
  ],
  [
    "distinct seconds that round to one clip impact",
    { ...strike, hit_delay: 0.099999999 },
    sequence(delay(0.1), cue),
    false,
  ],
  [
    "close but distinct clip impacts",
    { ...strike, hit_delay: 0.09999 },
    sequence(delay(0.1), cue),
    true,
  ],
  ["conditional branch", strike, { type: "Requirement", child: hit }, false],
  ["depth 32", first, nested(32), true],
  ["depth 33", first, nested(33), false],
  ["visit budget", strike, { ...sequence(hit), loop: 5000 }, false],
  ["duration overflow", strike, delay(Number.MAX_VALUE), false],
  ["sum overflow", strike, sequence(delay(4e17), delay(4e17)), false],
];

it.each(cases)(
  "checks %s on export and manual save",
  async (_, timing, child, valid) => {
    const text = JSON.stringify({
      type: "Skill",
      entity: { ...timing, execution_root: { type: "Requirement", child } },
    });
    const store = useSkillStore.getState();
    expect(store.importFromJson(text)).toBe(true);
    const directory = {
      getFileHandle: async () => {
        throw new DOMException("new", "NotFoundError");
      },
    } as unknown as FileSystemDirectoryHandle;
    const problem = await skillSaveProblem(
      directory,
      "copy.skill.json",
      text,
      [],
    );
    if (valid) {
      expect(problem).toBeUndefined();
      expect(JSON.parse(store.exportToJson())).toEqual(JSON.parse(text));
    } else {
      expect(problem).toMatch(/attack_timing|hit_delay|strike_cue/);
      expect(() => store.exportToJson()).toThrow(problem);
    }
  },
);
