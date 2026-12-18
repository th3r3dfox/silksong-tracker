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
    scene = normalizeStringWithUnderscores(scene);
    id = normalizeStringWithUnderscores(id);

    let flagsScene = flags[scene];
    if (flagsScene === undefined) {
      flagsScene = {};
      flags[scene] = flagsScene;
    }

    flagsScene[id] = Boolean(value);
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
