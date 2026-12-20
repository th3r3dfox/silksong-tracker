// "src/data/data.schema.json" is generated from the zod schema of the data files, so that editors
// can validate them.

import path from "node:path";
import { z } from "zod";
import { dataFileSchema } from "../src/types/Category.ts";
import { REPO_ROOT } from "./constants.ts";
import { sortKeys } from "./generated-files.ts";

export const SCHEMA_PATH = path.join(
  REPO_ROOT,
  "src",
  "data",
  "data.schema.json",
);

export function getGeneratedSchema(): string {
  const schema = z.toJSONSchema(dataFileSchema, {
    target: "draft-7",
  });
  return `${JSON.stringify(sortKeys(schema), undefined, 2)}\n`;
}
