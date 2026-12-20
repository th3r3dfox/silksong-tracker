import type { ReadonlyRecord } from "complete-common";
import fs from "node:fs";
import { z } from "zod";
import type { SilksongSave } from "../src/save-parser.ts";
import { readSilksongSave } from "../src/save-parser.ts";

/** Reads a ".dat" save or a decrypted ".json" one, and exits if it is not a valid save. */
export function loadSave(filePath: string): {
  rawSave: ReadonlyRecord<string, unknown>;
  save: SilksongSave;
} {
  const fileContents = fs.readFileSync(filePath);
  const loaded = readSilksongSave(
    Uint8Array.from(fileContents).buffer,
    filePath,
  );
  if (loaded.error !== undefined) {
    console.error(
      `Not a valid Silksong save file: ${filePath}\n${z.prettifyError(loaded.error)}`,
    );
    process.exit(1);
  }

  return loaded;
}
