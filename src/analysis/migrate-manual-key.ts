import { ALL_ITEMS, getItemKey } from "./items.ts";

const ITEM_KEYS: ReadonlySet<string> = new Set(
  ALL_ITEMS.map((item) => getItemKey(item)),
);

/** Old keys, with their label, of items that shared an ID with another item. */
export const RENAMED_LABELED_KEYS: ReadonlyMap<string, string> = new Map([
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
export const RENAMED_ITEM_KEYS: ReadonlyMap<string, string> = new Map([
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
