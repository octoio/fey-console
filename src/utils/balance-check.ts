import {
  BalanceCombat,
  BalanceHeroLook,
  BalanceDelirium,
  BalanceDirector,
  BalanceElite,
  BalanceInteract,
  BalanceReferenceHit,
  BalanceLoot,
  BalanceProgression,
  BalanceQuestRules,
  BalanceSacrificeShrine,
  BalanceSurvival,
  BalanceThreat,
} from "@models/balance.types";

/**
 * The progression, threat, loot, survival and combat rule of the Global balance entity (#38), the same as fey-data's
 * validation of `balance.atd`: every number is above 0 (the default XP chart's base at least 1), the kill XP shares and
 * the cap of a skill's cooldown cut per level are at most 1, the skill book chance and the two delirium chances (#541) lie in [0, 1], its strong unease starts at a whole number of points of at least 1, the Whispering Shrine's chances lie in [0, 1] with its reward and delirium chances summing to at most 1 and its counts are whole, a pick offers at
 * least 1 card, a full flask holds at least 1 charge, every survival fraction lies in (0, 1] and every survival
 * duration and distance is above 0; the Elite chance lies in [0, 1], its smallest group is a whole number of at least 2 and its Health and damage factors are at least 1 (#803); the mitigation cap and the level damage limit lie in (0, 1), the lowest attack speed lies above
 * 0 and below the highest, and the diminishing steps are not empty, each in [0, 1], none larger than the one before
 * it, and the share of a control a boss keeps lies in (0, 1]; fey-data cannot parse a Balance entity without any of the seven blocks.
 */

/** What the rule reads of a Balance entity. */
export interface BalanceTuning {
  progression?: BalanceProgression;
  delirium?: BalanceDelirium;
  threat?: BalanceThreat;
  loot?: BalanceLoot;
  elite?: BalanceElite;
  survival?: BalanceSurvival;
  combat?: BalanceCombat;
  hero_look?: BalanceHeroLook;
  director?: BalanceDirector;
  quest_rules?: BalanceQuestRules;
  interact?: BalanceInteract;
  reference_hit?: BalanceReferenceHit;
}

const positive = (v: number) => Number.isFinite(v) && v > 0;
const share = (v: number) => positive(v) && v <= 1;
const openShare = (v: number) => positive(v) && v < 1;
const between01 = (v: number) => Number.isFinite(v) && v >= 0 && v <= 1;

/** One message per field of `values` that fails `ok`. */
const failing = (
  where: string,
  values: Record<string, number>,
  ok: (v: number) => boolean,
  what: string,
): string[] =>
  Object.entries(values)
    .filter(([, v]) => !ok(v))
    .map(([field, v]) => `${where}: ${field} is ${v}, it must be ${what}`);

const wholeFrom = (min: number) => (v: number) =>
  Number.isInteger(v) && v >= min;

/** What is wrong with the Whispering Shrine block (#541), as fey-data's `validate_sacrifice_shrine`. */
const shrineProblems = (
  where: string,
  s: BalanceSacrificeShrine | undefined,
): string[] => {
  if (!s) return [];
  const sum = s.reward_chance + s.delirium_chance;
  return [
    ...failing(
      where,
      { delirium_points: s.delirium_points },
      wholeFrom(1),
      "a whole number of at least 1",
    ),
    ...failing(
      where,
      { gold_base: s.gold_base, gold_per_quest: s.gold_per_quest },
      wholeFrom(0),
      "a whole number of at least 0",
    ),
    ...failing(
      where,
      {
        reward_chance: s.reward_chance,
        delirium_chance: s.delirium_chance,
        boon_chance: s.boon_chance,
        place_chance: s.place_chance,
      },
      between01,
      "between 0 and 1",
    ),
    ...(sum > 1
      ? [`${where}: reward_chance and delirium_chance sum to ${sum}, at most 1`]
      : []),
  ];
};

/** What is wrong with the combat block: one message per field, the attack speed and the steps as a whole. */
const combatProblems = (where: string, c: BalanceCombat): string[] => {
  const speed = c.attack_speed;
  const steps = c.diminishing.steps;
  const stepsOk =
    steps.length > 0 &&
    steps.every((s, i) => s >= 0 && s <= 1 && (i === 0 || s <= steps[i - 1]));
  return [
    ...failing(
      where,
      {
        "mitigation.cap": c.mitigation.cap,
        "level_difference.damage_limit": c.level_difference.damage_limit,
      },
      openShare,
      "above 0 and below 1",
    ),
    ...failing(
      where,
      {
        "mitigation.decay": c.mitigation.decay,
        "level_difference.damage_step": c.level_difference.damage_step,
        "diminishing.window_secs": c.diminishing.window_secs,
      },
      positive,
      "above 0",
    ),
    ...failing(
      where,
      { "diminishing.boss_scale": c.diminishing.boss_scale },
      share,
      "above 0 and at most 1",
    ),
    ...(positive(speed.min) &&
    Number.isFinite(speed.max) &&
    speed.min < speed.max
      ? []
      : [
          `${where}: attack_speed.min is ${speed.min} and max ${speed.max}, min must be above 0 and below max`,
        ]),
    ...(stepsOk
      ? []
      : [
          `${where}: diminishing.steps is [${steps.join(", ")}], it must not be empty, each step in [0, 1], none larger than the one before`,
        ]),
  ];
};

/** What is wrong with the Elite numbers (#803), as fey-data's `elite_rules`; the buffs are `BalanceRules`'. */
const eliteProblems = (where: string, e: BalanceElite): string[] => [
  ...failing(where, { chance: e.chance }, between01, "between 0 and 1"),
  ...failing(
    where,
    { min_group: e.min_group },
    wholeFrom(2),
    "a whole number of at least 2",
  ),
  ...failing(
    where,
    { health: e.health, damage: e.damage },
    (v) => Number.isFinite(v) && v >= 1,
    "at least 1",
  ),
];

/** Whether `keys` has at least one key, each of the layer `layer`, none twice. */
const layerKeys = (layer: string, keys: string[]): boolean =>
  keys.length > 0 &&
  new Set(keys).size === keys.length &&
  keys.every((k) => k.startsWith(`${layer}.`));

/** What is wrong with the pace of the wave director, the same rules as fey-data's `director_pacing`. */
const directorProblems = (where: string, d: BalanceDirector): string[] => [
  ...failing(
    where,
    {
      minutes_per_level: d.minutes_per_level,
      wave_area_radius: d.wave_area_radius,
    },
    positive,
    "above 0",
  ),
  ...failing(
    where,
    { level_slowdown: d.level_slowdown },
    (v) => v > 1,
    "above 1",
  ),
  ...failing(where, { cost_unit: d.cost_unit }, (v) => v >= 1, "at least 1"),
  ...failing(
    where,
    {
      credit_step: d.credit_step,
      credits_per_level: d.credits_per_level,
      pack_spread: d.pack_spread,
    },
    (v) => v >= 0,
    "at least 0",
  ),
  ...failing(
    where,
    {
      early_levels: d.early_levels,
      cap_base: d.cap_base,
      cap_per_member: d.cap_per_member,
      wave_grace_seconds: d.wave_grace_seconds,
    },
    wholeFrom(0),
    "a whole number of at least 0",
  ),
  ...failing(
    where,
    {
      wave_max: d.wave_max,
      wave_gap_min_seconds: d.wave_gap_min_seconds,
      wave_gap_max_seconds: d.wave_gap_max_seconds,
    },
    wholeFrom(1),
    "a whole number of at least 1",
  ),
  ...(d.wave_gap_min_seconds > d.wave_gap_max_seconds
    ? [
        `${where}: wave_gap_min_seconds is ${d.wave_gap_min_seconds}, above wave_gap_max_seconds ${d.wave_gap_max_seconds}`,
      ]
    : []),
];

/** What is wrong with the look options, the same rules as fey-data's `validate_hero_look`. */
const heroLookProblems = (where: string, look: BalanceHeroLook): string[] => {
  const { hairs, beards, skins, bare } = look;
  const beard = beards.find((b) => b.key === bare.beard);
  const skin = skins.find((s) => s.key === bare.skin);
  const rules: [boolean, string][] = [
    [layerKeys("hair", hairs), "hairs must be hair keys, none twice"],
    [
      layerKeys(
        "beard",
        beards.map((b) => b.key),
      ) && beards.every((b) => b.bodies.length > 0),
      "beards must be beard keys, none twice, each fitting a body",
    ],
    [
      layerKeys(
        "skin",
        skins.map((s) => s.key),
      ) && skins.every((s) => layerKeys("haircolor", s.haircolors)),
      "skins must be skin keys, none twice, each with its hair colours",
    ],
    [
      hairs.includes(bare.hair) &&
        !!beard?.bodies.includes("male") &&
        !!skin?.haircolors.includes(bare.haircolor),
      "the bare look must be made of the options and fit the male body",
    ],
  ];
  return rules.filter(([ok]) => !ok).map(([, say]) => `${where}: ${say}`);
};

/** What is wrong with the progression, delirium, threat, loot, elite, survival, combat, director and hero look values of the Balance entity `key`, one message each. */
export const balanceTuningProblems = (
  key: string,
  b: BalanceTuning,
): string[] => {
  const where = `Balance ${key}`;
  const missing = [
    ...(b.progression ? [] : [`${where}: it has no progression`]),
    ...(b.delirium ? [] : [`${where}: it has no delirium`]),
    ...(b.threat ? [] : [`${where}: it has no threat`]),
    ...(b.loot ? [] : [`${where}: it has no loot`]),
    ...(b.elite ? [] : [`${where}: it has no elite`]),
    ...(b.survival ? [] : [`${where}: it has no survival`]),
    ...(b.combat ? [] : [`${where}: it has no combat`]),
    ...(b.director ? [] : [`${where}: it has no director`]),
    ...(b.hero_look ? [] : [`${where}: it has no hero_look`]),
  ];
  const p = b.progression;
  const progression = p
    ? [
        ...failing(
          `${where} progression`,
          {
            kill_xp: p.kill_xp,
            points_per_level: p.points_per_level,
            health_per_level: p.health_per_level,
            "default_xp_chart.increment": p.default_xp_chart.increment,
            "default_xp_chart.growth": p.default_xp_chart.growth,
            "skill_defaults.power_per_level": p.skill_defaults.power_per_level,
            "skill_defaults.cooldown_per_level":
              p.skill_defaults.cooldown_per_level,
            "skill_defaults.scaling_levels": p.skill_defaults.scaling_levels,
          },
          positive,
          "above 0",
        ),
        ...failing(
          `${where} progression`,
          { "default_xp_chart.base": p.default_xp_chart.base },
          (v) => v >= 1,
          "at least 1",
        ),
        ...failing(
          `${where} progression`,
          {
            kill_xp_level_step: p.kill_xp_level_step,
            kill_xp_floor: p.kill_xp_floor,
            "skill_defaults.cooldown_per_level_max":
              p.skill_defaults.cooldown_per_level_max,
          },
          share,
          "above 0 and at most 1",
        ),
      ]
    : [];
  const delirium = b.delirium
    ? [
        ...failing(
          `${where} delirium`,
          {
            chance_per_point: b.delirium.chance_per_point,
            max_chance: b.delirium.max_chance,
          },
          between01,
          "between 0 and 1",
        ),
        ...failing(
          `${where} delirium`,
          { strong_points: b.delirium.strong_points },
          wholeFrom(1),
          "a whole number of at least 1",
        ),
        ...shrineProblems(`${where} delirium shrine`, b.delirium.shrine),
      ]
    : [];
  const threat = b.threat
    ? failing(`${where} threat`, { ...b.threat }, positive, "above 0")
    : [];
  const l = b.loot;
  const loot = l
    ? [
        ...failing(
          `${where} loot`,
          { skill_book_chance: l.skill_book_chance },
          between01,
          "between 0 and 1",
        ),
        ...failing(
          `${where} loot`,
          { pick_options: l.pick_options },
          (v) => v >= 1,
          "at least 1",
        ),
        ...failing(
          `${where} loot`,
          { loot_range: l.loot_range },
          positive,
          "above 0",
        ),
      ]
    : [];
  const elite = b.elite ? eliteProblems(`${where} elite`, b.elite) : [];
  const s = b.survival;
  const survival = s
    ? [
        ...failing(
          `${where} survival`,
          { "flask.charges": s.flask.charges },
          (v) => v >= 1,
          "at least 1",
        ),
        ...failing(
          `${where} survival`,
          {
            "flask.heal_fraction": s.flask.heal_fraction,
            "revive.mana_fraction": s.revive.mana_fraction,
            "revive.cost_fraction": s.revive.cost_fraction,
          },
          share,
          "above 0 and at most 1",
        ),
        ...failing(
          `${where} survival`,
          {
            "flask.heal_secs": s.flask.heal_secs,
            "flask.cooldown_secs": s.flask.cooldown_secs,
            "revive.channel_secs": s.revive.channel_secs,
            "revive.range": s.revive.range,
            "globe.lifetime_secs": s.globe.lifetime_secs,
            "globe.touch_radius": s.globe.touch_radius,
          },
          positive,
          "above 0",
        ),
      ]
    : [];
  const questRules = b.quest_rules
    ? failing(
        `${where} quest_rules`,
        {
          light_secs: b.quest_rules.light_secs,
          smother_radius: b.quest_rules.smother_radius,
          post_range: b.quest_rules.post_range,
          lead_clearance: b.quest_rules.lead_clearance,
        },
        positive,
        "above 0",
      )
    : [];
  const interact = b.interact
    ? failing(
        `${where} interact`,
        {
          margin: b.interact.margin,
          lamp_reach: b.interact.lamp_reach,
          shrine_reach: b.interact.shrine_reach,
          lever_reach: b.interact.lever_reach,
          chest_reach: b.interact.chest_reach,
          portal_range: b.interact.portal_range,
          board_range: b.interact.board_range,
        },
        positive,
        "above 0",
      )
    : [];
  const referenceHit = b.reference_hit
    ? failing(
        `${where} reference_hit`,
        {
          mean_base: b.reference_hit.mean_base,
          mean_ratio: b.reference_hit.mean_ratio,
        },
        positive,
        "above 0",
      )
    : [];
  const combat = b.combat ? combatProblems(`${where} combat`, b.combat) : [];
  const director = b.director
    ? directorProblems(`${where} director`, b.director)
    : [];
  const heroLook = b.hero_look
    ? heroLookProblems(`${where} hero_look`, b.hero_look)
    : [];
  return [
    ...missing,
    ...progression,
    ...delirium,
    ...threat,
    ...loot,
    ...elite,
    ...survival,
    ...combat,
    ...director,
    ...heroLook,
    ...questRules,
    ...interact,
    ...referenceHit,
  ];
};
