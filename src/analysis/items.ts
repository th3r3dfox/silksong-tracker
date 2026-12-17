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

/** The categories of each data file, by file name. */
export const DATA_FILES = {
  bosses: bossesJSON.categories as Category[],
  completion: completionJSON.categories as Category[],
  essentials: essentialsJSON.categories as Category[],
  journal: journalJSON.categories as Category[],
  main: mainJSON.categories as Category[],
  "mini-bosses": miniBossesJSON.categories as Category[],
  scenes: scenesJSON.categories as Category[],
  wishes: wishesJSON.categories as Category[],
} as const;

/** Every data file, in the order the Progress tab shows them. */
export const CATEGORY_GROUPS = [
  {
    categories: DATA_FILES.main,
    title: "Main Progress",
  },
  {
    categories: DATA_FILES.essentials,
    title: "Essential Items",
  },
  {
    categories: DATA_FILES.bosses,
    title: "Bosses",
  },
  {
    categories: DATA_FILES["mini-bosses"],
    title: "Mini-Bosses",
  },
  {
    categories: DATA_FILES.completion,
    title: "Completion",
  },
  {
    categories: DATA_FILES.wishes,
    title: "Wishes",
  },
  {
    categories: DATA_FILES.journal,
    title: "Journal",
  },
  {
    categories: DATA_FILES.scenes,
    title: "Rooms",
  },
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
