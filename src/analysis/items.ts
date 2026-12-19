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

const ITEM_KEYS: ReadonlySet<string> = new Set(
  ALL_ITEMS.map((item) => getItemKey(item)),
);

/** Old keys, with their label, of items that shared an ID with another item. */
const RENAMED_LABELED_KEYS: ReadonlyMap<string, string> = new Map([
  ["flag:lost-flea-27:Lost Flea #25", "flag:lost-flea-23"],
  ["flag:map-halls:Choral Chambers Map #1", "flag:map-halls-1"],
  ["flag:map-halls:Choral Chambers Map #2", "flag:map-halls-2"],
  [
    "quest:delivery-songclade-supplies:Fleatopia Supplies",
    "quest:delivery-fleatopia-supplies",
  ],
  [
    "sceneVisited:scene-dock-boneeast04b:Bellway #8",
    "sceneVisited:scene-dock-bellway02",
  ],
  ["tool:blue-druids-eye:Druid's Eyes", "tool:blue-druids-eyes"],
]);

/** Old keys, without a label, of items whose ID was misspelled. */
const RENAMED_ITEM_KEYS: ReadonlyMap<string, string> = new Map([
  ["quest:delivery-songclade-supplies", "quest:delivery-songclave-supplies"],
  ["sceneVisited:scene-bone-atlas", "sceneVisited:scene-bone-atla"],
  ["sceneVisited:scene-cradle-tub-hub", "sceneVisited:scene-cradle-tube-hub"],
  [
    "sceneVisited:scene-farfields-umnrella",
    "sceneVisited:scene-farfields-umbrella",
  ],
]);

/**
 * Converts a stored key from the old "type:id:label" format, which broke when a label changed, and
 * updates the key of an item whose type or ID has changed.
 */
export function migrateManualKey(key: string): string {
  const renamedKey = RENAMED_LABELED_KEYS.get(key);
  if (renamedKey !== undefined) {
    return renamedKey;
  }

  const [type, id] = key.split(":", 2);
  if (type === undefined || id === undefined) {
    return key;
  }

  // The "boss" and "key" types were replaced by "flag" and "anyOf".
  if (type === "boss" || type === "key") {
    return ITEM_KEYS.has(`anyOf:${id}`) ? `anyOf:${id}` : `flag:${id}`;
  }

  // The Silk Hearts changed from "sceneVisited" to "anyOf".
  if (type === "sceneVisited" && id.startsWith("silk-heart-")) {
    return `anyOf:${id}`;
  }

  // The Shardillard kills changed from "sceneBool" to "sceneInt".
  if (type === "sceneBool" && id.startsWith("Shardillard_")) {
    return `sceneInt:${id}`;
  }

  const itemKey = `${type}:${id}`;
  return RENAMED_ITEM_KEYS.get(itemKey) ?? itemKey;
}
