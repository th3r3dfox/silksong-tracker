import { COMPLETION_PERCENTS } from "../analysis/completion.ts";
import { isToolUpgrade } from "../analysis/items.ts";
import { createIcon } from "../app/elements.ts";
import { formatPercent } from "../strings.ts";
import type { Category } from "../types/Category.ts";
import type { Item } from "../types/Item.ts";

interface ItemStatus {
  readonly badgeClass: string;
  readonly badge: Node | string;
  readonly label: string;
  readonly description: string;
}

function describeCompletion(category: Category, percent: number): string {
  const needed = category.completionItemsNeeded;
  return needed === undefined
    ? "Adds to the in-game completion percentage"
    : `Every ${needed} add ${formatPercent(percent * needed)} to the in-game completion percentage`;
}

/** What the badges of a card and the details of an item both show about it. */
export function getItemStatuses(
  item: Item,
  outOfReach: boolean,
): readonly ItemStatus[] {
  const statuses: ItemStatus[] = [];

  if (isToolUpgrade(item)) {
    statuses.push({
      badgeClass: "upgrade-icon",
      badge: createIcon("fa-arrow-up"),
      label: "Upgrade",
      description: "Upgrade of another tool",
    });
  }

  if (item.group !== undefined) {
    statuses.push({
      badgeClass: "exclusive-icon",
      badge: createIcon("fa-code-branch"),
      label: "Mutually exclusive",
      description: "Only one of these can be obtained",
    });
  }

  if (item.missable === true) {
    statuses.push({
      badgeClass: "missable-icon",
      badge: "!",
      label: "Missable",
      description: "Can be permanently lost",
    });
  }

  if (outOfReach) {
    statuses.push({
      badgeClass: "out-of-reach-icon",
      badge: createIcon("fa-lock"),
      label: "Out of reach",
      description:
        "Cannot be reached yet with the abilities and items you have (no tricks or glitches)",
    });
  }

  const completion = COMPLETION_PERCENTS.get(item);
  if (completion !== undefined) {
    const percent = `+${formatPercent(completion.percent)}`;
    statuses.push({
      badgeClass: "card-pill completion-percent",
      badge: percent,
      label: `Completion ${percent}`,
      description: describeCompletion(completion.category, completion.percent),
    });
  }

  return statuses;
}
