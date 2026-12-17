import bossesJSON from "../data/bosses.json" with { type: "json" };
import completionJSON from "../data/completion.json" with { type: "json" };
import essentialsJSON from "../data/essentials.json" with { type: "json" };
import journalJSON from "../data/journal.json" with { type: "json" };
import mainJSON from "../data/main.json" with { type: "json" };
import miniBossesJSON from "../data/mini-bosses.json" with { type: "json" };
import scenesJSON from "../data/scenes.json" with { type: "json" };
import wishesJSON from "../data/wishes.json" with { type: "json" };
import type { Category } from "../types/Category.ts";
import type { Item } from "../types/Item.ts";

/** Every data file, in the order the Progress tab shows them. */
export const CATEGORY_GROUPS = [
  { title: "Main Progress", categories: mainJSON.categories as Category[] },
  {
    title: "Essential Items",
    categories: essentialsJSON.categories as Category[],
  },
  { title: "Bosses", categories: bossesJSON.categories as Category[] },
  {
    title: "Mini-Bosses",
    categories: miniBossesJSON.categories as Category[],
  },
  {
    title: "Completion",
    categories: completionJSON.categories as Category[],
  },
  { title: "Wishes", categories: wishesJSON.categories as Category[] },
  { title: "Journal", categories: journalJSON.categories as Category[] },
  { title: "Rooms", categories: scenesJSON.categories as Category[] },
] as const;

export function collectAllItems(): readonly Item[] {
  return CATEGORY_GROUPS.flatMap(({ categories }) =>
    categories.flatMap((category) => category.items),
  );
}

/** Item IDs are not unique across the data files, so the type and label are included. */
export function getManualKey(item: Item): string {
  return `${item.type}:${item.id}:${item.label}`;
}
