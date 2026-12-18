import type { ReadonlyRecord } from "complete-common";
import { assertString, isArray, isObject } from "complete-common";
import { normalizeStringWithUnderscores } from "../strings.ts";

/** Calls `visit` on every object nested anywhere in `node`, including inside arrays. */
export function walkObjects(
  node: unknown,
  visit: (object: ReadonlyRecord<string, unknown>) => void,
): void {
  if (isArray(node)) {
    for (const element of node) {
      walkObjects(element, visit);
    }
    return;
  }

  if (!isObject(node)) {
    return;
  }

  visit(node);
  for (const value of Object.values(node)) {
    walkObjects(value, visit);
  }
}

/**
 * Recursively search through the save file and create a flat map of all "flag-style" entries. This
 * simplifies checking for flags later, since some flags are represented in the raw save file as a
 * boolean and some as an integer.
 */
export function getSaveFileFlags(
  root: ReadonlyRecord<string, unknown>,
): Record<string, Record<string, boolean>> {
  const flags: Record<string, Record<string, boolean>> = {};

  function mark(scene: string, id: string, value: number | boolean) {
    const sceneKey = normalizeStringWithUnderscores(scene);
    const idKey = normalizeStringWithUnderscores(id);

    let flagsScene = flags[sceneKey];
    if (flagsScene === undefined) {
      flagsScene = {};
      flags[sceneKey] = flagsScene;
    }

    flagsScene[idKey] = Boolean(value);
  }

  walkObjects(root, (node) => {
    const { SceneName, ID, Value } = node;
    if (SceneName === undefined || ID === undefined || Value === undefined) {
      return;
    }

    assertString(SceneName, 'The "SceneName" property is not a string.');
    assertString(ID, 'The "ID" property is not a string.');
    if (typeof Value !== "number" && typeof Value !== "boolean") {
      throw new TypeError(
        `The "Value" property has an unknown type of: ${typeof Value}`,
      );
    }

    mark(SceneName, ID, Value);
  });

  return flags;
}

/**
 * Returns the values of the `persistentInts` scene list, by scene and ID. The first entry wins when
 * one is listed twice.
 */
export function getSceneInts(
  sceneData: unknown,
): ReadonlyMap<string, ReadonlyMap<string, number>> {
  const sceneInts = new Map<string, Map<string, number>>();
  if (!isObject(sceneData)) {
    return sceneInts;
  }

  const { persistentInts } = sceneData;
  if (!isObject(persistentInts)) {
    return sceneInts;
  }

  const { serializedList } = persistentInts;
  if (!isArray(serializedList)) {
    return sceneInts;
  }

  for (const element of serializedList) {
    if (!isObject(element)) {
      continue;
    }

    const { SceneName, ID, Value } = element;
    if (
      typeof SceneName !== "string"
      || typeof ID !== "string"
      || typeof Value !== "number"
    ) {
      continue;
    }

    let sceneValues = sceneInts.get(SceneName);
    if (sceneValues === undefined) {
      sceneValues = new Map();
      sceneInts.set(SceneName, sceneValues);
    }
    if (!sceneValues.has(ID)) {
      sceneValues.set(ID, Value);
    }
  }

  return sceneInts;
}
