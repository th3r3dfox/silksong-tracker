// Lint checks for the data files of the items.

import {
  assertObject,
  assertString,
  isArray,
  isFirstLetterCapitalized,
  isObject,
  ReadonlySet,
} from "complete-common";
import { getFilePathsInDirectory, readFile } from "complete-node";
import { globby } from "globby";
import path from "node:path";
import { z } from "zod";
import { AREAS } from "../src/analysis/areas.ts";
import { ALL_ITEMS, DATA_FILES, getItemKey } from "../src/analysis/items.ts";
import { PLACEHOLDER_ICON_PATH, WORLD_MAPS } from "../src/asset-paths.ts";
import { dataFileSchema } from "../src/types/Category.ts";
import type { Item } from "../src/types/Item.ts";
import { REPO_ROOT } from "./constants.ts";

/**
 * Item properties that only change how an item is shown or counted, not which save state it reads.
 * Every other property must match between items that share a key.
 */
const DISPLAY_PROPERTIES = new ReadonlySet<string>([
  "act",
  "area",
  "completionPercent",
  "cornerIcon",
  "cost",
  "description",
  "group",
  "hornetDescription",
  "icon",
  "label",
  "link",
  "map",
  "mapCategory",
  "mapViewer",
  "missable",
  "mode",
  "obtain",
  "use",
]);

async function getDataJSONFilePaths(): Promise<readonly string[]> {
  const dataPath = path.join(REPO_ROOT, "src", "data");
  const filePaths = await getFilePathsInDirectory(dataPath);

  return filePaths.filter(
    (filePath) =>
      filePath.endsWith(".json") && !filePath.endsWith(".schema.json"),
  );
}

const GENERIC_MAP_ICON_PATH = "completion/Generic_Map.png";

/** The game itself shows the generic map icon for The Marrow Map, so it is not a placeholder. */
const GENERIC_MAP_ICON_ITEM_IDS = new ReadonlySet<string>(["map-boneforest"]);

/**
 * Rooms and arenas must show the map image of their room, and the generic map icon must not stand
 * in for an icon that has not been made yet.
 */
function checkForPlaceholderIcons() {
  const roomItems = DATA_FILES.scenes.flatMap((category) => category.items);
  const arenaItems = ALL_ITEMS.filter((item) => item.mapCategory === "arenas");

  for (const item of [...roomItems, ...arenaItems]) {
    if (!item.icon.startsWith("scenes/")) {
      throw new Error(
        `Item "${getItemKey(item)}" is a room or an arena, but its icon is not a room image from "public/assets/scenes": ${item.icon}`,
      );
    }
  }

  for (const item of ALL_ITEMS) {
    if (
      item.icon === GENERIC_MAP_ICON_PATH
      && !GENERIC_MAP_ICON_ITEM_IDS.has(item.id)
    ) {
      throw new Error(
        `Item "${getItemKey(item)}" uses the generic map icon as a placeholder. Please add its real icon from the game.`,
      );
    }
  }
}

/** The browser shows a placeholder for a missing icon, so it would not be noticed otherwise. */
export async function checkItemImages(): Promise<void> {
  const assetsPath = path.join(REPO_ROOT, "public", "assets");
  const filePaths = await globby("**", { cwd: assetsPath });
  const assetFiles = new ReadonlySet(filePaths);

  const paths = new Set<string>(
    Object.values(WORLD_MAPS).map((worldMap) => worldMap.path),
  );
  for (const item of ALL_ITEMS) {
    const { icon } = item;
    if (icon === PLACEHOLDER_ICON_PATH) {
      throw new Error(
        `Item "${getItemKey(item)}" uses the placeholder icon, which is only for icons that fail to load. Please add a real icon for it.`,
      );
    }

    paths.add(icon);
    if (item.cornerIcon !== undefined) {
      paths.add(item.cornerIcon);
    }
  }

  checkForPlaceholderIcons();

  const missing = [...paths].filter((assetPath) => !assetFiles.has(assetPath));

  if (missing.length > 0) {
    throw new Error(
      `Images that do not exist in "public/assets": ${missing.join(", ")}`,
    );
  }
}

/** The schema accepts any text for these, and a typo would otherwise not be noticed. */
function checkItemReferences(items: readonly Item[], filePath: string) {
  const toolIDs = new ReadonlySet(
    items.filter((item) => item.type === "tool").map((item) => item.id),
  );

  for (const item of items) {
    if (item.area !== undefined && !AREAS.includes(item.area)) {
      throw new Error(
        `Item "${item.id}" in file "${filePath}" has an area that is not in the Rooms list: ${item.area}`,
      );
    }

    if (
      item.type === "tool"
      && item.upgradeOf !== undefined
      && !toolIDs.has(item.upgradeOf)
    ) {
      throw new Error(
        `Item "${item.id}" in file "${filePath}" is an upgrade of a tool that does not exist in that file: ${item.upgradeOf}`,
      );
    }
  }
}

/** Throws if the contents of a data file are not valid, and otherwise returns its items. */
export function checkDataFile(
  json: unknown,
  filePath: string,
): readonly Item[] {
  assertObject(json, `A JSON file was not an object: ${filePath}`);
  checkJSONStyle(json, filePath, []);

  const result = dataFileSchema.safeParse(json);
  if (!result.success) {
    throw new Error(
      `File "${filePath}" does not match the data schema:\n${z.prettifyError(result.error)}`,
    );
  }

  const items = result.data.categories.flatMap((category) => category.items);
  checkUniqueItemIDs(items, filePath);
  checkItemReferences(items, filePath);

  return items;
}

export async function checkJSONFiles(): Promise<void> {
  const jsonFilePaths = await getDataJSONFilePaths();

  const dataFiles = await Promise.all(
    jsonFilePaths.map(async (filePath) => {
      const json: unknown = JSON.parse(await readFile(filePath));
      return {
        filePath,
        items: checkDataFile(json, filePath),
      };
    }),
  );

  checkSharedItemKeys(dataFiles);
  checkRequiredItemKeys(dataFiles.flatMap(({ items }) => items));
}

/** The schema accepts any text for these, and a typo would otherwise make an item never locked. */
function checkRequiredItemKeys(items: readonly Item[]) {
  const keys = new ReadonlySet(items.map((item) => getItemKey(item)));

  for (const item of items) {
    if (item.requires !== undefined) {
      for (const required of item.requires) {
        if (!keys.has(required)) {
          throw new Error(
            `Item "${getItemKey(item)}" requires an item that does not exist: ${required}`,
          );
        }

        if (required === getItemKey(item)) {
          throw new Error(`Item "${required}" requires itself.`);
        }
      }
    }
  }
}

/**
 * Items with the same type and ID share their manual tracking mark, so when they appear in more
 * than one file, they must track the same thing.
 */
function checkSharedItemKeys(
  dataFiles: ReadonlyArray<{
    readonly filePath: string;
    readonly items: readonly Item[];
  }>,
) {
  const trackingByKey = new Map<
    string,
    { filePath: string; tracking: string }
  >();

  for (const { filePath, items } of dataFiles) {
    for (const item of items) {
      const key = getItemKey(item);
      const tracking = JSON.stringify(
        Object.entries(item)
          .filter(([property]) => !DISPLAY_PROPERTIES.has(property))
          .toSorted(([a], [b]) => a.localeCompare(b)),
      );
      const existing = trackingByKey.get(key);
      if (existing === undefined) {
        trackingByKey.set(key, {
          filePath,
          tracking,
        });
      } else if (existing.tracking !== tracking) {
        throw new Error(
          `Item "${key}" in file "${filePath}" tracks something different than the item with the same type and ID in file "${existing.filePath}".`,
        );
      }
    }
  }
}

/**
 * Item IDs only need to be unique within a file, since the same boss is listed in both the bosses
 * file and the journal file.
 */
function checkUniqueItemIDs(items: readonly Item[], filePath: string) {
  const seenIDs = new Set<string>();
  for (const { id } of items) {
    if (seenIDs.has(id)) {
      throw new Error(`Duplicate item ID "${id}" in file "${filePath}".`);
    }
    seenIDs.add(id);
  }
}

/** Checks the whitespace, the keys and the descriptions of a JSON value and its children. */
function checkJSONStyle(
  value: unknown,
  filePath: string,
  propertyPath: ReadonlyArray<string | number>,
) {
  const pathString = propertyPath.length > 0 ? propertyPath.join(".") : "root";

  if (typeof value === "string") {
    if (value !== value.trim()) {
      throw new Error(
        `Property "${pathString}" has leading or trailing whitespace in file "${filePath}": ${value}`,
      );
    }

    // Some IDs in the game have a double space.
    if (value.includes("  ") && propertyPath.at(-1) !== "flag") {
      throw new Error(
        `Property "${pathString}" has a double space in file "${filePath}": ${value}`,
      );
    }
  } else if (isArray(value)) {
    for (const [i, element] of value.entries()) {
      checkJSONStyle(element, filePath, [...propertyPath, i]);
    }
  } else if (isObject(value)) {
    for (const [key, val] of Object.entries(value)) {
      if (key !== key.trim()) {
        throw new Error(
          `Key "${pathString}" has leading or trailing whitespace in file "${filePath}": ${key}`,
        );
      }

      if (key.includes("-")) {
        throw new Error(
          `Key "${pathString}" has a hyphen in file "${filePath}": ${key}`,
        );
      }

      if (isFirstLetterCapitalized(key)) {
        throw new Error(
          `Key "${pathString}" starts with a capital letter in file "${filePath}": ${key}`,
        );
      }

      if (key === "description") {
        assertString(
          val,
          `Property "${pathString}.description" is not a string in file: ${filePath}`,
        );
        if (!val.endsWith(".") && !val.endsWith(".)") && !val.endsWith("?")) {
          throw new Error(
            `Property "${pathString}" does not end with a period in file "${filePath}": ${val}`,
          );
        }
      }

      checkJSONStyle(val, filePath, [...propertyPath, key]);
    }
  }
}
