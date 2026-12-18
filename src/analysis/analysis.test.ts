import { describe, expect, test } from "vitest";
import type { SilksongSave } from "../save-parser.ts";
import { parseSilksongSave } from "../save-parser.ts";
import type { Item } from "../types/Item.ts";
import {
  analyzeManualMarks,
  analyzeSave,
  getObtainedItemKeys,
  setManualMark,
} from "./analyze-save.ts";
import { getItemResult } from "./get-result.ts";
import { getSaveDataValue } from "./get-value.ts";
import { collectAllItems, getManualKey } from "./items.ts";
import { getSaveFileFlags } from "./save-flags.ts";
import { createSyntheticSave } from "./test-fixtures.ts";

const FIXTURES = {
  empty: createSyntheticSave(undefined),
  seed1: createSyntheticSave(1),
  seed2: createSyntheticSave(2),
  seed3: createSyntheticSave(3, 1),
} as const;

function getResults(rawSave: Readonly<Record<string, unknown>>) {
  const saveData = rawSave as unknown as SilksongSave;
  const saveDataFlags = getSaveFileFlags(rawSave);

  return (item: Item) => {
    const value = getSaveDataValue(saveData, saveDataFlags, item);
    const { status, countsAsObtained } = getItemResult(
      item,
      value,
      saveData,
      saveDataFlags,
    );
    return {
      isAccepted: status === "inProgress",
      isDone: status === "done",
      unlocked: countsAsObtained,
      value,
    };
  };
}

function findItem(predicate: (item: Item) => boolean): Item {
  const item = collectAllItems().find((element) => predicate(element));
  if (item === undefined) {
    throw new Error("No item matched.");
  }
  return item;
}

describe("baseline", () => {
  for (const [name, rawSave] of Object.entries(FIXTURES)) {
    test(name, async () => {
      expect(await parseSilksongSave(rawSave)).toBeDefined();

      const getResult = getResults(rawSave);
      const lines = new Set<string>();
      for (const item of collectAllItems()) {
        const { isAccepted, isDone, unlocked } = getResult(item);
        lines.add(
          `${getManualKey(item)}:${item.label} unlocked=${unlocked} done=${isDone} accepted=${isAccepted}`,
        );
      }

      await expect(`${[...lines].join("\n")}\n`).toMatchFileSnapshot(
        `./__snapshots__/baseline-${name}.txt`,
      );
    });
  }
});

describe("relic collected but not deposited", () => {
  const relic = findItem((item) => item.type === "relic");
  const rawSave = createSyntheticSave(undefined);
  (rawSave["playerData"] as { Relics: unknown }).Relics = {
    savedData: [
      {
        Data: {
          IsCollected: true,
        },
        Name: relic.type === "relic" ? relic.flag : "",
      },
    ],
  };

  test("counts toward the category total but is not done", () => {
    const result = getResults(rawSave)(relic);
    expect(result.value).toBe("collected");
    expect(result.unlocked).toBe(true);
    expect(result.isDone).toBe(false);
    expect(result.isAccepted).toBe(true);
  });
});

describe("journal entry", () => {
  const entry = findItem(
    (item) => item.type === "journal" && item.required > 1,
  );
  const flag = entry.type === "journal" ? entry.flag : "";
  const required = entry.type === "journal" ? entry.required : 0;

  function withKills(kills: number) {
    const rawSave = createSyntheticSave(undefined);
    (
      rawSave["playerData"] as { EnemyJournalKillData: unknown }
    ).EnemyJournalKillData = {
      list: [
        {
          Name: flag,
          Record: {
            HasBeenSeen: true,
            Kills: kills,
          },
        },
      ],
    };
    return getResults(rawSave)(entry);
  }

  test("is in progress below the required kills", () => {
    const result = withKills(required - 1);
    expect(result.unlocked).toBe(false);
    expect(result.isDone).toBe(false);
    expect(result.isAccepted).toBe(true);
  });

  test("is done at the required kills", () => {
    const result = withKills(required);
    expect(result.unlocked).toBe(true);
    expect(result.isDone).toBe(true);
  });
});

describe("analyzeSave", () => {
  for (const [name, rawSave] of Object.entries(FIXTURES)) {
    test(`matches the per-item results for ${name}`, () => {
      const analysis = analyzeSave(rawSave);
      const getResult = getResults(rawSave);

      for (const item of collectAllItems()) {
        const expected = getResult(item);
        const actual = analysis.items[getManualKey(item)];
        expect(actual?.value).toStrictEqual(expected.value);
        expect(actual?.countsAsObtained).toBe(expected.unlocked);
        expect(actual?.status === "done").toBe(expected.isDone);
        expect(actual?.status === "inProgress").toBe(expected.isAccepted);
      }
    });
  }

  test("reads the mode and stats", () => {
    expect(analyzeSave(FIXTURES.seed2).mode).toBe("normal");
    expect(analyzeSave(FIXTURES.seed3).mode).toBe("steel");
    expect(analyzeSave(FIXTURES.empty).stats).toStrictEqual({
      completionPercent: 42,
      playTimeSeconds: 12_345.6,
      rosaries: 1234,
      shellShards: 321,
    });
  });
});

describe("analyzeManualMarks", () => {
  const saveAnalysis = analyzeSave(FIXTURES.seed1);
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

describe("getItemResult", () => {
  test("an anyOf item is done when one of its flagInt checks is set", () => {
    const item = {
      type: "anyOf",
      anyOf: [
        {
          type: "flagInt",
          flag: "a",
        },
        {
          type: "flagInt",
          flag: "b",
        },
      ],
      act: 1,
      icon: "",
      id: "any",
      label: "any",
      link: "",
    } as const satisfies Item;
    const saveData = {
      playerData: {
        a: 0,
        b: 2,
      },
      sceneData: {},
    } as unknown as SilksongSave;

    const value = getSaveDataValue(saveData, {}, item);
    expect(getItemResult(item, value, saveData, {}).status).toBe("done");
  });
});
