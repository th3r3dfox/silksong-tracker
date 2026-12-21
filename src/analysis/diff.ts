import type { ReadonlyRecord } from "complete-common";
import { isArray, isObject } from "complete-common";
import type { SaveAnalysis } from "./analyze-save.ts";
import type { ItemResult } from "./evaluate-item.ts";

export interface Change<T> {
  readonly key: string;
  readonly before: T | undefined;
  readonly after: T | undefined;
}

/** Returns the entries whose values differ between two maps. */
function diffMaps<T>(
  before: ReadonlyMap<string, T>,
  after: ReadonlyMap<string, T>,
): ReadonlyArray<Change<T>> {
  const keys = new Set([...before.keys(), ...after.keys()]);
  const changes: Array<Change<T>> = [];
  for (const key of keys) {
    const beforeValue = before.get(key);
    const afterValue = after.get(key);
    if (JSON.stringify(beforeValue) !== JSON.stringify(afterValue)) {
      changes.push({
        key,
        before: beforeValue,
        after: afterValue,
      });
    }
  }

  return changes;
}

/**
 * Returns the items whose status, value or secret areas differ between two analyses, keyed by
 * `getItemKey`.
 */
export function diffAnalyses(
  before: SaveAnalysis,
  after: SaveAnalysis,
): ReadonlyArray<Change<ItemResult>> {
  return diffMaps(
    new Map(Object.entries(before.items)),
    new Map(Object.entries(after.items)),
  );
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

/**
 * Returns the raw player data values and scene flags that differ between two saves, which is how an
 * unknown flag is found: save before and after the action, then compare. Each key is
 * "playerData.<name>", "playerData.<list>.<entry>" or "scene.<list>.<scene>.<id>".
 */
export function diffRawFlags(
  before: ReadonlyRecord<string, unknown>,
  after: ReadonlyRecord<string, unknown>,
): ReadonlyArray<Change<unknown>> {
  return [
    ...diffMaps(getPlayerDataValues(before), getPlayerDataValues(after)),
    ...diffMaps(getSceneValues(before), getSceneValues(after)),
  ];
}
