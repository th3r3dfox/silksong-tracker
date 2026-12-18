import type { Act } from "../types/Act.ts";
import type { Category } from "../types/Category.ts";
import type { Item } from "../types/Item.ts";
import type { ItemResult, SaveAnalysis } from "./analyze-save.ts";
import { getResultWithoutSave } from "./analyze-save.ts";
import { getItemArea } from "./areas.ts";
import { getCategoryCompletion } from "./completion.ts";
import { sumByGroup } from "./groups.ts";
import { getItemKey, isToolUpgrade } from "./items.ts";
import { getOutOfReachItemKeysIn } from "./reachability.ts";

interface CategoryViewOptions {
  readonly acts: readonly Act[];
  /** Only show the items of this area. */
  readonly area?: string;
  readonly showMissingOnly: boolean;
}

export interface CategoryCard {
  readonly item: Item;
  readonly result: ItemResult;
  /** An item whose group already has another item obtained. */
  readonly excludedByGroup: boolean;
  /** An item that the randomizer logic says cannot be reached yet. */
  readonly outOfReach: boolean;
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
  return analysis?.items[getItemKey(item)] ?? getResultWithoutSave(item);
}

export function isObtainedIn(
  analysis: SaveAnalysis | undefined,
  item: Item,
): boolean {
  return analysis?.items[getItemKey(item)]?.countsAsObtained ?? false;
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

/**
 * The obtained and total in-game completion percentage of a category, over the items of the mode of
 * the save. Undefined if the category does not count towards it.
 */
export function getCategoryCompletionIn(
  analysis: SaveAnalysis | undefined,
  category: Category,
): { obtained: number; total: number } | undefined {
  return category.completionPercent === undefined
    ? undefined
    : getCategoryCompletion(
        category,
        category.items.filter((item) => matchesMode(analysis, item)),
        (item) => isObtainedIn(analysis, item),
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
  const obtainedGroups = getObtainedGroups(analysis, categoryItems);

  const shown = categoryItems
    .filter(
      (item) =>
        options.acts.includes(item.act)
        && (options.area === undefined || getItemArea(item) === options.area)
        && matchesMode(analysis, item),
    )
    .map((item) => {
      const obtained = isObtainedIn(analysis, item);
      return {
        // Only one item of a group can be obtained, so the others are left out once one is.
        excludedByGroup:
          item.group !== undefined
          && obtainedGroups.has(item.group)
          && !obtained,
        item,
        obtained,
      };
    })
    .filter(
      ({ excludedByGroup, obtained }) =>
        !options.showMissingOnly || (!obtained && !excludedByGroup),
    );

  const items = shown.map(({ item }) => item);

  const { obtained, total } = sumByGroup(
    shown
      .filter(
        ({ excludedByGroup, item }) => !isToolUpgrade(item) && !excludedByGroup,
      )
      .map(({ item }) => item),
    (item) => item.group,
    (item) => isObtainedIn(analysis, item),
    () => 1,
  );

  const outOfReach =
    analysis === undefined ? undefined : getOutOfReachItemKeysIn(analysis);
  const cards: CategoryCard[] = [];
  for (const { excludedByGroup, item } of shown) {
    const result = getItemResultIn(analysis, item);
    if (options.showMissingOnly && result.status === "done") {
      continue;
    }

    cards.push({
      item,
      result,
      excludedByGroup,
      outOfReach: outOfReach?.has(getItemKey(item)) === true,
    });
  }

  return {
    items,
    cards,
    obtained,
    total,
  };
}
