import type { Act } from "../types/Act.ts";
import type { Category } from "../types/Category.ts";
import type { DLC } from "../types/DLC.ts";
import type { Item } from "../types/Item.ts";
import type { SaveAnalysis } from "./analyze-save.ts";
import { getItemResultIn, isObtainedIn, matchesMode } from "./analyze-save.ts";
import { getItemArea } from "./areas.ts";
import { getCategoryCompletion } from "./completion.ts";
import { matchesDLCs } from "./dlcs.ts";
import type { ItemResult } from "./evaluate-item.ts";
import { sumByGroup } from "./groups.ts";
import { getItemKey, isToolUpgrade } from "./items.ts";

export interface CategoryViewOptions {
  readonly acts: readonly Act[];
  /** Only show the items of this area. */
  readonly area?: string;
  /** The DLCs whose items are shown. */
  readonly dlcs: readonly DLC[];
  readonly showMissingOnly: boolean;
  /** The keys of the items to mark as out of reach. */
  readonly outOfReachKeys?: ReadonlySet<string> | undefined;
}

export interface CategoryCard {
  readonly item: Item;
  readonly result: ItemResult;
  /** An item whose group already has another item obtained. */
  readonly excludedByGroup: boolean;
  /**
   * An item that the randomizer logic says cannot be reached yet. Never true for an item that is
   * excluded by its group.
   */
  readonly outOfReach: boolean;
}

interface CategoryView {
  /** The items that pass the act, DLC, area, mode and missing-only filters. */
  readonly cards: readonly CategoryCard[];
  readonly obtained: number;
  readonly total: number;
}

/**
 * The obtained and total in-game completion percentage of a category, over the items of the mode of
 * the save and of these DLCs. Undefined if the category does not count towards it.
 */
export function getCategoryCompletionIn(
  analysis: SaveAnalysis | undefined,
  category: Category,
  dlcs: readonly DLC[],
): { obtained: number; total: number } | undefined {
  return category.completionPercent === undefined
    ? undefined
    : getCategoryCompletion(
        category,
        category.items.filter(
          (item) => matchesMode(analysis, item) && matchesDLCs(item, dlcs),
        ),
        (item) => isObtainedIn(analysis, item),
      );
}

/** Only one item of a group can be obtained, so the others are left out once one is. */
export function isExcludedByGroup(
  analysis: SaveAnalysis | undefined,
  item: Item,
  items: readonly Item[],
): boolean {
  return (
    item.group !== undefined
    && !isObtainedIn(analysis, item)
    && items.some(
      (other) => other.group === item.group && isObtainedIn(analysis, other),
    )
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
  const obtainedItems = new Set(
    categoryItems.filter((item) => isObtainedIn(analysis, item)),
  );

  const shown = categoryItems
    .filter(
      (item) =>
        options.acts.includes(item.act)
        && matchesDLCs(item, options.dlcs)
        && (options.area === undefined || getItemArea(item) === options.area)
        && matchesMode(analysis, item),
    )
    .map((item) => ({
      // Checked against the whole category, so that an item hidden by the act filter still excludes
      // the other items of its group.
      excludedByGroup: isExcludedByGroup(analysis, item, categoryItems),
      item,
      obtained: obtainedItems.has(item),
    }))
    .filter(
      ({ excludedByGroup, obtained }) =>
        !options.showMissingOnly || (!obtained && !excludedByGroup),
    );

  const { obtained, total } = sumByGroup(
    shown
      .filter(
        ({ excludedByGroup, item }) => !isToolUpgrade(item) && !excludedByGroup,
      )
      .map(({ item }) => item),
    (item) => item.group,
    (item) => obtainedItems.has(item),
    () => 1,
  );

  const cards = shown.map(({ excludedByGroup, item }): CategoryCard => ({
    item,
    result: getItemResultIn(analysis, item),
    excludedByGroup,
    outOfReach:
      !excludedByGroup
      && options.outOfReachKeys?.has(getItemKey(item)) === true,
  }));

  return {
    cards,
    obtained,
    total,
  };
}
