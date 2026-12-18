import type { ReadonlyRecord } from "complete-common";
import { isObject } from "complete-common";
import fs from "node:fs";
import path from "node:path";
import { decodeSilksongSave } from "../src/save-decoder.ts";
import type { SilksongSave } from "../src/save-parser.ts";
import { parseSilksongSave } from "../src/save-parser.ts";

/**
 * Reads a ".dat" save or a decrypted ".json" one, and exits if it is not a valid save. The decoded
 * object is returned too, since parsing does not keep the key order.
 */
export function loadSave(filePath: string): {
  rawSave: ReadonlyRecord<string, unknown>;
  save: SilksongSave;
} {
  const fileContents = fs.readFileSync(filePath);
  const rawSave: unknown =
    path.extname(filePath).toLowerCase() === ".json"
      ? JSON.parse(fileContents.toString("utf8"))
      : decodeSilksongSave(Uint8Array.from(fileContents).buffer);

  const save = parseSilksongSave(rawSave);
  if (save === undefined || !isObject(rawSave)) {
    console.error(`Not a valid Silksong save file: ${filePath}`);
    process.exit(1);
  }

  return {
    rawSave,
    save,
  };
}
