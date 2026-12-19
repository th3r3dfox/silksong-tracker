import { BASE_PATH } from "./constants.ts";
import type { Item } from "./types/Item.ts";

/** The maps of the Interactive Map tab, starting with the one that is shown first. */
export const WORLD_MAPS = {
  act3: {
    label: "Act 3",
    path: "ui/labelled_map_act3.webp",
  },
  rooms: {
    label: "Room Names",
    path: "ui/scene's_name_map.webp",
  },
} as const;

/** Returns the URL of a file in the "assets" folder, such as "icons/locked.png". */
export function getAssetSrc(assetPath: string): string {
  return `${BASE_PATH}/assets/${assetPath}`;
}

export function getItemMapSrc(
  mapViewer: NonNullable<Item["mapViewer"]>,
): string {
  return getAssetSrc(WORLD_MAPS[mapViewer.map ?? "act3"].path);
}
