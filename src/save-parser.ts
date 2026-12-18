import { z } from "zod";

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

const silksongSaveSchema = z
  .looseObject({
    playerData,
    sceneData: z.looseObject({}).readonly(),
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
