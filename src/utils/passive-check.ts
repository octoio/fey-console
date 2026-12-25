import type { ArmourFacts } from "@utils/armour-check";

const repeated = (list: string[]): string[] => [
  ...new Set(list.filter((key, i) => list.indexOf(key) !== i)),
];

/**
 * The weapon passives (fey-rs#901), as fey-data's `validate_passives`, `validate_weapon_passives` and
 * `weapon_passive_error_messages`: the balance names each passive once, with a title, a text and at least one trigger;
 * a weapon that lists passives lists at least one, none twice, only ones of the balance, and has no trigger of its own.
 */
export function passiveProblems({ balance, passives = [], passiveWeapons = {} }: ArmourFacts): string[] {
  const where = `Balance ${balance}`;
  const keys = passives.map((passive) => passive.key);
  return [
    ...repeated(keys).map((key) => `${where}: the passive ${key} is there twice`),
    ...passives.flatMap(({ key, title, text, triggers }) => [
      ...(title?.trim() ? [] : [`${where}: the passive ${key} needs a title`]),
      ...(text?.trim() ? [] : [`${where}: the passive ${key} needs a text`]),
      ...(triggers?.length ? [] : [`${where}: the passive ${key} needs a trigger`]),
    ]),
    ...Object.entries(passiveWeapons).flatMap(([weapon, { passives: listed = [], triggers }]) => [
      ...(listed.length ? [] : [`Weapon ${weapon}: its list of passives is empty`]),
      ...repeated(listed).map((key) => `Weapon ${weapon}: it lists the passive ${key} twice`),
      ...listed
        .filter((key) => !keys.includes(key))
        .map((key) => `Weapon ${weapon}: its passive ${key} is none of the balance's passives`),
      ...(triggers?.length ? [`Weapon ${weapon}: passives and a trigger of its own exclude each other`] : []),
    ]),
  ];
}
