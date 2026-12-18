import type { Item } from "../types/Item.ts";
import { DATA_FILES } from "./items.ts";

/** The area of each room, from the categories of the Rooms list. */
const SCENE_AREAS: ReadonlyMap<string, string> = (() => {
  const sceneAreas = new Map<string, string>();
  for (const category of DATA_FILES.scenes) {
    for (const item of category.items) {
      if ("scene" in item && item.scene !== undefined) {
        sceneAreas.set(item.scene, category.label);
      }
    }
  }
  return sceneAreas;
})();

/** Every area, in the order of the Rooms list. */
export const AREAS: readonly string[] = DATA_FILES.scenes.map(
  (category) => category.label,
);

function getItemScene(item: Item): string | undefined {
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

/** Returns undefined for items with no known location, such as journal entries and wishes. */
export function getItemArea(item: Item): string | undefined {
  const scene = getItemScene(item);
  const sceneArea = scene === undefined ? undefined : SCENE_AREAS.get(scene);
  return sceneArea ?? item.area;
}
