import { BASE_PATH } from "./constants.ts";
import type { MapPosition } from "./types/Item.ts";

interface WorldMapInfo {
  readonly label: string;
  readonly path: string;
}

/** The map that is shown first, and that a map position is on unless it names another one. */
const DEFAULT_WORLD_MAP = "act3" as const satisfies WorldMap;

/** The maps that an item can be on. The Interactive Map tab shows some of them. */
const WORLD_MAP_NAMES = ["act3", "undersea", "rooms"] as const;

export type WorldMap = (typeof WORLD_MAP_NAMES)[number];

export const WORLD_MAPS = {
  act3: {
    label: "Act 3",
    path: "ui/labelled_map_act3.webp",
  },
  rooms: {
    label: "Room Names",
    path: "ui/scene's_name_map.webp",
  },
  undersea: {
    label: "Undersea",
    path: "ui/labelled_map_undersea.webp",
  },
} as const satisfies Record<WorldMap, WorldMapInfo>;

type OtherWorldMap = Exclude<WorldMap, typeof DEFAULT_WORLD_MAP>;

/** The maps that a map position can name. */
export const OTHER_WORLD_MAPS: readonly OtherWorldMap[] =
  WORLD_MAP_NAMES.filter(
    (name): name is OtherWorldMap => name !== DEFAULT_WORLD_MAP,
  );

/** The icon shown for an image that fails to load. */
export const PLACEHOLDER_ICON_PATH = "icons/placeholder.png";

/** Returns the URL of a file in the "assets" folder, such as "icons/locked.png". */
export function getAssetSrc(assetPath: string): string {
  return `${BASE_PATH}/assets/${assetPath}`;
}

export function getWorldMapSrc(worldMap: WorldMap): string {
  return getAssetSrc(WORLD_MAPS[worldMap].path);
}

export function getPositionMap(position: MapPosition): WorldMap {
  return position.map ?? DEFAULT_WORLD_MAP;
}
