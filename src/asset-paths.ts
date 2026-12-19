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

type WorldMap = keyof typeof WORLD_MAPS;

export const WORLD_MAP_NAMES = Object.keys(WORLD_MAPS) as readonly WorldMap[];

/** Returns the URL of a file in the "assets" folder, such as "icons/locked.png". */
export function getAssetSrc(assetPath: string): string {
  return `${BASE_PATH}/assets/${assetPath}`;
}

export function getWorldMapSrc(worldMap: WorldMap): string {
  return getAssetSrc(WORLD_MAPS[worldMap].path);
}

/** Returns the map that the position of an item is on. */
export function getItemMap(
  mapViewer: NonNullable<Item["mapViewer"]>,
): WorldMap {
  return mapViewer.map ?? "act3";
}
