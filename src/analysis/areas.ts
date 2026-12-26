import type { DLC } from "../types/DLC.ts";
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

/** The DLC of each area whose rooms were all added by it. */
const AREA_DLCS: ReadonlyMap<string, DLC> = (() => {
  const areaDLCs = new Map<string, DLC>();
  for (const { items, label } of DATA_FILES.scenes) {
    const dlc = items[0]?.dlc;
    if (dlc !== undefined && items.every((item) => item.dlc === dlc)) {
      areaDLCs.set(label, dlc);
    }
  }
  return areaDLCs;
})();

/** Returns undefined for the areas of the base game. */
export function getAreaDLC(area: string): DLC | undefined {
  return AREA_DLCS.get(area);
}

/** Returns undefined for items with no known location, such as journal entries and wishes. */
export function getItemArea(item: Item): string | undefined {
  const scene = getItemScene(item);
  const sceneArea = scene === undefined ? undefined : SCENE_AREAS.get(scene);
  return sceneArea ?? item.area;
}
