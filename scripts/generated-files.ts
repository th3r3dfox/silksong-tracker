// Helpers for the JSON files that scripts write.

import { isArray, isObject } from "complete-common";
import { writeFile } from "complete-node";
import * as prettier from "prettier";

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

/**
 * Writes a file formatted by Prettier, so that it passes the lint check without "npm run format".
 */
export async function writeFormattedFile(
  filePath: string,
  content: string,
): Promise<void> {
  const options = await prettier.resolveConfig(filePath);
  const formatted = await prettier.format(content, {
    ...options,
    filepath: filePath,
  });
  await writeFile(filePath, formatted);
}
