import type { ReadonlyRecord } from "complete-common";
import fs from "node:fs";
import path from "node:path";
import type { SilksongSave } from "../src/save-parser.ts";
import { readSilksongSave } from "../src/save-parser.ts";

/** Reads a ".dat" save or a decrypted ".json" one, and exits if it is not a valid save. */
export function loadSave(filePath: string): {
  rawSave: ReadonlyRecord<string, unknown>;
  save: SilksongSave;
} {
  const fileContents = fs.readFileSync(filePath);
  const isJSON = path.extname(filePath).toLowerCase() === ".json";
  const loaded = readSilksongSave(Uint8Array.from(fileContents).buffer, isJSON);
  if (loaded === undefined) {
    console.error(`Not a valid Silksong save file: ${filePath}`);
    process.exit(1);
  }

  return loaded;
}
