import type { ReadonlyRecord } from "complete-common";
import { isObject } from "complete-common";
import { z } from "zod";
import { decodeSilksongSave } from "./save-decoder.ts";

// Every object is loose, so that the parsed save keeps the flags that the schema does not list.

const savedDataEntry = z
  .looseObject({
    Data: z.record(z.string(), z.unknown()).readonly(),
    Name: z.string(),
  })
  .readonly();

const objectWithSavedData = z
  .looseObject({ savedData: z.array(savedDataEntry).readonly() })
  .readonly();

export type ObjectWithSavedData = z.infer<typeof objectWithSavedData>;

const journalRecord = z.looseObject({ Kills: z.int() }).readonly();

const journalEntry = z
  .looseObject({
    Name: z.string(),
    Record: journalRecord,
  })
  .readonly();

// The permadeath mode is a number in older saves and a string in newer ones.
const NORMAL_PERMADEATH_MODES = [0, "Off"] as const;
export const STEEL_SOUL_PERMADEATH_MODES = [1, 2, 3, "On", "Dead"] as const;

const permadeathMode = z.literal([
  ...NORMAL_PERMADEATH_MODES,
  ...STEEL_SOUL_PERMADEATH_MODES,
]);

/** The lists of named entries of the player data that every save has. */
const requiredSavedDataLists = {
  Collectables: objectWithSavedData,
  MateriumCollected: objectWithSavedData,
  MementosDeposited: objectWithSavedData,
  QuestCompletionData: objectWithSavedData,
  Relics: objectWithSavedData,
  ToolEquips: objectWithSavedData,
  Tools: objectWithSavedData,
} as const;

export const REQUIRED_SAVED_DATA_LISTS = Object.keys(
  requiredSavedDataLists,
) as ReadonlyArray<keyof typeof requiredSavedDataLists>;

const playerData = z
  .looseObject({
    ...requiredSavedDataLists,
    completionPercentage: z.int(),
    EnemyJournalKillData: z
      .looseObject({
        list: z.array(journalEntry).readonly(),
      })
      .readonly(),
    geo: z.int(),
    permadeathMode: permadeathMode.optional(),
    playTime: z.number(),

    /** Missing from saves made before the Sea of Sorrow update. */
    ReelbugsDeposited: objectWithSavedData.optional(),

    scenesVisited: z.array(z.string()).readonly(),
    ShellShards: z.int(),
  })
  .readonly();

function sceneList<T extends z.ZodType>(value: T) {
  const entry = z
    .looseObject({
      ID: z.string(),
      SceneName: z.string(),
      Value: value,
    })
    .readonly();

  return z
    .looseObject({ serializedList: z.array(entry).readonly() })
    .readonly();
}

const sceneData = z
  .looseObject({
    /** The number of hits left of each rosary rock. */
    geoRocks: sceneList(z.int()),

    persistentBools: sceneList(z.boolean()),
    persistentInts: sceneList(z.int()),
  })
  .readonly();

const silksongSaveSchema = z
  .looseObject({
    playerData,
    sceneData,
  })
  .readonly();

export type SilksongSave = z.infer<typeof silksongSaveSchema>;

type ParseResult =
  | { readonly save: SilksongSave; readonly error?: undefined }
  | { readonly save?: undefined; readonly error: z.ZodError };

export function parseSilksongSave(saveFile: unknown): ParseResult {
  const result = silksongSaveSchema.safeParse(saveFile);
  return result.success ? { save: result.data } : { error: result.error };
}

/** Whether a file is a decrypted save instead of an encrypted ".dat" one. */
function isDecryptedSaveFileName(fileName: string): boolean {
  return fileName.toLowerCase().endsWith(".json");
}

function parseJSONSave(fileContents: ArrayBuffer): unknown {
  try {
    const textDecoder = new TextDecoder();
    return JSON.parse(textDecoder.decode(fileContents));
  } catch (error) {
    throw new Error("Failed to read the JSON save file.", { cause: error });
  }
}

/**
 * Decodes a ".dat" save, or reads a decrypted ".json" one, and validates it. The decoded object is
 * returned too, since parsing does not keep the key order.
 *
 * @returns The validation error if the file is not a valid save. Throws if it cannot be decoded.
 */
export function readSilksongSave(
  fileContents: ArrayBuffer,
  fileName: string,
):
  | {
      readonly rawSave: ReadonlyRecord<string, unknown>;
      readonly save: SilksongSave;
      readonly error?: undefined;
    }
  | {
      readonly rawSave?: undefined;
      readonly save?: undefined;
      readonly error: z.ZodError;
    } {
  const rawSave = isDecryptedSaveFileName(fileName)
    ? parseJSONSave(fileContents)
    : decodeSilksongSave(fileContents);

  const { save, error } = parseSilksongSave(rawSave);
  if (error !== undefined) {
    return { error };
  }
  if (!isObject(rawSave)) {
    throw new TypeError("A valid save is always an object.");
  }

  return {
    rawSave,
    save,
  };
}
