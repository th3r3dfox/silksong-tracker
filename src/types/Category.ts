import type { Item } from "./Item.ts";

/**
 * A category is a container that groups related items together. Categories appear at the top level
 * of JSON data files and organize items into logical sections. (e.g. "Bosses", "Main Wishes", etc.)
 */
export interface Category {
  readonly label: string;
  readonly description: string;
  readonly items: readonly Item[];

  /** How much each item adds to the in-game completion percentage. */
  readonly completionPercent?: number;

  /**
   * How many items are needed for one upgrade that adds "completionPercent" (e.g. 4 mask shards).
   */
  readonly completionItemsNeeded?: number;
}
