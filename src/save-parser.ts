import type { ReadonlyRecord } from "complete-common";
import { z } from "zod";

const savedDataEntry = z
  .object({
    Data: z.record(z.string(), z.unknown()).readonly(),
    Name: z.string(),
  })
  .readonly();

const objectWithSavedData = z
  .object({ savedData: z.array(savedDataEntry).readonly() })
  .readonly();

export type ObjectWithSavedData = z.infer<typeof objectWithSavedData>;

const journalRecord = z
  .object({
    HasBeenSeen: z.boolean(),
    Kills: z.int(),
  })
  .readonly();

const journalEntry = z
  .object({
    Name: z.string(),
    Record: journalRecord,
  })
  .readonly();

/** A number in older saves and a string in newer ones. */
const permadeathMode = z.literal([0, 1, 2, 3, "Off", "On", "Dead"]);

const playerData = z
  .object({
    BallowGivenKey: z.boolean(),
    Collectables: objectWithSavedData,
    CollectedDustCageKey: z.boolean(),
    collectedWardBossKey: z.boolean(),
    collectedWardKey: z.boolean(),
    completionPercentage: z.int(),
    EnemyJournalKillData: z.object({
      list: z.array(journalEntry).readonly(),
    }),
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

const silksongSaveSchema = z
  .object({
    playerData,
    sceneData: z.looseObject({}).readonly(),
  })
  .readonly();

export type SilksongSave = z.infer<typeof silksongSaveSchema>;

export async function parseSilksongSave(
  saveFile: ReadonlyRecord<string, unknown>,
): Promise<SilksongSave | undefined> {
  const result = await silksongSaveSchema.safeParseAsync(saveFile);
  if (!result.success) {
    const issues = JSON.stringify(result.error.issues, undefined, 2);
    console.error(`Failed to parse the save file: ${issues}`);
    return undefined;
  }

  return result.data;
}
