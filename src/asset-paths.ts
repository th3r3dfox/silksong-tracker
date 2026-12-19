import { BASE_PATH } from "./constants.ts";
import type { Item } from "./types/Item.ts";

const DEFAULT_WORLD_MAP = {
  label: "Act 3",
  src: "assets/ui/labelled_map_act3.webp",
} as const;

/** The maps of the Interactive Map tab, starting with the one that is shown first. */
export const WORLD_MAPS = [
  DEFAULT_WORLD_MAP,
  {
    label: "Room Names",
    src: "assets/ui/scene's_name_map.webp",
  },
] as const;

/** Returns the URL of a file in the "assets" folder, such as "icons/locked.png". */
export function getAssetSrc(assetPath: string): string {
  return `${BASE_PATH}/assets/${assetPath}`;
}

/**
 * Returns the URL of a map from its path relative to the site root, such as "assets/ui/map.webp".
 */
export function getMapSrc(path: string): string {
  return `${BASE_PATH}/${path}`;
}

export function getItemMapSrc(
  mapViewer: NonNullable<Item["mapViewer"]>,
): string {
  return getMapSrc(mapViewer.src ?? DEFAULT_WORLD_MAP.src);
}
