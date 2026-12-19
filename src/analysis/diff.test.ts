import { describe, expect, test } from "vitest";
import { analyzeSave } from "./analyze-save.ts";
import { diffAnalyses, diffRawFlags } from "./diff.ts";
import { ALL_ITEMS, getItemKey } from "./items.ts";
import { createSaveContext } from "./save-context.ts";
import { createSyntheticSave } from "./test-fixtures.ts";

interface MutableSave {
  playerData: Record<string, unknown> & {
    EnemyJournalKillData: {
      list: Array<{ Name: string; Record: { Kills: number } }>;
    };
  };
  sceneData: {
    persistentInts: { serializedList: Array<{ Value: number }> };
  };
}

function createChangedSave() {
  const before = createSyntheticSave(1);
  const after = structuredClone(before);
  const save = after as unknown as MutableSave;

  const journalList = save.playerData.EnemyJournalKillData.list;
  // Bosses and journal entries can share a name, so pick a name that appears only once.
  const journalEntry = journalList.find(
    (entry) =>
      journalList.filter((other) => other.Name === entry.Name).length === 1,
  );
  const [sceneInt] = save.sceneData.persistentInts.serializedList;
  if (journalEntry === undefined || sceneInt === undefined) {
    throw new Error("The fixture is missing a journal entry or a scene int.");
  }

  journalEntry.Record.Kills += 5;
  sceneInt.Value = 7;
  save.playerData["geo"] = 999;

  return {
    after,
    before,
    journalName: journalEntry.Name,
  };
}

describe("diffAnalyses", () => {
  test("finds nothing between a save and itself", () => {
    const analysis = analyzeSave(createSaveContext(createSyntheticSave(2)));
    expect(diffAnalyses(analysis, analysis)).toStrictEqual([]);
  });

  test("finds the journal entries whose kills changed", () => {
    const { after, before, journalName } = createChangedSave();
    const changedKeys = diffAnalyses(
      analyzeSave(createSaveContext(before)),
      analyzeSave(createSaveContext(after)),
    ).map((change) => change.key);

    const expectedKeys = ALL_ITEMS.filter(
      (item) => item.type === "journal" && item.flag === journalName,
    ).map((item) => getItemKey(item));

    expect(expectedKeys.length).toBeGreaterThan(0);
    for (const key of expectedKeys) {
      expect(changedKeys).toContain(key);
    }
  });
});

describe("diffRawFlags", () => {
  test("finds changed player data, list entries and scene values", () => {
    const { after, before, journalName } = createChangedSave();
    const paths = diffRawFlags(before, after).map((change) => change.key);

    expect(paths).toContain("playerData.geo");
    expect(paths).toContain(`playerData.EnemyJournalKillData.${journalName}`);
    expect(paths.filter((path) => path.startsWith("scene."))).toHaveLength(1);
    expect(paths).toHaveLength(3);
  });
});
