import { runScript } from "./cli.ts";
import { getGeneratedSchema, SCHEMA_PATH } from "./data-schema.ts";
import { writeFormattedFile } from "./generated-files.ts";

await runScript(async () => {
  await writeFormattedFile(SCHEMA_PATH, getGeneratedSchema());
});
