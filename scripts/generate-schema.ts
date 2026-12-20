import { getGeneratedSchema, SCHEMA_PATH } from "./data-schema.ts";
import { writeFormattedFile } from "./generated-files.ts";

await writeFormattedFile(SCHEMA_PATH, getGeneratedSchema());
