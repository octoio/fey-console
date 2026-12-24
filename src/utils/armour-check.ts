import { ArmourRules, PrefixRules } from "@models/balance.types";
import { ALL_PURPOSES, Equipment } from "@models/equipment.types";
import type { Trigger } from "@models/trigger.types";
import { BalanceTuning } from "@utils/balance-check";

/**
 * The armour rule (#484), the same as fey-data's `armour_error_messages` (validate.ml), with its messages: the Global
 * balance entity has armour rules (fey-data cannot parse one without), which hold one job per armour slot, one size
 * per line stat, one rule per purpose with a primary stat and a size for every line a purpose draws; an armour piece
 * lists the purposes it can drop as (none twice), its slot has a job, and each of its triggers fires on an event every
 * purpose it lists allows.
 */

/** The armour slots, each of which has one job in the armour rules (fey-data's `armour_slots`). */
export const ARMOUR_SLOTS = [
  "Head",
  "Shoulders",
  "Chest",
  "Back",
  "Bracers",
  "Hands",
  "Legs",
  "Feet",
] as const;

/** What the rule reads of the folder, gathered by the scanner: the armour rules and every armour piece by key. */
export interface ArmourFacts {
  /** The key of the Balance entity; none while the folder has none. */
  balance?: string;
  /** The armour rules of the Balance entity; none while the folder has no Balance entity or it has no rules. */
  rules?: ArmourRules;
  prefix?: PrefixRules;
  /** The triggers with a field that not every event or effect allows (`prefixProblems` reads them). */
  filteredTriggers?: { owner: string; trigger: Trigger }[];
  /** The progression, threat, loot, survival and combat blocks of the Balance entity (#38), for `balanceTuningProblems`. */
  tuning?: BalanceTuning;
  /** Every armour piece, by key. */
  pieces: Record<string, Equipment>;
}

const hasRestrictedField = ({ kind, skip_ticks, skip_bosses, skip_summons, every, effects }: Trigger): boolean =>
  kind !== undefined || [skip_ticks, skip_bosses, skip_summons, every].some((field) => field != null) ||
  (Array.isArray(effects) && effects.some((effect) => effect?.echo != null));

export const emptyArmourFacts = (): ArmourFacts => ({ pieces: {} });

/** Adds what `json` (one entity definition file) tells the rule. */
export const collectArmourFacts = (
  facts: ArmourFacts,
  json: { type?: string; key?: string; entity?: Record<string, unknown> },
): void => {
  if (!json.entity) return;
  if (Array.isArray(json.entity.triggers)) {
    for (const trigger of json.entity.triggers as Trigger[]) {
      if (hasRestrictedField(trigger))
        (facts.filteredTriggers ??= []).push({ owner: `${json.type} ${json.key}`, trigger });
    }
  }
  if (json.type === "Balance") {
    facts.balance = json.key ?? "Global";
    facts.prefix = json.entity.prefix as PrefixRules | undefined;
    facts.rules = json.entity.armour as ArmourRules | undefined;
    facts.tuning = json.entity as BalanceTuning;
  } else if (json.type === "Equipment" && json.key)
    facts.pieces[json.key] = json.entity as unknown as Equipment;
};

/** The values of `list` it holds more than once, each once, in the order of their first occurrence (fey-data's
 * `duplicates`). */
const duplicates = <T>(list: T[]): T[] =>
  list.filter((v, i) => list.indexOf(v) === i && list.indexOf(v, i + 1) !== -1);

/** What is wrong with the armour rules, one message each. */
export const armourRulesProblems = (rules: ArmourRules): string[] => {
  const jobSlots: string[] = rules.jobs.map((job) => job.slot);
  const slots = [
    ...duplicates(jobSlots).map(
      (slot) => `Armour rules: the slot ${slot} has two jobs`,
    ),
    ...ARMOUR_SLOTS.filter((slot) => !jobSlots.includes(slot)).map(
      (slot) => `Armour rules: the slot ${slot} has no job`,
    ),
  ];
  const sized: string[] = rules.line_sizes.map((line) => line.stat);
  const sizes = duplicates(sized).map(
    (stat) => `Armour rules: the stat ${stat} has two sizes in line_sizes`,
  );
  const purposes = ALL_PURPOSES.flatMap((purpose) => {
    const count = rules.purposes.filter(
      (rule) => rule.purpose === purpose,
    ).length;
    if (count === 0)
      return [`Armour rules: the purpose ${purpose} has no rule`];
    return count > 1
      ? [`Armour rules: the purpose ${purpose} has two rules`]
      : [];
  });
  const lines = rules.purposes.flatMap((rule) => [
    ...(rule.primary.length === 0
      ? [`Armour rules: the purpose ${rule.purpose} has no primary stat`]
      : []),
    ...rule.lines
      .filter((stat) => !sized.includes(stat))
      .map(
        (stat) =>
          `Armour rules: the purpose ${rule.purpose} draws the line ${stat}, which has no size in line_sizes`,
      ),
  ]);
  return [...slots, ...sizes, ...purposes, ...lines];
};

/** What is wrong with the armour piece `key` against `rules`, one message each. */
export const armourPieceProblems = (
  rules: ArmourRules,
  key: string,
  piece: Equipment,
): string[] => {
  const listed = piece.purposes ?? [];
  const purposes =
    listed.length === 0
      ? [`Equipment ${key}: it lists no purpose`]
      : duplicates(listed).map(
          (purpose) =>
            `Equipment ${key}: it lists the purpose ${purpose} twice`,
        );
  const job = rules.jobs.some((j) => j.slot === piece.category)
    ? []
    : [
        `Equipment ${key}: its slot ${piece.category} has no job in the armour rules`,
      ];
  const events = (purpose: string) =>
    rules.purposes.find((rule) => rule.purpose === purpose)?.trigger_events ??
    [];
  const triggers = (piece.triggers ?? []).flatMap((trigger) =>
    listed
      .filter((purpose) => !events(purpose).includes(trigger.on))
      .map(
        (purpose) =>
          `Equipment ${key}: its trigger ${trigger.key} fires on ${trigger.on}, which the purpose ${purpose} does not allow`,
      ),
  );
  return [...purposes, ...job, ...triggers];
};

/** The armour check over the folder: the rules, then every piece against them. No Balance entity: nothing to check;
 * a Balance entity without armour rules is refused, as fey-data cannot parse it. */
export const armourProblems = (facts: ArmourFacts): string[] => {
  const rules = facts.rules;
  if (!rules) {
    return facts.balance === undefined
      ? []
      : [`Balance ${facts.balance}: it has no armour rules`];
  }
  return [
    ...armourRulesProblems(rules),
    ...Object.entries(facts.pieces).flatMap(([key, piece]) =>
      armourPieceProblems(rules, key, piece),
    ),
  ];
};
