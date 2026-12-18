// "src/data/data.schema.json" is generated from the zod schema of the data files, so that editors
// and the lint script can validate them.

import { isArray, isObject } from "complete-common";
import path from "node:path";
import { z } from "zod";
import { dataFileSchema } from "../src/types/Category.ts";

export const SCHEMA_PATH = path.resolve(
  import.meta.dirname,
  "..",
  "src",
  "data",
  "data.schema.json",
);

/** The "json/sort-keys" lint rule requires sorted keys. */
function sortKeys(value: unknown): unknown {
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

export function getGeneratedSchema(): string {
  const schema = z.toJSONSchema(dataFileSchema, {
    target: "draft-7",
  });
  return `${JSON.stringify(sortKeys(schema), undefined, 2)}\n`;
}
