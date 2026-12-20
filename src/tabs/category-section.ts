import {
  getCategoryCompletionIn,
  getCategoryView,
} from "../analysis/category.ts";
import { formatPercent } from "../analysis/completion.ts";
import { createElement } from "../app/elements.ts";
import { getActiveAnalysis, isManualMode } from "../app/manual-marks.ts";
import { getActiveOutOfReachKeys } from "../app/out-of-reach.ts";
import { createItemCard } from "../components/item-card.ts";
import type { Act } from "../types/Act.ts";
import type { Category } from "../types/Category.ts";

export interface ViewOptions {
  readonly acts: readonly Act[];
  readonly area: string | undefined;
  readonly showMissingOnly: boolean;
  readonly spoilerOn: boolean;
}

// DOM elements are mutable.
// eslint-disable-next-line complete/type-declaration-immutability
interface CategorySection {
  readonly category: Category;
  readonly section: HTMLElement;
  readonly heading: HTMLElement;
  readonly count: HTMLElement;
  /** Undefined if the category does not count towards the in-game completion percentage. */
  readonly percent: HTMLElement | undefined;
  readonly subgrid: HTMLElement;
}

interface CategorySectionUpdate {
  /** The number of cards, even if they are not shown. */
  readonly cardCount: number;
  /** The obtained and total items, such as "3/10". */
  readonly countText: string;
  /** Whether the section is hidden because nothing in it is missing. */
  readonly isHidden: boolean;
}

/** Creates the elements of a category, without its progress and its cards. */
export function createCategorySection(category: Category): CategorySection {
  const count = createElement("span", "category-count");
  const heading = createElement("h3", "category-title", category.label, count);

  let percent: HTMLElement | undefined;
  if (category.completionPercent !== undefined) {
    percent = createElement("span", "category-percent");
    percent.title = "Counts towards the in-game completion percentage";
    heading.append(percent);
  }

  const section = createElement("div", "main-section-block", heading);
  if (category.description !== undefined) {
    section.append(
      createElement("p", "category-description", category.description),
    );
  }
  const subgrid = createElement("div", "grid");
  section.append(subgrid);

  return {
    category,
    section,
    heading,
    count,
    percent,
    subgrid,
  };
}

/** Shows the current progress of a category, and its cards if `showCards` is true. */
export function updateCategorySection(
  categorySection: CategorySection,
  viewOptions: ViewOptions,
  showCards: boolean,
): CategorySectionUpdate {
  const { category, section, count, percent, subgrid } = categorySection;
  const analysis = getActiveAnalysis();
  const { cards, obtained, total } = getCategoryView(analysis, category.items, {
    ...viewOptions,
    outOfReachKeys: getActiveOutOfReachKeys(),
  });
  const countText = `${obtained}/${total}`;
  count.textContent = ` ${countText}`;

  const completion = getCategoryCompletionIn(analysis, category);
  if (percent !== undefined && completion !== undefined) {
    percent.textContent =
      analysis === undefined
        ? formatPercent(completion.total)
        : `${formatPercent(completion.obtained)} / ${formatPercent(completion.total)}`;
  }

  const isHidden = cards.length === 0 && viewOptions.showMissingOnly;
  section.style.display = isHidden ? "none" : "";

  // A manual toggle updates every section containing the item, including off-screen ones, which
  // only need their count updated.
  if (showCards) {
    const cardOptions = {
      manual: isManualMode(),
      spoilerOn: viewOptions.spoilerOn,
    };
    subgrid.replaceChildren(
      ...cards.map((card) => createItemCard(card, cardOptions)),
    );
  }

  return {
    cardCount: cards.length,
    countText,
    isHidden,
  };
}
