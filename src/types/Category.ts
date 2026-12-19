import { z } from "zod";
import { itemSchema } from "./Item.ts";

/**
 * A category groups related items together, such as "Bosses" or "Main Wishes". Categories appear at
 * the top level of the data files.
 */
const categorySchema = z
  .strictObject({
    /**
     * How many items are needed for one upgrade that adds "completionPercent" (e.g. 4 mask shards).
     */
    completionItemsNeeded: z.int().min(1).optional(),

    /** How much each item adds to the in-game completion percentage. */
    completionPercent: z.number().optional(),

    description: z.string().optional(),
    items: z.array(itemSchema).readonly(),
    label: z.string(),
  })
  .readonly();

export type Category = z.infer<typeof categorySchema>;

export const dataFileSchema = z.strictObject({
  $schema: z.string(),
  categories: z.array(categorySchema),
});
