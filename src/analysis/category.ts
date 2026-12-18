import type { Act } from "../types/Act.ts";
import type { Item } from "../types/Item.ts";
import type { ItemResult, SaveAnalysis } from "./analyze-save.ts";
import { getResultWithoutSave } from "./analyze-save.ts";
import { getItemArea } from "./areas.ts";
import { getManualKey } from "./items.ts";

interface CategoryViewOptions {
  readonly acts: readonly Act[];
  /** Only show the items of this area. */
  readonly area?: string;
  readonly showMissingOnly: boolean;
}

interface CategoryCard {
  readonly item: Item;
  readonly result: ItemResult;
  /** A mutually exclusive item whose group already has another item obtained. */
  readonly excludedByGroup: boolean;
}

interface CategoryView {
  /** The items that pass the act, mode and missing-only filters. */
  readonly items: readonly Item[];
  /** The cards to show: the filtered items, without the done ones in missing-only mode. */
  readonly cards: readonly CategoryCard[];
  readonly obtained: number;
  readonly total: number;
}

/** The result of an item in an analysis, or its result before any save is loaded. */
export function getItemResultIn(
  analysis: SaveAnalysis | undefined,
  item: Item,
): ItemResult {
  return analysis?.items[getManualKey(item)] ?? getResultWithoutSave(item);
}

export function isObtainedIn(
  analysis: SaveAnalysis | undefined,
  item: Item,
): boolean {
  return analysis?.items[getManualKey(item)]?.countsAsObtained ?? false;
}

/** Items for one game mode are only shown when a save of that mode is loaded, or no save is. */
export function matchesMode(
  analysis: SaveAnalysis | undefined,
  item: Item,
): boolean {
  const saveMode = analysis?.mode;
  return (
    item.mode === undefined || saveMode === undefined || item.mode === saveMode
  );
}

function getObtainedGroups(
  analysis: SaveAnalysis | undefined,
  items: readonly Item[],
): ReadonlySet<string> {
  const groups = new Set<string>();
  for (const item of items) {
    if (
      item.group !== undefined
      && item.group !== ""
      && isObtainedIn(analysis, item)
    ) {
      groups.add(item.group);
    }
  }

  return groups;
}

function isExcludedByGroup(
  item: Item,
  obtainedGroups: ReadonlySet<string>,
): boolean {
  return (
    item.unobtainable === true
    && item.group !== undefined
    && obtainedGroups.has(item.group)
  );
}

/**
 * Applies the filters to a category and counts its progress. `analysis` is undefined when there is
 * no progress to show (no save and not in manual mode).
 */
export function getCategoryView(
  analysis: SaveAnalysis | undefined,
  categoryItems: readonly Item[],
  options: CategoryViewOptions,
): CategoryView {
  const tracking = analysis !== undefined;

  // Groups are taken from the whole category, so that an item hidden by the act filter still
  // excludes the other items of its group.
  const categoryObtainedGroups = getObtainedGroups(analysis, categoryItems);

  const items = categoryItems.filter(
    (item) =>
      options.acts.includes(item.act)
      && (options.area === undefined || getItemArea(item) === options.area)
      && matchesMode(analysis, item)
      && (!options.showMissingOnly
        || !tracking
        || (!isObtainedIn(analysis, item)
          && !isExcludedByGroup(item, categoryObtainedGroups))),
  );

  let obtained = 0;
  let total = 0;
  for (const item of items) {
    if (item.type === "tool" && item.upgradeOf !== undefined) {
      continue;
    }

    const isObtained = isObtainedIn(analysis, item);
    if (
      tracking
      && !isObtained
      && isExcludedByGroup(item, categoryObtainedGroups)
    ) {
      continue;
    }

    total++;
    if (tracking && isObtained) {
      obtained++;
    }
  }

  const cards: CategoryCard[] = [];
  for (const item of items) {
    const result = getItemResultIn(analysis, item);
    const isDone = result.status === "done";
    if (isDone && options.showMissingOnly) {
      continue;
    }

    cards.push({
      item,
      result,
      excludedByGroup:
        tracking && !isDone && isExcludedByGroup(item, categoryObtainedGroups),
    });
  }

  return {
    items,
    cards,
    obtained,
    total,
  };
}
