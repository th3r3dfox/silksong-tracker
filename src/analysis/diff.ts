import type { ReadonlyRecord } from "complete-common";
import { isArray, isObject } from "complete-common";
import type { ItemResult, SaveAnalysis } from "./analyze-save.ts";

interface ItemChange {
  /** Keyed by `getManualKey`. */
  readonly key: string;
  readonly before: ItemResult | undefined;
  readonly after: ItemResult | undefined;
}

interface FlagChange {
  /** "playerData.<name>", "playerData.<list>.<entry>" or "scene.<list>.<scene>.<id>". */
  readonly path: string;
  readonly before: unknown;
  readonly after: unknown;
}

/** Returns the items whose status, value or secret areas differ between two analyses. */
export function diffAnalyses(
  before: SaveAnalysis,
  after: SaveAnalysis,
): readonly ItemChange[] {
  const keys = new Set([
    ...Object.keys(before.items),
    ...Object.keys(after.items),
  ]);

  const changes: ItemChange[] = [];
  for (const key of keys) {
    const beforeResult = before.items[key];
    const afterResult = after.items[key];
    if (JSON.stringify(beforeResult) !== JSON.stringify(afterResult)) {
      changes.push({
        key,
        before: beforeResult,
        after: afterResult,
      });
    }
  }

  return changes;
}

/**
 * Flattens the player data: plain values by name, and the entries of lists such as `Tools` or
 * `QuestCompletionData` by list and entry name.
 */
function getPlayerDataValues(
  rawSave: ReadonlyRecord<string, unknown>,
): ReadonlyMap<string, unknown> {
  const values = new Map<string, unknown>();
  const { playerData } = rawSave;
  if (!isObject(playerData)) {
    return values;
  }

  for (const [name, value] of Object.entries(playerData)) {
    if (!isObject(value)) {
      if (!isArray(value)) {
        values.set(`playerData.${name}`, value);
      }
      continue;
    }

    const list = value["savedData"] ?? value["list"];
    if (!isArray(list)) {
      continue;
    }

    for (const entry of list) {
      if (isObject(entry) && typeof entry["Name"] === "string") {
        values.set(
          `playerData.${name}.${entry["Name"]}`,
          entry["Data"] ?? entry["Record"],
        );
      }
    }
  }

  return values;
}

/** Every entry of the scene lists (e.g. `persistentBools`), with its raw value. */
function getSceneValues(
  rawSave: ReadonlyRecord<string, unknown>,
): ReadonlyMap<string, unknown> {
  const values = new Map<string, unknown>();
  const { sceneData } = rawSave;
  if (!isObject(sceneData)) {
    return values;
  }

  for (const [listName, list] of Object.entries(sceneData)) {
    const serializedList = isObject(list) ? list["serializedList"] : undefined;
    if (!isArray(serializedList)) {
      continue;
    }

    for (const entry of serializedList) {
      if (!isObject(entry)) {
        continue;
      }

      const { SceneName, ID, Value } = entry;
      if (typeof SceneName === "string" && typeof ID === "string") {
        values.set(`scene.${listName}.${SceneName}.${ID}`, Value);
      }
    }
  }

  return values;
}

function diffMaps(
  before: ReadonlyMap<string, unknown>,
  after: ReadonlyMap<string, unknown>,
): readonly FlagChange[] {
  const paths = new Set([...before.keys(), ...after.keys()]);
  const changes: FlagChange[] = [];
  for (const path of paths) {
    const beforeValue = before.get(path);
    const afterValue = after.get(path);
    if (JSON.stringify(beforeValue) !== JSON.stringify(afterValue)) {
      changes.push({
        path,
        before: beforeValue,
        after: afterValue,
      });
    }
  }

  return changes;
}

/**
 * Returns the raw player data values and scene flags that differ between two saves, which is how an
 * unknown flag is found: save before and after the action, then compare.
 */
export function diffRawFlags(
  before: ReadonlyRecord<string, unknown>,
  after: ReadonlyRecord<string, unknown>,
): readonly FlagChange[] {
  return [
    ...diffMaps(getPlayerDataValues(before), getPlayerDataValues(after)),
    ...diffMaps(getSceneValues(before), getSceneValues(after)),
  ];
}
