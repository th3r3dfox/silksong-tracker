import { ITEMS_BY_KEY } from "./items.ts";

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

/** Old keys, without a label, of items that were renamed, changed type or were duplicates. */
export const RENAMED_ITEM_KEYS: ReadonlyMap<string, string> = new Map([
  ["collectable:hornet-statuette", "flag:hornet-statuette"],
  ["flag:Void_Mass_47", "anyOf:Void_Mass_47"],
  ["quest:delivery-songclade-supplies", "quest:delivery-songclave-supplies"],
  ["quest:memory-locket-5", "anyOf:memory-locket-5"],
  [
    "sceneBool:arena-bay-cave-11-battle-scene",
    "flag:arena-bay-cave-11-battle-scene",
  ],
  [
    "sceneBool:arena-bay-island-test-battle-scene",
    "flag:arena-bay-crashed-airship",
  ],
  [
    "sceneBool:lever-song-27-song-lever-side",
    "anyOf:lever-song-27-song-lever-side",
  ],
  ["sceneBool:Void_Mass_47", "anyOf:Void_Mass_47"],
  ["sceneBool:Void_Mass_48", "anyOf:Void_Mass_48"],
  [
    "sceneBool:wall-bone-east-07-explode-wall-7-boneeast07-openedmidroof",
    "anyOf:wall-bone-east-07-explode-wall-7-boneeast07-openedmidroof",
  ],
  [
    "sceneBool:wall-bone-east-16-breakable-wall",
    "anyOf:wall-bone-east-16-breakable-wall",
  ],
  [
    "sceneBool:wall-bone-east-17b-breakable-wall",
    "anyOf:wall-bone-east-17b-breakable-wall",
  ],
  [
    "sceneBool:wall-bone-east-20-explode-wall-norck",
    "anyOf:wall-bone-east-20-explode-wall-norck",
  ],
  [
    "sceneBool:wall-dock-03-breakable-wall-silhouette",
    "anyOf:wall-dock-03-breakable-wall-silhouette",
  ],
  [
    "sceneBool:wall-dock-03b-breakable-wall",
    "anyOf:wall-dock-03b-breakable-wall",
  ],
  [
    "sceneBool:wall-shellwood-04b-shellwood-twig-wall-1",
    "anyOf:wall-shellwood-04b-shellwood-twig-wall-1",
  ],
  [
    "sceneBool:wall-shellwood-08c-shellwood-twig-wall",
    "anyOf:wall-shellwood-08c-shellwood-twig-wall",
  ],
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
    return ITEMS_BY_KEY.has(`anyOf:${id}`) ? `anyOf:${id}` : `flag:${id}`;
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
