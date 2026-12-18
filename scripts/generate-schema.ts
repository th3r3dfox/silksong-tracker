import { writeFile } from "complete-node";
import { getGeneratedSchema, SCHEMA_PATH } from "./data-schema.ts";

await writeFile(SCHEMA_PATH, getGeneratedSchema());
