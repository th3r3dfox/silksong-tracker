import { describe, expect, test } from "vitest";
import type { SilksongSave } from "../save-parser.ts";
import type { Item } from "../types/Item.ts";
import {
  analyzeManualMarks,
  analyzeSaveData,
  getObtainedItemKeys,
  setManualMark,
} from "./analyze-save.ts";
import { evaluateItem } from "./evaluate-item.ts";
import { ALL_ITEMS, getItemKey } from "./items.ts";
import { createSaveContext } from "./save-context.ts";
import { createSyntheticSave, findItem } from "./test-fixtures.ts";

const FIXTURES = {
  empty: createSyntheticSave(undefined),
  seed1: createSyntheticSave(1),
  seed2: createSyntheticSave(2),
  seed3: createSyntheticSave(3, 1),
} as const;

function getResults(saveData: SilksongSave) {
  const save = createSaveContext(saveData);

  return (item: Item) => evaluateItem(item, save);
}

describe("baseline", () => {
  for (const [name, save] of Object.entries(FIXTURES)) {
    test(name, async () => {
      const getResult = getResults(save);
      const lines = new Set<string>();
      for (const item of ALL_ITEMS) {
        const { status, countsAsObtained } = getResult(item);
        lines.add(
          `${getItemKey(item)} unlocked=${countsAsObtained} done=${status === "done"} accepted=${status === "inProgress"}`,
        );
      }

      await expect(`${[...lines].join("\n")}\n`).toMatchFileSnapshot(
        `./__snapshots__/baseline-${name}.txt`,
      );
    });
  }
});

function createSaveWith(
  playerData: Partial<SilksongSave["playerData"]>,
): SilksongSave {
  const save = createSyntheticSave(undefined);
  return {
    ...save,
    playerData: {
      ...save.playerData,
      ...playerData,
    },
  };
}

describe("Void Masses of the silk farm", () => {
  // The game resets their scene flags when the room is entered again.
  test("are done when only the flag of their battle is set", () => {
    const save = createSaveContext(
      createSaveWith({ silkFarmAbyssCoresCleared: true }),
    );
    for (const id of ["Void_Mass_47", "Void_Mass_48"]) {
      const voidMass = findItem("anyOf", (item) => item.id === id);
      expect(evaluateItem(voidMass, save).status).toBe("done");
    }
  });
});

describe("silk skill", () => {
  const runeRage = findItem("tool", (item) => item.id === "rune-rage");

  test("is done when only its flag is set", () => {
    const save = createSaveContext(createSaveWith({ hasSilkBomb: true }));
    expect(evaluateItem(runeRage, save).status).toBe("done");
  });

  test("is missing when neither the skill nor its flag is set", () => {
    const save = createSaveContext(createSaveWith({}));
    expect(evaluateItem(runeRage, save).status).toBe("missing");
  });
});

describe("key that is used up", () => {
  const key = findItem("anyOf", (item) => item.id === "key-craw-summons");

  test.each([
    ["never found", 0, false, "missing"],
    ["carried", 1, false, "done"],
    ["used", 0, true, "done"],
  ] as const)("%s", (_name, amount, isDoorOpen, status) => {
    const save = createSaveWith({
      Collectables: {
        savedData: [
          {
            Data: {
              Amount: amount,
            },
            Name: "Craw Summons",
          },
        ],
      },
      OpenedCrowSummonsDoor: isDoorOpen,
    });
    expect(evaluateItem(key, createSaveContext(save)).status).toBe(status);
  });
});

describe("secret area that only exists in Steel Soul Mode", () => {
  const room = findItem(
    "sceneVisited",
    (item) => item.id === "scene-blastedstep-37",
  );

  function getResult(permadeathMode: 0 | 1) {
    const save = createSaveWith({
      permadeathMode,
      scenesVisited: ["Coral_37"],
    });
    return evaluateItem(room, createSaveContext(save));
  }

  test("does not keep the room from being done in a normal save", () => {
    expect(getResult(0)).toMatchObject({
      secrets: [],
      status: "done",
    });
  });

  test("is needed in a Steel Soul save", () => {
    expect(getResult(1)).toMatchObject({
      secrets: [{ found: false }],
      status: "inProgress",
    });
  });
});

describe("relic collected but not deposited", () => {
  const relic = findItem("relic");
  const save = createSaveWith({
    Relics: {
      savedData: [
        {
          Data: {
            IsCollected: true,
          },
          Name: relic.flag,
        },
      ],
    },
  });

  test("counts toward the category total but is not done", () => {
    const result = getResults(save)(relic);
    expect(result.countsAsObtained).toBe(true);
    expect(result.status).toBe("inProgress");
  });
});

describe("soul carried before the Soul Snare wish is completed", () => {
  const soul = findItem(
    "materium",
    (item) => item.id === "materium-snare-soul-swamp-bug",
  );

  function withAmount(amount: number) {
    const save = createSaveWith({
      Collectables: {
        savedData: [
          {
            Data: {
              Amount: amount,
            },
            Name: soul.flag,
          },
        ],
      },
    });
    return getResults(save)(soul);
  }

  test("counts toward the category total but is not done", () => {
    const result = withAmount(1);
    expect(result.countsAsObtained).toBe(true);
    expect(result.status).toBe("inProgress");
  });

  test("is missing when it is not carried and the wish is not completed", () => {
    expect(withAmount(0).status).toBe("missing");
  });
});

describe("journal entry", () => {
  const entry = findItem("journal", (item) => item.required > 1);
  const { flag, required } = entry;

  function withKills(kills: number) {
    const save = createSaveWith({
      EnemyJournalKillData: {
        list: [
          {
            Name: flag,
            Record: {
              Kills: kills,
            },
          },
        ],
      },
    });
    return getResults(save)(entry);
  }

  test("is in progress below the required kills", () => {
    const result = withKills(required - 1);
    expect(result.countsAsObtained).toBe(false);
    expect(result.status).toBe("inProgress");
  });

  test("is done at the required kills", () => {
    const result = withKills(required);
    expect(result.countsAsObtained).toBe(true);
    expect(result.status).toBe("done");
  });
});

describe("flea game score", () => {
  const item = findItem("highScore", ({ id }) => id === "flea-juggle-champion");

  test.each([
    ["never played", 0, "missing"],
    ["equal to the best score of the fleas", 30, "inProgress"],
    ["above the best score of the fleas", 31, "done"],
  ] as const)("%s", (_name, score, status) => {
    const save = createSaveWith({ fleaGames_juggling_highscore: score });
    const result = evaluateItem(item, createSaveContext(save));
    expect(result.status).toBe(status);
    expect(result.value).toBe(score);
  });
});

describe("analyzeSave", () => {
  for (const [name, save] of Object.entries(FIXTURES)) {
    test(`matches the per-item results for ${name}`, () => {
      const { analysis } = analyzeSaveData(save);
      const getResult = getResults(save);

      for (const item of ALL_ITEMS) {
        expect(analysis.items[getItemKey(item)]).toStrictEqual(getResult(item));
      }
    });
  }

  test("reads the mode and stats", () => {
    expect(analyzeSaveData(FIXTURES.seed2).analysis.mode).toBe("normal");
    expect(analyzeSaveData(FIXTURES.seed3).analysis.mode).toBe("steel");
    expect(analyzeSaveData(FIXTURES.empty).analysis.stats).toStrictEqual({
      completionPercent: 42,
      crawbell: undefined,
      playTimeSeconds: 12_345.6,
      rosaries: 1234,
      shellShards: 321,
    });
  });

  test("reads the contents of an installed Crawbell", () => {
    const save = createSaveWith({
      CrawbellCurrency: [430, 374],
      CrawbellInstalled: true,
    });
    expect(analyzeSaveData(save).analysis.stats?.crawbell).toStrictEqual({
      rosaries: 430,
      shellShards: 374,
    });
  });
});

describe("analyzeManualMarks", () => {
  const saveAnalysis = analyzeSaveData(FIXTURES.seed1).analysis;
  const obtainedKeys = getObtainedItemKeys(saveAnalysis);
  const manualAnalysis = analyzeManualMarks(
    new Set(obtainedKeys),
    saveAnalysis,
  );

  test("marks exactly the given keys as done", () => {
    expect(getObtainedItemKeys(manualAnalysis)).toStrictEqual(obtainedKeys);
    for (const result of Object.values(manualAnalysis.items)) {
      expect(result.status).toBe(result.countsAsObtained ? "done" : "missing");
    }
  });

  test("keeps the mode of the loaded save", () => {
    expect(manualAnalysis.mode).toBe(saveAnalysis.mode);
    expect(analyzeManualMarks(new Set(), undefined).mode).toBeUndefined();
  });

  test("updates a single entry", () => {
    const [key] = obtainedKeys;
    if (key === undefined) {
      throw new Error("The fixture has no obtained items.");
    }

    const updated = setManualMark(manualAnalysis, key, false);
    expect(updated.items[key]?.status).toBe("missing");
    expect(manualAnalysis.items[key]?.status).toBe("done");
    expect(getObtainedItemKeys(updated)).toHaveLength(obtainedKeys.length - 1);
  });
});

describe("evaluateItem", () => {
  test("an anyOf item is done when one of its flagInt checks is set", () => {
    const item = {
      act: 1,
      anyOf: [
        {
          flag: "a",
          type: "flagInt",
        },
        {
          flag: "b",
          type: "flagInt",
        },
      ],
      description: "",
      icon: "",
      id: "any",
      label: "any",
      link: "",
      type: "anyOf",
    } as const satisfies Item;
    const saveData = createSaveWith({
      a: 0,
      b: 2,
    });

    expect(evaluateItem(item, createSaveContext(saveData)).status).toBe("done");
  });
});
