import type { Item } from "../types/Item.ts";

/**
 * Sums a value over items. The items of a group replace each other, so each group counts once: as
 * its obtained item if it has one, otherwise as any of its items. `obtainedItems` only counts the
 * obtained items with a value.
 */
export function sumByGroup(
  items: readonly Item[],
  getGroup: (item: Item) => string | undefined,
  isObtained: (item: Item) => boolean,
  getValue: (item: Item) => number,
): { obtained: number; obtainedItems: number; total: number } {
  const counted: Item[] = [];
  const groupItems = new Map<string, Item>();
  for (const item of items) {
    const group = getGroup(item);
    if (group === undefined) {
      counted.push(item);
      continue;
    }

    const groupItem = groupItems.get(group);
    if (
      groupItem === undefined
      || (!isObtained(groupItem) && isObtained(item))
    ) {
      groupItems.set(group, item);
    }
  }
  counted.push(...groupItems.values());

  let obtained = 0;
  let obtainedItems = 0;
  let total = 0;
  for (const item of counted) {
    const value = getValue(item);
    total += value;
    if (!isObtained(item)) {
      continue;
    }

    obtained += value;
    if (value > 0) {
      obtainedItems++;
    }
  }

  return {
    obtained,
    obtainedItems,
    total,
  };
}
