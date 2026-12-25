/* eslint-disable @typescript-eslint/no-empty-function */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { scanFolderForEntities } from "@utils/entity-scanner";
import { prefixProblems } from "@utils/prefix-check";

// Mock console methods to avoid cluttering test output
const consoleSpy = {
  log: vi.spyOn(console, "log").mockImplementation(() => {}),
  error: vi.spyOn(console, "error").mockImplementation(() => {}),
  warn: vi.spyOn(console, "warn").mockImplementation(() => {}),
};

// Mock File System Access API
const createMockFileSystemHandle = (
  files: Record<string, string> = {},
  directories: Record<string, any> = {},
) => {
  const values = async function* () {
    // Yield directories first
    for (const [name, content] of Object.entries(directories)) {
      yield {
        name,
        kind: "directory" as const,
        getDirectoryHandle: () => content,
      };
    }

    // Then yield files
    for (const [name] of Object.entries(files)) {
      yield {
        name,
        kind: "file" as const,
      };
    }
  };

  const getFileHandle = vi.fn((fileName: string) => {
    if (files[fileName] !== undefined) {
      return Promise.resolve({
        getFile: () =>
          Promise.resolve({
            text: () => Promise.resolve(files[fileName]),
          }),
      });
    }
    return Promise.reject(new Error(`File not found: ${fileName}`));
  });

  const getDirectoryHandle = vi.fn((dirName: string) => {
    if (directories[dirName]) return Promise.resolve(directories[dirName]);

    return Promise.reject(new Error(`Directory not found: ${dirName}`));
  });

  return {
    values,
    getFileHandle,
    getDirectoryHandle,
  };
};

describe("entity-scanner", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    consoleSpy.log.mockClear();
    consoleSpy.error.mockClear();
    consoleSpy.warn.mockClear();
  });

  describe("scanFolderForEntities", () => {
    it("should throw error when dirHandle is null", async () => {
      await expect(scanFolderForEntities("test", null)).rejects.toThrow(
        "Failed to scan folder: Directory handle is required for scanning",
      );
    });

    it("should scan directory and find JSON entities", async () => {
      const validEntity = JSON.stringify({
        type: "Weapon",
        owner: "test",
        key: "sword",
        id: 1,
        version: "1.0.0",
      });

      const invalidJson = "invalid json content";

      const mockHandle = createMockFileSystemHandle({
        "sword.json": validEntity,
        "invalid.json": invalidJson,
        "readme.txt": "This is a readme file",
      });

      const result = await scanFolderForEntities("test", mockHandle as any);

      expect(result.files).toHaveLength(3);
      expect(result.files[0]).toEqual({
        name: "sword.json",
        path: "sword.json",
        isEntity: true,
        entityType: "Weapon",
      });
      expect(result.files[1]).toEqual({
        name: "invalid.json",
        path: "invalid.json",
        isEntity: true,
        entityType: undefined,
      });
      expect(result.files[2]).toEqual({
        name: "readme.txt",
        path: "readme.txt",
        isEntity: false,
        entityType: undefined,
      });

      expect(result.entities.Weapon).toHaveLength(1);
      expect(result.entities.Weapon[0]).toEqual({
        id: 1,
        key: "sword",
        type: "Weapon",
        owner: "test",
        version: "1.0.0",
      });
    });

    it("should index an Achievement entity", async () => {
      const achievement = JSON.stringify({
        type: "Achievement",
        owner: "test",
        key: "firstblood",
        id: "test:Achievement:firstblood:1",
        version: 1,
      });
      const mockHandle = createMockFileSystemHandle({
        "firstblood.achievement.json": achievement,
      });

      const result = await scanFolderForEntities("test", mockHandle as any);

      expect(result.entities.Achievement).toHaveLength(1);
      expect(result.entities.Achievement[0].key).toBe("firstblood");
      expect(consoleSpy.warn).not.toHaveBeenCalled();
    });

    it("should handle nested directories", async () => {
      const weaponEntity = JSON.stringify({
        type: "Weapon",
        owner: "test",
        key: "bow",
        id: 2,
        version: "1.0.0",
      });

      const itemEntity = JSON.stringify({
        type: "Equipment",
        owner: "test",
        key: "armor",
        id: 3,
        version: "1.0.0",
      });

      const weaponsDir = createMockFileSystemHandle({
        "bow.json": weaponEntity,
      });

      const itemsDir = createMockFileSystemHandle({
        "armor.json": itemEntity,
      });

      const rootHandle = createMockFileSystemHandle(
        {},
        {
          weapons: weaponsDir,
          items: itemsDir,
        },
      );

      const result = await scanFolderForEntities("test", rootHandle as any);

      expect(result.files).toHaveLength(2);
      expect(result.files.find((f) => f.name === "bow.json")).toEqual({
        name: "bow.json",
        path: "weapons/bow.json",
        isEntity: true,
        entityType: "Weapon",
      });
      expect(result.files.find((f) => f.name === "armor.json")).toEqual({
        name: "armor.json",
        path: "items/armor.json",
        isEntity: true,
        entityType: "Equipment",
      });

      expect(result.entities.Weapon).toHaveLength(1);
      expect(result.entities.Equipment).toHaveLength(1);
    });

    it("should handle directory access errors gracefully", async () => {
      const mockHandle = {
        values: async function* () {
          yield {
            name: "inaccessible-dir",
            kind: "directory" as const,
          };
          yield {
            name: "test.json",
            kind: "file" as const,
          };
        },
        getDirectoryHandle: vi
          .fn()
          .mockRejectedValue(new Error("Access denied")),
        getFileHandle: vi.fn().mockResolvedValue({
          getFile: () =>
            Promise.resolve({
              text: () =>
                Promise.resolve(
                  JSON.stringify({
                    type: "Weapon",
                    owner: "test",
                    key: "sword",
                    id: "test:Weapon:sword:1",
                    version: 1,
                    entity: {},
                  }),
                ),
            }),
        }),
      };

      const result = await scanFolderForEntities("test", mockHandle as any);

      expect(consoleSpy.warn).toHaveBeenCalledWith(
        "Could not access subdirectory: inaccessible-dir",
        expect.any(Error),
      );
      expect(result.files).toHaveLength(1);
      expect(result.entities.Weapon).toHaveLength(1);
      expect(result.manaFacts.weaponScanComplete).toBe(false);
    });

    it("should handle file processing errors gracefully", async () => {
      const mockHandle = {
        values: async function* () {
          yield {
            name: "error.json",
            kind: "file" as const,
          };
        },
        getFileHandle: vi
          .fn()
          .mockRejectedValue(new Error("File access error")),
      };

      const result = await scanFolderForEntities("test", mockHandle as any);

      expect(consoleSpy.warn).toHaveBeenCalledWith(
        "Error processing file error.json:",
        expect.any(Error),
      );
      expect(result.files).toHaveLength(1);
      expect(result.files[0].isEntity).toBe(true); // JSON file but not processed
      expect(result.files[0].entityType).toBeUndefined();
    });

    it("should handle JSON parsing errors", async () => {
      const mockHandle = createMockFileSystemHandle({
        "invalid.json": "{ invalid json content",
      });

      const result = await scanFolderForEntities("test", mockHandle as any);

      expect(consoleSpy.warn).toHaveBeenCalledWith(
        "Error parsing JSON in invalid.json: SyntaxError: Expected property name or '}' in JSON at position 2 (line 1 column 3)",
      );
      expect(result.files).toHaveLength(1);
      expect(result.files[0].entityType).toBeUndefined();
    });

    it("should skip files that don't have required entity fields", async () => {
      const incompleteEntity = JSON.stringify({
        type: "Weapon",
        // Missing owner, key, id
      });

      const mockHandle = createMockFileSystemHandle({
        "incomplete.json": incompleteEntity,
      });

      const result = await scanFolderForEntities("test", mockHandle as any);

      expect(result.files).toHaveLength(1);
      expect(result.files[0].entityType).toBeUndefined();
      expect(result.entities.Weapon).toHaveLength(0);
    });

    it("should handle different entity types", async () => {
      const entities = {
        "weapon.json": JSON.stringify({
          type: "Weapon",
          owner: "test",
          key: "sword",
          id: 1,
        }),
        "equipment.json": JSON.stringify({
          type: "Equipment",
          owner: "test",
          key: "armor",
          id: 2,
        }),
        "skill.json": JSON.stringify({
          type: "Skill",
          owner: "test",
          key: "fireball",
          id: 3,
        }),
        "stat.json": JSON.stringify({
          type: "Stat",
          owner: "test",
          key: "strength",
          id: 4,
        }),
      };

      const mockHandle = createMockFileSystemHandle(entities);

      const result = await scanFolderForEntities("test", mockHandle as any);

      expect(result.entities.Weapon).toHaveLength(1);
      expect(result.entities.Equipment).toHaveLength(1);
      expect(result.entities.Skill).toHaveLength(1);
      expect(result.entities.Stat).toHaveLength(1);

      expect(result.files).toHaveLength(4);
      result.files.forEach((file) => {
        expect(file.isEntity).toBe(true);
        expect(file.entityType).toBeDefined();
      });
    });

    it("should properly handle version field in entities", async () => {
      const entityWithVersion = JSON.stringify({
        type: "Weapon",
        owner: "test",
        key: "sword",
        id: 1,
        version: "2.1.0",
      });

      const mockHandle = createMockFileSystemHandle({
        "sword.json": entityWithVersion,
      });

      const result = await scanFolderForEntities("test", mockHandle as any);

      expect(result.entities.Weapon[0].version).toBe("2.1.0");
    });
  });
});

describe("Balance rule references", () => {
  const ref = (type: string, key: string) => ({
    type,
    key,
    owner: "Test",
    version: 1,
    id: `Test:${type}:${key}:1`,
  });
  const spider = ref("Character", "SpiderNest");
  const slime = ref("Character", "GreenSlime");
  const player = ref("Character", "Hero");
  const quest = ref("Quest", "Swap");
  const stage = ref("Stage", "Destination");
  const toll = ref("Status", "Price");
  const boon = ref("Status", "Gift");
  const oath = ref("Status", "Penalty");
  const book = ref("SkillBook", "Volume");
  const table = ref("DropTable", "Pool");
  const buff = ref("Status", "EliteBurning");
  const elite = {
    cannot_be_cleansed: true,
    mechanic: { type: "StatChange", stat: "AttackPower" },
    stack: { size: 1 },
    triggers: [{ key: "burn", on: "Hit", effects: [] }],
  };
  const health = {
    keeps_through_death: true,
    cannot_be_cleansed: true,
    mechanic: { type: "StatChange", stat: "HealthModifier" },
    stack: { size: 2, magnitudes: [-0.2, -0.2] },
  };
  const loot = {
    personal_book: book,
    reward_table: table,
    gear_table: table,
    reward_book_quality: "Rare",
    raise_cap: "Rare",
  };
  const grant = { status: oath, durations: [{ type: "Room", value: 0 }] };
  const scan = async (
    changes: Record<string, unknown> = {},
    reverse = false,
    more: ReturnType<typeof ref>[] = [],
  ) => {
    const files: Record<string, string> = {};
    const add = (r: ReturnType<typeof ref>, entity: unknown) => {
      files[r.key + ".json"] = JSON.stringify({
        ...r,
        entity: changes[r.key] ?? entity,
      });
    };
    add(ref("Balance", "Rules"), {
      nest_speed_per_level: 0,
      player_character: player,
      starting_stage: stage,
      delirium: { quest, shrine: { toll, boon } },
      loot,
      personal: { oath_broken: grant },
      elite: { buffs: [buff] },
    });
    add(buff, elite);
    add(player, {});
    add(quest, { stage });
    add(spider, { nest: { spawn_radius: 2 } });
    add(slime, {});
    add(stage, { quest });
    add(toll, health);
    add(boon, {
      ...health,
      mechanic: { type: "StatChange", stat: "DamageModifier" },
      stack: { size: 1 },
    });
    add(oath, { ...health, duration: 4 });
    add(book, {});
    add(table, {});
    for (const key of ["Second", "Other"])
      if (changes[key] !== undefined) add(ref("Quest", key), changes[key]);
    for (const extra of more) add(extra, {});
    const ordered = reverse
      ? Object.fromEntries(Object.entries(files).reverse())
      : files;
    const directory = createMockFileSystemHandle(
      ordered,
    ) as unknown as FileSystemDirectoryHandle;
    return (await scanFolderForEntities("rules", directory)).balanceProblems;
  };

  describe("stage drain rules", () => {
    const tuning = {
      warning_ticks: 10,
      quiet_ticks: 5,
      wake_radius: 8,
      call_reach: 6,
      flank_reach: 4,
      flank_min_gap: 2,
    };
    const drains = (changes = {}, target = stage) => ({
      stage: target,
      root: {
        type: "Sequence",
        children: [
          {
            type: "Protect",
            child: {
              type: "Parallel",
              children: [
                {
                  type: "Action",
                  action: {
                    type: "StartDrains",
                    spawn: slime,
                    ...tuning,
                    ...changes,
                  },
                },
              ],
            },
          },
        ],
      },
    });
    const warning = (...ticks: unknown[]) => ({
      quest,
      look: {
        drain_warning: {
          sounds: [{ offset_ticks: [0] }, { offset_ticks: ticks }],
        },
      },
    });
    const check = async (
      changes: Record<string, unknown>,
      problems: string[],
    ) => {
      const expected = problems.map((problem) => stage.id + ": " + problem);
      expect(await scan(changes)).toEqual(expected);
      expect(await scan(changes, true)).toEqual(expected);
    };

    it.each(Object.keys(tuning))(
      "rejects a shared stage with conflicting %s",
      async (field) => {
        await check({ Swap: drains(), Second: drains({ [field]: 12 }) }, [
          "conflicting StartDrains tuning",
        ]);
      },
    );

    it("allows replacement spawns, unrelated tuning and the last tick before the pour", async () => {
      await check(
        {
          Swap: drains(),
          Second: drains({ spawn: spider, cap: 3 }),
          Destination: warning(9),
          Other: drains({ warning_ticks: 3 }, ref("Stage", "Elsewhere")),
        },
        [],
      );
    });

    it("requires a start on the warning's own stage", async () => {
      await check(
        {
          Destination: warning(0),
          Other: drains({}, ref("Stage", "Elsewhere")),
        },
        ["drain warning without StartDrains"],
      );
    });

    it("reports a sound that is late for only one of two conflicting starts", async () => {
      await check(
        {
          Swap: drains(),
          Second: drains({ warning_ticks: 12 }),
          Destination: warning(10),
        },
        ["conflicting StartDrains tuning", "drain sound must precede the pour"],
      );
    });

    it.each([undefined, { toString: null }, "1", 0, 1.5])(
      "keeps valid pours alongside warning_ticks %j",
      async (value) => {
        await check(
          {
            Swap: drains(),
            Second: drains({ warning_ticks: value }),
            Destination: warning(10),
          },
          [
            "StartDrains.warning_ticks must be a positive integer.",
            "drain sound must precede the pour",
          ],
        );
      },
    );

    it("reports malformed offsets without losing later valid offsets or tuning conflicts", async () => {
      const destination = warning({ toString: null }, 10);
      await check(
        {
          Swap: drains(),
          Second: drains({ quiet_ticks: 6 }),
          Destination: destination,
        },
        [
          "conflicting StartDrains tuning",
          "drain sound must precede the pour",
          "drain_warning.sounds[1].offset_ticks must be strictly increasing nonnegative integers",
        ],
      );
    });

    it.each([10, 11])("rejects a sound at tick %i", async (tick) => {
      await check({ Destination: warning(tick), Second: drains() }, [
        "drain sound must precede the pour",
      ]);
    });
  });

  const escalation = (nest: ReturnType<typeof ref>) => ({
    stage,
    root: {
      type: "Action",
      id: 7,
      action: { type: "StartEscalation", roam_radius: 12, nest, spawn: slime },
    },
  });

  it("resolves a SpiderNest defined after the escalation quest", async () => {
    expect(await scan({ Swap: escalation(spider) })).toEqual([]);
  });

  it("rejects GreenSlime as the nest even when SpiderNest exists", async () => {
    expect(await scan({ Swap: escalation(slime) })).toEqual([
      expect.stringMatching(
        /Quest Swap node 7.*StartEscalation.*nest block.*GreenSlime/,
      ),
    ]);
  });

  it("identifies nests by full reference and reports missing targets within the scanned folder", async () => {
    const other = { ...spider, version: 2, id: "Test:Character:SpiderNest:2" };
    expect(await scan({ Swap: escalation(other) })).toEqual([
      expect.stringContaining(other.id),
    ]);
    expect(
      await scan({ Swap: escalation({ ...spider, key: slime.key }) }),
    ).toEqual([expect.stringContaining("StartEscalation")]);
  });

  it("reports invalid nest fields together, including nested escalation actions", async () => {
    const problems = await scan({
      Hero: { nest: {}, goo_splash_at: 1 },
      Swap: {
        stage,
        root: {
          type: "Protect",
          child: {
            type: "Action",
            id: 3,
            action: { type: "StartEscalation", roam_radius: 0 },
          },
        },
      },
      Rules: { nest_speed_per_level: -1 },
    });
    for (const field of [
      "spawn_radius",
      "goo_splash_at",
      "roam_radius",
      "nest_speed_per_level",
    ])
      expect(problems).toContainEqual(expect.stringContaining(field));
  });

  it.each([0, 1, -0.2, 1.2, "0.4"])(
    "rejects goo_splash_at %j even without a nest",
    async (value) => {
      expect(await scan({ Hero: { goo_splash_at: value } })).toEqual([
        expect.stringContaining("goo_splash_at"),
      ]);
    },
  );

  it("treats an explicit null goo threshold as absent", async () => {
    expect(await scan({ Hero: { goo_splash_at: null } })).toEqual([]);
  });

  it("accepts a splash threshold independent of the nest burst", async () => {
    expect(
      await scan({
        Hero: {
          goo_splash_at: 0.2,
          nest: { spawn_radius: 0.5, burst_at: 0.7 },
        },
      }),
    ).toEqual([]);
  });

  it("resolves later files, shared tables and role-specific status rules", async () => {
    expect(await scan()).toEqual([]);
  });

  it.each([
    {},
    { player_character: stage, starting_stage: player },
    {
      player_character: ref("Character", "Missing"),
      starting_stage: ref("Stage", "Missing"),
    },
  ])("reports both invalid launch references for %j", async (Rules) => {
    const problems = await scan({ Rules });
    expect(problems).toContainEqual(
      expect.stringMatching(/Balance Rules player_character: .*Character/),
    );
    expect(problems).toContainEqual(
      expect.stringMatching(/Balance Rules starting_stage: .*Stage/),
    );
  });

  it("accepts the minimum oath duration and optional stack flags", async () => {
    expect(
      await scan({
        Price: {
          ...health,
          duration: null,
          stack: { ...health.stack, accumulate: null },
        },
        Gift: { ...health, stack: { size: 1, accumulate: true } },
        Penalty: {
          ...health,
          duration: 0.1,
          stack: { ...health.stack, accumulate: false },
        },
      }),
    ).toEqual([]);
  });

  it("reports bad references, quality and durations together", async () => {
    const problems = await scan({
      Rules: {
        delirium: { quest: ref("Quest", "Missing"), shrine: { toll: book } },
        loot: {
          personal_book: table,
          reward_table: { ...table, version: 2 },
          reward_book_quality: "Bad",
          raise_cap: "Bad",
        },
        personal: {
          oath_broken: {
            status: {},
            durations: [
              { type: "Room", value: -1 },
              { type: "Day", value: 0 },
            ],
          },
        },
      },
    });
    for (const field of [
      "delirium.quest",
      "shrine.toll",
      "shrine.boon",
      "personal_book",
      "reward_table",
      "gear_table",
      "reward_book_quality",
      "raise_cap",
      "oath_broken.status",
      "durations[0]",
      "durations[1]",
    ])
      expect(
        problems.some((p) => p.includes(field)),
        field,
      ).toBe(true);
  });

  it("requires the quest's own stage to bind it", async () => {
    expect(
      await scan({ Destination: { quest: ref("Quest", "Other") } }),
    ).toEqual([expect.stringContaining("Swap")]);
  });

  it.each([
    [{ cannot_be_cleansed: false }, "cannot_be_cleansed"],
    [{ keeps_through_death: true }, "keeps_through_death"],
    [{ duration: 4 }, "duration"],
    [{ break_burst: 0.5 }, "break_burst"],
    [{ mechanic: { type: "Shield" } }, "StatChange"],
    [{ triggers: [] }, "triggers"],
  ])("checks an Elite buff with %j (%s, #803)", async (change, reason) => {
    expect(await scan({ EliteBurning: { ...elite, ...change } })).toEqual([
      expect.stringMatching(
        new RegExp(`Balance Rules elite.buffs EliteBurning: .*${reason}`),
      ),
    ]);
  });

  it.each([
    [[], "at least one Status"],
    [[ref("Status", "Missing")], "existing Status"],
  ])("refuses the Elite buffs %j (#803)", async (buffs, reason) => {
    const rules = {
      nest_speed_per_level: 0,
      player_character: player,
      starting_stage: stage,
      delirium: { quest, shrine: { toll, boon } },
      loot,
      personal: { oath_broken: grant },
      elite: { buffs },
    };
    expect(await scan({ Rules: rules })).toEqual([
      expect.stringContaining(reason),
    ]);
  });

  const drainingStatus = ref("Status", "Wound");
  const application = (change = {}) => ({
    triggers: [
      {
        key: "wound",
        on: "Hit",
        effects: [{ status: { status: drainingStatus, drain: 1, ...change } }],
      },
    ],
  });
  const scanDrain = (change: Record<string, unknown>, mechanic: object) =>
    scan(
      {
        EliteBurning: { ...elite, ...application(change) },
        Wound: { mechanic },
      },
      false,
      [drainingStatus],
    );
  const bleeds = { type: "HitOverTime", hit: "Damage", tick_rate: 1 };

  it("accepts a drain on a status that ticks damage (#803)", async () => {
    expect(await scanDrain({}, bleeds)).toEqual([]);
    expect(await scanDrain({ drain: 5 }, bleeds)).toEqual([]);
  });

  it.each([
    [{}, { type: "StatChange", stat: "AttackPower" }, "ticks no damage"],
    [{}, { ...bleeds, hit: "Heal" }, "ticks no damage"],
    [{ drain: 0 }, bleeds, "above 0 and at most 5"],
    [{ drain: 6 }, bleeds, "above 0 and at most 5"],
    [{ dispel: true }, bleeds, "cannot drain"],
  ])(
    "refuses the drain %j on the mechanic %j (#803)",
    async (change, mechanic, reason) => {
      expect(await scanDrain(change, mechanic)).toEqual([
        expect.stringMatching(
          new RegExp(`Status EliteBurning: .*Wound.*${reason}`),
        ),
      ]);
    },
  );

  it.each([
    ["Crit", false],
    ["Kill", true],
  ])("refuses skip_ticks on a %s trigger (#803)", async (on, value) => {
    const files = {
      "a.status.json": JSON.stringify({
        ...buff,
        entity: {
          triggers: [{ key: "burn", on, skip_ticks: value, effects: [] }],
        },
      }),
    };
    const directory = createMockFileSystemHandle(
      files,
    ) as unknown as FileSystemDirectoryHandle;
    const { armourFacts } = await scanFolderForEntities("rules", directory);
    expect(prefixProblems(armourFacts)).toEqual([
      `Status EliteBurning: burn cannot skip status ticks on ${on}; a tick only raises Hit, DamageTaken and Heal`,
    ]);
  });

  it.each(["Hit", "DamageTaken", "Heal"])(
    "accepts skip_ticks on a %s trigger (#803)",
    async (on) => {
      const files = {
        "a.status.json": JSON.stringify({
          ...buff,
          entity: {
            triggers: [{ key: "burn", on, skip_ticks: true, effects: [] }],
          },
        }),
      };
      const directory = createMockFileSystemHandle(
        files,
      ) as unknown as FileSystemDirectoryHandle;
      const { armourFacts } = await scanFolderForEntities("rules", directory);
      expect(prefixProblems(armourFacts)).toEqual([]);
    },
  );

  const triggerProblems = async (trigger: object) => {
    const entity = { triggers: [{ key: "call", effects: [], ...trigger }] };
    const files = { "a.status.json": JSON.stringify({ ...buff, entity }) };
    const directory = createMockFileSystemHandle(
      files,
    ) as unknown as FileSystemDirectoryHandle;
    return prefixProblems(
      (await scanFolderForEntities("rules", directory)).armourFacts,
    );
  };
  const echo = { effects: [{ echo: { delay: 1, share: 0.5 } }] };

  it.each([
    [{ on: "Hit", skip_bosses: true }, "cannot skip bosses or summons on Hit"],
    [
      { on: "AllyDeath", skip_summons: true },
      "cannot skip bosses or summons on AllyDeath",
    ],
    [
      { on: "CastFinish", every: 1 },
      "every must be a whole number of at least 2",
    ],
    [
      { on: "CastFinish", every: 2.5 },
      "every must be a whole number of at least 2",
    ],
    [
      { on: "CastFinish", ...echo },
      "an echo needs a terminal CastFinish trigger",
    ],
    [
      { on: "Hit", terminal: true, ...echo },
      "an echo needs a terminal CastFinish trigger",
    ],
  ])("refuses the trigger %j (fey-rs#872)", async (trigger, reason) => {
    expect(await triggerProblems(trigger)).toEqual([
      expect.stringContaining(reason),
    ]);
  });

  it.each([
    { on: "Kill", skip_bosses: true },
    { on: "EnemyDeath", skip_bosses: true, skip_summons: true },
    { on: "CastFinish", every: 4, terminal: true, ...echo },
  ])("accepts the trigger %j (fey-rs#872)", async (trigger) => {
    expect(await triggerProblems(trigger)).toEqual([]);
  });

  it.each([
    ["Price", { keeps_through_death: false }, "keeps_through_death"],
    ["Gift", { cannot_be_cleansed: false }, "cannot_be_cleansed"],
    ["Gift", { mechanic: { type: "Shield" } }, "StatChange"],
    ["Gift", { mechanic: { type: "StatChange" } }, "stat"],
    ["Gift", { mechanic: { type: "StatChange", stat: "Unknown" } }, "stat"],
    ["Penalty", { duration: 0 }, "duration"],
    ["Penalty", { duration: 0.099 }, "duration"],
    ["Penalty", { duration: "1" }, "duration"],
    ["Penalty", { stack: { ...health.stack, accumulate: 0 } }, "accumulate"],
    ["Gift", { stack: { size: 1, accumulate: "false" } }, "accumulate"],
    ["Penalty", { break_burst: 0.5 }, "break_burst"],
    ["Gift", { duration: 2 }, "duration"],
    ["Price", { stack: { size: 1, accumulate: true } }, "accumulate"],
    [
      "Penalty",
      { mechanic: { type: "StatChange", stat: "ManaModifier" } },
      "HealthModifier",
    ],
    ["Penalty", { stack: { size: 1 } }, "magnitudes"],
    ["Price", { stack: { size: 2, magnitudes: [-0.1, -0.2] } }, "equal"],
    ["Price", { stack: { size: 1, magnitudes: [0] } }, "between"],
    ["Price", { stack: { size: 5, magnitudes: [-0.2] } }, "maximum Health"],
  ] as const)(
    "checks %s against its role (%s)",
    async (key, change, reason) => {
      expect(await scan({ [key]: { ...health, ...change } })).toEqual([
        expect.stringContaining(reason),
      ]);
    },
  );
});
