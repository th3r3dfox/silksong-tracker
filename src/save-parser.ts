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

const journalRecord = z
  .looseObject({
    HasBeenSeen: z.boolean(),
    Kills: z.int(),
  })
  .readonly();

const journalEntry = z
  .looseObject({
    Name: z.string(),
    Record: journalRecord,
  })
  .readonly();

/** A number in older saves and a string in newer ones. */
const permadeathMode = z.literal([0, 1, 2, 3, "Off", "On", "Dead"]);

const playerData = z
  .looseObject({
    BallowGivenKey: z.boolean(),
    Collectables: objectWithSavedData,
    CollectedDustCageKey: z.boolean(),
    collectedWardBossKey: z.boolean(),
    collectedWardKey: z.boolean(),
    completionPercentage: z.int(),
    EnemyJournalKillData: z
      .looseObject({
        list: z.array(journalEntry).readonly(),
      })
      .readonly(),
    geo: z.int(),
    HasSlabKeyA: z.boolean(),
    HasSlabKeyB: z.boolean(),
    HasSlabKeyC: z.boolean(),
    MateriumCollected: objectWithSavedData,
    MementosDeposited: objectWithSavedData,
    MerchantEnclaveSimpleKey: z.boolean(),
    permadeathMode: permadeathMode.optional(),
    playTime: z.number(),
    PurchasedArchitectKey: z.boolean(),
    PurchasedBonebottomFaithToken: z.boolean(),
    QuestCompletionData: objectWithSavedData,
    Relics: objectWithSavedData,
    scenesVisited: z.array(z.string()).readonly(),
    ShellShards: z.int(),
    ToolEquips: objectWithSavedData,
    Tools: objectWithSavedData,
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

export function parseSilksongSave(saveFile: unknown): SilksongSave | undefined {
  const result = silksongSaveSchema.safeParse(saveFile);
  if (!result.success) {
    const issues = JSON.stringify(result.error.issues, undefined, 2);
    console.error(`Failed to parse the save file: ${issues}`);
    return undefined;
  }

  return result.data;
}

/**
 * Decodes a ".dat" save, or reads a decrypted ".json" one, and validates it. The decoded object is
 * returned too, since parsing does not keep the key order.
 *
 * @returns Undefined if the file is not a valid save. Throws if it cannot be decoded.
 */
export function readSilksongSave(
  fileContents: ArrayBuffer,
  isJSON: boolean,
):
  { rawSave: ReadonlyRecord<string, unknown>; save: SilksongSave } | undefined {
  const textDecoder = new TextDecoder();
  const rawSave: unknown = isJSON
    ? JSON.parse(textDecoder.decode(fileContents))
    : decodeSilksongSave(fileContents);

  const save = parseSilksongSave(rawSave);
  return save === undefined || !isObject(rawSave)
    ? undefined
    : {
        rawSave,
        save,
      };
}
