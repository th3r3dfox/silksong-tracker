import type { ReadonlyRecord } from "complete-common";
import fs from "node:fs";
import { z } from "zod";
import type { SilksongSave } from "../src/save-parser.ts";
import { readSilksongSave } from "../src/save-parser.ts";

/** Reads a ".dat" save or a decrypted ".json" one. Throws if it is not a valid save. */
export function loadSave(filePath: string): {
  rawSave: ReadonlyRecord<string, unknown>;
  save: SilksongSave;
} {
  const fileContents = new Uint8Array(fs.readFileSync(filePath));
  const { rawSave, save, error } = readSilksongSave(
    fileContents.buffer,
    filePath,
  );
  if (error !== undefined) {
    throw new Error(
      `Not a valid Silksong save file: ${filePath}\n${z.prettifyError(error)}`,
    );
  }

  return {
    rawSave,
    save,
  };
}
