// Shared by the tracker and by the script that generates the guide pages, so it must not use the
// DOM or the save data.

import { isToolUpgrade } from "./analysis/items.ts";
import type { Category } from "./types/Category.ts";
import type { Item } from "./types/Item.ts";

type CompletionCategory = Pick<
  Category,
  "completionItemsNeeded" | "completionPercent"
>;

export function formatPercent(value: number): string {
  return `${Number(value.toFixed(2))}%`;
}

/**
 * Returns how much an item adds to the in-game completion percentage, or undefined if its category
 * does not count. When a category needs several items for one upgrade (e.g. 4 mask shards for a
 * mask), the value is split between them.
 */
function getItemCompletionPercent(
  category: CompletionCategory,
  item: Item,
): number | undefined {
  if (category.completionPercent === undefined) {
    return undefined;
  }

  if (isToolUpgrade(item)) {
    return 0;
  }

  const percent = item.completionPercent ?? category.completionPercent;
  return percent / (category.completionItemsNeeded ?? 1);
}

/**
 * The items of a category that add to the in-game completion percentage, with how much each adds.
 */
function getCompletionItems(
  category: CompletionCategory & Pick<Category, "items">,
): ReadonlyArray<{ readonly item: Item; readonly percent: number }> {
  const completionItems: Array<{ item: Item; percent: number }> = [];
  for (const item of category.items) {
    const percent = getItemCompletionPercent(category, item);
    if (percent !== undefined && percent > 0) {
      completionItems.push({
        item,
        percent,
      });
    }
  }

  return completionItems;
}

/**
 * How much each item adds to the in-game completion percentage, with its category, for the items
 * that count.
 */
export function getCompletionPercents<
  C extends CompletionCategory & Pick<Category, "items">,
>(
  categories: Iterable<C>,
): ReadonlyMap<Item, { readonly percent: number; readonly category: C }> {
  const completionPercents = new Map<Item, { percent: number; category: C }>();
  for (const category of categories) {
    for (const { item, percent } of getCompletionItems(category)) {
      completionPercents.set(item, {
        percent,
        category,
      });
    }
  }

  return completionPercents;
}

/** Items that replace each other (same group or mode-exclusive) only count once. */
function getCompletionGroup(item: Item): string | undefined {
  if (item.group !== undefined) {
    return item.group;
  }

  return item.mode === undefined ? undefined : "mode";
}

/**
 * Returns the obtained and total completion percentage of a category. When a category needs several
 * items for one upgrade, only complete upgrades count as obtained, like in the game.
 */
export function getCategoryCompletion(
  category: CompletionCategory,
  items: readonly Item[],
  isUnlocked: (item: Item) => boolean,
): { obtained: number; total: number } {
  const countedGroups = new Set<string>();
  const obtainedGroups = new Set<string>();
  let obtained = 0;
  let obtainedItems = 0;
  let total = 0;

  for (const item of items) {
    const percent = getItemCompletionPercent(category, item) ?? 0;
    const group = getCompletionGroup(item);

    if (group === undefined || !countedGroups.has(group)) {
      total += percent;
    }
    if (
      isUnlocked(item)
      && (group === undefined || !obtainedGroups.has(group))
    ) {
      obtained += percent;
      obtainedItems++;
      if (group !== undefined) {
        obtainedGroups.add(group);
      }
    }
    if (group !== undefined) {
      countedGroups.add(group);
    }
  }

  const { completionItemsNeeded, completionPercent } = category;
  if (completionPercent !== undefined && completionItemsNeeded !== undefined) {
    obtained =
      Math.floor(obtainedItems / completionItemsNeeded) * completionPercent;
  }

  return {
    obtained,
    total,
  };
}
