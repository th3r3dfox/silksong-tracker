import { describe, expect, test } from "vitest";
import type { SilksongSave } from "../save-parser.ts";
import type { Item } from "../types/Item.ts";
import {
  analyzeManualMarks,
  analyzeSave,
  getObtainedItemKeys,
  setManualMark,
} from "./analyze-save.ts";
import { evaluateItem } from "./evaluate-item.ts";
import { ALL_ITEMS, getItemKey } from "./items.ts";
import { createSaveContext } from "./save-context.ts";
import { createSyntheticSave } from "./test-fixtures.ts";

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

function findItem(predicate: (item: Item) => boolean): Item {
  const item = ALL_ITEMS.find((element) => predicate(element));
  if (item === undefined) {
    throw new Error("No item matched.");
  }
  return item;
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

describe("relic collected but not deposited", () => {
  const relic = findItem((item) => item.type === "relic");
  const save = createSaveWith({
    Relics: {
      savedData: [
        {
          Data: {
            IsCollected: true,
          },
          Name: relic.type === "relic" ? relic.flag : "",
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
    (item) =>
      item.type === "materium" && item.id === "materium-snare-soul-swamp-bug",
  );

  function withAmount(amount: number) {
    const save = createSaveWith({
      Collectables: {
        savedData: [
          {
            Data: {
              Amount: amount,
            },
            Name: soul.type === "materium" ? soul.flag : "",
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
  const entry = findItem(
    (item) => item.type === "journal" && item.required > 1,
  );
  const flag = entry.type === "journal" ? entry.flag : "";
  const required = entry.type === "journal" ? entry.required : 0;

  function withKills(kills: number) {
    const save = createSaveWith({
      EnemyJournalKillData: {
        list: [
          {
            Name: flag,
            Record: {
              HasBeenSeen: true,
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

describe("analyzeSave", () => {
  for (const [name, save] of Object.entries(FIXTURES)) {
    test(`matches the per-item results for ${name}`, () => {
      const analysis = analyzeSave(createSaveContext(save));
      const getResult = getResults(save);

      for (const item of ALL_ITEMS) {
        expect(analysis.items[getItemKey(item)]).toStrictEqual(getResult(item));
      }
    });
  }

  test("reads the mode and stats", () => {
    expect(analyzeSave(createSaveContext(FIXTURES.seed2)).mode).toBe("normal");
    expect(analyzeSave(createSaveContext(FIXTURES.seed3)).mode).toBe("steel");
    expect(analyzeSave(createSaveContext(FIXTURES.empty)).stats).toStrictEqual({
      completionPercent: 42,
      playTimeSeconds: 12_345.6,
      rosaries: 1234,
      shellShards: 321,
    });
  });
});

describe("analyzeManualMarks", () => {
  const saveAnalysis = analyzeSave(createSaveContext(FIXTURES.seed1));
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
