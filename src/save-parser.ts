import type { ReadonlyRecord } from "complete-common";
import { z } from "zod";

const objectWithSavedData = z.object({
  savedData: z.array(
    z.object({
      Data: z.record(z.string(), z.unknown()),
      Name: z.string(),
    }),
  ),
});

// We use `interface` over a `type` for cleaner type hovers.
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface ObjectWithSavedData
  extends z.infer<typeof objectWithSavedData> {}

const silksongSaveSchema = z.object({
  playerData: z
    .object({
      Collectables: objectWithSavedData,
      completionPercentage: z.int(),
      EnemyJournalKillData: z.object({
        list: z.array(
          z.object({
            Name: z.string(),
            Record: z.object({
              Kills: z.int(),
              HasBeenSeen: z.boolean(),
            }),
          }),
        ),
      }),
      MateriumCollected: objectWithSavedData,
      MementosDeposited: objectWithSavedData,
      geo: z.int(),
      permadeathMode: z
        .union([
          z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]), // num
          z.union([z.literal("Off"), z.literal("On"), z.literal("Dead")]), // string
        ])
        .optional(),
      playTime: z.number(),
      QuestCompletionData: objectWithSavedData,
      Relics: objectWithSavedData,
      scenesVisited: z.array(z.string()),
      ShellShards: z.int(),
      ToolEquips: objectWithSavedData,
      Tools: objectWithSavedData,

      // Keys
      PurchasedBonebottomFaithToken: z.boolean(),
      CollectedDustCageKey: z.boolean(),
      MerchantEnclaveSimpleKey: z.boolean(),
      BallowGivenKey: z.boolean(),
      collectedWardKey: z.boolean(),
      collectedWardBossKey: z.boolean(),
      HasSlabKeyC: z.boolean(),
      HasSlabKeyA: z.boolean(),
      HasSlabKeyB: z.boolean(),
      PurchasedArchitectKey: z.boolean(),
    })
    .readonly(),
  sceneData: z.looseObject({}).readonly(),
});

// We use `interface` over a `type` for cleaner type hovers.
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface SilksongSave extends z.infer<typeof silksongSaveSchema> {}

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
