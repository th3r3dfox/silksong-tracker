import type { ReadonlyRecord } from "complete-common";
import { isObject } from "complete-common";
import fs from "node:fs";
import path from "node:path";
import { decodeSilksongSave } from "../src/save-decoder.ts";
import { parseSilksongSave } from "../src/save-parser.ts";

/** Reads a ".dat" save or a decrypted ".json" one, and exits if it is not a valid save. */
export async function loadSave(
  filePath: string,
): Promise<ReadonlyRecord<string, unknown>> {
  const fileContents = fs.readFileSync(filePath);
  const rawSave: unknown =
    path.extname(filePath).toLowerCase() === ".json"
      ? JSON.parse(fileContents.toString("utf8"))
      : decodeSilksongSave(Uint8Array.from(fileContents).buffer);

  if (!isObject(rawSave) || (await parseSilksongSave(rawSave)) === undefined) {
    console.error(`Not a valid Silksong save file: ${filePath}`);
    process.exit(1);
  }

  return rawSave;
}
