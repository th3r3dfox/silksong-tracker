import type { Item } from "../types/Item.ts";
import { DATA_FILES, getItemScene } from "./items.ts";

/** The area of each room, from the categories of the Rooms list. */
const SCENE_AREAS: ReadonlyMap<string, string> = (() => {
  const sceneAreas = new Map<string, string>();
  for (const category of DATA_FILES.scenes) {
    for (const item of category.items) {
      const scene = getItemScene(item);
      if (scene !== undefined) {
        sceneAreas.set(scene, category.label);
      }
    }
  }
  return sceneAreas;
})();

/** Every area, in the order of the Rooms list. */
export const AREAS: readonly string[] = DATA_FILES.scenes.map(
  (category) => category.label,
);

/** Returns undefined for items with no known location, such as journal entries and wishes. */
export function getItemArea(item: Item): string | undefined {
  const scene = getItemScene(item);
  const sceneArea = scene === undefined ? undefined : SCENE_AREAS.get(scene);
  return sceneArea ?? item.area;
}
