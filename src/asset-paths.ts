import { BASE_PATH } from "./constants.ts";
import type { Item } from "./types/Item.ts";

const WORLD_MAP_SRC = "assets/ui/labelled_map_act3.webp";

export function getItemMapSrc(
  mapViewer: NonNullable<Item["mapViewer"]>,
): string {
  return resolveMapImageSrc(mapViewer.src ?? WORLD_MAP_SRC);
}

export function resolveIconSrc(icon = ""): string {
  const clean = icon.trim();
  if (clean === "") {
    return "";
  }

  if (clean.startsWith("http") || clean.startsWith("/")) {
    return clean;
  }

  if (clean.startsWith("assets/")) {
    return `${BASE_PATH}/${clean}`;
  }

  return `${BASE_PATH}/assets/${clean}`;
}

export function resolveMapImageSrc(src: string): string {
  const clean = src.trim();
  if (clean === "") {
    return "";
  }

  if (clean.startsWith("http") || clean.startsWith("/")) {
    return clean;
  }

  return `${BASE_PATH}/${clean}`;
}
