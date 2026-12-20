// Helpers for the JSON files that scripts write.

import { isArray, isObject } from "complete-common";

/** The "json/sort-keys" lint rule requires sorted keys. */
export function sortKeys(value: unknown): unknown {
  if (isArray(value)) {
    return value.map((element) => sortKeys(element));
  }

  if (isObject(value)) {
    return Object.fromEntries(
      Object.keys(value)
        .toSorted()
        .map((key) => [key, sortKeys(value[key])]),
    );
  }

  return value;
}
