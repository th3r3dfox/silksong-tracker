import bossesJSON from "../data/bosses.json" with { type: "json" };
import completionJSON from "../data/completion.json" with { type: "json" };
import essentialsJSON from "../data/essentials.json" with { type: "json" };
import journalJSON from "../data/journal.json" with { type: "json" };
import mainJSON from "../data/main.json" with { type: "json" };
import miniBossesJSON from "../data/mini-bosses.json" with { type: "json" };
import reelbugsJSON from "../data/reelbugs.json" with { type: "json" };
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
  reelbugs: reelbugsJSON.categories as Category[],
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
    categories: DATA_FILES.reelbugs,
    title: "Reelbugs",
  },
  {
    categories: DATA_FILES.scenes,
    title: "Rooms",
  },
] as const;

/** Upgrades of other tools do not count towards the category total. */
export function isToolUpgrade(item: Item): boolean {
  return item.type === "tool" && item.upgradeOf !== undefined;
}

/** The room of an item, or of the first check of an `anyOf` item that has one. */
export function getItemScene(item: Item): string | undefined {
  if (item.type === "anyOf") {
    for (const check of item.anyOf) {
      if ("scene" in check) {
        return check.scene;
      }
    }
    return undefined;
  }

  return "scene" in item ? item.scene : undefined;
}

export const ALL_ITEMS: readonly Item[] = CATEGORY_GROUPS.flatMap(
  ({ categories }) => categories.flatMap((category) => category.items),
);

/**
 * Item IDs are only unique within a data file. The type is included because a boss and its journal
 * entry share an ID, while two items with the same type and ID in different files are the same
 * thing (e.g. a boss listed both in the bosses file and in the journal file).
 */
export function getItemKey(item: Item): string {
  return `${item.type}:${item.id}`;
}

/** The first item of each key, since an item can be listed in more than one data file. */
export const UNIQUE_ITEMS: readonly Item[] = (() => {
  const keys = new Set<string>();
  return ALL_ITEMS.filter((item) => {
    const key = getItemKey(item);
    if (keys.has(key)) {
      return false;
    }
    keys.add(key);
    return true;
  });
})();

export const ITEMS_BY_KEY: ReadonlyMap<string, Item> = new Map(
  UNIQUE_ITEMS.map((item) => [getItemKey(item), item]),
);
