import { describe, expect, test } from "vitest";
import type { SilksongSave } from "../save-parser.ts";
import { getSaveFileFlags, parseSilksongSave } from "../save-parser.ts";
import type { Item } from "../types/Item.ts";
import { getItemResult } from "./get-result.ts";
import { getSaveDataValue } from "./get-value.ts";
import { collectAllItems, getManualKey } from "./items.ts";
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
      value,
      unlocked: countsAsObtained,
      isDone: status === "done",
      isAccepted: status === "inProgress",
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
        const { unlocked, isDone, isAccepted } = getResult(item);
        lines.add(
          `${getManualKey(item)} unlocked=${unlocked} done=${isDone} accepted=${isAccepted}`,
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
        Name: relic.type === "relic" ? relic.flag : "",
        Data: { IsCollected: true },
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
      list: [{ Name: flag, Record: { Kills: kills, HasBeenSeen: true } }],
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
