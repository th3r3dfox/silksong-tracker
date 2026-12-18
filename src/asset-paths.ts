import { BASE_PATH } from "./constants.ts";
import type { Item } from "./types/Item.ts";

const WORLD_MAP_SRC = "assets/ui/labelled_map_act3.webp";

/** Returns the URL of a file in the "assets" folder, such as "icons/locked.png". */
export function getAssetSrc(assetPath: string): string {
  return `${BASE_PATH}/assets/${assetPath}`;
}

export function getItemMapSrc(
  mapViewer: NonNullable<Item["mapViewer"]>,
): string {
  return resolveMapImageSrc(mapViewer.src ?? WORLD_MAP_SRC);
}

/** Item icons are paths inside the "assets" folder. */
export function resolveIconSrc(icon: string): string {
  const clean = icon.trim();
  return clean === "" ? "" : getAssetSrc(clean);
}

/** Map sources are either absolute or relative to the site root (e.g. "assets/ui/map.webp"). */
export function resolveMapImageSrc(src: string): string {
  const clean = src.trim();
  return clean === "" || clean.startsWith("http") || clean.startsWith("/")
    ? clean
    : `${BASE_PATH}/${clean}`;
}
