// "src/data/data.schema.json" is generated from the zod schema of the data files, so that editors
// can validate them.

import { readFile } from "complete-node";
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

export async function checkDataSchemaIsUpToDate(): Promise<void> {
  const current: unknown = JSON.parse(await readFile(SCHEMA_PATH));
  const generated: unknown = JSON.parse(getGeneratedSchema());
  if (JSON.stringify(current) !== JSON.stringify(generated)) {
    throw new Error(
      'The data schema is out of date. Run "npm run generate-schema".',
    );
  }
}
