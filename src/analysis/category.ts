import type { Act } from "../types/Act.ts";
import type { Item } from "../types/Item.ts";
import type { ItemResult, SaveAnalysis } from "./analyze-save.ts";
import { getResultWithoutSave } from "./analyze-save.ts";
import { getItemArea } from "./areas.ts";
import { sumByGroup } from "./groups.ts";
import { getManualKey, isToolUpgrade } from "./items.ts";

interface CategoryViewOptions {
  readonly acts: readonly Act[];
  /** Only show the items of this area. */
  readonly area?: string;
  readonly showMissingOnly: boolean;
}

interface CategoryCard {
  readonly item: Item;
  readonly result: ItemResult;
  /** An item whose group already has another item obtained. */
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
    if (item.group !== undefined && isObtainedIn(analysis, item)) {
      groups.add(item.group);
    }
  }

  return groups;
}

/** Only one item of a group can be obtained, so the others are left out once one is. */
function isExcludedByGroup(
  analysis: SaveAnalysis | undefined,
  item: Item,
  obtainedGroups: ReadonlySet<string>,
): boolean {
  return (
    item.group !== undefined
    && obtainedGroups.has(item.group)
    && !isObtainedIn(analysis, item)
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
  // Groups are taken from the whole category, so that an item hidden by the act filter still
  // excludes the other items of its group.
  const categoryObtainedGroups = getObtainedGroups(analysis, categoryItems);

  const items = categoryItems.filter(
    (item) =>
      options.acts.includes(item.act)
      && (options.area === undefined || getItemArea(item) === options.area)
      && matchesMode(analysis, item)
      && (!options.showMissingOnly
        || (!isObtainedIn(analysis, item)
          && !isExcludedByGroup(analysis, item, categoryObtainedGroups))),
  );

  const { obtained, total } = sumByGroup(
    items.filter(
      (item) =>
        !isToolUpgrade(item)
        && !isExcludedByGroup(analysis, item, categoryObtainedGroups),
    ),
    (item) => item.group,
    (item) => isObtainedIn(analysis, item),
    () => 1,
  );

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
      excludedByGroup: isExcludedByGroup(
        analysis,
        item,
        categoryObtainedGroups,
      ),
    });
  }

  return {
    items,
    cards,
    obtained,
    total,
  };
}
